import { describe, expect, it } from "vitest";
import { ASPECT, DEFAULT_CONFIG, configFor } from "../../../src/games/breakout/config";
import { BreakoutEngine, FIXED_STEP } from "../../../src/games/breakout/engine";
import { LEVEL_LAYOUTS } from "../../../src/games/breakout/config/levels";
import { buildBricks } from "../../../src/games/breakout/rules/levels";

describe("landscape playfield", () => {
  const cfg = configFor("landscape");

  it("portrait is the default config; aspects match the dimensions", () => {
    expect(configFor("portrait")).toBe(DEFAULT_CONFIG);
    expect(ASPECT.portrait).toBeCloseTo(480 / 640);
    expect(ASPECT.landscape).toBeCloseTo(cfg.width / cfg.height);
  });

  it("every level fits the field with room above the paddle", () => {
    for (let level = 1; level <= LEVEL_LAYOUTS.length; level++) {
      const bricks = buildBricks(level, cfg);
      expect(bricks.length).toBe(buildBricks(level, DEFAULT_CONFIG).length); // same bricks => same server validation
      for (const b of bricks) {
        expect(b.rect.x).toBeGreaterThanOrEqual(0);
        expect(b.rect.x + b.rect.w).toBeLessThanOrEqual(cfg.width);
        expect(b.rect.y + b.rect.h).toBeLessThan(cfg.paddle.y - 150);
      }
    }
  });

  it("the ball cannot tunnel: max step distance is below a brick's height and the ball radius", () => {
    expect(cfg.ball.maxSpeed * FIXED_STEP).toBeLessThan(cfg.bricks.height);
    expect(cfg.ball.maxSpeed * FIXED_STEP).toBeLessThan(cfg.ball.radius * 2);
  });

  it("plays: launches, bounces inside the field and loses a life when missed", () => {
    const e = new BreakoutEngine(cfg, () => 0.5);
    e.newGame();
    e.launch();
    let minX = Infinity, maxX = -Infinity;
    e.world.paddle.x = 60;
    for (let i = 0; i < 60 * 6; i++) {
      e.advance(1 / 60, { axis: 0, pointerX: null });
      for (const b of e.world.balls) {
        minX = Math.min(minX, b.x);
        maxX = Math.max(maxX, b.x);
      }
    }
    expect(minX).toBeGreaterThanOrEqual(0);
    expect(maxX).toBeLessThanOrEqual(cfg.width);
    expect(e.getSnapshot().lives).toBeLessThan(3);
  });
});
