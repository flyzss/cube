import { faces } from './cube.ts';
import { patternFromFacelets, verifiedSolution } from './cube-solver.ts';
// cubing.js 0.66.1 随包提供此 WebAssembly 入口。直接在本应用的 Worker 内调用，主线程可以终止搜索。
// @ts-expect-error 该内部文件由当前锁定版本提供，未发布单独声明。
import { wasmTwips } from '../node_modules/cubing/dist/lib/cubing/chunks/twips-IMF5RNH5.js';

export interface OptimalRequest { state: string; upperBound: number }
export type OptimalResponse = { moves: string } | { error: true };

self.addEventListener('message', async ({ data }: MessageEvent<OptimalRequest>) => {
  try {
    const pattern = await patternFromFacelets(data.state);
    const { experimentalIsPatternSolved: _ignored, ...definition } = pattern.kpuzzle.definition;
    // 从最小深度开始搜索六个面的任意正、反与半圈。已知短解提供上界。
    const algorithm = await wasmTwips(definition, pattern, { generatorMoves: [...faces], maxDepth: data.upperBound + 1 });
    const moves = verifiedSolution(data.state, algorithm.toString());
    if (moves.length > data.upperBound) throw new Error('最优搜索结果超出已知上界');
    self.postMessage({ moves: moves.join(' ') } satisfies OptimalResponse);
  } catch {
    self.postMessage({ error: true } satisfies OptimalResponse);
  }
});
