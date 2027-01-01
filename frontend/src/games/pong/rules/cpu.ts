import type { PongConfig } from "../config";
import { reflect } from "./ball";

export interface BallView {
  along: number;
  across: number;
  vAlong: number;
  vAcross: number;
}

const mix = ([from, to]: readonly [number, number], t: number) => from + (to - from) * Math.max(0, Math.min(1, t));

/**
 * The computer player. It reads where the ball will arrive but aims with some error and has a limited speed, so
 * fast balls and steep angles beat it.
 */
export class CpuPlayer {
  private aimOffset = 0;

  constructor(
    private readonly config: PongConfig,
    private readonly rng: () => number,
  ) {}

  /** Call when a ball starts towards the CPU: decides how badly it will misjudge this one. */
  misjudge(ballSpeed: number): void {
    const { startSpeed, maxSpeed } = this.config.ball;
    const error = mix(this.config.cpu.aimError, (ballSpeed - startSpeed) / (maxSpeed - startSpeed));
    this.aimOffset = (this.rng() * 2 - 1) * error;
  }

  /** New paddle position after `dt` seconds. */
  move(position: number, ball: BallView | null, faceAlong: number, playerPoints: number, dt: number): number {
    const { width, paddle, ball: b } = this.config;
    let target = width / 2; // wait in the middle while the ball goes away
    if (ball && ball.vAlong > 0) {
      const time = Math.max(0, (faceAlong - b.radius - ball.along) / ball.vAlong);
      target = reflect(ball.across + ball.vAcross * time, b.radius, width - b.radius).value + this.aimOffset;
    }
    const step = mix(this.config.cpu.speed, playerPoints / (this.config.pointsToWin - 1)) * dt;
    const moved = position + Math.max(-step, Math.min(step, target - position));
    return Math.max(paddle.size / 2, Math.min(width - paddle.size / 2, moved));
  }
}
