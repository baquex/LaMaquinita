/** Tunable power-up settings. `durationSeconds: null` = instant effect (nothing to expire). */
export type PowerUpId = "paddleLarge" | "laser" | "multiball" | "paddleSmall" | "ballFast";

export interface PowerUpSetting {
  durationSeconds: number | null;
  /** Relative chance among power-ups when one drops. 0 disables it. */
  dropWeight: number;
  /** Effect strength where relevant (paddle / speed multiplier). */
  scale?: number;
}

export type PowerUpSettings = Record<PowerUpId, PowerUpSetting>;

// The weights add up to 100, so each one is a percentage of all drops: 45% good (blue), 55% bad (red).
export const DEFAULT_POWERUP_SETTINGS: PowerUpSettings = {
  paddleLarge: { durationSeconds: 12, dropWeight: 19, scale: 1.5 },
  laser: { durationSeconds: 10, dropWeight: 13 },
  multiball: { durationSeconds: null, dropWeight: 13 },
  paddleSmall: { durationSeconds: 10, dropWeight: 28, scale: 0.65 },
  ballFast: { durationSeconds: 8, dropWeight: 27, scale: 1.35 },
};
