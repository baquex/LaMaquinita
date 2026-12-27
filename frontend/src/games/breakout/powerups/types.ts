import type { PowerUpId } from "../config/powerups";

export type PowerUpKind = "good" | "bad";

/** The narrow surface power-ups may touch. The world implements it; power-ups know nothing else about it. */
export interface PowerUpTarget {
  setPaddleScale(scale: number): void;
  setSpeedScale(scale: number): void;
  setLaser(on: boolean): void;
  spawnExtraBalls(count: number): void;
}

/**
 * A reusable power-up. To add one: add an id + setting in config/powerups.ts, a definition in definitions.ts,
 * and (optionally) an icon in the scene. No change to the world or engine is needed unless it needs a new
 * PowerUpTarget capability.
 */
export interface PowerUpDef {
  id: PowerUpId;
  kind: PowerUpKind;
  /** null = instant. */
  durationSeconds: number | null;
  dropWeight: number;
  /** Only one effect per group is active; a new one replaces the old (e.g. large vs small paddle). */
  group?: string;
  apply(target: PowerUpTarget): void;
  /** Undo `apply`. Called on expiry, replacement and cleanup. */
  expire(target: PowerUpTarget): void;
}
