import { KPattern } from 'cubing/kpuzzle';
import { cube3x3x3 } from 'cubing/puzzles';
import { applyMoves, cubeGeometry, isFacelets, isMove, solved, type Face, type Move } from './cube.ts';

// cubing.js 的块编号采用 Reid 顺序。按照位置的相邻面，从现有几何模型获取贴纸索引。
const edges = 'UF UR UB UL DF DR DB DL FR FL BR BL'.split(' ');
const corners = 'UFR URB UBL ULF DRF DFL DLB DBR'.split(' ');
const pieceKey = (piece: string) => [...piece].sort().join('');
const stickersByPiece = new Map(cubeGeometry.map(({ stickerIndices }) => [pieceKey(Object.keys(stickerIndices).join('')), stickerIndices]));

export class InvalidCubeState extends Error {
  constructor() {
    super('当前贴纸颜色无法组成合法的三阶魔方。');
  }
}

/** 读取每个位置上的块编号与朝向，同时拒绝缺失、重复或镜像的块。 */
function decodeOrbit(state: string, names: readonly string[]) {
  const pieces: number[] = [];
  const orientation: number[] = [];
  for (const position of names) {
    const indices = stickersByPiece.get(pieceKey(position))!;
    const colors = [...position].map((face) => state[indices[face as Face]!]).join('');
    const piece = names.findIndex((name) => pieceKey(name) === pieceKey(colors));
    if (piece < 0 || pieces.includes(piece)) throw new InvalidCubeState();
    const home = names[piece];
    const rotation = home.indexOf(colors[0]);
    if (home.slice(rotation) + home.slice(0, rotation) !== colors) throw new InvalidCubeState();
    pieces.push(piece);
    orientation.push(rotation);
  }
  return { pieces, orientation };
}

/** 计算置换奇偶性，用于排除单独交换两个块等无法转出的状态。 */
function parity(pieces: readonly number[]): number {
  let result = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      if (pieces[i] > pieces[j]) result ^= 1;
    }
  }
  return result;
}

/** 验证三阶合法性并转换为求解库的块编号与朝向。中心块按普通贴纸魔方处理。 */
export async function patternFromFacelets(state: string): Promise<KPattern> {
  if (!isFacelets(state)) throw new InvalidCubeState();
  const edgeOrbit = decodeOrbit(state, edges);
  const cornerOrbit = decodeOrbit(state, corners);
  const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
  if (sum(edgeOrbit.orientation) % 2 || sum(cornerOrbit.orientation) % 3 ||
      parity(edgeOrbit.pieces) !== parity(cornerOrbit.pieces)) throw new InvalidCubeState();
  const puzzle = await cube3x3x3.kpuzzle();
  return new KPattern(puzzle, { ...puzzle.defaultPattern().patternData, EDGES: edgeOrbit, CORNERS: cornerOrbit });
}

/** 只接受本应用支持的外层转动，并用实际贴纸模型验证公式能够还原。 */
export function verifiedSolution(state: string, notation: string): Move[] {
  const moves = notation.trim() ? notation.trim().split(/\s+/) : [];
  if (!moves.every(isMove) || applyMoves(state, moves) !== solved) throw new Error('公式校验失败');
  return moves;
}

/** 用已有的两阶段求解器尽快提供可引导的公式。 */
export async function solveQuickly(state: string): Promise<Move[]> {
  const pattern = await patternFromFacelets(state);
  const { experimentalSolve3x3x3IgnoringCenters, setSearchDebug } = await import('cubing/search');
  setSearchDebug({ prioritizeEsbuildWorkaroundForWorkerInstantiation: true });
  return verifiedSolution(state, (await experimentalSolve3x3x3IgnoringCenters(pattern)).toString());
}
