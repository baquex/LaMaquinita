import { Emitter } from "../core/emitter";
import type { GameEvents, GameSnapshot, GameStateId, GameStats } from "../core/types";
import { DEFAULT_CONFIG, type BreakoutConfig } from "./config";
import type { BreakoutFx } from "./fx";
import { GameStateMachine, type GameEventId } from "./rules/stateMachine";
import { BreakoutWorld } from "./rules/world";

export interface BreakoutInput {
  /** Keyboard direction: -1, 0, 1. */
  axis: number;
  /** Latest pointer position in game coordinates, or null if it didn't move this frame. */
  pointerX: number | null;
}

export const FIXED_STEP = 1 / 120;
const MAX_FRAME = 0.1;

/**
 * All Breakout rules and state (score, lives, levels, state machine) with no Phaser/DOM.
 * The Phaser scene only feeds it input + elapsed time and draws what it exposes.
 */
export class BreakoutEngine {
  /** Platform-facing events (React listens). */
  readonly events = new Emitter<GameEvents>();
  /** Presentation events (scene + sound listen). */
  readonly fx = new Emitter<BreakoutFx>();
  readonly world: BreakoutWorld;
  private readonly machine = new GameStateMachine();
  private score = 0;
  private lives = 0;
  private level = 1;
  private bricksDestroyed = 0;
  private levelsCompleted = 0;
  private powerUpsCollected = 0;
  private combo = 0;
  private maxCombo = 0;
  private playSeconds = 0;
  private accumulator = 0;
  private transitionLeft = 0;

  constructor(
    readonly config: BreakoutConfig = DEFAULT_CONFIG,
    rng: () => number = Math.random,
  ) {
    this.world = new BreakoutWorld(config, rng);
    this.world.loadLevel(1);
    this.lives = config.lives;
  }

  get state(): GameStateId {
    return this.machine.state;
  }

  // ---- commands (each is a no-op when illegal in the current state) ----

  /** Begin a fresh run. Always allowed; abandons any run in progress. */
  newGame(): void {
    if (!this.transition("newGame")) return;
    this.score = 0;
    this.lives = this.config.lives;
    this.level = 1;
    this.bricksDestroyed = 0;
    this.levelsCompleted = 0;
    this.powerUpsCollected = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.playSeconds = 0;
    this.accumulator = 0;
    this.world.loadLevel(1);
    this.events.emit("scoreChanged", { score: 0 });
    this.events.emit("livesChanged", { lives: this.lives });
  }

  launch(): void {
    if (this.transition("launch")) {
      this.world.launch();
      this.fx.emit("launch", undefined);
    }
  }

  pause(): void {
    this.transition("pause");
  }

  resume(): void {
    if (this.transition("resume")) this.accumulator = 0;
  }

  end(): void {
    if (this.transition("end")) this.finish("gameOver");
  }

  // ---- simulation ----

  /** Advance by real elapsed seconds. Internally uses a fixed step so results don't depend on frame rate. */
  advance(dtSeconds: number, input: BreakoutInput): void {
    const dt = Math.min(Math.max(dtSeconds, 0), MAX_FRAME);
    const state = this.state;

    if (state === "lifeLost" || state === "levelComplete") {
      this.transitionLeft -= dt;
      if (this.transitionLeft <= 0) this.finishTransition();
      return;
    }
    if (state !== "ready" && state !== "playing") return;

    if (input.pointerX !== null) this.world.setPaddleCenter(input.pointerX);

    this.accumulator += dt;
    while (this.accumulator >= FIXED_STEP && (this.state === "ready" || this.state === "playing")) {
      this.accumulator -= FIXED_STEP;
      if (this.state === "playing") this.playSeconds += FIXED_STEP;
      this.handleWorldEvents(this.world.step(FIXED_STEP, input.axis));
    }
  }

  // ---- queries ----

  getScore(): number {
    return this.score;
  }

  getStats(): GameStats {
    return {
      level: this.level,
      levelsCompleted: this.levelsCompleted,
      bricksDestroyed: this.bricksDestroyed,
      powerUpsCollected: this.powerUpsCollected,
      maxCombo: this.maxCombo,
      timeSeconds: Math.round(this.playSeconds),
    };
  }

  getSnapshot(): GameSnapshot {
    return { state: this.state, score: this.score, lives: this.lives, level: this.level };
  }

  dispose(): void {
    this.events.clear();
    this.fx.clear();
  }

  // ---- internals ----

  private transition(event: GameEventId): boolean {
    const result = this.machine.send(event);
    if (!result) return false;
    this.events.emit("stateChanged", { from: result[0], to: result[1] });
    return true;
  }

  private handleWorldEvents(events: ReturnType<BreakoutWorld["step"]>): void {
    for (const e of events) {
      if (this.state !== "playing") return;
      switch (e.type) {
        case "wall":
          this.fx.emit("wall", undefined);
          break;
        case "paddle":
          this.combo = 0;
          this.fx.emit("paddle", undefined);
          break;
        case "laser":
          this.fx.emit("laser", undefined);
          break;
        case "explosion":
          this.fx.emit("explosion", { x: e.x, y: e.y });
          break;
        case "brickHit":
          this.fx.emit("brickHit", { x: e.x, y: e.y, color: e.color, destroyed: e.destroyed, points: e.points });
          if (e.destroyed) {
            this.score += e.points;
            this.bricksDestroyed += 1;
            this.combo += 1;
            this.maxCombo = Math.max(this.maxCombo, this.combo);
            this.events.emit("scoreChanged", { score: this.score });
          }
          break;
        case "powerUpDropped":
          this.fx.emit("powerUpDropped", { id: e.id, kind: e.kind });
          break;
        case "powerUpCollected":
          this.powerUpsCollected += 1;
          this.fx.emit("powerUpCollected", { id: e.id, kind: e.kind });
          // Stable code + params; React maps `id` to a translated label.
          this.events.emit("notice", { code: "powerUpStarted", params: { id: e.id, kind: e.kind, seconds: e.durationSeconds ?? 0 } });
          break;
        case "powerUpExpired":
          this.events.emit("notice", { code: "powerUpEnded", params: { id: e.id } });
          break;
        case "levelCleared":
          this.levelsCompleted += 1;
          this.transitionLeft = this.config.transitionSeconds.levelComplete;
          this.transition("levelCleared");
          this.fx.emit("levelComplete", undefined);
          break;
        case "ballLost":
          this.lives -= 1;
          this.combo = 0;
          this.events.emit("livesChanged", { lives: this.lives });
          this.transitionLeft = this.config.transitionSeconds.lifeLost;
          this.transition("ballLost");
          this.fx.emit("lifeLost", undefined);
          break;
      }
    }
  }

  private finishTransition(): void {
    if (this.state === "lifeLost") {
      if (this.lives > 0) {
        this.world.resetBall();
        this.transition("retry");
      } else {
        this.transition("outOfLives");
        this.finish("gameOver");
      }
    } else if (this.state === "levelComplete") {
      if (this.level >= this.config.levelsToWin) {
        this.transition("win");
        this.finish("victory");
      } else {
        this.level += 1;
        this.world.loadLevel(this.level);
        this.transition("nextLevel");
      }
    }
  }

  private finish(outcome: "gameOver" | "victory"): void {
    this.fx.emit("gameEnded", { outcome });
    this.events.emit("gameEnded", { outcome, score: this.score, stats: this.getStats() });
  }
}
