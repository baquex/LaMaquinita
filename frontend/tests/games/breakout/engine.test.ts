import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG } from "../../../src/games/breakout/config";
import { BreakoutEngine } from "../../../src/games/breakout/engine";
import type { GameEvents } from "../../../src/games/core/types";

const idle = { axis: 0, pointerX: null };
const mid = () => 0.5;

function engine(over: Partial<typeof DEFAULT_CONFIG> = {}) {
  const e = new BreakoutEngine({ ...DEFAULT_CONFIG, ...over }, mid);
  const ended = vi.fn<(p: GameEvents["gameEnded"]) => void>();
  const states: string[] = [];
  e.events.on("gameEnded", ended);
  e.events.on("stateChanged", (s) => states.push(s.to));
  return { e, ended, states };
}
const tick = (e: BreakoutEngine, seconds: number, fps = 60) => {
  for (let i = 0; i < seconds * fps; i++) e.advance(1 / fps, idle);
};
/** Send the ball straight down past the paddle. */
function loseBall(e: BreakoutEngine) {
  e.world.paddle.x = 40; // away from the ball
  Object.assign(e.world.ball, { x: 440, y: 560, vx: 0, vy: 300 });
  tick(e, 1.5);
}
function clearBoard(e: BreakoutEngine) {
  e.world.bricks.forEach((b, i) => (b.hp = i === 0 ? 1 : 0));
  (e.world as unknown as { alive: number }).alive = 1;
  const b = e.world.bricks[0];
  Object.assign(e.world.ball, { x: b.rect.x + 20, y: b.rect.y + b.rect.h + 12, vx: 0, vy: -300 });
}

describe("BreakoutEngine", () => {
  it("does not run until a new game is started, and starts in idle", () => {
    const { e } = engine();
    expect(e.state).toBe("idle");
    e.launch();
    e.pause();
    expect(e.state).toBe("idle");
    tick(e, 1);
    expect(e.getStats().timeSeconds).toBe(0);
  });

  it("newGame → ready (ball waits), launch → playing", () => {
    const { e, states } = engine();
    e.newGame();
    expect(e.state).toBe("ready");
    expect(e.getSnapshot()).toMatchObject({ score: 0, lives: 3, level: 1 });
    tick(e, 1);
    expect(e.world.ball.attached).toBe(true);
    e.launch();
    expect(e.state).toBe("playing");
    expect(states).toEqual(["ready", "playing"]);
  });

  it("pause freezes the simulation; resume continues", () => {
    const { e } = engine();
    e.newGame();
    e.launch();
    tick(e, 0.2);
    e.pause();
    const y = e.world.ball.y;
    tick(e, 1);
    expect(e.world.ball.y).toBe(y);
    expect(e.state).toBe("paused");
    e.resume();
    tick(e, 0.1);
    expect(e.world.ball.y).not.toBe(y);
  });

  it("scores by brick type and counts destroyed bricks", () => {
    const { e } = engine();
    e.newGame();
    e.launch();
    const scores: number[] = [];
    e.events.on("scoreChanged", (s) => scores.push(s.score));
    const blue = e.world.bricks.find((b) => b.type.id === "blue")!;
    Object.assign(e.world.ball, { x: blue.rect.x + 20, y: blue.rect.y + blue.rect.h + 12, vx: 0, vy: -300 });
    tick(e, 0.3);
    expect(e.getScore()).toBe(1);
    expect(e.getStats().bricksDestroyed).toBe(1);
    expect(scores).toEqual([1]);
  });

  it("losing a ball costs a life, then returns to ready", () => {
    const { e, states } = engine();
    e.newGame();
    e.launch();
    loseBall(e);
    expect(e.state).toBe("ready");
    expect(e.getSnapshot().lives).toBe(2);
    expect(e.world.ball.attached).toBe(true);
    expect(states).toEqual(["ready", "playing", "lifeLost", "ready"]);
  });

  it("ends the game when the last life is lost, reporting score and stats once", () => {
    const { e, ended } = engine();
    e.newGame();
    for (let i = 0; i < 3; i++) {
      e.launch();
      loseBall(e);
    }
    expect(e.state).toBe("gameOver");
    expect(ended).toHaveBeenCalledTimes(1);
    expect(ended.mock.calls[0][0]).toMatchObject({ outcome: "gameOver", score: 0 });
    expect(ended.mock.calls[0][0].stats).toHaveProperty("bricksDestroyed");
    tick(e, 5);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("advances to the next level after clearing the bricks", () => {
    const { e } = engine();
    e.newGame();
    e.launch();
    clearBoard(e);
    tick(e, 0.2);
    expect(e.state).toBe("levelComplete");
    tick(e, 2);
    expect(e.state).toBe("ready");
    expect(e.getSnapshot().level).toBe(2);
    expect(e.getStats().levelsCompleted).toBe(1);
    expect(e.world.speed).toBeGreaterThan(DEFAULT_CONFIG.ball.baseSpeed);
    expect(e.world.bricksRemaining).toBeGreaterThan(0);
  });

  it("reaches victory after the final level", () => {
    const { e, ended } = engine({ levelsToWin: 1 });
    e.newGame();
    e.launch();
    clearBoard(e);
    tick(e, 3);
    expect(e.state).toBe("victory");
    expect(ended.mock.calls[0][0].outcome).toBe("victory");
  });

  it("end() forces game over from ready, playing or paused", () => {
    for (const setup of [() => {}, (e: BreakoutEngine) => e.launch(), (e: BreakoutEngine) => (e.launch(), e.pause())]) {
      const { e, ended } = engine();
      e.newGame();
      setup(e);
      e.end();
      expect(e.state).toBe("gameOver");
      expect(ended).toHaveBeenCalledTimes(1);
    }
  });

  it("newGame during or after a run resets everything", () => {
    const { e } = engine();
    e.newGame();
    for (let i = 0; i < 3; i++) (e.launch(), loseBall(e));
    e.newGame();
    expect(e.getSnapshot()).toEqual({ state: "ready", score: 0, lives: 3, level: 1 });
    expect(e.getStats()).toMatchObject({ bricksDestroyed: 0, levelsCompleted: 0 });
  });

  it("behaves the same at 30, 60 and 144 fps", () => {
    const final = [30, 60, 144, 240].map((fps) => {
      const e = new BreakoutEngine(DEFAULT_CONFIG, mid);
      e.newGame();
      e.launch();
      e.world.paddle.x = 240;
      tick(e, 1.5, fps);
      return { x: e.world.ball.x, y: e.world.ball.y, score: e.getScore() };
    });
    for (const f of final) {
      // Differences are bounded by one fixed step of travel (leftover accumulator time), ~2.5px.
      expect(Math.abs(f.x - final[0].x)).toBeLessThan(4);
      expect(Math.abs(f.y - final[0].y)).toBeLessThan(4);
      expect(f.score).toBe(final[0].score);
    }
  });

  it("caps huge frame gaps (tab was hidden)", () => {
    const { e } = engine();
    e.newGame();
    e.launch();
    e.advance(30, idle);
    expect(e.getStats().timeSeconds).toBeLessThanOrEqual(1);
  });

  it("tracks power-up and combo stats and publishes notices for the UI", () => {
    const { e } = engine();
    e.newGame();
    e.launch();
    const notices: unknown[] = [];
    e.events.on("notice", (n) => notices.push(n));
    e.world.drops.push({ id: 1, type: "laser", kind: "good", x: e.world.paddle.x, y: e.world.paddle.y - 20 });
    Object.assign(e.world.ball, { x: 20, y: 300, vx: 0, vy: -1 });
    tick(e, 0.5);
    expect(e.getStats().powerUpsCollected).toBe(1);
    expect(notices).toContainEqual({ code: "powerUpStarted", params: { id: "laser", kind: "good", seconds: 10 } });
    tick(e, 11);
    expect(notices).toContainEqual({ code: "powerUpEnded", params: { id: "laser" } });
  });

  it("counts consecutive bricks between paddle touches as a combo", () => {
    const { e } = engine();
    e.newGame();
    e.launch();
    const [a, b] = e.world.bricks.filter((x) => x.type.id === "blue").slice(0, 2);
    for (const brick of [a, b]) {
      e.world.balls = [{ x: brick.rect.x + 20, y: brick.rect.y + brick.rect.h + 12, vx: 0, vy: -300, attached: false }];
      tick(e, 0.3);
    }
    expect(e.getStats().maxCombo).toBe(2);
  });

  it("emits presentation events separately from platform events", () => {
    const { e } = engine();
    const fx: string[] = [];
    (["launch", "brickHit", "lifeLost", "gameEnded"] as const).forEach((k) => e.fx.on(k, () => fx.push(k)));
    e.newGame();
    e.launch();
    for (let i = 0; i < 3; i++) (i && e.launch(), loseBall(e));
    expect(fx).toContain("launch");
    expect(fx.filter((x) => x === "lifeLost")).toHaveLength(3);
    expect(fx).toContain("gameEnded");
  });

  it("dispose removes listeners", () => {
    const { e, ended } = engine();
    e.dispose();
    e.newGame();
    e.end();
    expect(ended).not.toHaveBeenCalled();
  });
});
