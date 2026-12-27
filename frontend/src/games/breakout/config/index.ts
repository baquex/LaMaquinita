import { DEFAULT_POWERUP_SETTINGS, type PowerUpSettings } from "./powerups";

export interface BreakoutConfig {
  width: number;
  height: number;
  lives: number;
  levelsToWin: number;
  paddle: { width: number; height: number; y: number; minWidth: number; shrinkPerLevel: number; keyboardSpeed: number };
  ball: {
    radius: number;
    baseSpeed: number;
    speedPerLevel: number;
    minSpeed: number;
    maxSpeed: number;
    /** Speed added per brick hit (keeps rallies accelerating); capped by maxSpeed. */
    hitSpeedGain: number;
    /** Max deviation from vertical when bouncing off the paddle's edge. */
    maxBounceAngleDeg: number;
    /** Minimum angle from horizontal, so the ball never travels (almost) flat. */
    minVerticalAngleDeg: number;
    maxLaunchAngleDeg: number;
  };
  bricks: { cols: number; width: number; height: number; gapX: number; gapY: number; left: number; top: number };
  /** Seconds of play without a brick hit before the next paddle bounce is perturbed. */
  powerUps: {
    /** Probability [0..1] that a destroyed brick drops a power-up capsule. */
    dropChance: number;
    fallSpeed: number;
    capsuleWidth: number;
    capsuleHeight: number;
    laserIntervalSeconds: number;
    laserBoltSpeed: number;
    maxBalls: number;
    effects: PowerUpSettings;
  };
  antiStuckSeconds: number;
  transitionSeconds: { lifeLost: number; levelComplete: number };
}

export const DEFAULT_CONFIG: BreakoutConfig = {
  width: 480,
  height: 640,
  lives: 3,
  levelsToWin: 10,
  paddle: { width: 84, height: 12, y: 596, minWidth: 56, shrinkPerLevel: 3, keyboardSpeed: 520 },
  ball: {
    radius: 6,
    baseSpeed: 300,
    speedPerLevel: 25,
    minSpeed: 240,
    maxSpeed: 680,
    hitSpeedGain: 1.5,
    maxBounceAngleDeg: 60,
    minVerticalAngleDeg: 15,
    maxLaunchAngleDeg: 18,
  },
  bricks: { cols: 10, width: 42, height: 18, gapX: 4, gapY: 4, left: 12, top: 56 },
  powerUps: {
    dropChance: 0.14,
    fallSpeed: 130,
    capsuleWidth: 30,
    capsuleHeight: 14,
    laserIntervalSeconds: 0.4,
    laserBoltSpeed: 640,
    maxBalls: 8,
    effects: DEFAULT_POWERUP_SETTINGS,
  },
  antiStuckSeconds: 12,
  transitionSeconds: { lifeLost: 0.9, levelComplete: 1.5 },
};

export type Orientation = "portrait" | "landscape";

/** Width / height of the playfield for each orientation. React uses it to size the canvas frame. */
export const ASPECT: Record<Orientation, number> = {
  portrait: DEFAULT_CONFIG.width / DEFAULT_CONFIG.height,
  landscape: 800 / 600,
};

/**
 * Playfield for the screen shape. Portrait (phones) is the default config; landscape (desktop) is a wider
 * 4:3 field with proportionally larger objects and ~25% faster ball so the pace feels the same.
 */
export function configFor(orientation: Orientation): BreakoutConfig {
  if (orientation === "portrait") return DEFAULT_CONFIG;
  const d = DEFAULT_CONFIG;
  return {
    ...d,
    width: 800,
    height: 600,
    paddle: { width: 130, height: 12, y: 558, minWidth: 90, shrinkPerLevel: 5, keyboardSpeed: 800 },
    ball: { ...d.ball, radius: 7, baseSpeed: 375, speedPerLevel: 30, minSpeed: 300, maxSpeed: 850, hitSpeedGain: 2 },
    bricks: { cols: 10, width: 70, height: 20, gapX: 6, gapY: 4, left: 23, top: 52 },
    powerUps: { ...d.powerUps, fallSpeed: 165, capsuleWidth: 38, capsuleHeight: 16, laserBoltSpeed: 800 },
  };
}
