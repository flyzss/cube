// 六面的顺序与蓝牙驱动输出一致。每个面都按正视时从左到右、从上到下读取。
export const faces = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
export type Face = typeof faces[number];
export type Move = `${Face}${'' | "'" | '2'}`;
type Vector = readonly [number, number, number];

// 每个面的三个向量分别指向外侧、画面右侧和画面下方。
const axes: Record<Face, [Vector, Vector, Vector]> = {
  U: [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
  R: [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  F: [[0, 0, 1], [1, 0, 0], [0, -1, 0]],
  D: [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
  L: [[-1, 0, 0], [0, 0, 1], [0, -1, 0]],
  B: [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],
};

const stickers = faces.flatMap((face) => {
  const [normal, right, down] = axes[face];
  return Array.from({ length: 9 }, (_, index) => {
    const col = index % 3 - 1;
    const row = Math.floor(index / 3) - 1;
    const coordinate = (axis: number) => normal[axis] + col * right[axis] + row * down[axis];
    const position: Vector = [coordinate(0), coordinate(1), coordinate(2)];
    return { face, normal, position };
  });
});

const dot = ([x, y, z]: Vector, [a, b, c]: Vector) => x * a + y * b + z * c;
const key = (position: Vector, normal: Vector) => `${position.join(',')}/${normal.join(',')}`;
const stickerIndices = new Map(stickers.map(({ position, normal }, index) => [key(position, normal), index]));

// 同一坐标上的贴纸属于同一个小方块。中心块补齐切层时露出的内部。
const cubies = new Map<string, { position: Vector; stickerIndices: Partial<Record<Face, number>> }>();
cubies.set('0,0,0', { position: [0, 0, 0], stickerIndices: {} });
stickers.forEach(({ face, position }, index) => {
  const coordinate = position.join(',');
  const cubie = cubies.get(coordinate) ?? { position, stickerIndices: {} };
  cubie.stickerIndices[face] = index;
  cubies.set(coordinate, cubie);
});
export const cubeGeometry = [...cubies.values()];

/** CSS 的 Y 轴向下，所以反转法线的 Y 分量，同时反转数学坐标中的转角符号。 */
export function layerRotation(move: Move) {
  const [normal] = axes[move[0] as Face];
  const [x, y, z] = normal;
  const degrees = move.endsWith('2') ? 180 : move.endsWith("'") ? -90 : 90;
  return {
    axis: [x, -y, z],
    degrees,
    contains: (position: Vector) => dot(position, normal) === 1,
  };
}

/** 顺着外法线观察，顺时针四分之一圈等于右手坐标系中的负 90 度。 */
function clockwise([x, y, z]: Vector, [a, b, c]: Vector): Vector {
  const along = x * a + y * b + z * c;
  return [along * a + c * y - b * z, along * b + a * z - c * x, along * c + b * x - a * y];
}

// 在加载时生成六张置换表，转动时只重新排列 54 个贴纸。
const turns = new Map(faces.map((face) => {
  const [axis] = axes[face];
  const indices = stickers.map(({ position, normal }, index) => {
    if (dot(position, axis) !== 1) return index;
    return stickerIndices.get(key(clockwise(position, axis), clockwise(normal, axis)))!;
  });
  return [face, indices] as const;
}));

export const solved = faces.map((face) => face.repeat(9)).join('');

/** 筛除二阶、异常长度、未知颜色和中心方向错误的快照。 */
export function isFacelets(value: string): boolean {
  return /^[URFDLB]{54}$/.test(value) && faces.every((face, index) =>
    value[index * 9 + 4] === face && value.split(face).length === 10);
}

/** 支持三阶外层上的顺转、逆转与半圈。 */
export function isMove(value: unknown): value is Move {
  return typeof value === 'string' && /^[URFDLB](?:2|')?$/.test(value);
}

/** 把一次实体或虚拟转动应用到当前贴纸状态。 */
export function turn(state: string, move: Move): string {
  const permutation = turns.get(move[0] as Face)!;
  const repeat = move.endsWith("'") ? 3 : move.endsWith('2') ? 2 : 1;
  let current = state;
  for (let step = 0; step < repeat; step++) {
    const next = Array<string>(54);
    permutation.forEach((target, from) => { next[target] = current[from]; });
    current = next.join('');
  }
  return current;
}

/** 由同一函数生成打乱目标、回放帧和校验状态。 */
export function applyMoves(state: string, moves: readonly Move[]): string {
  return moves.reduce(turn, state);
}

export function inverse(move: Move): Move {
  if (move.endsWith('2')) return move;
  return move.endsWith("'") ? move[0] as Face : `${move}'` as Move;
}

/** 实体魔方的半圈通常会按连续两个四分之一圈上报。 */
export function quarterTurns(moves: readonly Move[]): Move[] {
  return moves.flatMap((move) => move.endsWith('2') ? [move[0] as Face, move[0] as Face] : [move]);
}
