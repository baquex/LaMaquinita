import type { Direction } from "../../core/swipes";

export interface Tile {
  x: number;
  y: number;
}
const STEP: Record<Direction, Tile> = { up: { x: 0, y: -1 }, right: { x: 1, y: 0 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 } };
export const DIRECTIONS = Object.keys(STEP) as Direction[];
export const OPPOSITE: Record<Direction, Direction> = { up: "down", down: "up", left: "right", right: "left" };
export const same = (a: Tile, b: Tile) => a.x === b.x && a.y === b.y;
export const moved = (t: Tile, d: Direction, by = 1): Tile => ({ x: t.x + STEP[d].x * by, y: t.y + STEP[d].y * by });

/**
 * Left half of the market, up to and including the middle column; the right half mirrors it.
 * `#` stall, `.` crumb, `o` chile, space = bare ground, `H` the cats' boxes, `=` their doors.
 * The alley open on both sides leads round to the other side.
 */
const HALF = [
  "##########",
  "#o....#...",
  "#.###.#.##",
  "#.#.....##",
  "#.#.#.####",
  "#...#.....",
  "#.#.###.##",
  "#.#...#...",
  "#.###.#.##",
  "#...#.....",
  "###.#.####",
  " .....=HHH",
  "###.#.####",
  "#...#.....",
  "#.#.###.##",
  "#.#.....##",
  "#.###.#.##",
  "#...#.#.. ",
  "#.#.#.####",
  "#.#.......",
  "#.#####.##",
  "#o........",
  "##########",
];

/** The market's fixed layout. In landscape it lies on its side. */
export class Street {
  readonly cols: number;
  readonly rows: number;
  /** Where the player starts, where treats appear, and where the first cat starts (and the rest come out). */
  readonly start: Tile;
  readonly treat: Tile;
  readonly gate: Tile;
  readonly boxes: Tile[];
  /** One per cat: the corner it prowls. */
  readonly corners: Tile[];
  private readonly cells: string[];

  constructor(orientation: "portrait" | "landscape") {
    const upright = HALF.map((half) => half + [...half.slice(0, -1)].reverse().join(""));
    const turn = orientation === "landscape";
    const at = (x: number, y: number): Tile => (turn ? { x: y, y: x } : { x, y });
    this.cells = turn ? [...upright[0]].map((_, x) => upright.map((row) => row[x]).join("")) : upright;
    this.cols = this.cells[0].length;
    this.rows = this.cells.length;
    this.start = at(9, 17);
    this.treat = at(9, 13);
    this.gate = at(9, 9);
    this.boxes = [at(8, 11), at(9, 11), at(10, 11)];
    this.corners = [at(17, 1), at(1, 1), at(17, 21), at(1, 21)];
  }

  private cell({ x, y }: Tile): string {
    return this.cells[y]?.[x] ?? "#";
  }
  isBox(t: Tile): boolean {
    return "H=".includes(this.cell(t));
  }
  isDoor(t: Tile): boolean {
    return this.cell(t) === "=";
  }
  /** `boxes`: whether the cats' boxes count as open. */
  isOpen(t: Tile, boxes = false): boolean {
    return this.cell(t) !== "#" && (boxes || !this.isBox(t));
  }
  tiles(kind: "." | "o"): Tile[] {
    return this.cells.flatMap((row, y) => [...row].flatMap((c, x) => (c === kind ? [{ x, y }] : [])));
  }

  /** The neighbouring tile, going round the edge. */
  next(t: Tile, d: Direction): Tile {
    const to = moved(t, d);
    return { x: (to.x + this.cols) % this.cols, y: (to.y + this.rows) % this.rows };
  }
  exits(t: Tile, boxes = false): Direction[] {
    return DIRECTIONS.filter((d) => this.isOpen(this.next(t, d), boxes));
  }

  /** Steps from `goal` to every tile (Infinity if there is no way). */
  distancesTo(goal: Tile, boxes = false): (t: Tile) => number {
    const at = (t: Tile) => t.y * this.cols + t.x;
    const steps = Array<number>(this.cols * this.rows).fill(Infinity);
    steps[at(goal)] = 0;
    const queue = [goal];
    for (let i = 0; i < queue.length; i++) {
      for (const d of this.exits(queue[i], boxes)) {
        const next = this.next(queue[i], d);
        if (steps[at(next)] !== Infinity) continue;
        steps[at(next)] = steps[at(queue[i])] + 1;
        queue.push(next);
      }
    }
    return (t) => steps[at(t)];
  }

  /** Straight-line distance between two positions, the short way round. */
  gap(a: Tile, b: Tile): number {
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    return Math.hypot(Math.min(dx, this.cols - dx), Math.min(dy, this.rows - dy));
  }
}
