/** Presentation events for the scene and the sound mapper. React never listens to these. */
export interface PongFx {
  serve: undefined;
  wall: undefined;
  paddle: { by: "player" | "cpu"; along: number; across: number };
  point: { winner: "player" | "cpu"; across: number };
  gameEnded: { outcome: "gameOver" | "victory" };
}
