import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource-variable/space-grotesk';
import './style.css';
import { attachCube, bluetoothError, observeCube, requestCubeState } from './bluetooth.ts';
import { applyMoves, inverse, isFacelets, isMove, solved, turn, type Move } from './cube.ts';
import { cubeView } from './cube-view.ts';
import { applyScramble, formatTime, newSession, newSolutionGuide, reconcile, recordMove, scrambleInstruction, type Session, type Solve, type Stage } from './session.ts';
import { scrambleGuideView } from './scramble-guide.ts';
import { findCubeSolution, type SearchReport } from './solution-search.ts';
import { byId, icon, mountView } from './view.ts';
import type { SmartCubeConnection, SmartCubeEvent, SmartCubeMoveEvent } from 'smartcube-web-bluetooth';

mountView(byId('app'));
const { draw } = cubeView(byId('scene'), byId('cube'));
const showScrambleGuide = scrambleGuideView();
const storageKey = 'fangcun-solves-v1';
const maxRecords = 150;
const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' });
const initialScramble: Move[] = ['R', 'U2', "F'", 'L2', 'D', 'B2', "R'", 'D2', 'F2', "U'", 'L', "B'", 'U', 'R2', "D'", 'L2', 'F', 'U2'];
const stageLabels: Record<Stage, string> = {
  unsynced: '等待同步', scramble: '等待打乱', ready: '准备就绪', solving: '计时中', complete: '还原完成',
};

let session = newSession(initialScramble, true);
let records = loadRecords();
let connection: SmartCubeConnection | undefined;
let unobserve: (() => void) | undefined;
let connecting = false;
let physical = false;
let previousDevice = '';
let battery: number | undefined;
let previousSerial: number | undefined;
let deviceOrigin: number | null = null;
let time = 0;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let syncTimer: ReturnType<typeof setTimeout> | undefined;
let generating = false;
let replay: { record: Solve; frames: string[]; step: number; player?: ReturnType<typeof setTimeout> } | undefined;
let feedback = '';
let feedbackLevel = 'info';
let activeView = '';

interface SolutionMode {
  trainingState: string;
  origin: string;
  report: SearchReport;
  guide?: Session;
  stop?: () => void;
}

let solution: SolutionMode | undefined;

const write = (id: string, value: string) => {
  const element = byId(id);
  if (element.textContent !== value) element.textContent = value;
};
const hide = (id: string, hidden: boolean) => { byId(id).hidden = hidden; };
const disable = (id: string, disabled: boolean) => { byId<HTMLButtonElement>(id).disabled = disabled; };

/** 损坏或跨版本的本地记录会被跳过，始终允许重新开始练习。 */
function loadRecords(): Solve[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((item): item is Solve => item && typeof item.id === 'string' &&
      typeof item.device === 'string' && Number.isFinite(item.date) && Math.abs(item.date) <= 8.64e15 &&
      Number.isFinite(item.duration) && item.duration >= 0 && Array.isArray(item.scramble) && item.scramble.every(isMove) &&
      Array.isArray(item.moves) && item.moves.every((entry: unknown) => {
        if (typeof entry !== 'object' || !entry) return false;
        const step = entry as Solve['moves'][number];
        return isMove(step.move) && Number.isFinite(step.time) && step.time >= 0;
      })).slice(0, maxRecords);
  } catch {
    return [];
  }
}

function notice(message = '', level = 'info'): void {
  feedback = message;
  feedbackLevel = level;
  hide('feedback', !message);
  write('feedback', message);
  byId('feedback').dataset.level = level;
  renderDevice();
}

/** 三个页面共享同一只设备和计时器，切换页面不会重置正在进行的还原。 */
function route(): void {
  const requested = location.hash.slice(1);
  const current = ['practice', 'history', 'devices'].includes(requested) ? requested : 'practice';
  if (activeView === current) return;
  activeView = current;
  for (const view of ['practice', 'history', 'devices']) hide(`view-${view}`, current !== view);
  document.querySelectorAll<HTMLAnchorElement>('.nav a').forEach((link) => {
    if (link.dataset.view === current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (current !== 'practice') pauseReplay();
  renderGuide();
  window.scrollTo(0, 0);
}

function renderDevice(): void {
  const status = connection?.deviceName ?? (physical ? '连接已断开' : '虚拟模式');
  write('header-device', status);
  byId('connection-dot').dataset.state = connection ? 'connected' : physical || connecting ? 'waiting' : 'virtual';
  write('connect-label', connecting ? '连接中' : connection ? '断开连接' : physical ? '重新连接' : '连接魔方');
  disable('connect', connecting);
  disable('device-connect', connecting || !!connection);
  disable('virtual', connecting || !physical);
  write('device-description', feedback || (connection
    ? `${connection.deviceName} · ${connection.protocol.name}${battery === undefined ? '' : ` · 电量 ${battery}%`}`
    : physical ? '连接已中断，可以重新连接或切换虚拟魔方。' : '正在使用虚拟魔方。连接实体设备需要支持 Web Bluetooth 的浏览器。'));
  byId('device-description').dataset.level = feedbackLevel;
}

/** 将设备上报的两次四分之一圈合并显示在同一个半圈公式位。 */
function renderGuide(): void {
  const formula = byId('scramble-moves');
  const guide = solution ? solution.guide : session;
  const moves = replay?.record.scramble ?? guide?.scramble ?? [];
  const cursor = replay ? Infinity : guide?.cursor ?? 0;
  write('scramble-heading', solution ? '还原求解' : '本轮打乱');
  formula.setAttribute('aria-label', solution ? '还原公式' : '打乱公式');
  formula.hidden = !!solution && !moves.length;
  const signature = `${moves.join(' ')}:${cursor}`;
  if (formula.dataset.signature !== signature) {
    formula.dataset.signature = signature;
    let offset = 0;
    formula.replaceChildren(...moves.map((move) => {
      const next = offset + (move.endsWith('2') ? 2 : 1);
      const chip = document.createElement('span');
      chip.textContent = move.replace("'", '′');
      if (next <= cursor) chip.className = 'done';
      else if (offset <= cursor) {
        chip.className = 'active';
        chip.setAttribute('aria-current', 'step');
      }
      offset = next;
      return chip;
    }));
  }
  write('scramble-count', solution ? '' : `${moves.length} 个动作`);
  const guidance = {
    unsynced: session.trusted ? '请先把实体魔方转回还原状态。' : '等待实体魔方上报。可以转动一层唤醒设备。',
    scramble: '',
    ready: '打乱完成。转动第一步开始计时。',
    solving: '还原六面后自动停表。',
    complete: '可以复盘本次成绩，或开始新打乱。',
  }[session.stage];
  write('guide-note', solution ? '' : replay ? '回放从打乱完成时开始。' : guidance);
  renderSolution();
  // 打乱和复盘各有独立显示，其他页面无需继续播放示范。
  const instruction = activeView === 'practice' && !replay && guide ? scrambleInstruction(guide) : undefined;
  showScrambleGuide(session.state, instruction, moves.length, physical);
  hide('apply-scramble', !!solution || physical || !!replay || session.stage !== 'scramble');
  hide('resync', !connection || !!replay || session.stage === 'solving');
}

function renderPractice(move?: Move): void {
  draw(replay ? replay.frames[replay.step] : session.state, move);
  const stage = byId('stage-pill');
  stage.dataset.stage = replay ? 'replay' : solution ? 'solution' : session.stage;
  byId('view-practice').dataset.stage = stage.dataset.stage;
  write('stage-pill', replay ? '回放中' : solution ? '辅助还原' : stageLabels[session.stage]);
  write('practice-title', solution ? '辅助还原' : '速拧练习');
  hide('practice-intro', !!solution);
  byId('stage-dot').dataset.state = replay ? 'virtual' : connection && session.trusted ? 'connected' : physical ? 'waiting' : 'virtual';
  write('arena-status', replay ? '还原回放' : connection?.deviceName ?? (physical ? '等待实体魔方' : '虚拟魔方'));
  write('cube-hint', physical && !session.trusted && !replay ? '连接后同步魔方状态' : '拖动旋转视角');
  hide('keyboard-panel', physical || !!replay);
  hide('replay-panel', !replay);
  hide('cancel-solve', !!replay || session.stage !== 'solving');
  disable('new-scramble', generating || trainingLocked());
  disable('start-solver', !session.trusted || connecting || generating || !!replay || trainingLocked() ||
    (solution?.report.phase === 'searching' && session.state === solution.origin));
  write('start-solver-label', solution ? '重新求解' : '还原求解');
  renderGuide();
  renderTime();
  renderReplay();
}

/** 只在显示值变化时更新计时文字，浏览器无需重复布局相同时间。 */
function renderTime(): void {
  const duration = solution ? 0 : replay ? (replay.record.moves[replay.step - 1]?.time ?? 0) : time;
  const moves = solution ? 0 : replay?.step ?? session.moves.length;
  write('time-display', formatTime(duration));
  write('turn-count', String(moves));
  write('tps', duration > 0 && moves ? `${(moves * 1000 / duration).toFixed(1)} TPS` : '—');
}

/** 使用首个设备时间锚定回放。缺少设备时钟的型号回退到本机单调时钟。 */
function movementTime(event: SmartCubeMoveEvent): number {
  const hostNow = performance.now();
  if (session.stage === 'ready') deviceOrigin = event.cubeTimestamp;
  if (session.stage === 'solving' && deviceOrigin !== null && event.cubeTimestamp !== null) {
    const elapsed = event.cubeTimestamp - deviceOrigin;
    if (elapsed >= 0 && elapsed <= hostNow - session.startedAt + 1500) return session.startedAt + elapsed;
  }
  return hostNow;
}

function moveCube(move: Move, now: number): void {
  if (solution) {
    if (!session.trusted) return;
    session.state = turn(session.state, move);
    if (solution.guide?.stage === 'scramble') recordMove(solution.guide, move, now);
    else staleSolution();
    draw(session.state, move);
    renderPractice();
    return;
  }
  // 计时先接收本次转动，渲染队列只追赶显示状态。
  const result = recordMove(session, move, now);
  if (!replay) draw(session.state, move);
  if (result !== undefined) finishSolve(result);
  renderPractice();
}

/** 保持一套可跟做的公式。正在跟做时，只替换尚未开始的路线。 */
function startSolution(): void {
  if (!session.trusted || connecting || generating || replay || trainingLocked()) return;
  const trainingState = solution?.trainingState ?? session.state;
  solution?.stop?.();
  const run: SolutionMode = { trainingState, origin: session.state, report: { phase: 'searching' } };
  solution = run;
  const candidate = run.origin === session.target ? session.scramble.slice().reverse().map(inverse) : undefined;
  run.stop = findCubeSolution(run.origin, candidate, (report) => {
    if (solution !== run) return;
    run.report = report;
    const prior = run.guide?.scramble.length ?? Infinity;
    if (report.moves && session.state === run.origin && report.moves.length < prior) {
      run.guide = newSolutionGuide(session.state, report.moves);
    }
    renderPractice();
  });
  renderPractice();
}

/** 取消或重连后，已失效的局面不能继续使用此前的公式。 */
function staleSolution(): void {
  if (!solution) return;
  solution.stop?.();
  solution.guide = undefined;
  solution.report = { phase: 'stale' };
}

function clearSolution(): void {
  solution?.stop?.();
  solution = undefined;
}

/** 辅助转动完成后回到训练。虚拟或实体魔方都从当时显示的状态继续。 */
function leaveSolution(): void {
  if (!solution) return;
  const changed = solution.trainingState !== session.state;
  clearSolution();
  if (changed) {
    const before = session;
    session = newSession(before.scramble, false);
    session.state = before.state;
    if (before.trusted) reconcile(session, before.state);
    time = 0;
  }
  renderPractice();
}

/** 仅在实际收到完整证明时显示最少步。跟做中保留正在执行的路线。 */
function renderSolution(): void {
  hide('solver-panel', !solution);
  if (!solution) return;
  const { report, guide } = solution;
  const steps = guide?.scramble.length;
  const proven = report.phase === 'optimal' ? report.moves?.length : undefined;
  const routeChanged = proven !== undefined && steps !== undefined && proven !== steps;
  const status = proven !== undefined
    ? `已证明${routeChanged ? '起始局面' : ''}最少 ${proven} 步`
    : steps === undefined ? ({
      searching: '正在计算还原公式…', stopped: '已停止求解', stale: '魔方状态已变化',
      invalid: '检测到无法还原的贴纸状态', timeout: '求解已超时', failed: '暂时无法求解',
      unverified: '暂时无法求解', optimal: '',
    })[report.phase] : `已找到 ${steps} 步解`;
  const reason = ({
    searching: steps === undefined ? '可以先保持魔方静止。' : '正在搜索更少步的解…',
    timeout: '搜索已超时，可以按当前公式继续。',
    unverified: '最少步验证未完成，可以按当前公式继续。',
    invalid: '请读取魔方状态，然后重新求解。',
    failed: '请重新求解。',
    stopped: steps === undefined ? '可随时重新求解。' : '已停止验证，可以按当前公式继续。',
    stale: '请按当前状态重新求解。',
    optimal: routeChanged ? `当前继续按原来的 ${steps} 步路线跟做。` : '',
  })[report.phase];
  write('solver-status', status);
  const finished = guide?.stage === 'ready';
  const detail = finished ? `魔方已还原。${report.phase === 'searching' ? reason : ''}` : reason || '90° 和 180° 都按一步计算。';
  write('solver-detail', detail);
  hide('stop-solver', report.phase !== 'searching');
  hide('solver-reference', !routeChanged);
  if (routeChanged) write('solver-reference-formula', report.moves!.map((move) => move.replace("'", '′')).join(' '));
}

/** 实体结果稍后落盘，给紧随转动到达的状态快照留出校验时间。 */
function finishSolve(duration: number): void {
  time = duration;
  const result: Solve = {
    id: crypto.randomUUID(), date: Date.now(), device: connection?.deviceName ?? '虚拟魔方',
    scramble: [...session.scramble], moves: [...session.moves], duration,
  };
  const save = () => {
    saveTimer = undefined;
    records = [result, ...records].slice(0, maxRecords);
    try {
      localStorage.setItem(storageKey, JSON.stringify(records));
    } catch {
      notice('浏览器无法保存历史。本次成绩可在当前页面查看。', 'error');
    }
    renderRecords();
    renderPractice();
  };
  if (physical) saveTimer = setTimeout(save, 240);
  else save();
}

/** 断连、未知动作或缺失序号使当前记录失效。选中同一魔方重连后读取新状态。 */
function invalidate(message: string): void {
  clearSolution();
  clearTimeout(saveTimer);
  saveTimer = undefined;
  const previousState = session.state;
  session = newSession(session.scramble, false);
  session.state = previousState;
  time = 0;
  deviceOrigin = null;
  previousSerial = undefined;
  notice(message, 'error');
}

/** 保留驱动已提供的时序信息。连续的 8 位或 16 位计数均可跨越回绕。 */
function acceptSerial(serial: number): boolean {
  if (previousSerial === undefined) return true;
  const delta = serial - previousSerial;
  if (delta === 1 || delta === -255 || delta === -65535) return true;
  if (delta === 0 || (delta < 0 && delta > -128)) return false;
  invalidate('检测到转动数据缺失，本次计时已取消。正在重新同步魔方。');
  if (connection) void queryState(connection);
  return false;
}

/** 实体模式以设备状态为基准。由驱动本身推算的贴纸不能修复丢失的转动。 */
function handleDeviceEvent(event: SmartCubeEvent): void {
  if (event.type === 'DISCONNECT') {
    discardConnection();
    invalidate('魔方已断开。重新连接后将校准当前状态。');
  } else if (event.type === 'BATTERY') {
    battery = event.batteryLevel;
    renderDevice();
  } else if (event.type === 'FACELETS') {
    if (event.facelets.length === 24) {
      const cube = discardConnection();
      if (cube) void cube.disconnect().catch(() => undefined);
      invalidate('当前原型支持三阶。请重新选择三阶魔方，或切换到虚拟练习。');
    } else if (isFacelets(event.facelets) && event.source !== 'moves') {
      clearTimeout(syncTimer);
      const inconsistent = session.trusted && event.facelets !== session.state;
      if (inconsistent) staleSolution();
      if (inconsistent && (session.stage === 'solving' || saveTimer !== undefined)) {
        invalidate('实体状态与记录不一致，本次计时已取消。');
      }
      reconcile(session, event.facelets);
      if (event.serial !== undefined) previousSerial = event.serial;
      if (!inconsistent && feedback.startsWith('等待')) notice();
    }
  } else if (event.type === 'MOVE') {
    if (!session.trusted) return;
    const movement = event.move.trim();
    if (!isMove(movement)) {
      invalidate('收到当前原型无法识别的动作。正在重新同步魔方。');
      if (connection) void queryState(connection);
    } else if (event.serial === undefined || acceptSerial(event.serial)) {
      if (event.serial !== undefined) previousSerial = event.serial;
      moveCube(movement, movementTime(event));
    }
  }
  renderPractice();
}

async function queryState(cube: SmartCubeConnection): Promise<void> {
  clearTimeout(syncTimer);
  if (!session.trusted) {
    syncTimer = setTimeout(() => {
      if (connection === cube && !session.trusted) notice('等待魔方上报状态。请转动一层唤醒设备，再尝试读取。', 'error');
    }, 5000);
  }
  try {
    await requestCubeState(cube);
  } catch {
    if (connection === cube) notice('读取失败。请唤醒魔方并重试，或断开后重新连接。', 'error');
  }
}

function discardConnection(): SmartCubeConnection | undefined {
  const cube = connection;
  connection = undefined;
  clearTimeout(syncTimer);
  unobserve?.();
  unobserve = undefined;
  battery = undefined;
  return cube;
}

/** 地址只交给驱动，在用户取消对话框时立即交回连接流程。 */
function askAddress(device: string): Promise<string | null> {
  const dialog = byId<HTMLDialogElement>('mac-dialog');
  const form = byId<HTMLFormElement>('mac-form');
  const input = byId<HTMLInputElement>('mac-address');
  write('mac-message', `未能从 ${device} 的蓝牙广播读取地址。Android 可以用 nRF Connect 扫描。`);
  input.value = '';
  return new Promise((resolve) => {
    let answer: string | null = null;
    const submit = (event: SubmitEvent) => { event.preventDefault(); answer = input.value.trim().toUpperCase(); dialog.close(); };
    form.addEventListener('submit', submit);
    dialog.addEventListener('close', () => { form.removeEventListener('submit', submit); resolve(answer); }, { once: true });
    dialog.showModal();
  });
}

async function connect(): Promise<void> {
  if (connecting || connection) return;
  connecting = true;
  notice('正在打开设备选择器…');
  try {
    const cube = await attachCube({ signal: new AbortController().signal, deviceName: previousDevice || undefined, onStatus: (status) => notice(status), askAddress });
    clearSolution();
    closeReplay();
    physical = true;
    connection = cube;
    previousDevice = cube.deviceName;
    session = newSession(session.scramble, false);
    previousSerial = undefined;
    time = 0;
    unobserve = observeCube(cube, handleDeviceEvent);
    notice('等待魔方同步当前状态。');
    await queryState(cube);
  } catch (error) {
    notice(bluetoothError(error), 'error');
  } finally {
    connecting = false;
    renderDevice();
    renderPractice();
  }
}

function useVirtual(): void {
  clearSolution();
  const cube = discardConnection();
  if (cube) void cube.disconnect().catch(() => undefined);
  clearTimeout(saveTimer);
  saveTimer = undefined;
  physical = false;
  session = newSession(session.scramble, true);
  time = 0;
  closeReplay();
  notice();
  renderPractice();
}

function trainingLocked(): boolean {
  return session.stage === 'solving' || saveTimer !== undefined;
}

/** 取消计时后保留该轮公式。实体状态仍用于判断何时可重新打乱。 */
function cancelSolve(): void {
  if (session.stage !== 'solving') return;
  const before = session;
  session = newSession(before.scramble, !physical);
  if (physical && before.trusted) reconcile(session, before.state);
  time = 0;
  notice('已取消本轮，可以重新开始。');
  renderPractice();
}

/** 按需导入打乱库。生成期间保留当前实体状态，完成时才创建下一轮。 */
async function generateNext(): Promise<void> {
  if (generating || trainingLocked()) return;
  generating = true;
  renderPractice();
  try {
    const [{ randomScrambleForEvent }, { setSearchDebug }] = await Promise.all([
      import('cubing/scramble'), import('cubing/search'),
    ]);
    // 优先使用打包后的 Worker URL，以便静态产物正确加载带哈希的入口。
    setSearchDebug({ prioritizeEsbuildWorkaroundForWorkerInstantiation: true });
    const next = (await randomScrambleForEvent('333')).toString().split(' ');
    if (!next.length || !next.every(isMove)) throw new Error('无法显示打乱公式');
    // 公式计算时用户可能已经转动旧公式的第一步，此时保留正在计时的还原。
    if (trainingLocked()) return;
    const before = session;
    clearSolution();
    session = newSession(next, !physical);
    if (physical && before.trusted) reconcile(session, before.state);
    time = 0;
    closeReplay();
    notice();
  } catch {
    notice('暂时无法生成新打乱，当前公式仍可使用。请重试。', 'error');
  } finally {
    generating = false;
    renderPractice();
  }
}

function renderRecords(): void {
  for (const [id, subset] of [['recent-results', records.slice(0, 3)], ['all-results', records]] as const) {
    const list = byId(id);
    if (!subset.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = '完成第一次还原后，成绩会显示在这里。';
      list.replaceChildren(empty);
      continue;
    }
    list.replaceChildren(...subset.map((entry) => {
      const row = document.createElement('button');
      row.className = 'result-row';
      const duration = document.createElement('strong');
      duration.textContent = formatTime(entry.duration);
      const summary = document.createElement('span');
      summary.textContent = `${entry.device} · ${entry.moves.length} 转 · ${dateFormat.format(entry.date)}`;
      row.append(duration, summary);
      row.insertAdjacentHTML('beforeend', icon('right'));
      row.addEventListener('click', () => startReplay(entry));
      return row;
    }));
  }
}

/** 复盘从打乱完成态生成独立帧序列，实际训练状态可以继续接收蓝牙事件。 */
function startReplay(record: Solve): void {
  leaveSolution();
  pauseReplay();
  const frames = [applyMoves(solved, record.scramble)];
  for (const item of record.moves) frames.push(turn(frames.at(-1)!, item.move));
  replay = { record, frames, step: 0 };
  location.hash = 'practice';
  route();
  renderPractice();
  byId('replay-play').focus({ preventScroll: true });
  // 手机从完整的计时面板开始显示回放，接着即可看到魔方和进度控制。
  if (matchMedia('(max-width: 650px)').matches) byId('timing-heading').closest('.timing-panel')?.scrollIntoView({ block: 'start' });
}

function pauseReplay(): void {
  if (!replay) return;
  clearTimeout(replay.player);
  replay.player = undefined;
  renderReplay();
}

function closeReplay(): void {
  pauseReplay();
  replay = undefined;
  renderPractice();
}

function renderReplay(): void {
  if (!replay) return;
  const final = replay.frames.length - 1;
  const seek = byId<HTMLInputElement>('replay-seek');
  seek.max = String(final);
  seek.value = String(replay.step);
  write('replay-step', `${replay.step}/${final}`);
  disable('replay-prev', replay.step === 0);
  disable('replay-next', replay.step === final);
  disable('replay-play', final === 0);
  const play = byId('replay-play');
  const mode = replay.player === undefined ? 'play' : 'pause';
  if (play.dataset.mode !== mode) {
    play.dataset.mode = mode;
    play.innerHTML = icon(mode);
    play.setAttribute('aria-label', mode === 'play' ? '播放回放' : '暂停回放');
  }
}

/** 回放按钮转动相邻的一层，滑块跳步则直接显示所选画面。 */
function seekReplay(step: number, animate = false): void {
  if (!replay) return;
  pauseReplay();
  const from = replay.step;
  replay.step = Math.min(replay.frames.length - 1, Math.max(0, step));
  let move: Move | undefined;
  if (animate && replay.step === from + 1) move = replay.record.moves[from].move;
  if (animate && replay.step === from - 1) move = inverse(replay.record.moves[replay.step].move);
  renderPractice(move);
}

/** 自动播放遵循记录间隔，压缩过长停顿并保证极速转动仍可看清。 */
function playReplay(): void {
  if (!replay || replay.frames.length < 2) return;
  const current = replay;
  if (current.player !== undefined) { pauseReplay(); return; }
  if (current.step === current.frames.length - 1) current.step = 0;
  const next = () => {
    const previousTime = current.record.moves[current.step - 1]?.time ?? 0;
    const nextTime = current.record.moves[current.step]?.time ?? previousTime;
    current.player = setTimeout(() => {
      if (replay !== current) return;
      current.step++;
      if (current.step < current.frames.length - 1) next();
      else current.player = undefined;
      renderPractice(current.record.moves[current.step - 1].move);
    }, Math.min(1500, Math.max(90, nextTime - previousTime)));
  };
  next();
  renderPractice();
}

// 绑定训练、连接与复盘入口。键盘快捷键让输入框与浏览器快捷键优先。
byId('connect').addEventListener('click', () => {
  if (!connection) { void connect(); return; }
  const cube = discardConnection();
  if (cube) void cube.disconnect().catch(() => undefined);
  invalidate('已断开魔方。可以重新连接或在设备兼容页切换虚拟魔方。');
  renderPractice();
});
byId('device-connect').addEventListener('click', () => { void connect(); });
byId('virtual').addEventListener('click', () => { useVirtual(); location.hash = 'practice'; });
byId('resync').addEventListener('click', () => { if (connection) void queryState(connection); });
byId('mac-cancel').addEventListener('click', () => byId<HTMLDialogElement>('mac-dialog').close());
byId('new-scramble').addEventListener('click', () => { void generateNext(); });
byId('cancel-solve').addEventListener('click', cancelSolve);
byId('apply-scramble').addEventListener('click', () => { if (!physical && session.stage === 'scramble') { applyScramble(session); renderPractice(); } });
byId('start-solver').addEventListener('click', startSolution);
byId('close-solver').addEventListener('click', () => { leaveSolution(); byId('start-solver').focus(); });
byId('stop-solver').addEventListener('click', () => {
  if (solution?.report.phase !== 'searching') return;
  solution.stop?.();
  solution.report = { phase: 'stopped' };
  renderPractice();
});
byId('guide-follow').addEventListener('click', () => {
  // 只有虚拟模式的跟做按钮可以代为执行动作。实体模式等待蓝牙转动事件。
  if (physical || replay) return;
  const guide = solution ? solution.guide : session;
  const instruction = guide ? scrambleInstruction(guide) : undefined;
  if (instruction) moveCube(instruction.move, performance.now());
});
document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((button) => {
  button.addEventListener('click', () => {
    const move = button.dataset.move;
    if (!physical && !replay && move && isMove(move)) moveCube(move, performance.now());
  });
});
document.addEventListener('keydown', (event) => {
  if (physical || replay || byId('view-practice').hidden || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  if (event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable)) return;
  const move = `${event.key.toUpperCase()}${event.shiftKey ? "'" : ''}`;
  if (isMove(move) && event.key.length === 1) { event.preventDefault(); moveCube(move, performance.now()); }
});
byId('replay-prev').addEventListener('click', () => { if (replay) seekReplay(replay.step - 1, true); });
byId('replay-next').addEventListener('click', () => { if (replay) seekReplay(replay.step + 1, true); });
byId('replay-play').addEventListener('click', playReplay);
byId('replay-seek').addEventListener('input', (event) => seekReplay(Number((event.target as HTMLInputElement).value)));
byId('close-replay').addEventListener('click', closeReplay);
window.addEventListener('hashchange', route);

/** 计时仅在同一页可见且正在还原时绘制，但计时基准独立于动画帧。 */
function frame(now: number): void {
  if (session.stage === 'solving') {
    time = Math.max(0, now - session.startedAt);
    if (!replay && !byId('view-practice').hidden) renderTime();
  }
  requestAnimationFrame(frame);
}

route();
renderDevice();
renderRecords();
renderPractice();
requestAnimationFrame(frame);
