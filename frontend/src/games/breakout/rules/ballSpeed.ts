import { clamp, rad } from "./geometry";

export function clampSpeed(speed: number, min: number, max: number): number {
  return clamp(speed, min, max);
}

/** Keep direction, set magnitude. */
export function withSpeed(vx: number, vy: number, speed: number): [number, number] {
  const m = Math.hypot(vx, vy);
  if (m === 0) return [0, -speed];
  return [(vx / m) * speed, (vy / m) * speed];
}

/**
 * Prevent (near-)horizontal trajectories, which can bounce between walls for ages.
 * Keeps magnitude and horizontal direction; steepens the angle to at least `minAngleDeg` from horizontal.
 */
export function enforceMinVertical(vx: number, vy: number, minAngleDeg: number): [number, number] {
  const speed = Math.hypot(vx, vy);
  const minVy = speed * Math.sin(rad(minAngleDeg));
  if (Math.abs(vy) >= minVy) return [vx, vy];
  const sy = vy > 0 ? 1 : -1;
  const sx = vx < 0 ? -1 : 1;
  return [sx * Math.sqrt(speed * speed - minVy * minVy), sy * minVy];
}
