import { Emitter } from "../core/emitter";
import type { GameEvents, GameOutcome, GameSnapshot, GameStateId, GameStats } from "../core/types";
import { DEFAULT_CONFIG, type PongConfig } from "./config";
import type { PongFx } from "./fx";
import { bounce, reflect } from "./rules/ball";
import { CpuPlayer, type BallView } from "./rules/cpu";

export interface PongInput {
  /** Keyboard direction across the court: -1, 0, 1. */
  axis: number;
  /** Latest pointer position across the court, or null if it didn't move this frame. */
  pointer: number | null;
}

export const FIXED_STEP = 1 / 120;
const MAX_FRAME = 0.1;

/**
 * All Pong rules and state with no Phaser/DOM: one player against the computer, first to `pointsToWin`.
 * The scene feeds it input + elapsed time and draws what it exposes.
 */
export class PongEngine {
  /** Platform-facing events (React listens). */
  readonly events = new Emitter<GameEvents>();
  /** Presentation events (scene + sound listen). */
  readonly fx = new Emitter<PongFx>();
  private readonly cpuPlayer: CpuPlayer;
  private current: GameStateId = "idle";
  /** Null between a point and the next serve. */
  private ballState: BallView | null = null;
  private playerAt: number;
  private cpuAt: number;
  private speed = 0;
  private serveLeft = 0;
  private serveDirection: -1 | 1 = -1;

  private score = 0;
  private pointsWon = 0;
  private pointsLost = 0;
  private returns = 0;
  private rally = 0;
  private longestRally = 0;
  private playSeconds = 0;
  private accumulator = 0;

  constructor(
    readonly config: PongConfig = DEFAULT_CONFIG,
    private readonly rng: () => number = Math.random,
  ) {
    this.cpuPlayer = new CpuPlayer(config, rng);
    this.playerAt = this.cpuAt = config.width / 2;
  }

  // ---- queries ----

  get state(): GameStateId {
    return this.current;
  }
  get ball(): Readonly<BallView> | null {
    return this.ballState;
  }
  get playerPosition(): number {
    return this.playerAt;
  }
  get cpuPosition(): number {
    return this.cpuAt;
  }
  get points(): { player: number; cpu: number } {
    return { player: this.pointsWon, cpu: this.pointsLost };
  }
  /** Side of each paddle that faces the court. */
  get playerFace(): number {
    return this.config.paddle.margin + this.config.paddle.thickness;
  }
  get cpuFace(): number {
    return this.config.length - this.playerFace;
  }

  getScore(): number {
    return this.score;
  }

  getStats(): GameStats {
    return {
      pointsWon: this.pointsWon,
      pointsLost: this.pointsLost,
      returns: this.returns,
      longestRally: this.longestRally,
      timeSeconds: Math.round(this.playSeconds),
    };
  }

  getSnapshot(): GameSnapshot {
    return { state: this.current, score: this.score, lives: null, level: null };
  }

  // ---- commands (each is a no-op when it isn't legal) ----

  /** Begin a fresh match. Always allowed; abandons any match in progress. */
  newGame(): void {
    this.score = this.pointsWon = this.pointsLost = 0;
    this.returns = this.rally = this.longestRally = this.playSeconds = this.accumulator = 0;
    this.playerAt = this.cpuAt = this.config.width / 2;
    this.serveDirection = -1;
    this.placeBall();
    this.setState("ready");
    this.events.emit("scoreChanged", { score: 0 });
  }

  /** First serve of the match. Later serves happen on their own. */
  launch(): void {
    if (this.current !== "ready") return;
    this.setState("playing");
    this.serve();
  }

  pause(): void {
    if (this.current === "playing") this.setState("paused");
  }

  resume(): void {
    if (this.current !== "paused") return;
    this.accumulator = 0;
    this.setState("playing");
  }

  end(): void {
    if (["ready", "playing", "paused"].includes(this.current)) this.finish("gameOver");
  }

  // ---- simulation ----

  /** Advance by real elapsed seconds, in fixed steps so results don't depend on frame rate. */
  advance(dtSeconds: number, input: PongInput): void {
    if (this.current !== "ready" && this.current !== "playing") return;
    if (input.pointer !== null) this.movePlayer(input.pointer);
    this.accumulator += Math.min(Math.max(dtSeconds, 0), MAX_FRAME);
    while (this.accumulator >= FIXED_STEP && (this.current === "ready" || this.current === "playing")) {
      this.accumulator -= FIXED_STEP;
      this.movePlayer(this.playerAt + input.axis * this.config.paddle.keyboardSpeed * FIXED_STEP);
      if (this.current === "playing") this.step(FIXED_STEP);
    }
  }

  dispose(): void {
    this.events.clear();
    this.fx.clear();
  }

  private step(dt: number): void {
    this.playSeconds += dt;
    this.cpuAt = this.cpuPlayer.move(this.cpuAt, this.ballState, this.cpuFace, this.pointsWon, dt);
    if (!this.ballState) {
      this.serveLeft -= dt;
      if (this.serveLeft <= 0) {
        this.placeBall();
        this.serve();
      }
      return;
    }
    this.moveBall(this.ballState, dt);
  }

  private moveBall(ball: BallView, dt: number): void {
    const { radius } = this.config.ball;
    const { length, width } = this.config;
    const nextAlong = ball.along + ball.vAlong * dt;

    // Did the front of the ball pass a paddle's face during this step? Checking the crossing point means even the
    // fastest ball can't jump through.
    const towardsPlayer = ball.vAlong < 0;
    const contact = towardsPlayer ? this.playerFace + radius : this.cpuFace - radius;
    const crossed = towardsPlayer ? ball.along >= contact && nextAlong <= contact : ball.along <= contact && nextAlong >= contact;
    if (crossed) {
      const time = (contact - ball.along) / ball.vAlong;
      const across = reflect(ball.across + ball.vAcross * time, radius, width - radius).value;
      const paddle = towardsPlayer ? this.playerAt : this.cpuAt;
      const reach = this.config.paddle.size / 2 + radius;
      if (Math.abs(across - paddle) <= reach) return this.hit(towardsPlayer ? "player" : "cpu", contact, across, (across - paddle) / reach);
    }

    ball.along = nextAlong;
    const next = reflect(ball.across + ball.vAcross * dt, radius, width - radius);
    ball.across = next.value;
    if (next.flipped) {
      ball.vAcross = -ball.vAcross;
      this.fx.emit("wall", undefined);
    }
    if (ball.along < -radius) this.point("cpu");
    else if (ball.along > length + radius) this.point("player");
  }

  private hit(by: "player" | "cpu", along: number, across: number, offset: number): void {
    const { hitSpeedFactor, maxSpeed, maxBounceDeg } = this.config.ball;
    this.speed = Math.min(maxSpeed, this.speed * hitSpeedFactor);
    const v = bounce(offset, this.speed, by === "player" ? 1 : -1, maxBounceDeg);
    this.ballState = { along, across, vAlong: v.along, vAcross: v.across };
    this.fx.emit("paddle", { by, along, across });
    if (by === "player") {
      this.cpuPlayer.misjudge(this.speed);
      this.returns += 1;
      this.rally += 1;
      this.longestRally = Math.max(this.longestRally, this.rally);
      this.addScore(this.config.score.perReturn);
    }
  }

  private point(winner: "player" | "cpu"): void {
    const { pointsToWin, serveDelay, score } = this.config;
    const across = this.ballState?.across ?? 0;
    this.ballState = null;
    this.rally = 0;
    this.serveLeft = serveDelay;
    this.serveDirection = winner === "player" ? 1 : -1; // towards whoever lost the point
    if (winner === "player") this.pointsWon += 1;
    else this.pointsLost += 1;
    this.fx.emit("point", { winner, across });

    if (winner === "player") {
      const won = this.pointsWon >= pointsToWin;
      this.addScore(score.perPoint + (won ? (pointsToWin - this.pointsLost) * score.winMargin : 0));
      if (won) this.finish("victory");
    } else if (this.pointsLost >= pointsToWin) this.finish("gameOver");
  }

  private placeBall(): void {
    this.ballState = { along: this.config.length / 2, across: this.config.width / 2, vAlong: 0, vAcross: 0 };
  }

  private serve(): void {
    const { startSpeed, maxServeDeg } = this.config.ball;
    this.speed = startSpeed;
    const v = bounce(this.rng() * 2 - 1, startSpeed, this.serveDirection, maxServeDeg);
    if (this.ballState) Object.assign(this.ballState, { vAlong: v.along, vAcross: v.across });
    if (this.serveDirection === 1) this.cpuPlayer.misjudge(startSpeed);
    this.fx.emit("serve", undefined);
  }

  private movePlayer(position: number): void {
    const half = this.config.paddle.size / 2;
    this.playerAt = Math.max(half, Math.min(this.config.width - half, position));
  }

  private addScore(points: number): void {
    this.score += points;
    this.events.emit("scoreChanged", { score: this.score });
  }

  private finish(outcome: GameOutcome): void {
    this.setState(outcome);
    this.fx.emit("gameEnded", { outcome });
    this.events.emit("gameEnded", { outcome, score: this.score, stats: this.getStats() });
  }

  private setState(to: GameStateId): void {
    const from = this.current;
    this.current = to;
    this.events.emit("stateChanged", { from, to });
  }
}
