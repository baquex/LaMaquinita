export type PinataId = "star" | "donkey" | "cactus" | "devil";

export interface PinataType {
  /** Shots needed to break it. */
  hits: number;
  points: number;
  candies: number;
  /** First level where it appears, and how often compared with the others. */
  fromLevel: number;
  weight: number;
}

export interface PinatazoConfig {
  width: number;
  height: number;
  /** A piñata whose lowest point gets here has landed on the roof. */
  roofY: number;
  lives: number;
  player: { halfWidth: number; speed: number; safeSeconds: number };
  shot: { interval: number; speed: number; radius: number };
  pinata: { radius: number; margin: number; swingAngle: number; swingRate: number };
  candy: { radius: number; gravity: number; maxFall: number };
  firecracker: { radius: number; speed: number };
  types: Record<PinataId, PinataType>;
  candyPoints: number;
  /** Catches in a row for each extra multiplier step, and the highest multiplier. */
  streakStep: number;
  maxMultiplier: number;
  /** Multiplied by the level completed. */
  levelPoints: number;
  transitionSeconds: { lifeLost: number; levelComplete: number };
}

/** If you change lives, types, points or waves, update backend/app/services/scores/validators/pinatazo.rb too. */
export const DEFAULT_CONFIG: PinatazoConfig = {
  width: 450,
  height: 600,
  roofY: 548,
  lives: 3,
  player: { halfWidth: 22, speed: 480, safeSeconds: 1.5 },
  shot: { interval: 0.26, speed: 640, radius: 5 },
  pinata: { radius: 24, margin: 95, swingAngle: 0.12, swingRate: 1.7 },
  candy: { radius: 8, gravity: 300, maxFall: 230 },
  firecracker: { radius: 7, speed: 200 },
  types: {
    star: { hits: 1, points: 20, candies: 2, fromLevel: 1, weight: 5 },
    donkey: { hits: 2, points: 40, candies: 3, fromLevel: 1, weight: 3 },
    devil: { hits: 2, points: 50, candies: 2, fromLevel: 2, weight: 3 },
    cactus: { hits: 3, points: 60, candies: 4, fromLevel: 3, weight: 2 },
  },
  candyPoints: 10,
  streakStep: 5,
  maxMultiplier: 5,
  levelPoints: 200,
  transitionSeconds: { lifeLost: 0.9, levelComplete: 1.5 },
};

/** Wide screens get a wider roof; everything else is the same. */
export function configFor(orientation: "portrait" | "landscape"): PinatazoConfig {
  return orientation === "portrait" ? DEFAULT_CONFIG : { ...DEFAULT_CONFIG, width: 800 };
}

export interface Wave {
  count: number;
  /** Seconds between one piñata and the next. */
  spawnSeconds: number;
  /** Pixels of rope let out per second. */
  descent: number;
  /** Seconds between a devil's firecrackers. */
  fuseSeconds: number;
}

/** Waves grow for a while and then stay at their hardest. */
export function waveFor(level: number): Wave {
  const n = level - 1;
  return {
    count: Math.min(20, 6 + 2 * n),
    spawnSeconds: Math.max(1.1, 2.4 - 0.12 * n),
    descent: Math.min(54, 28 + 2.5 * n),
    fuseSeconds: Math.max(1.3, 2.5 - 0.12 * n),
  };
}
