import { describe, expect, it } from "vitest";
import { circleRect, reflect } from "../../../src/games/breakout/rules/geometry";
import { enforceMinVertical, withSpeed } from "../../../src/games/breakout/rules/ballSpeed";
import { paddleBounceVelocity } from "../../../src/games/breakout/rules/paddleBounce";
import { StuckTracker } from "../../../src/games/breakout/rules/stuckTracker";
import { GameStateMachine, TRANSITIONS, type GameEventId } from "../../../src/games/breakout/rules/stateMachine";
import { ballSpeedForLevel, buildBricks, paddleWidthForLevel } from "../../../src/games/breakout/rules/levels";
import { DEFAULT_CONFIG } from "../../../src/games/breakout/config";
import { BRICK_CODES, BRICK_TYPES } from "../../../src/games/breakout/config/bricks";
import { LEVEL_LAYOUTS } from "../../../src/games/breakout/config/levels";
import type { GameStateId } from "../../../src/games/core/types";

describe("geometry", () => {
  const rect = { x: 10, y: 10, w: 40, h: 20 };
  it("detects no collision when apart", () => expect(circleRect(0, 0, 5, rect)).toBeNull());
  it("returns a vertical normal for a top-face hit", () => {
    const c = circleRect(30, 7, 5, rect)!;
    expect(c.nx).toBeCloseTo(0);
    expect(c.ny).toBeCloseTo(-1);
    expect(c.depth).toBeCloseTo(2);
  });
  it("returns a horizontal normal for a side hit", () => {
    const c = circleRect(7, 20, 5, rect)!;
    expect(c.nx).toBeCloseTo(-1);
  });
  it("handles the centre being inside the rect", () => {
    const c = circleRect(30, 12, 5, rect)!;
    expect(c.ny).toBe(-1);
  });
  it("reflects only when moving into the surface", () => {
    expect(reflect(3, 4, 0, -1)).toEqual([3, -4]);
    expect(reflect(3, -4, 0, -1)).toEqual([3, -4]);
  });
});

describe("ball speed rules", () => {
  it("withSpeed keeps direction", () => {
    const [vx, vy] = withSpeed(3, 4, 10);
    expect(vx).toBeCloseTo(6);
    expect(vy).toBeCloseTo(8);
  });
  it("steepens near-horizontal trajectories without changing speed", () => {
    const [vx, vy] = enforceMinVertical(300, -1, 15);
    expect(Math.hypot(vx, vy)).toBeCloseTo(Math.hypot(300, 1), 6);
    expect(Math.abs(Math.atan2(Math.abs(vy), Math.abs(vx))) * (180 / Math.PI)).toBeGreaterThanOrEqual(14.99);
    expect(vx).toBeGreaterThan(0);
    expect(vy).toBeLessThan(0);
  });
  it("handles exactly horizontal motion in both directions", () => {
    expect(enforceMinVertical(-300, 0, 15)[0]).toBeLessThan(0);
    expect(enforceMinVertical(-300, 0, 15)[1]).toBeLessThan(0);
  });
  it("leaves steep trajectories alone", () => expect(enforceMinVertical(10, -300, 15)).toEqual([10, -300]));
});

describe("paddle bounce", () => {
  it("is vertical at the centre", () => {
    const v = paddleBounceVelocity(0, 300, 60);
    expect(v.vx).toBeCloseTo(0);
    expect(v.vy).toBeCloseTo(-300);
  });
  it("is more horizontal near the edges and mirrors left/right", () => {
    const r = paddleBounceVelocity(1, 300, 60);
    const l = paddleBounceVelocity(-1, 300, 60);
    expect(r.vx).toBeCloseTo(-l.vx);
    expect(Math.abs(r.vx)).toBeGreaterThan(Math.abs(paddleBounceVelocity(0.3, 300, 60).vx));
    expect(Math.hypot(r.vx, r.vy)).toBeCloseTo(300);
    expect(r.vy).toBeLessThan(0);
  });
  it("clamps out-of-range offsets", () => {
    expect(paddleBounceVelocity(5, 300, 60).vx).toBeCloseTo(paddleBounceVelocity(1, 300, 60).vx);
  });
});

describe("StuckTracker", () => {
  it("asks for a nudge only after the threshold, then resets", () => {
    const t = new StuckTracker(10);
    t.tick(9.9);
    expect(t.consumeNudge()).toBe(false);
    t.tick(0.2);
    expect(t.consumeNudge()).toBe(true);
    expect(t.consumeNudge()).toBe(false);
  });
  it("brick hits reset progress", () => {
    const t = new StuckTracker(10);
    t.tick(9);
    t.brickHit();
    t.tick(5);
    expect(t.consumeNudge()).toBe(false);
  });
});

describe("state machine", () => {
  const states = Object.keys(TRANSITIONS) as GameStateId[];
  const events: GameEventId[] = [
    "newGame", "launch", "pause", "resume", "ballLost", "retry", "outOfLives", "levelCleared", "nextLevel", "win", "end",
  ];

  it("starts idle and only allows newGame", () => {
    const m = new GameStateMachine();
    expect(m.state).toBe("idle");
    expect(events.filter((e) => m.can(e))).toEqual(["newGame"]);
  });

  it.each(states.flatMap((s) => events.map((e) => [s, e] as const)))("%s + %s follows the table", (s, e) => {
    const m = new GameStateMachine();
    // Reach state `s` via the table's own edges (BFS), then verify.
    const path = findPath(s);
    path.forEach((ev) => m.send(ev));
    expect(m.state).toBe(s);
    const expected = TRANSITIONS[s][e];
    const res = m.send(e);
    if (expected) expect(res).toEqual([s, expected]);
    else {
      expect(res).toBeNull();
      expect(m.state).toBe(s);
    }
  });

  it("can always start a new game, and terminal states offer nothing else", () => {
    for (const s of states.filter((x) => x !== "idle")) expect(TRANSITIONS[s].newGame).toBe("ready");
    expect(Object.keys(TRANSITIONS.gameOver)).toEqual(["newGame"]);
    expect(Object.keys(TRANSITIONS.victory)).toEqual(["newGame"]);
  });

  function findPath(target: GameStateId): GameEventId[] {
    const queue: [GameStateId, GameEventId[]][] = [["idle", []]];
    const seen = new Set<GameStateId>(["idle"]);
    while (queue.length) {
      const [s, p] = queue.shift()!;
      if (s === target) return p;
      for (const [ev, next] of Object.entries(TRANSITIONS[s]) as [GameEventId, GameStateId][]) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push([next, [...p, ev]]);
        }
      }
    }
    throw new Error(`unreachable ${target}`);
  }
});

describe("levels and config", () => {
  it("every layout row has the configured column count and valid codes", () => {
    for (const layout of LEVEL_LAYOUTS) {
      for (const row of layout) {
        expect(row).toHaveLength(DEFAULT_CONFIG.bricks.cols);
        for (const ch of row) expect(ch === "." || BRICK_CODES[ch]).toBeTruthy();
      }
    }
  });
  it("bricks fit inside the playfield", () => {
    for (let level = 1; level <= LEVEL_LAYOUTS.length; level++) {
      for (const b of buildBricks(level, DEFAULT_CONFIG)) {
        expect(b.rect.x).toBeGreaterThanOrEqual(0);
        expect(b.rect.x + b.rect.w).toBeLessThanOrEqual(DEFAULT_CONFIG.width);
        expect(b.rect.y + b.rect.h).toBeLessThan(DEFAULT_CONFIG.paddle.y - 150);
      }
    }
  });
  it("uses the configured points", () => {
    expect(Object.values(BRICK_TYPES).map((t) => t.points)).toEqual([1, 2, 3, 4, 7, 5, 3]);
    // The server validator assumes no brick is worth more than 7 points.
    expect(Math.max(...Object.values(BRICK_TYPES).map((t) => t.points))).toBe(7);
    const l1 = buildBricks(1, DEFAULT_CONFIG);
    expect(l1).toHaveLength(50);
    expect(l1.filter((b) => b.type.id === "gold").every((b) => b.hp === 2)).toBe(true);
  });
  it("brick counts per level match the server validator defaults (backend Breakout::GAME_DEFAULTS)", () => {
    const counts = LEVEL_LAYOUTS.map((_, i) => buildBricks(i + 1, DEFAULT_CONFIG).length);
    expect(counts).toEqual([50, 48, 25, 30, 30, 50, 50, 30, 25, 50]);
    expect(DEFAULT_CONFIG.levelsToWin).toBe(10);
  });
  it("cycles layouts and rises in difficulty within bounds", () => {
    expect(buildBricks(LEVEL_LAYOUTS.length + 1, DEFAULT_CONFIG).map((b) => b.rect.y)).toEqual(buildBricks(1, DEFAULT_CONFIG).map((b) => b.rect.y));
    expect(ballSpeedForLevel(2, DEFAULT_CONFIG)).toBeGreaterThan(ballSpeedForLevel(1, DEFAULT_CONFIG));
    expect(ballSpeedForLevel(999, DEFAULT_CONFIG)).toBe(DEFAULT_CONFIG.ball.maxSpeed);
    expect(paddleWidthForLevel(999, DEFAULT_CONFIG)).toBe(DEFAULT_CONFIG.paddle.minWidth);
  });
});
