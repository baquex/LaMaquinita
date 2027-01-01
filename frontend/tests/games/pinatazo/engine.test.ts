import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG as C, waveFor } from "../../../src/games/pinatazo/config";
import { PinatazoEngine, type PinatazoInput } from "../../../src/games/pinatazo/engine";
import { pickType, pinataPosition, type Pinata } from "../../../src/games/pinatazo/rules/pinatas";

const IDLE: PinatazoInput = { axis: 0, targetX: null, fire: false };
const FIRE = { ...IDLE, fire: true };
const run = (e: PinatazoEngine, seconds: number, input = IDLE) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) e.advance(1 / 60, input);
};
/** A game where nothing arrives by itself. */
const started = () => {
  const e = new PinatazoEngine(C, () => 0.5);
  e.newGame();
  Object.assign(e, { spawnLeft: 1e9 });
  return e;
};
const pinata = (extra: Partial<Pinata> = {}): Pinata => ({ id: "star", anchorX: C.width / 2, rope: 200, phase: 0, hitsLeft: 1, fuse: 99, ...extra });
const candyOver = (e: PinatazoEngine, x = e.playerX) => e.candies.push({ x, y: C.roofY - 60, vx: 0, vy: 100, color: 0 });

describe("rules", () => {
  it("piñatas swing wider as the rope gets longer, and stay on screen", () => {
    const reach = (rope: number) => Math.abs(pinataPosition(pinata({ rope, phase: Math.PI / 2 }), C).x - C.width / 2);
    expect(reach(400)).toBeGreaterThan(reach(100) * 3.9);
    expect(reach(C.roofY) + C.pinata.radius).toBeLessThanOrEqual(C.pinata.margin);
  });

  it("new types appear at their level", () => {
    const seen = (level: number) => new Set(Array.from({ length: 100 }, (_, i) => pickType(C.types, level, i / 100)));
    expect(seen(1)).toEqual(new Set(["star", "donkey"]));
    expect(seen(2).has("devil")).toBe(true);
    expect(seen(3).size).toBe(4);
  });

  it("waves get harder up to a limit", () => {
    expect(waveFor(2).count).toBe(8);
    expect(waveFor(100)).toEqual(waveFor(101));
    expect(waveFor(100).count).toBe(20);
  });
});

describe("player", () => {
  it("moves with keys or towards the pointer, at the same top speed, inside the roof", () => {
    const e = started();
    run(e, 0.1, { ...IDLE, axis: 1 });
    expect(e.playerX).toBeCloseTo(C.width / 2 + C.player.speed * 0.1, 0);
    run(e, 0.1, { ...IDLE, targetX: 0 });
    expect(e.playerX).toBeCloseTo(C.width / 2, 0);
    run(e, 3, { ...IDLE, targetX: -100 });
    expect(e.playerX).toBe(C.player.halfWidth);
  });

  it("holding fire shoots at a steady rate; a quick tap shoots once", () => {
    const e = started();
    const shots = vi.fn();
    e.fx.on("shoot", shots);
    e.advance(1 / 60, FIRE);
    run(e, 0.5);
    expect(shots).toHaveBeenCalledTimes(1);
    run(e, 1, FIRE);
    expect(shots.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(shots.mock.calls.length).toBeLessThanOrEqual(5);
  });
});

describe("piñatas and candy", () => {
  it("take their hits, then break, score and drop candy", () => {
    const e = started();
    e.pinatas.push(pinata({ id: "donkey", hitsLeft: 2, rope: 400 }));
    e.advance(1 / 60, FIRE);
    run(e, 0.3);
    expect(e.pinatas[0].hitsLeft).toBe(1);
    e.pinatas[0].phase = 0; // swinging through the middle again, over the player
    expect(e.getScore()).toBe(0);
    e.advance(1 / 60, FIRE);
    run(e, 0.3);
    expect(e.pinatas).toHaveLength(0);
    expect(e.candies).toHaveLength(C.types.donkey.candies);
    expect(e.getScore()).toBe(C.types.donkey.points);
    expect(e.getStats().broken).toBe(1);
  });

  it("catches in a row raise what candy is worth; dropping one resets it", () => {
    const e = started();
    for (let i = 0; i < 6; i++) {
      candyOver(e);
      run(e, 0.4);
    }
    expect(e.getScore()).toBe(5 * 10 + 20);
    expect(e.multiplier).toBe(2);
    candyOver(e, 30);
    run(e, 0.6);
    expect(e.multiplier).toBe(1);
    expect(e.getStats()).toMatchObject({ candies: 6, bestStreak: 6 });
    for (let i = 0; i < 40; i++) {
      candyOver(e);
      run(e, 0.4);
    }
    expect(e.multiplier).toBe(C.maxMultiplier);
  });
});

describe("danger", () => {
  it("a piñata on the roof costs a life, and the rest are pulled back up", () => {
    const e = started();
    e.pinatas.push(pinata({ rope: C.roofY - C.pinata.radius - 1 }), pinata({ rope: 480, anchorX: 120 }));
    run(e, 0.1);
    expect(e.getSnapshot()).toMatchObject({ state: "lifeLost", lives: 2 });
    run(e, C.transitionSeconds.lifeLost + 0.05);
    expect(e.state).toBe("playing");
    expect(e.pinatas).toHaveLength(1);
    expect(e.pinatas[0].rope).toBeLessThan(260);
  });

  it("devils drop firecrackers, which hurt, can be shot, and are harmless just after losing a life", () => {
    const e = started();
    e.pinatas.push(pinata({ id: "devil", hitsLeft: 99, fuse: 0.05 }));
    run(e, 0.1);
    expect(e.firecrackers).toHaveLength(1);
    run(e, 0.1, FIRE);
    run(e, 0.5);
    expect(e.firecrackers).toHaveLength(0);
    expect(e.state).toBe("playing");
    e.firecrackers.push({ x: e.playerX, y: C.roofY - 45 });
    run(e, 0.1);
    expect(e.state).toBe("lifeLost");
    run(e, C.transitionSeconds.lifeLost + 0.05);
    e.firecrackers.push({ x: e.playerX, y: C.roofY - 45 });
    run(e, 0.3);
    expect(e.state).toBe("playing");
  });
});

describe("lifecycle", () => {
  it("finishing a wave pays a bonus and starts the next", () => {
    const e = started();
    Object.assign(e, { toSpawn: 0 });
    run(e, 0.05);
    expect(e.state).toBe("levelComplete");
    expect(e.getScore()).toBe(C.levelPoints);
    run(e, C.transitionSeconds.levelComplete + 0.05);
    expect(e.getSnapshot()).toMatchObject({ state: "playing", level: 2 });
  });

  it("ends after the last life, and a new game starts clean", () => {
    const e = started();
    const ended = vi.fn();
    e.events.on("gameEnded", ended);
    for (let i = 0; i < C.lives; i++) {
      e.pinatas.push(pinata({ rope: C.roofY }));
      run(e, 1.1);
    }
    expect(e.state).toBe("gameOver");
    expect(ended).toHaveBeenCalledTimes(1);
    const states: string[] = [];
    e.events.on("stateChanged", ({ to }) => states.push(to));
    e.newGame();
    expect(states).toEqual(["ready", "playing"]); // "ready" clears the last result on the page
    expect(e.getSnapshot()).toEqual({ state: "playing", score: 0, lives: C.lives, level: 1 });
    expect(e.pinatas).toHaveLength(0);
  });

  it("freezes while paused", () => {
    const e = started();
    e.pinatas.push(pinata());
    e.pause();
    run(e, 2, { ...FIRE, axis: 1 });
    expect(e.pinatas[0].rope).toBe(200);
    expect(e.playerX).toBe(C.width / 2);
    expect(e.shots).toHaveLength(0);
    e.resume();
    run(e, 0.1);
    expect(e.pinatas[0].rope).toBeGreaterThan(200);
  });
});
