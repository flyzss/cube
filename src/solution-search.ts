import { solved, type Move } from './cube.ts';
import type { OptimalRequest, OptimalResponse } from './optimal.worker.ts';

export type SearchPhase = 'searching' | 'optimal' | 'timeout' | 'unverified' | 'invalid' | 'failed' | 'stopped' | 'stale';
export interface SearchReport { phase: SearchPhase; moves?: Move[] }

// 证明搜索从 Worker 启动起计时。超时会终止 Worker，立即释放其计算和剪枝表。
export const optimalTimeoutMs = 10_000;

/** 优先提供已校验的可用解，再用独立 Worker 尝试证明最少步数。 */
export function findCubeSolution(state: string, candidate: Move[] | undefined, onReport: (report: SearchReport) => void): () => void {
  let cancelled = false;
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clearWorker(): void {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
  }

  async function run(): Promise<void> {
    if (state === solved) {
      onReport({ phase: 'optimal', moves: [] });
      return;
    }
    const { InvalidCubeState, solveQuickly, verifiedSolution } = await import('./cube-solver.ts');
    if (cancelled) return;
    let best = candidate;
    if (best) onReport({ phase: 'searching', moves: best });
    try {
      const quick = await solveQuickly(state);
      if (cancelled) return;
      if (!best || quick.length < best.length) best = quick;
    } catch (error) {
      if (cancelled) return;
      if (!best) {
        onReport({ phase: error instanceof InvalidCubeState ? 'invalid' : 'failed' });
        return;
      }
    }
    if (cancelled || !best) return;
    const upper = best;
    onReport({ phase: 'searching', moves: upper });

    let settled = false;
    const finish = (report: SearchReport) => {
      if (cancelled || settled) return;
      settled = true;
      clearWorker();
      onReport(report);
    };
    try {
      worker = new Worker(new URL('./optimal.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<OptimalResponse>) => {
        if ('error' in data) { finish({ phase: 'unverified', moves: upper }); return; }
        try {
          const exact = verifiedSolution(state, data.moves);
          if (exact.length > upper.length) throw new Error('最优解长于上界');
          finish({ phase: 'optimal', moves: exact });
        } catch {
          finish({ phase: 'unverified', moves: upper });
        }
      };
      worker.onerror = () => finish({ phase: 'unverified', moves: upper });
      timer = setTimeout(() => finish({ phase: 'timeout', moves: upper }), optimalTimeoutMs);
      worker.postMessage({ state, upperBound: upper.length } satisfies OptimalRequest);
    } catch {
      finish({ phase: 'unverified', moves: upper });
    }
  }

  // 即使按需加载失败，也让界面得到可恢复的状态。停止后丢弃尚未结束的快速计算结果。
  void run().catch(() => { if (!cancelled) onReport({ phase: candidate ? 'unverified' : 'failed', moves: candidate }); });
  return () => { cancelled = true; clearWorker(); };
}
