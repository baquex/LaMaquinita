/**
 * Detects unproductive rallies (e.g. a perfectly vertical ping-pong with the paddle):
 * when no brick has been hit for `threshold` seconds, asks for a one-off perturbation.
 */
export class StuckTracker {
  private elapsed = 0;

  constructor(private readonly threshold: number) {}

  tick(dt: number): void {
    this.elapsed += dt;
  }

  brickHit(): void {
    this.elapsed = 0;
  }

  reset(): void {
    this.elapsed = 0;
  }

  /** True once per `threshold` seconds of no progress. */
  consumeNudge(): boolean {
    if (this.elapsed < this.threshold) return false;
    this.elapsed = 0;
    return true;
  }
}
