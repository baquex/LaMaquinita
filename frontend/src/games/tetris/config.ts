export interface TetrisLayout {
  width: number;
  height: number;
  /** Side of one board cell, in game pixels. */
  cell: number;
  board: { x: number; y: number };
  hold: { x: number; y: number; w: number; h: number };
  next: { x: number; y: number; w: number; h: number };
  /** Level progress bar (one segment per line). */
  progress: { x: number; y: number; w: number; h: number };
}

export interface TetrisConfig {
  linesPerLevel: number;
  maxLevel: number;
  /** Base points for clearing 1, 2, 3 or 4 lines at once; multiplied by the level. */
  linePoints: readonly [number, number, number, number];
  softDropPoints: number;
  hardDropPoints: number;
  previewCount: number;
  /** Seconds a landed piece can still be moved before it locks. */
  lockDelay: number;
  /** Moves that may restart the lock delay before the piece locks on contact (prevents stalling forever). */
  maxLockResets: number;
  /** Auto-repeat while left/right is held: initial delay, then interval (seconds). */
  repeatDelay: number;
  repeatInterval: number;
  softDropInterval: number;
  lineClearSeconds: number;
  layout: TetrisLayout;
}

/**
 * Portrait (phones) is the default. If you change lines per level, the maximum level or any points, update
 * backend/app/services/scores/validators/tetris.rb too.
 */
export const DEFAULT_CONFIG: TetrisConfig = {
  linesPerLevel: 10,
  maxLevel: 15,
  linePoints: [100, 300, 500, 800],
  softDropPoints: 1,
  hardDropPoints: 2,
  previewCount: 3,
  lockDelay: 0.5,
  maxLockResets: 15,
  repeatDelay: 0.17,
  repeatInterval: 0.045,
  softDropInterval: 0.05,
  lineClearSeconds: 0.28,
  layout: {
    width: 480,
    height: 640,
    cell: 30,
    board: { x: 20, y: 20 },
    hold: { x: 338, y: 20, w: 122, h: 110 },
    next: { x: 338, y: 150, w: 122, h: 270 },
    progress: { x: 338, y: 596, w: 122, h: 24 },
  },
};

const LANDSCAPE: TetrisLayout = {
  width: 800,
  height: 600,
  cell: 28,
  board: { x: 260, y: 20 },
  hold: { x: 110, y: 20, w: 130, h: 110 },
  next: { x: 560, y: 20, w: 130, h: 270 },
  progress: { x: 560, y: 556, w: 130, h: 24 },
};

export function configFor(orientation: "portrait" | "landscape"): TetrisConfig {
  return orientation === "portrait" ? DEFAULT_CONFIG : { ...DEFAULT_CONFIG, layout: LANDSCAPE };
}

/** Seconds a piece takes to fall one row: 1 s at level 1, about 7 ms at level 15. */
export function gravityInterval(level: number): number {
  return Math.pow(0.8 - (level - 1) * 0.007, level - 1);
}
