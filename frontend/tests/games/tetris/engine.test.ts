import { describe, expect, it, vi } from "vitest";
import { configFor, DEFAULT_CONFIG } from "../../../src/games/tetris/config";
import { TetrisEngine, type TetrisInput } from "../../../src/games/tetris/engine";
import { COLS, ROWS, type Piece } from "../../../src/games/tetris/rules/board";
import { shapeOf, type PieceId } from "../../../src/games/tetris/rules/pieces";

const IDLE: TetrisInput = { axis: 0, softDrop: false };
const run = (e: TetrisEngine, seconds: number, input = IDLE) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) e.advance(1 / 60, input);
};
const started = () => {
  const e = new TetrisEngine();
  e.newGame();
  return e;
};
/** Replace the falling piece to set up a position. */
const give = (e: TetrisEngine, id: PieceId, extra: Partial<Piece> = {}) => {
  const internals = e as unknown as { active: Piece; deepestY: number };
  internals.active = { id, rotation: 0, x: 3, y: 0, ...extra };
  internals.deepestY = internals.active.y;
};
const fillRow = (e: TetrisEngine, y: number, gap = -1) => {
  for (let x = 0; x < COLS; x++) if (x !== gap) e.board.set(x, y, "J");
};
/** Clear `count` rows at once with a vertical I in the leftmost column. */
const clearRows = (e: TetrisEngine, count: number) => {
  e.board.reset();
  for (let i = 1; i <= count; i++) fillRow(e, ROWS - i, 0);
  give(e, "I", { rotation: 1, x: -2, y: ROWS - 4 });
  e.hardDrop();
  run(e, DEFAULT_CONFIG.lineClearSeconds + 0.05);
};

describe("lifecycle", () => {
  it("waits idle, then goes through ready (which clears the last result) straight to playing", () => {
    const e = new TetrisEngine();
    run(e, 3);
    expect(e.state).toBe("idle");
    expect(e.piece).toBeNull();
    const states: string[] = [];
    e.events.on("stateChanged", ({ to }) => states.push(to));
    e.newGame();
    expect(states).toEqual(["ready", "playing"]);
    expect(e.piece).not.toBeNull();
    expect(e.getSnapshot()).toEqual({ state: "playing", score: 0, lives: null, level: 1 });
  });

  it("freezes and ignores input while paused", () => {
    const e = started();
    e.pause();
    const before = { ...e.piece! };
    run(e, 3);
    e.shift(1);
    e.rotate(1);
    e.hold();
    e.hardDrop();
    expect(e.piece).toEqual(before);
    expect(e.getStats()).toMatchObject({ pieces: 0, timeSeconds: 0 });
    e.resume();
    run(e, 1.1);
    expect(e.piece!.y).toBe(before.y + 1);
  });

  it("ends once, and a new game starts clean", () => {
    const e = started();
    const ended = vi.fn();
    e.events.on("gameEnded", ended);
    clearRows(e, 4);
    e.hold();
    e.end();
    e.end();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(ended.mock.calls[0][0]).toMatchObject({ outcome: "gameOver", stats: { lines: 4, tetrises: 1, pieces: 1, level: 1 } });
    e.newGame();
    expect(e.getScore()).toBe(0);
    expect(e.getStats()).toEqual({ level: 1, lines: 0, tetrises: 0, pieces: 0, timeSeconds: 0 });
    expect(e.held).toBeNull();
    expect(e.board.at(0, ROWS - 1)).toBeNull();
  });
});

describe("movement", () => {
  it("shifts one cell and stops at the walls", () => {
    const e = started();
    give(e, "T");
    for (let i = 0; i < 20; i++) e.shift(-1);
    expect(e.piece!.x).toBe(0);
    for (let i = 0; i < 20; i++) e.shift(1);
    expect(e.piece!.x).toBe(COLS - 3);
  });

  it("repeats while a direction is held, but only after a delay", () => {
    const e = started();
    give(e, "T", { x: 0 });
    run(e, 0.1, { axis: 1, softDrop: false });
    expect(e.piece!.x).toBe(0);
    run(e, 0.5, { axis: 1, softDrop: false });
    expect(e.piece!.x).toBe(COLS - 3);
  });

  it("kicks a piece off the wall when it turns", () => {
    const e = started();
    give(e, "I", { rotation: 1, x: -2, y: 5 });
    expect(e.rotate(1)).toBe(true);
    const xs = shapeOf("I", e.piece!.rotation).map(([x]) => e.piece!.x + x);
    expect(Math.min(...xs)).toBe(0);
  });

  it("refuses a turn that fits nowhere", () => {
    const e = started();
    for (let y = 0; y < ROWS; y++) fillRow(e, y, 4);
    give(e, "I", { rotation: 1, x: 2, y: 10 });
    expect(e.rotate(1)).toBe(false);
    expect(e.piece!.rotation).toBe(1);
  });
});

describe("falling and locking", () => {
  it("falls one row per second at level 1, faster with soft drop, whatever the frame rate", () => {
    for (const fps of [30, 60, 144]) {
      const e = started();
      give(e, "T");
      for (let i = 0; i < fps * 2.5; i++) e.advance(1 / fps, IDLE);
      expect(e.piece!.y).toBe(2);
    }
    const e = started();
    give(e, "T");
    run(e, 0.52, { axis: 0, softDrop: true });
    expect(e.piece!.y).toBe(10);
    expect(e.getScore()).toBe(10);
  });

  it("locks a landed piece after the delay, which moving restarts", () => {
    const e = started();
    give(e, "O", { y: ROWS - 2 });
    run(e, 0.4);
    e.shift(1);
    run(e, 0.4);
    expect(e.getStats().pieces).toBe(0);
    run(e, 0.15);
    expect(e.getStats().pieces).toBe(1);
  });

  it("can't be stalled forever by moving or turning", () => {
    for (const act of [(e: TetrisEngine, i: number) => e.shift(i % 2 ? 1 : -1), (e: TetrisEngine) => e.rotate(1)]) {
      const e = started();
      give(e, "T", { y: ROWS - 2 });
      for (let i = 0; i < 200 && e.getStats().pieces === 0; i++) {
        act(e, i);
        run(e, 0.1);
      }
      expect(e.getStats().pieces).toBe(1);
    }
  });

  it("hard drop lands on the ghost, locks at once and scores 2 per row", () => {
    const e = started();
    give(e, "O", { x: 0 });
    expect(e.ghostY).toBe(ROWS - 2);
    e.hardDrop();
    expect(e.board.at(0, ROWS - 1)).toBe("O");
    expect(e.getScore()).toBe((ROWS - 2) * 2);
    expect(e.getStats().pieces).toBe(1);
  });

  it("doesn't pay twice for rows a kick lifted the piece back over", () => {
    const e = started();
    give(e, "T", { y: 10 });
    for (let i = 0; i < 5; i++) e.softDropRow();
    (e as unknown as { active: Piece }).active.y -= 2;
    e.softDropRow();
    e.softDropRow();
    expect(e.getScore()).toBe(5);
    e.softDropRow();
    expect(e.getScore()).toBe(6);
  });
});

describe("hold", () => {
  it("stores the piece, swaps it later, and works once per piece", () => {
    const e = started();
    const first = e.piece!.id;
    const second = e.next[0];
    e.hold();
    expect([e.held, e.piece!.id, e.canHold]).toEqual([first, second, false]);
    e.hold();
    expect(e.held).toBe(first);
    e.hardDrop();
    expect(e.canHold).toBe(true);
    const third = e.piece!.id;
    e.hold();
    expect([e.held, e.piece!.id]).toEqual([third, first]);
  });
});

describe("lines, score and levels", () => {
  it.each([[1, 100], [2, 300], [3, 500], [4, 800]])("clearing %i at once scores %i", (rows, points) => {
    const e = started();
    clearRows(e, rows);
    expect(e.getScore()).toBe(points);
    expect(e.getStats()).toMatchObject({ lines: rows, tetrises: rows === 4 ? 1 : 0 });
    expect(e.board.fullRows()).toEqual([]);
  });

  it("levels up every 10 lines; points use the level before the clear", () => {
    const e = started();
    const seen: number[] = [];
    e.events.on("scoreChanged", () => seen.push(e.getSnapshot().level!));
    clearRows(e, 4);
    clearRows(e, 4);
    clearRows(e, 4);
    expect(e.getScore()).toBe(2400);
    expect(e.getSnapshot().level).toBe(2);
    expect(seen.at(-1)).toBe(2); // the HUD reads the level on this event
    expect(e.linesIntoLevel).toBe(2);
    clearRows(e, 1);
    expect(e.getScore()).toBe(2600);
  });

  it("stops at the maximum level and keeps going", () => {
    const e = started();
    for (let i = 0; i < 40; i++) clearRows(e, 4);
    expect(e.getSnapshot()).toMatchObject({ state: "playing", level: DEFAULT_CONFIG.maxLevel });
  });
});

describe("game over", () => {
  it("happens when the stack reaches the top", () => {
    const e = started();
    const ended = vi.fn();
    e.events.on("gameEnded", ended);
    for (let i = 0; i < 60 && e.state === "playing"; i++) e.hardDrop();
    expect(e.state).toBe("gameOver");
    expect(ended).toHaveBeenCalledTimes(1);
  });
});

it("random play never breaks the facts the backend validator relies on", () => {
  let seed = 7;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let game = 0; game < 30; game++) {
    const e = new TetrisEngine(configFor("landscape"), rng);
    e.newGame();
    for (let i = 0; i < 20000 && e.state === "playing"; i++) {
      const r = rng();
      if (r < 0.3) e.shift(rng() < 0.5 ? -1 : 1);
      else if (r < 0.45) e.rotate(rng() < 0.5 ? -1 : 1);
      else if (r < 0.5) e.hardDrop();
      else if (r < 0.52) e.hold();
      e.advance(1 / 60, { axis: 0, softDrop: rng() < 0.5 });
    }
    expect(e.state).toBe("gameOver");
    const { level, lines, pieces, tetrises } = e.getStats();
    expect(level).toBe(Math.min(15, Math.floor(lines / 10) + 1));
    expect(pieces * 4 - lines * 10).toBeGreaterThanOrEqual(0);
    expect(pieces * 4 - lines * 10).toBeLessThanOrEqual(240);
    expect(tetrises * 4).toBeLessThanOrEqual(lines);
    expect(e.getScore()).toBeGreaterThanOrEqual(lines * 100);
    expect(e.getScore()).toBeLessThanOrEqual(lines * 200 * level + (pieces + 1) * 40);
  }
});
