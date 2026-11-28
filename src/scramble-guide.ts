import { turn, type Face } from './cube.ts';
import { cubeView } from './cube-view.ts';
import type { ScrambleInstruction } from './session.ts';
import { byId, icon } from './view.ts';

// 从固定的白顶绿前握法观察。每条提示都选取一排可见的贴纸作为方向参照。
const faceHints: Record<Face, { name: string; center: string; strip: string; rightTurn: string; leftTurn: string }> = {
  U: { name: '上面', center: '白色', strip: '前面最上排', rightTurn: '左', leftTurn: '右' },
  R: { name: '右面', center: '红色', strip: '前面最右列', rightTurn: '上', leftTurn: '下' },
  F: { name: '前面', center: '绿色', strip: '前面最上排', rightTurn: '右', leftTurn: '左' },
  D: { name: '下面', center: '黄色', strip: '前面最下排', rightTurn: '右', leftTurn: '左' },
  L: { name: '左面', center: '橙色', strip: '前面最左列', rightTurn: '下', leftTurn: '上' },
  B: { name: '后面', center: '蓝色', strip: '顶面靠后的那一排', rightTurn: '左', leftTurn: '右' },
};

/** 示例使用独立的渲染状态，播放和重播均不会驱动实际魔方或推进计时。 */
export function scrambleGuideView() {
  const panel = byId('scramble-guide');
  // 示范沿用工作区默认视角，整轮只转对应切层。
  const { draw, highlightLayer } = cubeView(byId('guide-scene'), byId('guide-cube'), 'guide');
  const repeat = byId('guide-repeat');
  const repeatLabel = byId('guide-repeat-label');
  const follow = byId('guide-follow');
  const step = byId('guide-step');
  const symbol = byId('guide-symbol');
  const faceLabel = byId('guide-face');
  const direction = byId('guide-direction');
  const directionIcon = byId('guide-turn-icon');
  const center = byId('guide-center');
  const motionHint = byId('guide-motion-hint');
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
    const hint = faceHints[face];
    const halfTurn = move.endsWith('2');
    const counterclockwise = move.endsWith("'");
    highlightLayer(face);
    panel.dataset.correcting = String(correcting);
    step.textContent = correcting ? `撤销误转 · 第 ${index} 步` : `第 ${index} / ${total} 步`;
    symbol.textContent = move.replace("'", '′');
    faceLabel.textContent = `转${hint.name}`;
    center.textContent = `${hint.center}中心`;
    directionIcon.innerHTML = icon(counterclockwise ? 'rotate' : 'rotateClockwise');
    direction.textContent = halfTurn ? '转半圈（180°）' : `${counterclockwise ? '逆时针' : '顺时针'}${remainingQuarter ? '再转' : '转'} 90°`;
    motionHint.textContent = halfTurn ? '沿高亮层转半圈，两个方向都可以。' : `${hint.strip}向${counterclockwise ? hint.leftTurn : hint.rightTurn}转。`;
    play(false);
  };
}
