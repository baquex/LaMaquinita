import { describe, expect, it } from "vitest";
import { configFor } from "../../../src/games/ajolote/config";
import { AjoloteEngine, type Direction } from "../../../src/games/ajolote/engine";
import { isHit, LAYOUTS } from "../../../src/games/ajolote/rules/lanes";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A cautious player: looks half a second ahead, moves towards its goal when it's clear, and dodges otherwise. */
function botStep(e: AjoloteEngine) {
  const { cols, rows } = e.config;
  const { x, row } = e.position;
  const f = e.speedFactor;
  const clear = (px: number, r: number, seconds: number) => {
    const lane = e.laneAt(r);
    for (let t = 0; t <= seconds; t += 0.04) {
      if (isHit(lane, Math.max(0, Math.min(cols - 1, px + lane.current * f * t)), e.time + t, f)) return false;
    }
    return true;
  };
  const goalRow = e.carrying ? rows - 1 : 0;
  const ahead: Direction = e.carrying ? "down" : "up";
  const flower = e.flowersInLevel.find((w) => w.state === "waiting");
  const options: Array<[Direction, number, number]> = [];
  if (row !== goalRow) options.push([ahead, x, row + (e.carrying ? 1 : -1)]);
  else if (flower && !e.carrying) options.push(flower.x > x ? ["right", x + 1, row] : ["left", x - 1, row]);
  for (const [d, px, r] of options) if (clear(px, r, 0.45)) return e.hop(d);
  if (clear(x, row, 0.3)) return;
  const side: Array<[Direction, number]> = [["left", x - 1], ["right", x + 1]];
  for (const [d, px] of side) if (px >= 0 && px <= cols - 1 && clear(px, row, 0.3)) return e.hop(d);
  const back = row + (e.carrying ? -1 : 1);
  if (back >= 0 && back < rows && clear(x, back, 0.3)) return e.hop(ahead === "up" ? "down" : "up");
  e.dive();
}

describe.each(["landscape", "portrait"] as const)("every layout can be finished (%s)", (orientation) => {
  it.each(LAYOUTS.map((_, i) => i + 1))("layout %i, at normal and top speed", (layout) => {
    for (const level of [layout, layout + LAYOUTS.length * 2]) {
      let finished = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const e = new AjoloteEngine(configFor(orientation), seeded(seed));
        e.newGame();
        const inner = e as unknown as { level: number; loadLevel(): void };
        inner.level = level;
        inner.loadLevel();
        for (let i = 0; i < 60 * 240 && e.state !== "gameOver" && e.state !== "levelComplete"; i++) {
          if (e.state === "playing" && i % 3 === 0) botStep(e);
          e.advance(1 / 60, null);
        }
        const s = e.getStats();
        expect(s.hops).toBeGreaterThanOrEqual(s.flowers * 22);
        if (e.state === "levelComplete") finished++;
      }
      expect(finished, `level ${level}: runs finished out of 6`).toBeGreaterThanOrEqual(1);
      if (process.env.BOT_LOG) console.log(`${orientation} level ${level}: ${finished}/6`);
    }
  });
});

it("whole games keep the facts the backend validator relies on", () => {
  let delivered = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const e = new AjoloteEngine(configFor("landscape"), seeded(seed));
    e.newGame();
    for (let i = 0; i < 60 * 300 && e.state !== "gameOver"; i++) {
      if (e.state === "playing" && i % 3 === 0) botStep(e);
      e.advance(1 / 60, null);
    }
    while (e.state === "levelComplete") e.advance(0.1, null);
    e.end();
    const s = e.getStats();
    const least = s.flowers * 100 + (250 * s.levelsCompleted * (s.levelsCompleted + 1)) / 2;
    expect(s.levelsCompleted).toBe(Math.floor(s.flowers / 3));
    expect(s.level).toBe(s.levelsCompleted + 1);
    expect(s.hops).toBeGreaterThanOrEqual(s.flowers * 22);
    expect(s.hops * 0.1).toBeLessThanOrEqual(s.timeSeconds + 1);
    expect(e.getScore()).toBeGreaterThanOrEqual(least);
    expect(e.getScore()).toBeLessThanOrEqual(least + s.flowers * 50);
    delivered += s.flowers;
  }
  expect(delivered).toBeGreaterThan(30); // the games above were long enough to mean something
});
