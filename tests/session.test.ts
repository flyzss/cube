import assert from 'node:assert/strict';
import test from 'node:test';
import { applyMoves, cubeGeometry, faces, inverse, isFacelets, isMove, layerRotation, solved, turn } from '../src/cube.ts';
import { applyScramble, formatTime, newSession, reconcile, recordMove, scrambleInstruction } from '../src/session.ts';

// 蓝牙驱动和页面共用 URFDLB，明确验证右面、顶面顺转的颜色流向。
test('坐标系与标准三阶符号一致', () => {
  assert.equal(turn(solved, 'R'), 'UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB');
  assert.equal(turn(solved, 'U'), 'UUUUUUUUUBBBRRRRRRRRRFFFFFFDDDDDDDDDFFFLLLLLLLLLBBBBBB');
  for (const face of faces) {
    const moved = turn(solved, face);
    assert.equal(isFacelets(moved), true);
    assert.equal(turn(moved, inverse(face)), solved);
    assert.equal(applyMoves(solved, [face, face, face, face]), solved);
  }
  assert.equal(isMove(['R']), false);
  assert.equal(isFacelets('UUUU' + 'R'.repeat(20)), false);
});

// 每个动画层必须与真实面的九个块重合，角度还需正确处理 CSS 向下的 Y 轴。
test('显示模型的外层、贴纸位置和旋转角度与魔方符号一致', () => {
  assert.equal(cubeGeometry.length, 27);
  for (const [faceIndex, face] of faces.entries()) {
    const layer = layerRotation(face);
    const cubies = cubeGeometry.filter(({ position }) => layer.contains(position));
    const indices = cubies.map(({ stickerIndices }) => stickerIndices[face]).sort((a, b) => a! - b!);
    assert.deepEqual(indices, Array.from({ length: 9 }, (_, index) => faceIndex * 9 + index));
    assert.equal(layer.degrees, 90);
    assert.equal(layerRotation(`${face}'`).degrees, -90);
    assert.equal(layerRotation(`${face}2`).degrees, 180);
  }
  assert.deepEqual(layerRotation('U').axis, [0, -1, 0]);
  assert.deepEqual(layerRotation('D').axis, [0, 1, 0]);
});

// 误转不会推进当前公式。一个半圈也可以由两个四分之一圈完成。
test('打乱引导依次撤销误转并识别半圈', () => {
  const session = newSession(['R2', 'F'], true);
  recordMove(session, 'U', 1);
  recordMove(session, 'L', 2);
  assert.deepEqual(session.corrections, ["U'", "L'"]);
  recordMove(session, "L'", 3);
  recordMove(session, "U'", 4);
  recordMove(session, 'R', 5);
  assert.equal(session.cursor, 1);
  recordMove(session, 'R', 6);
  recordMove(session, 'F', 7);
  assert.equal(session.stage, 'ready');
  assert.equal(session.state, session.target);
});

// 示范必须和公式当前进度一致，半圈的两种转向以及误转逆操作都能推进到目标。
test('动画引导接受正反两个方向的半圈，并优先示范误转恢复', () => {
  const session = newSession(['R2', "F'"], true);
  assert.deepEqual(scrambleInstruction(session), { move: 'R2', step: 1, correcting: false, remainingQuarter: false });
  recordMove(session, "R'", 1);
  assert.deepEqual(scrambleInstruction(session), { move: "R'", step: 1, correcting: false, remainingQuarter: true });
  recordMove(session, 'D', 2);
  assert.deepEqual(scrambleInstruction(session), { move: "D'", step: 1, correcting: true, remainingQuarter: false });
  recordMove(session, "D'", 3);
  recordMove(session, 'R', 4);
  assert.equal(scrambleInstruction(session)?.move, 'R2');
  recordMove(session, "R'", 5);
  recordMove(session, "R'", 6);
  assert.equal(scrambleInstruction(session)?.step, 2);
  recordMove(session, "F'", 7);
  assert.equal(session.state, session.target);
  assert.equal(scrambleInstruction(session), undefined);
});

test('最后一步多转四分之一圈时仍可按示范恢复', () => {
  const session = newSession(['R'], true);
  recordMove(session, 'R2', 1);
  assert.deepEqual(scrambleInstruction(session), { move: "R'", step: 1, correcting: true, remainingQuarter: false });
  recordMove(session, "R'", 2);
  assert.equal(session.stage, 'ready');
});

test('计时从首个还原动作开始，到最后一个动作结束', () => {
  const session = newSession(['R', 'U'], true);
  applyScramble(session);
  assert.equal(recordMove(session, "U'", 123), undefined);
  assert.equal(recordMove(session, "R'", 1383), 1260);
  assert.equal(session.stage, 'complete');
  assert.deepEqual(session.moves.map(({ time }) => time), [0, 1260]);
  assert.equal(formatTime(1269), '01.26');
  assert.equal(formatTime(64780), '1:04.78');
});

// 设备重连前的转动无法以猜测的贴纸状态开始计时。
test('未同步和计时中不一致的状态无法保存成绩', () => {
  const session = newSession(['R', 'U'], false);
  recordMove(session, 'R', 10);
  assert.equal(session.state, solved);
  assert.equal(session.stage, 'unsynced');
  reconcile(session, session.target);
  recordMove(session, "U'", 123);
  assert.equal(reconcile(session, turn(solved, 'F')), true);
  assert.deepEqual(session.moves, []);
  assert.equal(session.stage, 'unsynced');
  assert.equal(recordMove(session, "F'", 124), undefined);
  assert.equal(session.stage, 'scramble');
});
