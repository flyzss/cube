import { cubeGeometry, faces, layerRotation, solved, turn, type Face, type Move } from './cube.ts';
import { byId } from './view.ts';

interface TurnFrame {
  move: Move;
  state: string;
}

/** 把拖动视角施加到整个魔方，切层动画则可独立旋转。 */
function bindOrbit(scene: HTMLElement, cube: HTMLElement): void {
  const initial = { pitch: -27, yaw: -36 };
  let { pitch, yaw } = initial;
  let start = { x: 0, y: 0 };
  let pointer: number | null = null;
  const orient = () => { cube.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg)`; };

  // 鼠标和触控共用指针事件，移动端 CSS 保留纵向页面滚动。
  scene.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = event.pointerId;
    start = { x: event.clientX, y: event.clientY };
    scene.setPointerCapture(pointer);
    scene.classList.add('dragging');
  });
  scene.addEventListener('pointermove', (event) => {
    if (pointer !== event.pointerId) return;
    yaw = (yaw + (event.clientX - start.x) * 0.55) % 360;
    pitch = Math.max(-82, Math.min(82, pitch - (event.clientY - start.y) * 0.55));
    start = { x: event.clientX, y: event.clientY };
    orient();
  });
  scene.addEventListener('lostpointercapture', () => { pointer = null; scene.classList.remove('dragging'); });
  byId('reset-view').addEventListener('click', () => { ({ pitch, yaw } = initial); orient(); });
}

/** 从贴纸坐标生成实体小方块，给被转开的切面保留深色内壁。 */
export function cubeView(scene: HTMLElement, cube: HTMLElement, mode: 'live' | 'guide' = 'live') {
  const layer = document.createElement('div');
  layer.className = 'turn-layer';
  const stickers: HTMLElement[] = [];
  const cubies = cubeGeometry.map(({ position, stickerIndices }) => {
    const [x, y, z] = position;
    const block = document.createElement('div');
    block.className = 'cubie';
    block.style.setProperty('--cubie-x', String(x));
    block.style.setProperty('--cubie-y', String(-y));
    block.style.setProperty('--cubie-z', String(z));
    for (const face of faces) {
      const side = document.createElement('div');
      side.className = `cubie-face face-${face}`;
      const index = stickerIndices[face];
      if (index !== undefined) {
        const sticker = document.createElement('div');
        sticker.className = 'sticker';
        stickers[index] = sticker;
        side.append(sticker);
      }
      block.append(side);
    }
    return { block, position };
  });
  cube.append(...cubies.map(({ block }) => block), layer);
  if (mode === 'live') bindOrbit(scene, cube);

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const pending: TurnFrame[] = [];
  let active: Animation | undefined;
  let painted = '';
  let target = solved;

  /** 每次只改颜色有变化的贴纸，后续转动继续使用原来的几何节点。 */
  function paint(state: string): void {
    stickers.forEach((sticker, index) => {
      if (painted[index] !== state[index]) sticker.dataset.color = state[index];
    });
    painted = state;
  }

  /** 重新挂回小方块与更新贴纸会在同一帧完成。 */
  function restoreLayer(): void {
    const animation = active;
    active = undefined;
    if (layer.childElementCount) cube.append(...layer.children);
    delete layer.dataset.move;
    animation?.cancel();
  }

  function settle(state: string): void {
    pending.length = 0;
    restoreLayer();
    target = state;
    paint(state);
  }

  function animateNext(): void {
    if (active || !pending.length) return;
    const frame = pending.shift()!;
    const { axis, degrees, contains } = layerRotation(frame.move);
    // 一次只移动外层的九个小方块，其余两层留在原位。
    layer.append(...cubies.filter(({ position }) => contains(position)).map(({ block }) => block));
    layer.dataset.move = frame.move;
    const angle = (value: number) => `rotate3d(${axis.join(',')}, ${value}deg)`;
    // 教学魔方放慢转速，实体同步和复盘继续按较短的实时动画播放。
    const halfTurn = Math.abs(degrees) === 180;
    const duration = mode === 'guide' ? (halfTurn ? 750 : 520) : (halfTurn ? 158 : 112);
    const animation = layer.animate([{ transform: angle(0) }, { transform: angle(degrees) }], {
      duration: pending.length ? duration * 0.62 : duration,
      easing: 'cubic-bezier(0.22, 0.69, 0.31, 1)',
      fill: 'forwards',
    });
    active = animation;
    void animation.finished.then(() => {
      if (active !== animation) return;
      paint(frame.state);
      restoreLayer();
      animateNext();
    }, () => {
      // 快进、重同步或用户切换动效偏好可能取消动画，这时以最新状态为准。
      if (active === animation) settle(target);
    });
  }

  paint(solved);
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) settle(target); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) settle(target); });

  function draw(state: string, move?: Move): void {
    if (state === target) {
      // 用户跟上示范动作时，新的起始状态可能正是上一段动画尚未到达的目标。
      if (mode === 'guide' && !move && active) settle(state);
      return;
    }
    if (!move || reducedMotion.matches || document.hidden || scene.closest('[hidden]') ||
        typeof layer.animate !== 'function' || turn(target, move) !== state) {
      settle(state);
      return;
    }

    // 高速连转时压缩待播时间。积压过多则对齐到最后一个动作前的真实状态。
    if (pending.length >= 3) settle(target);
    target = state;
    pending.push({ move, state });
    animateNext();
  }

  /** 用和切层动画相同的坐标标记整层，背面也能从相邻面的贴纸上看见。 */
  function highlightLayer(face: Face): void {
    const { contains } = layerRotation(face);
    for (const { block, position } of cubies) block.toggleAttribute('data-highlighted', contains(position));
  }

  return { draw, highlightLayer };
}
