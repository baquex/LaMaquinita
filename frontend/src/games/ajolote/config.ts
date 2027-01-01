export interface AjoloteConfig {
  cols: number;
  rows: number;
  /** Side of one cell, in game pixels. */
  cell: number;
  lives: number;
  flowersPerLevel: number;
  /** Shortest time between two hops. */
  hopSeconds: number;
  /** While a direction is held: delay before repeating, then time between hops. */
  repeatDelay: number;
  repeatInterval: number;
  /** Time under water, and the wait before diving again. */
  diveSeconds: number;
  diveCooldown: number;
  moisture: {
    /** Seconds on land from full to empty: at level 1, less per level, and never below. */
    landSeconds: number;
    lessPerLevel: number;
    minLandSeconds: number;
    /** Seconds in a canal from empty to full. */
    refillSeconds: number;
  };
  /** Traffic and currents get this much faster per level, up to a limit. */
  speedPerLevel: number;
  maxSpeedFactor: number;
  score: {
    flower: number;
    /** Extra for a delivery with full moisture; proportional otherwise. */
    moistureBonus: number;
    /** Multiplied by the level completed. */
    level: number;
  };
  transitionSeconds: { lifeLost: number; levelComplete: number };
}

/** If you change score, flowersPerLevel, rows or hopSeconds, update backend/app/services/scores/validators/ajolote.rb. */
export const DEFAULT_CONFIG: AjoloteConfig = {
  cols: 9,
  rows: 12,
  cell: 50,
  lives: 3,
  flowersPerLevel: 3,
  hopSeconds: 0.11,
  repeatDelay: 0.24,
  repeatInterval: 0.15,
  diveSeconds: 0.9,
  diveCooldown: 0.7,
  moisture: { landSeconds: 14, lessPerLevel: 0.5, minLandSeconds: 9, refillSeconds: 2 },
  speedPerLevel: 0.06,
  maxSpeedFactor: 1.7,
  score: { flower: 100, moistureBonus: 50, level: 250 },
  transitionSeconds: { lifeLost: 0.9, levelComplete: 1.5 },
};

/** Phones see a narrower stretch of the same streets; the traffic pattern and number of rows don't change. */
export function configFor(orientation: "portrait" | "landscape"): AjoloteConfig {
  return orientation === "portrait" ? DEFAULT_CONFIG : { ...DEFAULT_CONFIG, cols: 16 };
}
