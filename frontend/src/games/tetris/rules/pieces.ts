export type PieceId = "I" | "O" | "T" | "S" | "Z" | "J" | "L";
export type Rotation = 0 | 1 | 2 | 3;
export type Cell = readonly [x: number, y: number];

export const PIECE_IDS: readonly PieceId[] = ["I", "O", "T", "S", "Z", "J", "L"];

/** Spawn orientation inside a square box; the other three are computed by turning the box clockwise. */
const SPAWN: Record<PieceId, { size: number; cells: readonly Cell[] }> = {
  I: { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  O: { size: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  T: { size: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  S: { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  Z: { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  J: { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
};

const SHAPES = Object.fromEntries(
  PIECE_IDS.map((id) => {
    const { size, cells } = SPAWN[id];
    const turns: Cell[][] = [[...cells]];
    for (let i = 1; i < 4; i++) turns.push(turns[i - 1].map(([x, y]): Cell => [size - 1 - y, x]));
    return [id, turns];
  }),
) as Record<PieceId, Cell[][]>;

export function shapeOf(id: PieceId, rotation: Rotation): readonly Cell[] {
  return SHAPES[id][rotation];
}

/** Where a piece's box starts: horizontally centred, with its blocks at the top of the visible board. */
export function spawnPosition(id: PieceId): { x: number; y: number } {
  return { x: id === "O" ? 4 : 3, y: id === "I" ? -1 : 0 };
}

// Standard (SRS) wall kicks, keyed by "from,to". Offsets are tried in order; here y grows downwards.
const KICKS: Record<string, readonly Cell[]> = {};
const KICKS_I: Record<string, readonly Cell[]> = {};
const define = (table: Record<string, readonly Cell[]>, keys: string[], offsets: Cell[]) =>
  keys.forEach((k) => (table[k] = offsets));

define(KICKS, ["0,1", "2,1"], [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]]);
define(KICKS, ["1,0", "1,2"], [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]]);
define(KICKS, ["2,3", "0,3"], [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]]);
define(KICKS, ["3,2", "3,0"], [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]]);
define(KICKS_I, ["0,1", "3,2"], [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]]);
define(KICKS_I, ["1,0", "2,3"], [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]]);
define(KICKS_I, ["1,2", "0,3"], [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]]);
define(KICKS_I, ["2,1", "3,0"], [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]]);

export function kicksFor(id: PieceId, from: Rotation, to: Rotation): readonly Cell[] {
  if (id === "O") return [[0, 0]];
  return (id === "I" ? KICKS_I : KICKS)[`${from},${to}`];
}
