export interface XoloConfig {
  orientation: "portrait" | "landscape";
  /** Side of one tile, in game pixels. */
  cell: number;
  lives: number;
  extraLifeAt: number;
  /** Seconds everybody stands still when a level or a life starts. */
  readySeconds: number;
  catchDistance: number;
  score: { crumb: number; chile: number; /** First cat of a chile; each one after is worth double. */ cat: number };
  /** Points of the treat for levels 1, 2, 3... The last one repeats. */
  treats: number[];
  /** A treat appears when these shares of the food are gone. */
  treatAt: number[];
  treatSeconds: number;
  /** Cats take turns between prowling their own corner and hunting. */
  prowlSeconds: number;
  huntSeconds: number;
  /** Speed of a scared cat, as a share of its normal speed, and of one running home, in tiles per second. */
  scaredPace: number;
  homeSpeed: number;
  transitionSeconds: { lifeLost: number; levelComplete: number };
}

/** If you change lives, score, treats or top speed, update backend/app/services/scores/validators/xolo.rb too. */
export const DEFAULT_CONFIG: XoloConfig = {
  orientation: "portrait",
  cell: 32,
  lives: 3,
  extraLifeAt: 10_000,
  readySeconds: 1.2,
  catchDistance: 0.65,
  score: { crumb: 10, chile: 50, cat: 200 },
  treats: [100, 300, 500, 700, 1000],
  treatAt: [0.35, 0.7],
  treatSeconds: 9,
  prowlSeconds: 7,
  huntSeconds: 15,
  scaredPace: 0.55,
  homeSpeed: 11.5,
  transitionSeconds: { lifeLost: 1.2, levelComplete: 1.5 },
};

export const configFor = (orientation: "portrait" | "landscape"): XoloConfig => ({ ...DEFAULT_CONFIG, orientation });

export interface Pace {
  playerSpeed: number;
  catSpeed: number;
  /** How long a chile lasts. */
  chileSeconds: number;
  /** Seconds between one cat leaving the boxes and the next. */
  releaseEvery: number;
}

/** Levels get faster, and chiles shorter, up to a limit. */
export function paceFor(level: number): Pace {
  const n = level - 1;
  return {
    playerSpeed: Math.min(6.9, 5.8 + 0.1 * n),
    catSpeed: Math.min(6.7, 3.8 + 0.22 * n),
    chileSeconds: Math.max(1.7, 8 - 0.5 * n),
    releaseEvery: Math.max(1, 5 - 0.5 * n),
  };
}
