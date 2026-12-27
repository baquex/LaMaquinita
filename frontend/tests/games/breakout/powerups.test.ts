import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG, type BreakoutConfig } from "../../../src/games/breakout/config";
import { DEFAULT_POWERUP_SETTINGS } from "../../../src/games/breakout/config/powerups";
import { buildPowerUpDefs } from "../../../src/games/breakout/powerups/definitions";
import { PowerUpManager } from "../../../src/games/breakout/powerups/manager";
import type { PowerUpTarget } from "../../../src/games/breakout/powerups/types";
import { BreakoutWorld, type WorldEvent } from "../../../src/games/breakout/rules/world";

const DT = 1 / 120;

function fakeTarget() {
  return {
    setPaddleScale: vi.fn(),
    setSpeedScale: vi.fn(),
    setLaser: vi.fn(),
    spawnExtraBalls: vi.fn(),
  } satisfies PowerUpTarget;
}
const manager = (t = fakeTarget()) => ({ t, m: new PowerUpManager(t, buildPowerUpDefs(DEFAULT_POWERUP_SETTINGS)) });

describe("PowerUpManager", () => {
  it("applies on activation and expires after its duration", () => {
    const { t, m } = manager();
    m.activate("laser");
    expect(t.setLaser).toHaveBeenLastCalledWith(true);
    expect(m.tick(9.9)).toEqual([]);
    expect(m.tick(0.2)).toEqual(["laser"]);
    expect(t.setLaser).toHaveBeenLastCalledWith(false);
    expect(m.isActive("laser")).toBe(false);
  });

  it("refreshes instead of stacking when picked up again", () => {
    const { t, m } = manager();
    m.activate("ballFast");
    m.tick(6);
    m.activate("ballFast");
    expect(t.setSpeedScale).toHaveBeenCalledTimes(1);
    expect(m.tick(6)).toEqual([]); // would have expired without the refresh
    expect(m.tick(3)).toEqual(["ballFast"]);
  });

  it("replaces an effect in the same group (large vs small paddle)", () => {
    const { t, m } = manager();
    m.activate("paddleLarge");
    const act = m.activate("paddleSmall");
    expect(act?.replaced).toEqual(["paddleLarge"]);
    expect(m.isActive("paddleLarge")).toBe(false);
    expect(t.setPaddleScale).toHaveBeenLastCalledWith(DEFAULT_POWERUP_SETTINGS.paddleSmall.scale);
  });

  it("instant power-ups apply once and are not tracked", () => {
    const { t, m } = manager();
    m.activate("multiball");
    expect(t.spawnExtraBalls).toHaveBeenCalledWith(2);
    expect(m.activeList()).toEqual([]);
  });

  it("clear() undoes every active effect", () => {
    const { t, m } = manager();
    m.activate("laser");
    m.activate("ballFast");
    m.clear();
    expect(t.setLaser).toHaveBeenLastCalledWith(false);
    expect(t.setSpeedScale).toHaveBeenLastCalledWith(1);
    expect(m.activeList()).toEqual([]);
  });

  it("drops 45% good and 55% bad power-ups", () => {
    const m = new PowerUpManager(fakeTarget(), buildPowerUpDefs(DEFAULT_POWERUP_SETTINGS));
    const picks = Array.from({ length: 1000 }, (_, i) => m.pick((i + 0.5) / 1000)!);
    expect(picks.filter((d) => d.kind === "good")).toHaveLength(450);
    expect(picks.filter((d) => d.kind === "bad")).toHaveLength(550);
  });

  it("picks by weight and skips zero-weight power-ups", () => {
    const { m } = manager();
    expect(m.pick(0)?.id).toBe("paddleLarge");
    expect(m.pick(0.999)?.id).toBe("ballFast");
    const off = new PowerUpManager(fakeTarget(), buildPowerUpDefs({ ...DEFAULT_POWERUP_SETTINGS, paddleLarge: { ...DEFAULT_POWERUP_SETTINGS.paddleLarge, dropWeight: 0 } }));
    expect(off.pick(0)?.id).not.toBe("paddleLarge");
  });

  it("classifies good (blue) and bad (red) power-ups", () => {
    const { m } = manager();
    expect(["paddleLarge", "laser", "multiball"].every((id) => m.get(id as never)?.kind === "good")).toBe(true);
    expect(["paddleSmall", "ballFast"].every((id) => m.get(id as never)?.kind === "bad")).toBe(true);
  });
});

function world(over: Partial<BreakoutConfig> = {}, rng: () => number = () => 0.5) {
  const w = new BreakoutWorld({ ...DEFAULT_CONFIG, ...over }, rng);
  w.loadLevel(1);
  return w;
}
const run = (w: BreakoutWorld, seconds: number, stop?: (e: WorldEvent) => boolean) => {
  const all: WorldEvent[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    const ev = w.step(DT, 0);
    all.push(...ev);
    if (stop && ev.some(stop)) break;
  }
  return all;
};
const launched = (w: BreakoutWorld) => {
  w.launch();
  return w.ball;
};

describe("power-ups in the world", () => {
  it("drops with the configured probability and never when it is 0", () => {
    const never = world({ powerUps: { ...DEFAULT_CONFIG.powerUps, dropChance: 0 } }, () => 0);
    const brick = never.bricks[0];
    launched(never);
    Object.assign(never.ball, { x: brick.rect.x + 20, y: brick.rect.y + brick.rect.h + 12, vx: 0, vy: -300 });
    run(never, 0.4);
    expect(never.drops).toHaveLength(0);

    const always = world({ powerUps: { ...DEFAULT_CONFIG.powerUps, dropChance: 1 } }, () => 0.1);
    launched(always);
    const b2 = always.bricks.find((b) => b.type.id === "blue")!;
    Object.assign(always.ball, { x: b2.rect.x + 20, y: b2.rect.y + b2.rect.h + 12, vx: 0, vy: -300 });
    const ev = run(always, 0.4, (e) => e.type === "powerUpDropped");
    expect(ev.some((e) => e.type === "powerUpDropped")).toBe(true);
    expect(always.drops).toHaveLength(1);
  });

  it("collecting a capsule activates the effect; missing it removes the capsule", () => {
    const w = world();
    launched(w);
    Object.assign(w.ball, { x: 20, y: 300, vx: 0, vy: -1 }); // keep ball out of the way
    w.drops.push({ id: 1, type: "paddleLarge", kind: "good", x: w.paddle.x, y: w.paddle.y - 30 });
    const base = w.paddle.w;
    const ev = run(w, 0.6, (e) => e.type === "powerUpCollected");
    expect(ev.find((e) => e.type === "powerUpCollected")).toMatchObject({ id: "paddleLarge", kind: "good", durationSeconds: 12 });
    expect(w.paddle.w).toBe(Math.round(base * 1.5));

    w.drops.push({ id: 2, type: "laser", kind: "good", x: 10, y: w.paddle.y - 30 });
    w.setPaddleCenter(400);
    run(w, 1.2);
    expect(w.drops).toHaveLength(0);
    expect(w.powerUps.isActive("laser")).toBe(false);
  });

  it("restores the paddle, speed and laser when effects expire or the life resets", () => {
    const w = world();
    launched(w);
    Object.assign(w.ball, { x: 20, y: 300, vx: 50, vy: -300 });
    const base = w.paddle.w;
    w.powerUps.activate("paddleSmall");
    w.powerUps.activate("laser");
    expect(w.paddle.w).toBeLessThan(base);
    expect(w.laserActive).toBe(true);
    w.resetBall();
    expect(w.paddle.w).toBe(base);
    expect(w.laserActive).toBe(false);
    expect(w.bolts).toHaveLength(0);
  });

  it("keeps the paddle inside the walls when it grows", () => {
    const w = world();
    w.setPaddleCenter(10000);
    w.powerUps.activate("paddleLarge");
    expect(w.paddle.x + w.paddle.w / 2).toBeLessThanOrEqual(DEFAULT_CONFIG.width);
  });

  it("faster ball raises speed within the max and returns to normal on expiry", () => {
    const w = world();
    launched(w);
    Object.assign(w.ball, { x: 240, y: 400, vx: 0, vy: -w.speed });
    const normal = Math.hypot(w.ball.vx, w.ball.vy);
    w.powerUps.activate("ballFast");
    const fast = Math.hypot(w.ball.vx, w.ball.vy);
    expect(fast).toBeGreaterThan(normal);
    expect(fast).toBeLessThanOrEqual(DEFAULT_CONFIG.ball.maxSpeed + 1e-6);
    w.powerUps.clear();
    expect(Math.hypot(w.ball.vx, w.ball.vy)).toBeCloseTo(normal, 3);
  });

  it("multiball adds balls; only losing the last one costs a life", () => {
    const w = world();
    launched(w);
    Object.assign(w.ball, { x: 240, y: 400, vx: 0, vy: -300 });
    w.powerUps.activate("multiball");
    expect(w.balls).toHaveLength(3);
    expect(new Set(w.balls.map((b) => Math.round(b.vx))).size).toBeGreaterThan(1);
    // Drop two of them below the screen.
    w.balls[1].y = DEFAULT_CONFIG.height + 50;
    w.balls[2].y = DEFAULT_CONFIG.height + 50;
    const ev = w.step(DT, 0);
    expect(ev.some((e) => e.type === "ballLost")).toBe(false);
    expect(w.balls).toHaveLength(1);
    w.ball.y = DEFAULT_CONFIG.height + 50;
    expect(w.step(DT, 0).some((e) => e.type === "ballLost")).toBe(true);
  });

  it("caps the number of balls", () => {
    const w = world();
    launched(w);
    for (let i = 0; i < 10; i++) w.powerUps.activate("multiball");
    expect(w.balls.length).toBeLessThanOrEqual(DEFAULT_CONFIG.powerUps.maxBalls);
  });

  it("laser fires bolts that damage bricks (armoured bricks take several)", () => {
    const w = world();
    launched(w);
    Object.assign(w.ball, { x: 20, y: 300, vx: 0, vy: -1 });
    const target = w.bricks.find((b) => b.type.id === "blue" && b.rect.y > 100)!;
    w.setPaddleCenter(target.rect.x + target.rect.w / 2 + w.paddle.w / 2 - 8); // right bolt lines up with the brick
    w.powerUps.activate("laser");
    const ev = run(w, 1.5, (e) => e.type === "brickHit");
    expect(ev.some((e) => e.type === "laser")).toBe(true);
    expect(ev.some((e) => e.type === "brickHit")).toBe(true);
  });
});

describe("special bricks", () => {
  it("silver needs three hits and scores 5 only when destroyed", () => {
    const w = new BreakoutWorld(DEFAULT_CONFIG, () => 0.5);
    w.loadLevel(6);
    const silver = w.bricks.find((b) => b.type.id === "silver")!;
    const hits: Extract<WorldEvent, { type: "brickHit" }>[] = [];
    for (let i = 0; i < 3; i++) {
      w.balls = [{ x: silver.rect.x + 20, y: silver.rect.y - 12, vx: 0, vy: 300, attached: false }];
      const ev = run(w, 0.5, (e) => e.type === "brickHit");
      hits.push(...(ev.filter((e) => e.type === "brickHit") as typeof hits));
    }
    expect(hits.map((h) => [h.destroyed, h.points])).toEqual([[false, 0], [false, 0], [true, 5]]);
  });

  it("explosive bricks damage their neighbours and report an explosion", () => {
    const w = new BreakoutWorld(DEFAULT_CONFIG, () => 0.5);
    w.loadLevel(7);
    const bomb = w.bricks.find((b) => b.type.id === "explosive" && b.rect.y > 80)!;
    const before = w.bricksRemaining;
    w.balls = [{ x: bomb.rect.x + 20, y: bomb.rect.y + bomb.rect.h + 12, vx: 0, vy: -300, attached: false }];
    const ev = run(w, 0.5, (e) => e.type === "explosion");
    expect(ev.some((e) => e.type === "explosion")).toBe(true);
    const destroyed = ev.filter((e) => e.type === "brickHit" && e.destroyed);
    expect(destroyed.length).toBeGreaterThan(2);
    expect(w.bricksRemaining).toBe(before - destroyed.length);
  });
});
