import { expect, it } from "vitest";
import { configFor } from "../../../src/games/xolo/config";
import { XoloEngine } from "../../../src/games/xolo/engine";
import type { Tile } from "../../../src/games/xolo/rules/street";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Goes for the nearest food, staying `care` tiles away from cats, and goes after scared ones nearby. */
function think(e: XoloEngine, care: number) {
  const { street, player } = e;
  const here = player.nearest;
  const fromHere = street.distancesTo(here);
  const threats = e.cats.filter((c) => c.mode !== "fleeing" && !c.scared && !street.isBox(c.walker.nearest)).map((c) => street.distancesTo(c.walker.nearest));
  const prey = e.heat > 1.5 ? e.cats.filter((c) => c.scared && c.mode === "out" && fromHere(c.walker.nearest) < 7).map((c) => c.walker.nearest) : [];
  const targets: Tile[] = prey.length ? prey : e.food;
  if (!targets.length) return;
  const target = targets.reduce((a, b) => (fromHere(a) <= fromHere(b) ? a : b));
  const toTarget = street.distancesTo(target);
  const danger = (t: Tile) => threats.reduce((sum, d) => sum + Math.max(0, care - d(t)) * 8, 0);
  const cost = (t: Tile) => toTarget(t) + danger(t);
  const ways = street.exits(here);
  e.turn(ways.reduce((a, b) => (cost(street.next(here, a)) <= cost(street.next(here, b)) ? a : b)));
}

function play(orientation: "portrait" | "landscape", seed: number, reaction: number) {
  const e = new XoloEngine(configFor(orientation), seeded(seed));
  e.newGame();
  for (let i = 0; i < 60 * 480 && e.state !== "gameOver"; i++) {
    if (i % reaction === 0 && e.state === "playing") think(e, 5);
    e.advance(1 / 60);
  }
  while (e.state === "levelComplete") e.advance(0.1);
  e.end();
  return e;
}

it.each(["portrait", "landscape"] as const)("a decent player gets through levels, and results fit the backend's rules (%s)", (orientation) => {
  const levels: number[] = [];
  for (const reaction of [6, 14]) {
    for (let seed = 1; seed <= 7; seed++) {
      const e = play(orientation, seed, reaction);
      const s = e.getStats();
      const food = s.crumbs * 10 + s.chiles * 50;
      const evenly = [200, 400, 800, 1600].reduce((sum, p, i) => sum + Math.min(Math.max(s.catsCaught - i * s.chiles, 0), s.chiles) * p, 0);
      const chained = Math.floor(s.catsCaught / 4) * 3000 + [0, 200, 600, 1400][s.catsCaught % 4];
      expect(s.level).toBe(s.levelsCompleted + 1);
      expect(s.crumbs).toBeGreaterThanOrEqual(201 * s.levelsCompleted);
      expect(s.crumbs).toBeLessThanOrEqual(201 * s.level);
      expect(s.chiles).toBeGreaterThanOrEqual(4 * s.levelsCompleted);
      expect(s.chiles).toBeLessThanOrEqual(4 * s.level);
      expect(s.treats).toBeLessThanOrEqual(2 * s.level);
      expect(s.crumbs + s.chiles).toBeLessThanOrEqual(s.timeSeconds * 6.9);
      expect(e.getScore()).toBeGreaterThanOrEqual(food + evenly + s.treats * 100);
      expect(e.getScore()).toBeLessThanOrEqual(food + chained + s.treats * 1000);
      if (reaction === 6) levels.push(s.level);
      if (process.env.BOT_LOG) console.log(`${orientation} reaction ${reaction}: level ${s.level} score ${e.getScore()} cats ${s.catsCaught} fruit ${s.treats} lives ${e.getSnapshot().lives}, ${s.timeSeconds}s`);
    }
  }
  levels.sort((a, b) => a - b);
  expect(levels[1]).toBeGreaterThanOrEqual(2); // this bot never plans an escape, so people get further
}, 30000);
