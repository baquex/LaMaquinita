import type { PinataId } from "./config";

/** Presentation events for the scene and the sound mapper. React never listens to these. */
export interface PinatazoFx {
  shoot: undefined;
  hit: { x: number; y: number; id: PinataId };
  break: { x: number; y: number; id: PinataId };
  fizzle: { x: number; y: number };
  catch: { x: number; y: number; multiplier: number };
  streakLost: undefined;
  lifeLost: { x: number; y: number };
  levelComplete: undefined;
  gameEnded: undefined;
}
