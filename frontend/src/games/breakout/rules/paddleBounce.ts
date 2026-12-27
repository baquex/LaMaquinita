import { clamp, rad } from "./geometry";

/**
 * Bounce direction from where the ball hit the paddle.
 * offset: -1 (left edge) … 0 (centre) … +1 (right edge). Centre → vertical, edges → `maxAngleDeg` from vertical.
 * Returns an upward velocity of the given speed.
 */
export function paddleBounceVelocity(offset: number, speed: number, maxAngleDeg: number) {
  const angle = clamp(offset, -1, 1) * rad(maxAngleDeg);
  return { vx: speed * Math.sin(angle), vy: -speed * Math.cos(angle) };
}
