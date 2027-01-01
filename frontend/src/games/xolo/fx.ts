/** Presentation events for the scene and the sound mapper. React never listens to these. */
export interface XoloFx {
  crumb: { eaten: number };
  chile: { x: number; y: number };
  cat: { x: number; y: number; chain: number };
  treat: { x: number; y: number };
  extraLife: undefined;
  lifeLost: { x: number; y: number };
  levelComplete: undefined;
  gameEnded: undefined;
}
