export type Direction = "up" | "down" | "left" | "right";

/** Turns a finger (or mouse drag) into hops, one per stretch of movement; a press without movement is a tap. */
export class SwipeTracker {
  private anchor: { x: number; y: number } | null = null;
  private moved = false;

  constructor(private readonly distance: number) {}

  down(x: number, y: number): void {
    this.anchor = { x, y };
    this.moved = false;
  }

  move(x: number, y: number): Direction | null {
    if (!this.anchor) return null;
    const dx = x - this.anchor.x;
    const dy = y - this.anchor.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < this.distance) return null;
    this.anchor = { x, y };
    this.moved = true;
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
    return dy > 0 ? "down" : "up";
  }

  /** True if it was a tap. */
  up(): boolean {
    const tap = this.anchor !== null && !this.moved;
    this.anchor = null;
    return tap;
  }
}
