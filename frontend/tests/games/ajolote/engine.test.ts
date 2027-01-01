import { describe, expect, it, vi } from "vitest";
import { configFor, DEFAULT_CONFIG as C } from "../../../src/games/ajolote/config";
import { AjoloteEngine, type Direction } from "../../../src/games/ajolote/engine";
import { isHit, LAYOUTS, LOOP, VEHICLE_LENGTH, vehiclesAt, type Lane } from "../../../src/games/ajolote/rules/lanes";
import { SwipeTracker } from "../../../src/games/core/swipes";

const HOME = C.rows - 1;
const WALK: Lane = { kind: "walk", speed: 0, current: 0, vehicle: null, starts: [] };
const CANAL: Lane = { kind: "canal", speed: 0, current: 1, vehicle: null, starts: [] };
const run = (e: AjoloteEngine, seconds: number, held: Direction | null = null) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) e.advance(1 / 60, held);
};
/** A game with plain pavement everywhere, except the lanes given by row. */
const started = (special: Record<number, Lane> = {}) => {
  const e = new AjoloteEngine(C, () => 0);
  e.newGame();
  Object.assign(e as unknown as { lanes: Lane[] }, { lanes: Array.from({ length: C.rows - 2 }, (_, i) => special[i + 1] ?? WALK) });
  return e;
};
const put = (e: AjoloteEngine, x: number, row: number) => Object.assign(e as unknown as { px: number; py: number }, { px: x, py: row });
/** Fetch and deliver flower number `i`. */
const fetchFlower = (e: AjoloteEngine, i: number) => {
  put(e, e.flowersInLevel[i].x, 1);
  e.hop("up");
  run(e, 0.15);
  put(e, 4, HOME - 1);
  e.hop("down");
};

describe("lanes", () => {
  it("loop traffic in and out of sight on the widest screen", () => {
    const widest = configFor("landscape").cols;
    for (const layout of LAYOUTS) {
      expect(layout).toHaveLength(C.rows - 2);
      for (const lane of layout) {
        if (!lane.vehicle) continue;
        const length = VEHICLE_LENGTH[lane.vehicle];
        for (let t = 0; t < 40; t += 0.37) for (const x of vehiclesAt(lane, t, 1)) expect(x).toBeGreaterThanOrEqual(-5);
        expect(length).toBeLessThanOrEqual(5); // hidden when it appears on the left
        expect(LOOP - 5).toBeGreaterThanOrEqual(widest); // and when it appears on the right
        const sorted = [...lane.starts].sort((a, b) => a - b);
        sorted.forEach((s, i) => expect((sorted[i + 1] ?? sorted[0] + LOOP) - s).toBeGreaterThan(length + 1)); // room to cross
      }
    }
  });

  it("hit only when bodies overlap", () => {
    const lane: Lane = { kind: "street", speed: 1, current: 0, vehicle: "canoe", starts: [10] }; // at x 5..7
    expect(isHit(lane, 5, 0, 1)).toBe(true);
    expect(isHit(lane, 4, 0, 1)).toBe(false);
    expect(isHit(lane, 7, 0, 1)).toBe(false);
    expect(isHit(lane, 7, 1, 1)).toBe(true);
  });
});

describe("hopping", () => {
  it("moves one cell, stays on the board and queues one hop", () => {
    const e = started();
    e.hop("down");
    expect(e.position).toEqual({ x: 4, row: HOME });
    e.hop("up");
    e.hop("left");
    expect(e.position).toEqual({ x: 4, row: HOME - 1 });
    run(e, 0.15);
    expect(e.position).toEqual({ x: 3, row: HOME - 1 });
    expect(e.getStats().hops).toBe(2);
  });

  it("repeats while held", () => {
    const e = started();
    run(e, 0.2, "up");
    expect(e.position.row).toBe(HOME);
    run(e, 0.4, "up");
    expect(e.position.row).toBeLessThanOrEqual(HOME - 2);
  });
});

describe("water", () => {
  it("carries a swimmer, and only to the edge", () => {
    const e = started({ 10: CANAL });
    e.hop("up");
    run(e, 1);
    expect(e.position.x).toBeCloseTo(5, 1);
    run(e, 9);
    expect(e.position.x).toBe(C.cols - 1);
    expect(e.state).toBe("playing");
  });

  it("boats cost a life, unless you are under water", () => {
    const boats: Lane = { kind: "canal", speed: 0, current: 0, vehicle: "barge", starts: [8] }; // over the start column
    const hit = started({ 10: boats });
    hit.hop("up");
    run(hit, 0.05);
    expect(hit.state).toBe("lifeLost");
    const diver = started({ 10: boats, 9: CANAL });
    put(diver, 4, 9);
    diver.dive();
    diver.hop("down");
    run(diver, 0.5);
    expect(diver.state).toBe("playing");
    run(diver, 0.6);
    expect(diver.state).toBe("lifeLost");
  });

  it("diving needs water and a rest in between", () => {
    const e = started({ 10: CANAL });
    e.dive();
    expect(e.diving).toBe(false);
    e.hop("up");
    e.dive();
    run(e, C.diveSeconds + 0.1);
    e.dive();
    expect(e.diving).toBe(false);
    run(e, C.diveCooldown);
    e.dive();
    expect(e.diving).toBe(true);
    expect(e.getStats().dives).toBe(2);
  });

  it("moisture drains on land, refills in canals, and running out costs a life", () => {
    const e = started({ 9: CANAL });
    e.hop("up");
    run(e, C.moisture.landSeconds / 2);
    expect(e.moisture).toBeCloseTo(0.5, 1);
    e.hop("up");
    run(e, C.moisture.refillSeconds);
    expect(e.moisture).toBe(1);
    e.hop("up");
    run(e, C.moisture.landSeconds + 0.1);
    expect(e.state).toBe("lifeLost");
  });
});

describe("flowers, score and lives", () => {
  it("one flower at a time, paid on delivery with a bonus for arriving wet", () => {
    const e = started();
    put(e, 0, 1);
    e.hop("up");
    expect(e.carrying).toBe(true);
    expect(e.getScore()).toBe(0);
    put(e, e.flowersInLevel[1].x - 1, 0);
    run(e, 0.15);
    e.hop("right");
    expect(e.flowersInLevel.filter((f) => f.state === "carried")).toHaveLength(1);
    put(e, 4, HOME - 1);
    Object.assign(e, { wet: 0.5 });
    run(e, 0.15);
    Object.assign(e, { wet: 0.5 });
    e.hop("down");
    expect(e.getScore()).toBe(C.score.flower + C.score.moistureBonus / 2);
    expect(e.carrying).toBe(false);
  });

  it("three flowers finish the level; the next one is faster", () => {
    const e = started();
    for (const i of [0, 1, 2]) {
      fetchFlower(e, i);
      if (i < 2) run(e, 0.15);
    }
    expect(e.state).toBe("levelComplete");
    expect(e.getScore()).toBeGreaterThanOrEqual(300 + 250);
    const before = e.speedFactor;
    run(e, C.transitionSeconds.levelComplete + 0.1);
    expect(e.getSnapshot()).toMatchObject({ state: "playing", level: 2, lives: C.lives });
    expect(e.speedFactor).toBeGreaterThan(before);
    expect(e.flowersInLevel.every((f) => f.state === "waiting")).toBe(true);
  });

  it("losing a life returns the flower and sends you home; the last one ends the game", () => {
    const e = started();
    const ended = vi.fn();
    e.events.on("gameEnded", ended);
    put(e, 0, 1);
    e.hop("up");
    for (let life = 1; life <= C.lives; life++) {
      put(e, 4, 5);
      Object.assign(e, { wet: 0.001 });
      run(e, 0.1);
      expect(e.getSnapshot()).toMatchObject({ state: "lifeLost", lives: C.lives - life });
      expect(e.carrying).toBe(false);
      run(e, C.transitionSeconds.lifeLost + 0.05);
      if (life < C.lives) expect([e.state, e.position.row, e.moisture]).toEqual(["playing", HOME, 1]);
    }
    expect(e.state).toBe("gameOver");
    expect(ended).toHaveBeenCalledTimes(1);
    const states: string[] = [];
    e.events.on("stateChanged", ({ to }) => states.push(to));
    e.newGame();
    expect(states).toEqual(["ready", "playing"]); // "ready" clears the last result on the page
    expect(e.getSnapshot()).toEqual({ state: "playing", score: 0, lives: C.lives, level: 1 });
  });

  it("freezes while paused", () => {
    const e = started({ 10: CANAL });
    e.hop("up");
    e.pause();
    run(e, 2, "up");
    e.hop("up");
    expect(e.position).toEqual({ x: 4, row: HOME - 1 });
    e.resume();
    run(e, 0.5);
    expect(e.position.x).toBeGreaterThan(4);
  });
});

it("swipes hop once per stretch of movement; a still press is a tap", () => {
  const s = new SwipeTracker(35);
  expect(s.move(100, 0)).toBeNull();
  s.down(0, 0);
  expect(s.move(10, -20)).toBeNull();
  expect(s.move(5, -40)).toBe("up");
  expect(s.move(5, -60)).toBeNull();
  expect(s.move(50, -60)).toBe("right");
  expect(s.up()).toBe(false);
  s.down(0, 0);
  s.move(4, 4);
  expect(s.up()).toBe(true);
  expect(s.up()).toBe(false);
});
