import { describe, expect, it } from "vitest";
import { gravityInterval } from "../../../src/games/tetris/config";
import { PieceBag } from "../../../src/games/tetris/rules/bag";
import { Board, COLS, HIDDEN_ROWS, ROWS } from "../../../src/games/tetris/rules/board";
import { kicksFor, PIECE_IDS, shapeOf, spawnPosition, type Rotation } from "../../../src/games/tetris/rules/pieces";

const ROTATIONS: Rotation[] = [0, 1, 2, 3];
const sorted = (cells: readonly (readonly [number, number])[]) => cells.map((c) => c.join(",")).sort();

describe("pieces", () => {
  it("have four different cells in every rotation", () => {
    for (const id of PIECE_IDS) for (const r of ROTATIONS) expect(new Set(sorted(shapeOf(id, r))).size).toBe(4);
  });

  it("turn clockwise", () => {
    expect(sorted(shapeOf("T", 1))).toEqual(sorted([[1, 0], [1, 1], [2, 1], [1, 2]])); // points right
    expect(sorted(shapeOf("I", 1))).toEqual(sorted([[2, 0], [2, 1], [2, 2], [2, 3]]));
    for (const r of ROTATIONS) expect(sorted(shapeOf("O", r))).toEqual(sorted(shapeOf("O", 0)));
  });

  it("spawn fully visible at the top of an empty board", () => {
    for (const id of PIECE_IDS) {
      const piece = { id, rotation: 0 as Rotation, ...spawnPosition(id) };
      expect(new Board().fits(piece)).toBe(true);
      expect(Math.min(...shapeOf(id, 0).map(([, y]) => piece.y + y))).toBe(0);
    }
  });

  it("have wall kicks for every turn, and each kick is undone by the opposite turn", () => {
    for (const id of ["I", "T"] as const) {
      for (const from of ROTATIONS) {
        for (const d of [1, 3]) {
          const to = ((from + d) % 4) as Rotation;
          const there = kicksFor(id, from, to);
          const back = kicksFor(id, to, from);
          expect(there).toHaveLength(5);
          expect(there[0]).toEqual([0, 0]);
          there.forEach(([x, y], i) => expect([x + back[i][0], y + back[i][1]]).toEqual([0, 0]));
        }
      }
    }
  });
});

describe("bag", () => {
  it("deals every piece once per seven", () => {
    const bag = new PieceBag();
    for (let i = 0; i < 20; i++) {
      expect(new Set(Array.from({ length: 7 }, () => bag.next())).size).toBe(7);
    }
  });

  it("peeks at what it will deal", () => {
    const bag = new PieceBag();
    for (let i = 0; i < 10; i++) {
      const next = [...bag.peek(3)];
      expect(bag.next()).toBe(next[0]);
      expect(bag.peek(2)).toEqual(next.slice(1));
    }
  });
});

describe("board", () => {
  it("keeps pieces inside the walls, the floor and the hidden rows", () => {
    const board = new Board();
    expect(board.fits({ id: "O", rotation: 0, x: 0, y: ROWS - 2 })).toBe(true);
    expect(board.fits({ id: "O", rotation: 0, x: 0, y: ROWS - 1 })).toBe(false);
    expect(board.fits({ id: "O", rotation: 0, x: -1, y: 0 })).toBe(false);
    expect(board.fits({ id: "O", rotation: 0, x: COLS - 1, y: 0 })).toBe(false);
    expect(board.fits({ id: "O", rotation: 0, x: 0, y: -HIDDEN_ROWS })).toBe(true);
    expect(board.fits({ id: "O", rotation: 0, x: 0, y: -HIDDEN_ROWS - 1 })).toBe(false);
  });

  it("removes separate full rows and drops what was above each", () => {
    const board = new Board();
    for (const y of [17, 19]) for (let x = 0; x < COLS; x++) board.set(x, y, "I");
    board.set(0, 16, "T");
    board.set(1, 18, "L");
    expect(board.fullRows()).toEqual([17, 19]);
    board.removeRows([17, 19]);
    expect(board.at(0, 18)).toBe("T");
    expect(board.at(1, 19)).toBe("L");
    expect(board.fullRows()).toEqual([]);
  });
});

it("gravity gets faster with every level", () => {
  expect(gravityInterval(1)).toBe(1);
  for (let level = 2; level <= 15; level++) expect(gravityInterval(level)).toBeLessThan(gravityInterval(level - 1));
});
