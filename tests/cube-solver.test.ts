import assert from 'node:assert/strict';
import test from 'node:test';
import { cube3x3x3 } from 'cubing/puzzles';
import { applyMoves, isMove, solved } from '../src/cube.ts';
import { InvalidCubeState, patternFromFacelets, solveQuickly, verifiedSolution } from '../src/cube-solver.ts';
import { newSolutionGuide, recordMove, scrambleInstruction } from '../src/session.ts';

// 跨两个独立模型校验块的顺序、朝向和半圈计步约定。
test('当前贴纸状态与求解库的模型一致，快解可以还原三阶', async () => {
  const puzzle = await cube3x3x3.kpuzzle();
  const notation = "R2 U F' D B2 L U' R";
  const moves = notation.split(' ').filter(isMove);
  const state = applyMoves(solved, moves);
  const pattern = await patternFromFacelets(state);
  assert.deepEqual(pattern.patternData, puzzle.defaultPattern().applyAlg(notation).patternData);
  assert.equal(applyMoves(state, await solveQuickly(state)), solved);
  assert.throws(() => verifiedSolution(state, 'R L'), /公式校验失败/);
});

// 仅检查每色数量会漏掉这些实际无法通过转动产生的状态。
test('拒绝单棱翻转、单角扭转和单次棱块交换', async () => {
  const flippedEdge = [...solved];
  [flippedEdge[7], flippedEdge[19]] = [flippedEdge[19], flippedEdge[7]];
  const twistedCorner = [...solved];
  [twistedCorner[8], twistedCorner[20], twistedCorner[9]] = [twistedCorner[9], twistedCorner[8], twistedCorner[20]];
  const swappedEdges = [...solved];
  [swappedEdges[19], swappedEdges[10]] = [swappedEdges[10], swappedEdges[19]];
  for (const invalid of [flippedEdge, twistedCorner, swappedEdges]) {
    await assert.rejects(patternFromFacelets(invalid.join('')), InvalidCubeState);
  }
});

test('辅助还原可以分两次转完半圈，并在还原时结束引导', () => {
  const guide = newSolutionGuide(applyMoves(solved, ['R2']), ['R2']);
  recordMove(guide, "R'", 1);
  assert.equal(scrambleInstruction(guide)?.move, "R'");
  assert.equal(recordMove(guide, "R'", 2), undefined);
  assert.equal(guide.stage, 'ready');
  assert.equal(guide.state, solved);
  assert.equal(guide.moves.length, 0);
});
