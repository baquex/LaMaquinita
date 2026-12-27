import type { BreakoutConfig } from "../config";
import { BRICK_CODES, BRICK_TYPES, type BrickType } from "../config/bricks";
import { LEVEL_LAYOUTS } from "../config/levels";
import { clamp } from "./geometry";
import type { Rect } from "./geometry";

export interface Brick {
  id: number;
  rect: Rect;
  type: BrickType;
  hp: number;
}

export function layoutForLevel(level: number): readonly string[] {
  return LEVEL_LAYOUTS[(Math.max(1, level) - 1) % LEVEL_LAYOUTS.length];
}

export function buildBricks(level: number, cfg: BreakoutConfig): Brick[] {
  const { cols, width, height, gapX, gapY, left, top } = cfg.bricks;
  const bricks: Brick[] = [];
  layoutForLevel(level).forEach((row, r) => {
    for (let c = 0; c < cols; c++) {
      const code = row[c];
      const typeId = code ? BRICK_CODES[code] : undefined;
      if (!typeId) continue;
      const type = BRICK_TYPES[typeId];
      bricks.push({
        id: bricks.length,
        type,
        hp: type.hits,
        rect: { x: left + c * (width + gapX), y: top + r * (height + gapY), w: width, h: height },
      });
    }
  });
  return bricks;
}

export function ballSpeedForLevel(level: number, cfg: BreakoutConfig): number {
  const { baseSpeed, speedPerLevel, minSpeed, maxSpeed } = cfg.ball;
  return clamp(baseSpeed + (level - 1) * speedPerLevel, minSpeed, maxSpeed);
}

export function paddleWidthForLevel(level: number, cfg: BreakoutConfig): number {
  const { width, shrinkPerLevel, minWidth } = cfg.paddle;
  return Math.max(minWidth, width - (level - 1) * shrinkPerLevel);
}
