import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG as C } from "../../../src/games/pong/config";
import { PongEngine } from "../../../src/games/pong/engine";
import { bounce, reflect } from "../../../src/games/pong/rules/ball";
import type { BallView } from "../../../src/games/pong/rules/cpu";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const IDLE = { axis: 0, pointer: null };
const run = (e: PongEngine, seconds: number, input = IDLE) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) e.advance(1 / 60, input);
};
const playing = (seed = 1) => {
  const e = new PongEngine(C, seeded(seed));
  e.newGame();
  e.launch();
  return e;
};
/** Put the ball (and optionally the paddles) exactly where a test needs them. */
const place = (e: PongEngine, ball: BallView, paddles: { playerAt?: number; cpuAt?: number } = {}) =>
  Object.assign(e as unknown as Record<string, unknown>, { ballState: ball, ...paddles });
const losePoint = (e: PongEngine) => {
  place(e, { along: 5, across: 300, vAlong: -900, vAcross: 0 });
  run(e, 0.05);
};
const winPoint = (e: PongEngine) => {
  place(e, { along: 795, across: 300, vAlong: 900, vAcross: 0 });
  run(e, 0.05);
};
/** Plays a whole match following the ball with some error, like a person would. */
const match = (seed: number, error: number) => {
  const rng = seeded(seed);
  const e = playing(seed);
  let aim = 0;
  e.fx.on("paddle", ({ by }) => by === "cpu" && (aim = (rng() * 2 - 1) * error));
  for (let i = 0; i < 60 * 1800 && e.state === "playing"; i++) {
    const off = (e.ball?.across ?? C.width / 2) + aim - e.playerPosition;
    e.advance(1 / 60, { axis: Math.abs(off) < 8 ? 0 : Math.sign(off), pointer: null });
  }
  return e;
};

describe("ball", () => {
  it("reflects between the walls, any number of times", () => {
    expect(reflect(50, 0, 100)).toEqual({ value: 50, flipped: false });
    expect(reflect(110, 0, 100)).toEqual({ value: 90, flipped: true });
    expect(reflect(-30, 0, 100)).toEqual({ value: 30, flipped: true });
    expect(reflect(230, 0, 100)).toEqual({ value: 30, flipped: false });
  });

  it("leaves the paddle straight from the centre and steeply from the edge, at the same speed", () => {
    expect(bounce(0, 500, 1, 55)).toEqual({ along: 500, across: 0 });
    const edge = bounce(-1, 500, -1, 55);
    expect(edge.across).toBeLessThan(0);
    expect(edge.along).toBeLessThan(0);
    expect(Math.hypot(edge.along, edge.across)).toBeCloseTo(500);
    expect(bounce(5, 500, 1, 55)).toEqual(bounce(1, 500, 1, 55));
  });
});

describe("match flow", () => {
  it("waits for the first serve, then plays", () => {
    const e = new PongEngine();
    run(e, 1);
    expect(e.state).toBe("idle");
    e.launch();
    expect(e.state).toBe("idle");
    e.newGame();
    run(e, 2);
    expect(e.state).toBe("ready");
    expect(e.ball).toMatchObject({ along: C.length / 2, vAlong: 0 });
    e.launch();
    run(e, 0.1);
    expect(e.state).toBe("playing");
    expect(e.ball!.along).toBeLessThan(C.length / 2);
  });

  it("serves by itself after a point, towards whoever lost it", () => {
    const e = playing();
    winPoint(e);
    expect(e.points).toEqual({ player: 1, cpu: 0 });
    expect(e.ball).toBeNull();
    run(e, C.serveDelay + 0.1);
    expect(e.ball!.vAlong).toBeGreaterThan(0);
    losePoint(e);
    expect(e.points).toEqual({ player: 1, cpu: 1 });
    run(e, C.serveDelay + 0.1);
    expect(e.ball!.vAlong).toBeLessThan(0);
    expect(e.getScore()).toBe(C.score.perPoint);
  });

  it("ends at 11: a win pays for the margin", () => {
    const e = playing();
    const ended = vi.fn();
    e.events.on("gameEnded", ended);
    for (let i = 0; i < 4; i++) losePoint(e);
    for (let i = 0; i < 11; i++) winPoint(e);
    expect(e.state).toBe("victory");
    expect(ended).toHaveBeenCalledTimes(1);
    expect(ended.mock.calls[0][0]).toMatchObject({ outcome: "victory", score: 1100 + 700, stats: { pointsWon: 11, pointsLost: 4 } });
  });

  it("ends at 11: a loss keeps the points earned, and a new match starts clean", () => {
    const e = playing();
    winPoint(e);
    for (let i = 0; i < 11; i++) losePoint(e);
    expect(e.state).toBe("gameOver");
    expect(e.getScore()).toBe(100);
    e.newGame();
    expect(e.state).toBe("ready");
    expect(e.getScore()).toBe(0);
    expect(e.getStats()).toEqual({ pointsWon: 0, pointsLost: 0, returns: 0, longestRally: 0, timeSeconds: 0 });
  });

  it("freezes while paused", () => {
    const e = playing();
    run(e, 0.2);
    e.pause();
    const before = { ...e.ball! };
    run(e, 2, { axis: 1, pointer: null });
    expect(e.ball).toEqual(before);
    expect(e.playerPosition).toBe(C.width / 2);
    e.resume();
    run(e, 0.1);
    expect(e.ball).not.toEqual(before);
  });
});

describe("paddles", () => {
  it("follow keys and pointer, and stay on the court", () => {
    const e = playing();
    e.advance(0.1, { axis: 1, pointer: null });
    expect(e.playerPosition).toBeCloseTo(C.width / 2 + C.paddle.keyboardSpeed * 0.1, 0);
    e.advance(1 / 60, { axis: 0, pointer: -500 });
    expect(e.playerPosition).toBe(C.paddle.size / 2);
    e.advance(1 / 60, { axis: 0, pointer: 5000 });
    expect(e.playerPosition).toBe(C.width - C.paddle.size / 2);
  });

  it("return the ball faster, at an angle set by where it hit, and score 10", () => {
    for (const [offset, sign] of [[-30, -1], [0, 0], [30, 1]]) {
      const e = playing();
      place(e, { along: 100, across: 300 + offset, vAlong: -C.ball.startSpeed, vAcross: 0 }, { playerAt: 300 });
      run(e, 0.2);
      expect(e.ball!.vAlong).toBeGreaterThan(0);
      expect(Math.sign(e.ball!.vAcross)).toBe(sign);
      expect(Math.hypot(e.ball!.vAlong, e.ball!.vAcross)).toBeCloseTo(C.ball.startSpeed * C.ball.hitSpeedFactor);
      expect(e.getScore()).toBe(C.score.perReturn);
      expect(e.getStats()).toMatchObject({ returns: 1, longestRally: 1 });
    }
  });

  it("never let a ball through, even at a speed that crosses the paddle in one step", () => {
    const e = playing();
    place(e, { along: 400, across: 300, vAlong: -12000, vAcross: 0 }, { playerAt: 300 });
    run(e, 0.05);
    expect(e.getStats()).toMatchObject({ returns: 1, pointsLost: 0 });
  });

  it("miss a ball out of reach", () => {
    const e = playing();
    place(e, { along: 100, across: 100, vAlong: -900, vAcross: 0 }, { playerAt: 400 });
    run(e, 0.3);
    expect(e.points.cpu).toBe(1);
  });
});

describe("whole matches", () => {
  it("are won by a careful player, lost by an idle one, and never get stuck", () => {
    const good = Array.from({ length: 12 }, (_, i) => match(i + 1, 40));
    expect(good.filter((e) => e.state === "victory").length).toBeGreaterThanOrEqual(8);
    const idle = playing(5);
    run(idle, 400);
    expect(idle.state).toBe("gameOver");
  });

  it("keep the facts the backend validator relies on", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const e = match(seed, 30 + seed * 3);
      expect(["victory", "gameOver"]).toContain(e.state);
      const s = e.getStats();
      const margin = s.pointsWon === 11 ? 11 - s.pointsLost : 0;
      expect(e.getScore()).toBe(s.returns * 10 + s.pointsWon * 100 + margin * 100);
      expect(s.longestRally).toBeLessThanOrEqual(s.returns);
      expect(s.returns).toBeLessThanOrEqual(s.longestRally * (s.pointsWon + s.pointsLost + 1));
      expect((s.pointsWon + s.pointsLost) * 0.8 + s.returns * 1.2).toBeLessThanOrEqual(s.timeSeconds + 1);
    }
  });
});
