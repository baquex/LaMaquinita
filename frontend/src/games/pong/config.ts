/**
 * The court is described along the line between the two players ("along", 0 = the player's edge) and across it.
 * The scene turns it upright on phones, so the rules are the same on every screen.
 */
export interface PongConfig {
  length: number;
  width: number;
  /** Points needed to win the match. */
  pointsToWin: number;
  paddle: { size: number; thickness: number; margin: number; keyboardSpeed: number };
  ball: {
    /** Half the side of the square ball. */
    radius: number;
    startSpeed: number;
    /** Each paddle hit multiplies the speed by this, up to maxSpeed. */
    hitSpeedFactor: number;
    maxSpeed: number;
    /** Angle when the ball hits the very edge of a paddle; the centre sends it straight. */
    maxBounceDeg: number;
    maxServeDeg: number;
  };
  cpu: {
    /** Top speed at 0 and at match point for the player: it tries harder as you get closer to winning. */
    speed: readonly [number, number];
    /** How far off it may aim against a slow and a full-speed ball. */
    aimError: readonly [number, number];
  };
  serveDelay: number;
  /** Arcade score for the leaderboard (the match itself is counted in points). */
  score: { perReturn: number; perPoint: number; winMargin: number };
}

/** If you change pointsToWin, score or the speeds, update backend/app/services/scores/validators/pong.rb too. */
export const DEFAULT_CONFIG: PongConfig = {
  length: 800,
  width: 600,
  pointsToWin: 11,
  paddle: { size: 92, thickness: 12, margin: 30, keyboardSpeed: 620 },
  ball: { radius: 7, startSpeed: 460, hitSpeedFactor: 1.08, maxSpeed: 1050, maxBounceDeg: 55, maxServeDeg: 30 },
  cpu: { speed: [280, 400], aimError: [38, 88] },
  serveDelay: 1,
  score: { perReturn: 10, perPoint: 100, winMargin: 100 },
};
