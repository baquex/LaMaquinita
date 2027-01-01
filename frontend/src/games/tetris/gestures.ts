export type GestureAction =
  | { type: "shift"; direction: -1 | 1 }
  | { type: "softDrop" }
  | { type: "hardDrop" }
  | { type: "tap"; x: number; y: number };

const FLICK_MAX_MS = 250;
const FLICK_MIN_CELLS = 2;

/**
 * Turns one finger (or mouse drag) into moves: drag sideways to shift cell by cell, drag down to soft drop,
 * flick down to hard drop, tap to act. A gesture keeps the direction it started in, and stops affecting the
 * game once the piece it began on has locked. No Phaser/DOM.
 */
export class GestureTracker {
  private origin: { x: number; y: number; time: number; serial: number } | null = null;
  private direction: "none" | "sideways" | "down" | "other" = "none";
  private steps = 0;

  constructor(private readonly cell: number) {}

  down(x: number, y: number, time: number, serial: number): void {
    this.origin = { x, y, time, serial };
    this.direction = "none";
    this.steps = 0;
  }

  move(x: number, y: number, serial: number): GestureAction[] {
    const o = this.origin;
    if (!o) return [];
    const dx = x - o.x;
    const dy = y - o.y;
    if (this.direction === "none") {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < this.cell * 0.5) return [];
      this.direction = Math.abs(dx) >= Math.abs(dy) ? "sideways" : dy > 0 ? "down" : "other";
    }
    if (serial !== o.serial || this.direction === "other") return [];

    const target = Math.trunc((this.direction === "sideways" ? dx : dy) / this.cell);
    const actions: GestureAction[] = [];
    if (this.direction === "sideways") {
      const direction = target > this.steps ? 1 : -1;
      for (; this.steps !== target; this.steps += direction) actions.push({ type: "shift", direction });
    } else {
      for (; this.steps < target; this.steps++) actions.push({ type: "softDrop" });
    }
    return actions;
  }

  up(y: number, time: number, serial: number): GestureAction[] {
    const o = this.origin;
    this.origin = null;
    if (!o) return [];
    if (this.direction === "none") return [{ type: "tap", x: o.x, y: o.y }];
    const flick = time - o.time <= FLICK_MAX_MS && y - o.y >= this.cell * FLICK_MIN_CELLS;
    return this.direction === "down" && flick && serial === o.serial ? [{ type: "hardDrop" }] : [];
  }
}
