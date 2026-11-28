import { turn, type Face } from './cube.ts';
import { cubeView } from './cube-view.ts';
import type { ScrambleInstruction } from './session.ts';
import { byId, icon } from './view.ts';

// 每个视角都让当前面朝向用户，并露出邻面，帮助定位要转的那一层。
const viewpoints: Record<Face, { name: string; center: string; pitch: number; yaw: number }> = {
  U: { name: '上面', center: '白色', pitch: -61, yaw: -26 },
  R: { name: '右面', center: '红色', pitch: -21, yaw: -63 },
  F: { name: '前面', center: '绿色', pitch: -20, yaw: -24 },
  D: { name: '下面', center: '黄色', pitch: 61, yaw: -24 },
  L: { name: '左面', center: '橙色', pitch: -21, yaw: 63 },
  B: { name: '后面', center: '蓝色', pitch: -21, yaw: 154 },
};

/** 示例使用独立的渲染状态，播放和重播均不会驱动实际魔方或推进计时。 */
export function scrambleGuideView() {
  const panel = byId('scramble-guide');
  const cube = byId('guide-cube');
  const draw = cubeView(byId('guide-scene'), cube, 'guide');
  const repeat = byId('guide-repeat');
  const repeatLabel = byId('guide-repeat-label');
  const follow = byId('guide-follow');
  const step = byId('guide-step');
  const symbol = byId('guide-symbol');
  const faceLabel = byId('guide-face');
  const direction = byId('guide-direction');
  const directionIcon = byId('guide-turn-icon');
  const center = byId('guide-center');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame: { state: string; instruction: ScrambleInstruction } | undefined;
  let signature = '';
  let startTimer: ReturnType<typeof setTimeout> | undefined;

  function play(manual: boolean): void {
    clearTimeout(startTimer);
    if (!frame) return;
    const { state, instruction } = frame;
    draw(state);
    const after = turn(state, instruction.move);
    if (motion.matches) {
      // 减少动态效果时保留方向图标与文字，手动查看时直接切到动作结果。
      if (manual) draw(after);
      return;
    }
    if (!document.hidden) startTimer = setTimeout(() => {
      if (!document.hidden && !panel.closest('[hidden]')) draw(after, instruction.move);
    }, manual ? 90 : 220);
  }

  function updateMotion(): void {
    repeatLabel.textContent = motion.matches ? '看转动后' : '重播示范';
    if (motion.matches) play(false);
  }

  repeat.addEventListener('click', () => play(true));
  motion.addEventListener('change', updateMotion);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(startTimer);
      if (frame) draw(frame.state);
    } else if (frame && !panel.closest('[hidden]')) play(false);
  });
  updateMotion();

  return (state: string, instruction: ScrambleInstruction | undefined, total: number, physical: boolean): void => {
    panel.hidden = !instruction;
    follow.hidden = physical;
    if (!instruction) {
      if (frame) draw(frame.state);
      clearTimeout(startTimer);
      frame = undefined;
      signature = '';
      return;
    }

    const { move, step: index, correcting, remainingQuarter } = instruction;
    const nextSignature = `${state}:${move}:${index}:${total}:${correcting}:${remainingQuarter}`;
    if (nextSignature === signature) return;
    signature = nextSignature;
    frame = { state, instruction };
    const face = move[0] as Face;
    const view = viewpoints[face];
    const halfTurn = move.endsWith('2');
    const counterclockwise = move.endsWith("'");
    cube.dataset.guideFace = face;
    cube.style.transform = `rotateX(${view.pitch}deg) rotateY(${view.yaw}deg)`;
    panel.dataset.correcting = String(correcting);
    step.textContent = correcting ? `撤销误转 · 第 ${index} 步` : `第 ${index} / ${total} 步`;
    symbol.textContent = move.replace("'", '′');
    faceLabel.textContent = `转${view.name}`;
    center.textContent = `${view.center}中心`;
    directionIcon.innerHTML = icon(counterclockwise ? 'rotate' : 'rotateClockwise');
    direction.textContent = halfTurn ? '转半圈（180°）' : `${counterclockwise ? '逆时针' : '顺时针'}${remainingQuarter ? '再转' : '转'} 90°`;
    play(false);
  };
}
