import { Emitter } from "../core/emitter";
import type { GameEvents, GameSnapshot, GameStateId, GameStats } from "../core/types";
import type { Direction } from "../core/swipes";
import { DEFAULT_CONFIG, type AjoloteConfig } from "./config";
import type { AjoloteFx, LossReason } from "./fx";
import { isHit, layoutFor, vehiclesAt, type Lane } from "./rules/lanes";

export type { Direction };
const STEP: Record<Direction, readonly [dx: number, dy: number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export interface Flower {
  x: number;
  state: "waiting" | "carried" | "delivered";
}

export const FIXED_STEP = 1 / 120;
const MAX_FRAME = 0.1;
const MARKET: Lane = { kind: "walk", speed: 0, current: 0, vehicle: null, starts: [] };

/**
 * All the rules and state with no Phaser/DOM. Row 0 is the flower market and the last row is home; the lanes of
 * the current level lie between them. The game is endless and finishes when the lives run out.
 */
export class AjoloteEngine {
  /** Platform-facing events (React listens). */
  readonly events = new Emitter<GameEvents>();
  /** Presentation events (scene + sound listen). */
  readonly fx = new Emitter<AjoloteFx>();
  private current: GameStateId = "idle";
  private lanes: readonly Lane[] = [];
  private flowerList: Flower[] = [];

  private px = 0;
  private py = 0;
  private look: Direction = "up";
  private wet = 1;
  private diveLeft = 0;
  private diveWait = 0;
  private hopWait = 0;
  private queued: Direction | null = null;
  private heldFor = 0;
  private lastHeld: Direction | null = null;

  private score = 0;
  private lives: number;
  private level = 1;
  private flowers = 0;
  private hops = 0;
  private dives = 0;
  private playSeconds = 0;
  private trafficTime = 0;
  private transitionLeft = 0;
  private accumulator = 0;

  constructor(
    readonly config: AjoloteConfig = DEFAULT_CONFIG,
    private readonly rng: () => number = Math.random,
  ) {
    this.lives = config.lives;
    this.loadLevel();
  }

  // ---- queries ----

  get state(): GameStateId {
    return this.current;
  }
  /** Column (fractional: currents move it) and row of the player's cell. */
  get position(): { x: number; row: number } {
    return { x: this.px, row: this.py };
  }
  get facing(): Direction {
    return this.look;
  }
  /** 1 = soaked, 0 = dried out. */
  get moisture(): number {
    return this.wet;
  }
  get diving(): boolean {
    return this.diveLeft > 0;
  }
  get carrying(): boolean {
    return this.flowerList.some((f) => f.state === "carried");
  }
  get flowersInLevel(): readonly Flower[] {
    return this.flowerList;
  }
  get speedFactor(): number {
    return Math.min(this.config.maxSpeedFactor, 1 + (this.level - 1) * this.config.speedPerLevel);
  }
  /** Seconds the current traffic has been running; the lanes' positions follow from it. */
  get time(): number {
    return this.trafficTime;
  }

  laneAt(row: number): Lane {
    return this.lanes[row - 1] ?? MARKET;
  }
  vehicles(row: number): number[] {
    return vehiclesAt(this.laneAt(row), this.trafficTime, this.speedFactor);
  }

  getScore(): number {
    return this.score;
  }
  getStats(): GameStats {
    return {
      level: this.level,
      levelsCompleted: Math.floor(this.flowers / this.config.flowersPerLevel),
      flowers: this.flowers,
      hops: this.hops,
      dives: this.dives,
      timeSeconds: Math.round(this.playSeconds),
    };
  }
  getSnapshot(): GameSnapshot {
    return { state: this.current, score: this.score, lives: this.lives, level: this.level };
  }

  // ---- commands (each is a no-op when it isn't legal) ----

  /** Begin a fresh run. Always allowed; abandons any run in progress. */
  newGame(): void {
    this.score = this.flowers = this.hops = this.dives = this.playSeconds = this.accumulator = 0;
    this.level = 1;
    this.lives = this.config.lives;
    this.loadLevel();
    // The platform clears the previous result on "ready". There is nothing to launch here, so play follows at once.
    this.setState("ready");
    this.setState("playing");
    this.events.emit("scoreChanged", { score: 0 });
    this.events.emit("livesChanged", { lives: this.lives });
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
    if (this.current !== "idle" && this.current !== "gameOver") this.finish();
  }

  /** Hop one cell. A hop asked for during the previous one waits for it to finish. */
  hop(direction: Direction): void {
    if (this.current !== "playing") return;
    if (this.hopWait > 0) this.queued = direction;
    else this.doHop(direction);
  }

  /** Go under water for a moment. Only in a canal. */
  dive(): void {
    if (this.current !== "playing" || this.diveLeft > 0 || this.diveWait > 0) return;
    if (this.laneAt(this.py).kind !== "canal") return;
    this.diveLeft = this.config.diveSeconds;
    this.dives += 1;
    this.fx.emit("dive", undefined);
  }

  // ---- simulation ----

  /** Advance by real elapsed seconds, in fixed steps so results don't depend on frame rate. `held` repeats hops. */
  advance(dtSeconds: number, held: Direction | null): void {
    const dt = Math.min(Math.max(dtSeconds, 0), MAX_FRAME);
    if (this.current === "lifeLost" || this.current === "levelComplete") {
      this.transitionLeft -= dt;
      if (this.transitionLeft <= 0) this.finishTransition();
      return;
    }
    if (this.current !== "playing") return;
    this.accumulator += dt;
    while (this.accumulator >= FIXED_STEP && this.current === "playing") {
      this.accumulator -= FIXED_STEP;
      this.step(FIXED_STEP, held);
    }
  }

  dispose(): void {
    this.events.clear();
    this.fx.clear();
  }

  private step(dt: number, held: Direction | null): void {
    this.playSeconds += dt;
    this.trafficTime += dt;
    this.hopWait = Math.max(0, this.hopWait - dt);
    this.updateDive(dt);

    if (this.hopWait === 0 && this.queued) {
      const next = this.queued;
      this.queued = null;
      this.doHop(next);
    } else this.repeatHeld(dt, held);
    if (this.current !== "playing") return; // the hop finished a level

    const lane = this.laneAt(this.py);
    if (lane.kind === "canal") this.px = this.clampX(this.px + lane.current * this.speedFactor * dt);
    this.updateMoisture(lane, dt);

    if (isHit(lane, this.px, this.trafficTime, this.speedFactor) && !this.diving) {
      this.loseLife(lane.kind === "canal" ? "boat" : "street");
    } else if (this.wet <= 0) this.loseLife("dry");
  }

  private updateDive(dt: number): void {
    if (this.diveLeft > 0) {
      this.diveLeft -= dt;
      if (this.diveLeft <= 0) this.surface();
    } else this.diveWait = Math.max(0, this.diveWait - dt);
  }

  private surface(): void {
    this.diveLeft = 0;
    this.diveWait = this.config.diveCooldown;
  }

  private updateMoisture(lane: Lane, dt: number): void {
    const m = this.config.moisture;
    const atHome = this.py === this.config.rows - 1;
    const landSeconds = Math.max(m.minLandSeconds, m.landSeconds - (this.level - 1) * m.lessPerLevel);
    const change = lane.kind === "canal" || atHome ? dt / m.refillSeconds : -dt / landSeconds;
    this.wet = Math.max(0, Math.min(1, this.wet + change));
  }

  private repeatHeld(dt: number, held: Direction | null): void {
    if (held !== this.lastHeld) {
      this.lastHeld = held;
      this.heldFor = 0;
    }
    if (!held) return;
    this.heldFor += dt;
    if (this.heldFor >= this.config.repeatDelay && this.hopWait === 0) {
      this.heldFor -= this.config.repeatInterval;
      this.doHop(held);
    }
  }

  private doHop(direction: Direction): void {
    this.look = direction;
    const [dx, dy] = STEP[direction];
    const x = this.clampX(this.px + dx);
    const row = Math.max(0, Math.min(this.config.rows - 1, this.py + dy));
    if (x === this.px && row === this.py) return;
    const wasInCanal = this.laneAt(this.py).kind === "canal";
    this.px = x;
    this.py = row;
    this.hopWait = this.config.hopSeconds;
    this.hops += 1;
    const inCanal = this.laneAt(row).kind === "canal";
    if (!inCanal && this.diving) this.surface();
    this.fx.emit(inCanal && !wasInCanal ? "splash" : "hop", undefined);
    if (row === 0) this.pick();
    else if (row === this.config.rows - 1 && this.carrying) this.deliver();
  }

  private pick(): void {
    if (this.carrying) return;
    const flower = this.flowerList.find((f) => f.state === "waiting" && Math.abs(f.x - this.px) <= 0.6);
    if (!flower) return;
    flower.state = "carried";
    this.fx.emit("pick", { x: flower.x });
  }

  private deliver(): void {
    const { score, flowersPerLevel, transitionSeconds } = this.config;
    this.flowerList.find((f) => f.state === "carried")!.state = "delivered";
    this.flowers += 1;
    const points = score.flower + Math.round(this.wet * score.moistureBonus);
    const levelDone = this.flowers % flowersPerLevel === 0;
    this.score += points + (levelDone ? score.level * this.level : 0);
    this.fx.emit("deliver", { x: this.px, points });
    this.events.emit("scoreChanged", { score: this.score });
    if (!levelDone) return;
    this.transitionLeft = transitionSeconds.levelComplete;
    this.setState("levelComplete");
    this.fx.emit("levelComplete", undefined);
  }

  private loseLife(reason: LossReason): void {
    this.lives -= 1;
    for (const f of this.flowerList) if (f.state === "carried") f.state = "waiting"; // back to the market
    this.events.emit("livesChanged", { lives: this.lives });
    this.transitionLeft = this.config.transitionSeconds.lifeLost;
    this.setState("lifeLost");
    this.fx.emit("lifeLost", { reason, x: this.px, row: this.py });
  }

  private finishTransition(): void {
    if (this.current === "lifeLost" && this.lives <= 0) return this.finish();
    if (this.current === "levelComplete") {
      this.level += 1;
      this.loadLevel();
    } else this.goHome();
    this.setState("playing");
  }

  private loadLevel(): void {
    this.lanes = layoutFor(this.level);
    this.trafficTime = 0;
    const { cols, flowersPerLevel } = this.config;
    // One flower in each third of the market, so they are never side by side.
    const third = cols / flowersPerLevel;
    this.flowerList = Array.from({ length: flowersPerLevel }, (_, i) => ({
      x: Math.floor(i * third + this.rng() * (third - 1)),
      state: "waiting",
    }));
    this.goHome();
  }

  private goHome(): void {
    this.px = Math.floor(this.config.cols / 2);
    this.py = this.config.rows - 1;
    this.look = "up";
    this.wet = 1;
    this.diveLeft = this.diveWait = this.hopWait = this.heldFor = 0;
    this.queued = this.lastHeld = null;
  }

  private clampX(x: number): number {
    return Math.max(0, Math.min(this.config.cols - 1, x));
  }

  private finish(): void {
    this.setState("gameOver");
    this.fx.emit("gameEnded", undefined);
    this.events.emit("gameEnded", { outcome: "gameOver", score: this.score, stats: this.getStats() });
  }

  private setState(to: GameStateId): void {
    const from = this.current;
    this.current = to;
    this.events.emit("stateChanged", { from, to });
  }
}
