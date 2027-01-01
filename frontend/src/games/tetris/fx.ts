import type { Square, Piece } from "./rules/board";

/** Presentation events for the scene and the sound mapper. React never listens to these. */
export interface TetrisFx {
  move: undefined;
  rotate: undefined;
  hold: undefined;
  hardDrop: { piece: Piece; fromY: number };
  lock: { piece: Piece };
  linesCleared: { rows: ReadonlyArray<{ y: number; squares: readonly Square[] }> };
  levelUp: { level: number };
  gameEnded: undefined;
}
