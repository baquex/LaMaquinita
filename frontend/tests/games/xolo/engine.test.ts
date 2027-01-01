import { describe, expect, it, vi } from "vitest";
import { configFor, DEFAULT_CONFIG as C, paceFor } from "../../../src/games/xolo/config";
import { XoloEngine } from "../../../src/games/xolo/engine";
import { huntTarget } from "../../../src/games/xolo/rules/cats";
import { DIRECTIONS, same, Street, type Tile } from "../../../src/games/xolo/rules/street";
import { Walker } from "../../../src/games/xolo/rules/walker";

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const run = (e: XoloEngine, seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) e.advance(1 / 60);
};
/** A game past the "ready" moment, where the cats stay put. */
const started = () => {
  const e = new XoloEngine(C, seeded(7));
  e.newGame();
  run(e, C.readySeconds);
  for (const cat of e.cats) {
    cat.walker.place(e.street.boxes[1]); // out of reach
    cat.mode = "waiting";
    cat.waitLeft = 1e9;
  }
  return e;
};
const chileAt = (e: XoloEngine) => e.food.find((f) => f.kind === "chile")!;
/** Put the player on a tile and let it eat what is there. */
const visit = (e: XoloEngine, t: Tile) => {
  e.player.place({ x: t.x, y: t.y });
  e.advance(1 / 60);
};
const meet = (e: XoloEngine, i: number) => {
  e.cats[i].walker.place(e.player.tile);
  e.advance(1 / 60);
};

describe("street", () => {
  it.each(["portrait", "landscape"] as const)("connects all the food, has no dead ends, and a way round the edge (%s)", (orientation) => {
    const s = new Street(orientation);
    const distance = s.distancesTo(s.start);
    const food = [...s.tiles("."), ...s.tiles("o")];
    expect(s.tiles(".")).toHaveLength(201); // the backend counts on these
    expect(s.tiles("o")).toHaveLength(4);
    for (const t of food) {
      expect(distance(t)).toBeLessThan(Infinity);
      expect(s.exits(t).length).toBeGreaterThanOrEqual(2);
    }
    for (const t of [s.start, s.treat, s.gate, ...s.corners]) expect(s.isOpen(t)).toBe(true);
    for (const t of s.boxes) expect(s.distancesTo(s.gate, true)(t)).toBeLessThan(Infinity);
    expect(s.exits(s.gate).some((d) => s.isBox(s.next(s.gate, d)))).toBe(false);
    const edge = orientation === "portrait" ? { x: 0, y: 11 } : { x: 11, y: 0 };
    const d = orientation === "portrait" ? "left" : "up";
    expect(s.isOpen(s.next(edge, d))).toBe(true);
    expect(s.gap(edge, s.next(edge, d))).toBe(1);
  });
});

describe("cats' tempers", () => {
  it("one chases, one aims ahead, one cuts off the next corner and one mostly wanders", () => {
    const s = new Street("portrait");
    const player = new Walker(s, { x: 9, y: 21 });
    player.facing = "left";
    expect(huntTarget("chaser", s, player, () => 0)).toEqual({ x: 9, y: 21 });
    expect(huntTarget("ambusher", s, player, () => 0)).toEqual({ x: 5, y: 21 });
    expect(huntTarget("cutter", s, player, () => 0)).toEqual({ x: 7, y: 21 });
    expect(huntTarget("drifter", s, player, () => 0)).toBeNull();
    expect(huntTarget("drifter", s, player, () => 0.9)).toEqual({ x: 9, y: 21 });
  });

  it("come out of the boxes one after another, and never go back in by themselves", () => {
    const e = new XoloEngine(C, seeded(2));
    e.newGame();
    run(e, C.readySeconds + 0.5);
    expect(e.cats.map((c) => c.mode)).toEqual(["out", "waiting", "waiting", "waiting"]);
    Object.assign(e, { meetCats: () => undefined });
    run(e, 18);
    expect(e.cats.every((c) => c.mode === "out")).toBe(true);
    for (let i = 0; i < 60 * 60; i++) {
      e.advance(1 / 60);
      for (const c of e.cats) expect(e.street.isOpen(c.walker.nearest)).toBe(true);
    }
  });
});

describe("eating", () => {
  it("everyone stands still at first; then crumbs give 10 and chiles 50", () => {
    const e = new XoloEngine(C, seeded(1));
    e.newGame();
    e.turn("left");
    run(e, C.readySeconds - 0.1);
    expect(e.player.position).toEqual(e.street.start);
    for (const cat of e.cats) cat.waitLeft = 1e9;
    run(e, 0.25);
    expect(e.getScore()).toBe(C.score.crumb);
    visit(e, chileAt(e));
    expect(e.getScore()).toBe(C.score.crumb + C.score.chile);
    expect(e.getStats()).toMatchObject({ crumbs: 1, chiles: 1 });
  });

  it("fruit appears after part of the food is gone, and doesn't stay", () => {
    const e = started();
    const eatUpTo = (left: number) => {
      while (e.food.length > left) visit(e, e.food.find((f) => f.kind === "crumb")!);
    };
    eatUpTo(205 - Math.round(0.35 * 205) + 1);
    expect(e.treatVisible).toBe(false);
    eatUpTo(205 - Math.round(0.35 * 205));
    expect(e.treatVisible).toBe(true);
    const before = e.getScore();
    visit(e, e.street.treat);
    expect(e.getScore() - before).toBeGreaterThanOrEqual(C.treats[0]);
    expect(e.getStats().treats).toBe(1);
    expect(e.treatVisible).toBe(false);
    eatUpTo(205 - Math.round(0.7 * 205));
    expect(e.treatVisible).toBe(true);
    run(e, C.treatSeconds + 0.1);
    expect(e.treatVisible).toBe(false);
  });

  it("eating everything starts the next level with the food back", () => {
    const e = started();
    while (e.food.length) visit(e, e.food[0]);
    expect(e.state).toBe("levelComplete");
    run(e, C.transitionSeconds.levelComplete + 0.05);
    expect(e.getSnapshot()).toMatchObject({ state: "playing", level: 2 });
    expect(e.food).toHaveLength(205);
    expect(e.getStats()).toMatchObject({ crumbs: 201, chiles: 4, levelsCompleted: 1 });
  });

  it("gives one extra life at 10,000", () => {
    const e = started();
    const extra = vi.fn();
    e.fx.on("extraLife", extra);
    Object.assign(e, { score: C.extraLifeAt - 5 });
    visit(e, e.food[0]);
    visit(e, e.food[0]);
    expect(extra).toHaveBeenCalledTimes(1);
    expect(e.getSnapshot().lives).toBe(C.lives + 1);
  });
});

describe("chiles", () => {
  it("make cats catchable for 200, 400, 800 and 1,600, and each runs home", () => {
    const e = started();
    visit(e, chileAt(e));
    const gains = [0, 1, 2, 3].map((i) => {
      const before = e.getScore();
      meet(e, i);
      return e.getScore() - before;
    });
    expect(gains).toEqual([200, 400, 800, 1600]);
    expect(e.cats.every((c) => c.mode === "fleeing" && !c.scared)).toBe(true);
    expect(e.state).toBe("playing");
    const cat = e.cats[0];
    for (let i = 0; i < 600 && cat.mode === "fleeing"; i++) e.advance(1 / 60);
    expect(cat.mode).toBe("waiting");
    expect(same(cat.walker.tile, e.street.boxes[1])).toBe(true);
  });

  it("wear off, and a cat that came back isn't scared by the old one", () => {
    const e = started();
    visit(e, chileAt(e));
    expect(e.cats.every((c) => c.scared)).toBe(true);
    meet(e, 0);
    expect(e.cats[0].scared).toBe(false);
    run(e, paceFor(1).chileSeconds);
    expect(e.cats.some((c) => c.scared)).toBe(false);
    visit(e, chileAt(e));
    const before = e.getScore();
    meet(e, 1);
    expect(e.getScore() - before).toBe(200); // a new chain
  });

  it("last less at higher levels, while everything speeds up, up to a limit", () => {
    expect(paceFor(5).chileSeconds).toBeLessThan(paceFor(1).chileSeconds);
    expect(paceFor(5).catSpeed).toBeGreaterThan(paceFor(1).catSpeed);
    expect(paceFor(100)).toEqual(paceFor(101));
    expect(paceFor(100).playerSpeed).toBe(6.9); // the backend counts on this
    for (let level = 1; level < 50; level++) expect(paceFor(level).catSpeed).toBeLessThan(paceFor(level).playerSpeed);
  });
});

describe("lives", () => {
  it("a cat costs a life and sends everyone back, but the food stays eaten", () => {
    const e = started();
    visit(e, e.food[0]);
    const left = e.food.length;
    meet(e, 0);
    expect(e.getSnapshot()).toMatchObject({ state: "lifeLost", lives: 2 });
    run(e, C.transitionSeconds.lifeLost + 0.05);
    expect(e.state).toBe("playing");
    expect(e.player.tile).toEqual(e.street.start);
    expect(e.cats.map((c) => c.walker.tile)).toEqual(e.cats.map((c) => c.home));
    expect(e.food).toHaveLength(left);
  });

  it("ends after the last one, and a new game starts clean", () => {
    const e = started();
    const ended = vi.fn();
    e.events.on("gameEnded", ended);
    for (let i = 0; i < C.lives; i++) {
      run(e, C.readySeconds);
      meet(e, 0);
      run(e, C.transitionSeconds.lifeLost + 0.05);
    }
    expect(e.state).toBe("gameOver");
    expect(ended).toHaveBeenCalledTimes(1);
    const states: string[] = [];
    e.events.on("stateChanged", ({ to }) => states.push(to));
    e.newGame();
    expect(states).toEqual(["ready", "playing"]); // "ready" clears the last result on the page
    expect(e.getSnapshot()).toEqual({ state: "playing", score: 0, lives: C.lives, level: 1 });
  });
});

describe("moving", () => {
  it("goes round the edge", () => {
    const e = started();
    e.player.place({ x: 1, y: 11 });
    e.turn("left");
    run(e, 0.5);
    expect(e.player.tile.x).toBeGreaterThan(12);
    expect(e.player.tile.y).toBe(11);
  });

  it("can turn round at any time, waits for openings, and freezes while paused", () => {
    const e = new XoloEngine(configFor("landscape"), seeded(3));
    e.newGame();
    run(e, C.readySeconds);
    for (const cat of e.cats) cat.waitLeft = 1e9;
    const [d] = e.street.exits(e.player.tile);
    e.turn(d);
    run(e, 0.07);
    const back = DIRECTIONS.find((o) => e.street.exits(e.player.tile).includes(o) && o !== d)!;
    e.turn(back);
    expect(e.player.heading).toBe(back);
    e.pause();
    const at = e.player.position;
    run(e, 1);
    expect(e.player.position).toEqual(at);
    e.resume();
    run(e, 0.1);
    expect(e.player.position).not.toEqual(at);
  });
});
