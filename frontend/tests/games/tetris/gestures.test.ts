import { describe, expect, it } from "vitest";
import { GestureTracker } from "../../../src/games/tetris/gestures";

const start = () => {
  const g = new GestureTracker(30);
  g.down(100, 100, 0, 1);
  return g;
};
const right = { type: "shift", direction: 1 };
const left = { type: "shift", direction: -1 };

describe("touch gestures", () => {
  it("a tap reports where it happened, even if the finger wobbles", () => {
    const g = start();
    expect(g.move(105, 96, 1)).toEqual([]);
    expect(g.up(96, 90, 1)).toEqual([{ type: "tap", x: 100, y: 100 }]);
  });

  it("dragging sideways shifts once per cell, back and forth, and never drops", () => {
    const g = start();
    expect(g.move(165, 100, 1)).toEqual([right, right]);
    expect(g.move(132, 190, 1)).toEqual([left]);
    expect(g.up(300, 100, 1)).toEqual([]);
  });

  it("dragging down slowly soft drops; a quick flick also hard drops", () => {
    const slow = start();
    expect(slow.move(100, 165, 1)).toEqual([{ type: "softDrop" }, { type: "softDrop" }]);
    expect(slow.up(165, 900, 1)).toEqual([]);
    const quick = start();
    quick.move(100, 170, 1);
    expect(quick.up(180, 120, 1)).toEqual([{ type: "hardDrop" }]);
  });

  it("a gesture that outlives its piece doesn't touch the next one", () => {
    const g = start();
    g.move(100, 130, 1);
    expect(g.move(100, 300, 2)).toEqual([]);
    expect(g.up(300, 120, 2)).toEqual([]);
  });

  it("ignores movement without a press, and upward swipes", () => {
    const g = new GestureTracker(30);
    expect(g.move(500, 500, 1)).toEqual([]);
    expect(g.up(500, 10, 1)).toEqual([]);
    g.down(100, 300, 0, 1);
    expect(g.move(100, 100, 1)).toEqual([]);
    expect(g.up(100, 50, 1)).toEqual([]);
  });
});
