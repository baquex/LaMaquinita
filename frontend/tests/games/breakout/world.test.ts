import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, type BreakoutConfig } from "../../../src/games/breakout/config";
import { BreakoutWorld, type WorldEvent } from "../../../src/games/breakout/rules/world";

const DT = 1 / 120;
const cfg = DEFAULT_CONFIG;
const mid = () => 0.5; // rng → zero launch angle

function world(config: BreakoutConfig = cfg) {
  const w = new BreakoutWorld(config, mid);
  w.loadLevel(1);
  return w;
}
function run(w: BreakoutWorld, seconds: number, stop?: (e: WorldEvent) => boolean) {
  const all: WorldEvent[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    const ev = w.step(DT, 0);
    all.push(...ev);
    if (stop && ev.some(stop)) break;
  }
  return all;
}
const place = (w: BreakoutWorld, x: number, y: number, vx: number, vy: number) => {
  w.ball.attached = false;
  Object.assign(w.ball, { x, y, vx, vy });
};

describe("BreakoutWorld", () => {
  it("rests the ball on the paddle and follows it until launched", () => {
    const w = world();
    expect(w.ball.attached).toBe(true);
    w.setPaddleCenter(100);
    expect(w.ball.x).toBe(100);
    expect(w.ball.y).toBe(w.paddle.y - cfg.ball.radius);
    w.launch();
    expect(w.ball.attached).toBe(false);
    expect(Math.hypot(w.ball.vx, w.ball.vy)).toBeCloseTo(w.speed);
    expect(w.ball.vy).toBeLessThan(0);
  });

  it("keeps the paddle inside the boundaries", () => {
    const w = world();
    w.setPaddleCenter(-500);
    expect(w.paddle.x).toBe(w.paddle.w / 2);
    w.setPaddleCenter(5000);
    expect(w.paddle.x).toBe(cfg.width - w.paddle.w / 2);
    for (let i = 0; i < 600; i++) w.step(DT, -1);
    expect(w.paddle.x).toBe(w.paddle.w / 2);
  });

  it("bounces off the side walls and ceiling", () => {
    const w = world();
    place(w, 8, 400, -300, -100);
    w.step(DT, 0);
    expect(w.ball.vx).toBeGreaterThan(0);
    place(w, 240, 8, 50, -300);
    w.step(DT, 0);
    expect(w.ball.vy).toBeGreaterThan(0);
  });

  it("bounces off the paddle by hit position", () => {
    const w = world();
    const pyTop = w.paddle.y;
    place(w, w.paddle.x, pyTop - 8, 0, 300);
    run(w, 0.1, (e) => e.type === "paddle");
    expect(Math.abs(w.ball.vx)).toBeLessThan(1);
    expect(w.ball.vy).toBeLessThan(0);

    place(w, w.paddle.x + w.paddle.w / 2 - 2, pyTop - 8, 0, 300);
    run(w, 0.1, (e) => e.type === "paddle");
    expect(w.ball.vx).toBeGreaterThan(w.speed * 0.7); // near the edge → mostly horizontal
    expect(w.ball.vy).toBeLessThan(0);
  });

  it("does not bounce a ball that already slipped below the paddle's midline", () => {
    const w = world();
    place(w, w.paddle.x + w.paddle.w / 2 + 3, w.paddle.y + w.paddle.h + 2, 0, 300);
    const ev = run(w, 1, (e) => e.type === "ballLost");
    expect(ev.some((e) => e.type === "ballLost")).toBe(true);
  });

  it("destroys single-hit bricks, awards points, and bounces", () => {
    const w = world();
    const brick = w.bricks.find((b) => b.type.id === "blue")!;
    place(w, brick.rect.x + 20, brick.rect.y + brick.rect.h + 12, 0, -300);
    const ev = run(w, 0.5, (e) => e.type === "brickHit");
    const hit = ev.find((e) => e.type === "brickHit") as Extract<WorldEvent, { type: "brickHit" }>;
    expect(hit).toMatchObject({ brickId: brick.id, destroyed: true, points: 1 });
    expect(w.ball.vy).toBeGreaterThan(0);
    expect(w.bricksRemaining).toBe(49);
  });

  it("needs two hits for gold and awards points only on destruction", () => {
    const w = world();
    const gold = w.bricks.find((b) => b.type.id === "gold")!;
    gold.hp = 2;
    // approach from the top (above the wall) to keep the test about hits, not geometry
    place(w, gold.rect.x + 20, gold.rect.y - 10, 0, 300);
    const first = run(w, 0.5, (e) => e.type === "brickHit")[0] as Extract<WorldEvent, { type: "brickHit" }>;
    expect(first).toMatchObject({ destroyed: false, points: 0 });
    expect(gold.hp).toBe(1);
    place(w, gold.rect.x + 20, gold.rect.y - 10, 0, 300);
    const second = run(w, 0.5, (e) => e.type === "brickHit")[0] as Extract<WorldEvent, { type: "brickHit" }>;
    expect(second).toMatchObject({ destroyed: true, points: 7 });
  });

  it("never tunnels through a brick at max speed", () => {
    const w = world();
    w.speed = cfg.ball.maxSpeed;
    const brick = w.bricks.find((b) => b.type.id === "blue")!;
    place(w, brick.rect.x + 20, brick.rect.y + brick.rect.h + 40, 0, -cfg.ball.maxSpeed);
    const ev = run(w, 0.5, (e) => e.type === "brickHit");
    expect(ev.some((e) => e.type === "brickHit")).toBe(true);
  });

  it("emits levelCleared when the last brick goes", () => {
    const w = world();
    w.bricks.forEach((b, i) => i && (b.hp = 0));
    (w as unknown as { alive: number }).alive = 1;
    const last = w.bricks[0];
    last.hp = 1;
    place(w, last.rect.x + 20, last.rect.y + last.rect.h + 12, 0, -300);
    const ev = run(w, 0.5, (e) => e.type === "levelCleared");
    expect(ev.some((e) => e.type === "levelCleared")).toBe(true);
  });

  it("emits ballLost below the screen", () => {
    const w = world();
    place(w, 20, cfg.height - 5, 0, 300);
    expect(run(w, 1, (e) => e.type === "ballLost").some((e) => e.type === "ballLost")).toBe(true);
  });

  it("can pass through a gap and ricochet behind the wall (level 2 corridor)", () => {
    const w = new BreakoutWorld(cfg, mid);
    w.loadLevel(2);
    const gapX = cfg.bricks.left + 4 * (cfg.bricks.width + cfg.bricks.gapX) + cfg.bricks.width + cfg.bricks.gapX / 2;
    place(w, gapX, 400, 0, -w.speed);
    let minY = Infinity;
    let hits = 0;
    for (let i = 0; i < 1.6 / DT; i++) {
      hits += w.step(DT, 0).filter((e) => e.type === "brickHit").length;
      minY = Math.min(minY, w.ball.y);
    }
    expect(hits).toBe(0);
    expect(minY).toBeLessThan(cfg.bricks.top); // got behind the wall
  });

  it("steepens a flat ball at its first bounce and respects the speed ceiling", () => {
    const w = world();
    place(w, 100, 300, 300, 0);
    run(w, 3, (e) => e.type === "wall");
    const angle = Math.atan2(Math.abs(w.ball.vy), Math.abs(w.ball.vx)) * (180 / Math.PI);
    expect(angle).toBeGreaterThanOrEqual(cfg.ball.minVerticalAngleDeg - 1e-6);
    expect(Math.hypot(w.ball.vx, w.ball.vy)).toBeLessThanOrEqual(cfg.ball.maxSpeed + 1e-6);
  });

  it("perturbs a perfectly vertical rally after the anti-stuck threshold", () => {
    const w = world({ ...cfg, antiStuckSeconds: 1 });
    let nudged = false;
    for (let i = 0; i < 1000 && !nudged; i++) {
      w.setPaddleCenter(240);
      place(w, 240, w.paddle.y - 8, 0, 300);
      w.paddle.x = 240;
      // advance time with no brick hits
      for (let k = 0; k < 130; k++) w.step(DT, 0); // > 1 s without a hit; ball may fly off
      place(w, 240, w.paddle.y - 8, 0, 300);
      w.step(DT, 0);
      if (Math.abs(w.ball.vx) > 5) nudged = true;
    }
    expect(nudged).toBe(true);
  });
});
