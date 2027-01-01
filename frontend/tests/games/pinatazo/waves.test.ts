import { expect, it } from "vitest";
import { configFor } from "../../../src/games/pinatazo/config";
import { PinatazoEngine } from "../../../src/games/pinatazo/engine";
import { pinataPosition } from "../../../src/games/pinatazo/rules/pinatas";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Dodges firecrackers, catches candy when nothing is low, and otherwise shoots at the lowest piñata, leading it a little. */
function bot(e: PinatazoEngine, error: number) {
  const { roofY } = e.config;
  const danger = e.firecrackers.find((f) => f.y > roofY - 170 && Math.abs(f.x - e.playerX) < 34);
  if (danger) return { axis: danger.x >= e.playerX ? (e.playerX > 60 ? -1 : 1) : e.playerX < e.config.width - 60 ? 1 : -1, targetX: null, fire: true };
  const at = e.pinatas.map((p) => {
    const now = pinataPosition(p, e.config);
    const flight = Math.max(0, (roofY - 48 - now.y) / e.config.shot.speed);
    return { y: now.y, x: pinataPosition({ ...p, phase: p.phase + e.config.pinata.swingRate * flight }, e.config).x };
  });
  const lowest = at.sort((a, b) => b.y - a.y)[0];
  const candy = [...e.candies].sort((a, b) => b.y - a.y)[0];
  const target = candy && (!lowest || lowest.y < roofY * 0.6) ? candy.x : (lowest?.x ?? e.config.width / 2) + error;
  return { axis: 0, targetX: target, fire: true };
}

function play(orientation: "portrait" | "landscape", seed: number, maxError: number) {
  const rng = seeded(seed);
  const e = new PinatazoEngine(configFor(orientation), rng);
  e.newGame();
  let input = { axis: 0, targetX: null as number | null, fire: false };
  for (let i = 0; i < 60 * 420 && e.state !== "gameOver"; i++) {
    if (i % 12 === 0) input = bot(e, (rng() * 2 - 1) * maxError); // reacts five times a second
    e.advance(1 / 60, input);
  }
  while (e.state === "levelComplete") e.advance(0.1, input);
  e.end();
  return e;
}

it.each(["portrait", "landscape"] as const)("a decent player gets through several waves, and results fit the backend's rules (%s)", (orientation) => {
  const levels: number[] = [];
  for (const error of [15, 45]) {
    for (let seed = 1; seed <= 6; seed++) {
      const e = play(orientation, seed, error);
      const s = e.getStats();
      const waves = (n: number) => Array.from({ length: n }, (_, i) => Math.min(20, 6 + 2 * i)).reduce((a, b) => a + b, 0);
      const bonus = (200 * s.levelsCompleted * (s.levelsCompleted + 1)) / 2;
      expect(s.level).toBe(s.levelsCompleted + 1);
      expect(s.broken).toBeGreaterThanOrEqual(waves(s.levelsCompleted) - 3);
      expect(s.broken).toBeLessThanOrEqual(waves(s.level));
      expect(s.candies).toBeLessThanOrEqual(s.broken * 4);
      expect(s.bestStreak).toBeLessThanOrEqual(s.candies);
      expect(s.broken).toBeLessThanOrEqual(s.timeSeconds * 4);
      expect(e.getScore()).toBeGreaterThanOrEqual(s.broken * 20 + s.candies * 10 + bonus);
      expect(e.getScore()).toBeLessThanOrEqual(s.broken * 60 + s.candies * 50 + bonus);
      if (error === 15) levels.push(s.level);
      if (process.env.BOT_LOG) console.log(`${orientation} error ${error}: level ${s.level} score ${e.getScore()} streak ${s.bestStreak} candy ${s.candies} of ${s.broken} piñatas, ${s.timeSeconds}s`);
    }
  }
  levels.sort((a, b) => a - b);
  expect(levels[2]).toBeGreaterThanOrEqual(3);
});

it("doing nothing ends the game", () => {
  const e = new PinatazoEngine(configFor("portrait"), seeded(3));
  e.newGame();
  for (let i = 0; i < 60 * 120; i++) e.advance(1 / 60, { axis: 0, targetX: null, fire: false });
  expect(e.state).toBe("gameOver");
});
