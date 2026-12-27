import type { PowerUpId } from "./config/powerups";
import type { PowerUpKind } from "./powerups/types";

/**
 * Presentation events (particles, sound). Kept apart from the platform-facing GameEvents:
 * the scene and the sound mapper listen to these; React never does.
 */
export interface BreakoutFx {
  launch: undefined;
  wall: undefined;
  paddle: undefined;
  brickHit: { x: number; y: number; color: number; destroyed: boolean; points: number };
  explosion: { x: number; y: number };
  laser: undefined;
  powerUpDropped: { id: PowerUpId; kind: PowerUpKind };
  powerUpCollected: { id: PowerUpId; kind: PowerUpKind };
  lifeLost: undefined;
  levelComplete: undefined;
  gameEnded: { outcome: "gameOver" | "victory" };
}
