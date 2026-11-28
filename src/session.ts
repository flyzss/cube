import { applyMoves, inverse, quarterTurns, solved, turn, type Move } from './cube.ts';

export type Stage = 'unsynced' | 'scramble' | 'ready' | 'solving' | 'complete';
export interface TimedMove { move: Move; time: number }
export interface Solve {
  id: string;
  date: number;
  device: string;
  scramble: Move[];
  moves: TimedMove[];
  duration: number;
}

// 公式位置和设备动作分开计数，两个四分之一圈仍属于同一个半圈公式项。
interface GuideStep {
  notation: Move;
  index: number;
  secondQuarter: boolean;
}

export interface ScrambleInstruction {
  move: Move;
  step: number;
  correcting: boolean;
  remainingQuarter: boolean;
}

export interface Session {
  stage: Stage;
  trusted: boolean;
  state: string;
  scramble: Move[];
  guide: GuideStep[];
  target: string;
  cursor: number;
  halfTurnDirection?: Move;
  corrections: Move[];
  moves: TimedMove[];
  startedAt: number;
}

/** 重开时以已知还原态为基准，打乱目标始终由正式公式计算。 */
export function newSession(scramble: readonly Move[], synchronized: boolean): Session {
  const guide = scramble.flatMap((notation, index) => quarterTurns([notation])
    .map((_, part) => ({ notation, index, secondQuarter: part === 1 })));
  return {
    stage: synchronized ? 'scramble' : 'unsynced', trusted: synchronized, state: solved, scramble: [...scramble],
    guide, target: applyMoves(solved, scramble), cursor: 0,
    corrections: [], moves: [], startedAt: 0,
  };
}

/** 已验证的还原公式复用打乱的逐步匹配、误转撤销和半圈处理。 */
export function newSolutionGuide(state: string, moves: readonly Move[]): Session {
  const guide = newSession(moves, true);
  guide.state = state;
  guide.target = solved;
  if (state === solved) arm(guide);
  return guide;
}

/** 虚拟模式可直接把打乱结果载入，同一逻辑也服务于复盘的初始帧。 */
export function applyScramble(session: Session): void {
  session.state = session.target;
  arm(session);
}

function arm(session: Session): void {
  session.stage = 'ready';
  session.cursor = session.guide.length;
  session.halfTurnDirection = undefined;
  session.corrections = [];
}

/** 用设备快照对表，状态不一致时丢弃本次计时，等待回到还原态或当前打乱目标。 */
export function reconcile(session: Session, state: string): boolean {
  if (session.stage !== 'unsynced' && session.state === state) return false;
  const interrupted = session.stage === 'solving';
  session.trusted = true;
  session.state = state;
  session.stage = 'unsynced';
  session.moves = [];
  session.cursor = 0;
  session.halfTurnDirection = undefined;
  session.corrections = [];
  if (state === solved) session.stage = 'scramble';
  if (state === session.target) arm(session);
  return interrupted;
}

/** 示范和虚拟跟做共用下一动作，误转时优先给出能够恢复当前状态的逆向动作。 */
export function scrambleInstruction(session: Session): ScrambleInstruction | undefined {
  if (session.stage !== 'scramble') return;
  const current = session.guide[session.cursor];
  const correction = session.corrections.at(-1);
  if (correction) return { move: correction, step: current ? current.index + 1 : session.scramble.length, correcting: true, remainingQuarter: false };
  if (!current) return;
  return {
    move: current.secondQuarter ? session.halfTurnDirection! : current.notation,
    step: current.index + 1,
    correcting: false,
    remainingQuarter: current.secondQuarter,
  };
}

/** 对错误转动给出逆向撤销；四分之一圈拆分后同样支持虚拟半圈按钮。 */
function guideMove(session: Session, move: Move): void {
  for (const step of quarterTurns([move])) {
    if (session.corrections.length) {
      if (step === session.corrections.at(-1)) session.corrections.pop();
      else session.corrections.push(inverse(step));
      continue;
    }

    const current = session.guide[session.cursor];
    if (!current) {
      // 设备可能把正确的最后四分之一圈与多转的部分合并成一次半圈。
      session.corrections.push(inverse(step));
      continue;
    }

    if (current.notation.endsWith('2') && step[0] === current.notation[0]) {
      if (current.secondQuarter) {
        // 第二次反向转等于回到该半圈的起点，下一次重新示范整个半圈。
        session.cursor += step === session.halfTurnDirection ? 1 : -1;
        session.halfTurnDirection = undefined;
      } else {
        // 半圈从顺时针或逆时针起步均可，后半段沿用第一次的方向。
        session.halfTurnDirection = step;
        session.cursor++;
      }
    } else if (step === current.notation) {
      session.cursor++;
    } else {
      session.corrections.push(inverse(step));
    }
  }
}

/** 仅记录已完成打乱后的转动。首个动作启动计时，贴纸回到还原态时停表。 */
export function recordMove(session: Session, move: Move, now: number): number | undefined {
  if (!session.trusted) return;
  session.state = turn(session.state, move);
  if (session.stage === 'unsynced') {
    if (session.state === solved || session.state === session.target) reconcile(session, session.state);
    return;
  }
  if (session.stage === 'complete') return;
  if (session.stage === 'scramble') {
    guideMove(session, move);
    if (session.state === session.target) arm(session);
    return;
  }
  if (session.stage === 'ready') {
    session.stage = 'solving';
    session.startedAt = now;
  }
  const time = Math.max(0, now - session.startedAt, session.moves.at(-1)?.time ?? 0);
  session.moves.push({ move, time });
  if (session.state !== solved) return;
  session.stage = 'complete';
  return time;
}

/** 使用统一精度显示计时器、历史成绩和回放时间。 */
export function formatTime(milliseconds: number): string {
  const centiseconds = Math.floor(Math.max(0, milliseconds) / 10);
  const seconds = Math.floor(centiseconds / 100);
  const fraction = String(centiseconds % 100).padStart(2, '0');
  if (seconds < 60) return `${String(seconds).padStart(2, '0')}.${fraction}`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.${fraction}`;
}
