export type LossReason = "street" | "boat" | "dry";

/** Presentation events for the scene and the sound mapper. React never listens to these. */
export interface AjoloteFx {
  hop: undefined;
  splash: undefined;
  dive: undefined;
  pick: { x: number };
  deliver: { x: number; points: number };
  lifeLost: { reason: LossReason; x: number; row: number };
  levelComplete: undefined;
  gameEnded: undefined;
}
