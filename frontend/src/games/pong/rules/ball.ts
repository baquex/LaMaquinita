/** Where a point moving in a straight line ends up if it bounces between `min` and `max`. */
export function reflect(value: number, min: number, max: number): { value: number; flipped: boolean } {
  const span = max - min;
  const cycle = (((value - min) % (2 * span)) + 2 * span) % (2 * span);
  return cycle <= span ? { value: min + cycle, flipped: false } : { value: max - (cycle - span), flipped: true };
}

/**
 * Velocity after a paddle hit. `offset` goes from -1 to 1 (edge to edge of the paddle) and decides the angle;
 * the incoming angle doesn't matter, as in the original game.
 */
export function bounce(offset: number, speed: number, direction: -1 | 1, maxDeg: number): { along: number; across: number } {
  const angle = (Math.max(-1, Math.min(1, offset)) * maxDeg * Math.PI) / 180;
  return { along: Math.cos(angle) * speed * direction, across: Math.sin(angle) * speed };
}
