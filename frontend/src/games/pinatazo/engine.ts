import { Emitter } from "../core/emitter";
import type { GameEvents, GameSnapshot, GameStateId, GameStats } from "../core/types";
import { DEFAULT_CONFIG, waveFor, type PinatazoConfig } from "./config";
import type { PinatazoFx } from "./fx";
import { pickType, pinataPosition, type Pinata } from "./rules/pinatas";

export interface PinatazoInput {
  /** Keyboard direction: -1, 0, 1. */
  axis: number;
  /** Where the mouse or finger wants the player to go, or null. */
  targetX: number | null;
  fire: boolean;
}

export interface Shot {
  x: number;
  y: number;
}
export interface Candy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
}
export type Firecracker = Shot;

export const FIXED_STEP = 1 / 120;
const MAX_FRAME = 0.1;
const CANDY_COLORS = 4;

const near = (ax: number, ay: number, bx: number, by: number, distance: number) => Math.hypot(ax - bx, ay - by) <= distance;

/** All the rules and state with no Phaser/DOM. Endless: it finishes when the lives run out. */
export class PinatazoEngine {
  /** Platform-facing events (React listens). */
  readonly events = new Emitter<GameEvents>();
  /** Presentation events (scene + sound listen). */
  readonly fx = new Emitter<PinatazoFx>();
  pinatas: Pinata[] = [];
  shots: Shot[] = [];
  candies: Candy[] = [];
  firecrackers: Firecracker[] = [];
  private current: GameStateId = "idle";
  private px: number;
  private toSpawn = 0;
  private spawnLeft = 0;
  private reload = 0;
  private safeLeft = 0;
  private transitionLeft = 0;
  private accumulator = 0;

  private score = 0;
  private lives: number;
  private level = 1;
  private levelsCompleted = 0;
  private broken = 0;
  private caught = 0;
  private streak = 0;
  private bestStreak = 0;
  private playSeconds = 0;

  constructor(
    readonly config: PinatazoConfig = DEFAULT_CONFIG,
    private readonly rng: () => number = Math.random,
  ) {
    this.px = config.width / 2;
    this.lives = config.lives;
  }

  // ---- queries ----

  get state(): GameStateId {
    return this.current;
  }
  get playerX(): number {
    return this.px;
  }
  /** Just lost a life: nothing can hurt the player for a moment. */
  get safe(): boolean {
    return this.safeLeft > 0;
  }
  get multiplier(): number {
    return Math.min(this.config.maxMultiplier, 1 + Math.floor(this.streak / this.config.streakStep));
  }
  getScore(): number {
    return this.score;
  }
  getStats(): GameStats {
    return {
      level: this.level,
      levelsCompleted: this.levelsCompleted,
      broken: this.broken,
      candies: this.caught,
      bestStreak: this.bestStreak,
      timeSeconds: Math.round(this.playSeconds),
    };
  }
  getSnapshot(): GameSnapshot {
    return { state: this.current, score: this.score, lives: this.lives, level: this.level };
  }

  // ---- commands (each is a no-op when it isn't legal) ----

  /** Begin a fresh run. Always allowed; abandons any run in progress. */
  newGame(): void {
    this.score = this.levelsCompleted = this.broken = this.caught = this.streak = this.bestStreak = 0;
    this.playSeconds = this.accumulator = this.safeLeft = 0;
    this.level = 1;
    this.lives = this.config.lives;
    this.px = this.config.width / 2;
    this.pinatas = [];
    this.startWave();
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

  // ---- simulation ----

  /** Advance by real elapsed seconds, in fixed steps so results don't depend on frame rate. */
  advance(dtSeconds: number, input: PinatazoInput): void {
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
      this.step(FIXED_STEP, input);
    }
  }

  dispose(): void {
    this.events.clear();
    this.fx.clear();
  }

  private step(dt: number, input: PinatazoInput): void {
    this.playSeconds += dt;
    this.safeLeft = Math.max(0, this.safeLeft - dt);
    this.movePlayer(dt, input);
    this.shoot(dt, input.fire);
    this.spawn(dt);
    this.moveShots(dt);
    this.moveCandies(dt);
    if (this.movePinatas(dt) || this.moveFirecrackers(dt)) return this.loseLife();
    if (this.toSpawn === 0 && !this.pinatas.length && !this.candies.length && !this.firecrackers.length) this.completeLevel();
  }

  private movePlayer(dt: number, { axis, targetX }: PinatazoInput): void {
    const { width, player } = this.config;
    const reach = player.speed * dt;
    const move = axis !== 0 ? axis * reach : targetX === null ? 0 : Math.max(-reach, Math.min(reach, targetX - this.px));
    this.px = Math.max(player.halfWidth, Math.min(width - player.halfWidth, this.px + move));
  }

  private shoot(dt: number, fire: boolean): void {
    this.reload = Math.max(0, this.reload - dt);
    if (!fire || this.reload > 0) return;
    this.reload = this.config.shot.interval;
    this.shots.push({ x: this.px, y: this.config.roofY - 48 });
    this.fx.emit("shoot", undefined);
  }

  private spawn(dt: number): void {
    if (this.toSpawn === 0) return;
    this.spawnLeft -= dt;
    if (this.spawnLeft > 0) return;
    const wave = waveFor(this.level);
    const { width, pinata, types } = this.config;
    const id = pickType(types, this.level, this.rng());
    this.toSpawn -= 1;
    this.spawnLeft = wave.spawnSeconds;
    this.pinatas.push({
      id,
      anchorX: pinata.margin + this.rng() * (width - 2 * pinata.margin),
      rope: -pinata.radius,
      phase: this.rng() * Math.PI * 2,
      hitsLeft: types[id].hits,
      fuse: wave.fuseSeconds,
    });
  }

  private moveShots(dt: number): void {
    const { shot, pinata, firecracker } = this.config;
    for (const s of this.shots) s.y -= shot.speed * dt;
    this.shots = this.shots.filter((s) => {
      if (s.y < 0) return false;
      const cracker = this.firecrackers.findIndex((f) => near(f.x, f.y, s.x, s.y, firecracker.radius + shot.radius + 2));
      if (cracker >= 0) {
        this.firecrackers.splice(cracker, 1);
        this.fx.emit("fizzle", { x: s.x, y: s.y });
        return false;
      }
      const target = this.pinatas.find((p) => {
        const at = pinataPosition(p, this.config);
        return near(at.x, at.y, s.x, s.y, pinata.radius + shot.radius);
      });
      if (!target) return true;
      this.hit(target);
      return false;
    });
  }

  private hit(p: Pinata): void {
    const at = pinataPosition(p, this.config);
    p.hitsLeft -= 1;
    if (p.hitsLeft > 0) return this.fx.emit("hit", { ...at, id: p.id });
    this.pinatas = this.pinatas.filter((other) => other !== p);
    this.broken += 1;
    const { points, candies } = this.config.types[p.id];
    for (let i = 0; i < candies; i++) {
      this.candies.push({
        ...at,
        vx: (this.rng() * 2 - 1) * 75,
        vy: -60 - this.rng() * 110,
        color: Math.floor(this.rng() * CANDY_COLORS),
      });
    }
    this.fx.emit("break", { ...at, id: p.id });
    this.addScore(points);
  }

  private moveCandies(dt: number): void {
    const { candy, width, roofY, player, candyPoints } = this.config;
    this.candies = this.candies.filter((c) => {
      c.vy = Math.min(candy.maxFall, c.vy + candy.gravity * dt);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < candy.radius || c.x > width - candy.radius) {
        c.vx = -c.vx;
        c.x = Math.max(candy.radius, Math.min(width - candy.radius, c.x));
      }
      if (c.y > roofY - 44 && c.y < roofY && Math.abs(c.x - this.px) <= player.halfWidth + candy.radius + 4) {
        this.caught += 1;
        this.addScore(candyPoints * this.multiplier);
        this.streak += 1;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        this.fx.emit("catch", { x: c.x, y: c.y, multiplier: this.multiplier });
        return false;
      }
      if (c.y < roofY) return true;
      if (this.streak >= this.config.streakStep) this.fx.emit("streakLost", undefined);
      this.streak = 0;
      return false;
    });
  }

  /** Returns true if one landed on the roof. */
  private movePinatas(dt: number): boolean {
    const { pinata, roofY } = this.config;
    const wave = waveFor(this.level);
    for (const p of this.pinatas) {
      p.rope += wave.descent * dt;
      p.phase += pinata.swingRate * dt;
      if (p.id !== "devil") continue;
      p.fuse -= dt;
      const at = pinataPosition(p, this.config);
      if (p.fuse > 0 || at.y > roofY - 150) continue; // too low to give a fair chance to dodge
      p.fuse = wave.fuseSeconds;
      this.firecrackers.push({ x: at.x, y: at.y + pinata.radius });
    }
    const landed = this.pinatas.find((p) => pinataPosition(p, this.config).y + pinata.radius >= roofY);
    if (!landed) return false;
    this.pinatas = this.pinatas.filter((p) => p !== landed);
    return true;
  }

  /** Returns true if one hit the player. */
  private moveFirecrackers(dt: number): boolean {
    const { firecracker, roofY, player } = this.config;
    let hurt = false;
    this.firecrackers = this.firecrackers.filter((f) => {
      f.y += firecracker.speed * dt;
      if (!this.safe && f.y > roofY - 38 && Math.abs(f.x - this.px) <= player.halfWidth - 6 + firecracker.radius) hurt = true;
      return f.y < roofY;
    });
    return hurt;
  }

  private loseLife(): void {
    this.lives -= 1;
    this.streak = 0;
    this.events.emit("livesChanged", { lives: this.lives });
    this.transitionLeft = this.config.transitionSeconds.lifeLost;
    this.setState("lifeLost");
    this.fx.emit("lifeLost", { x: this.px, y: this.config.roofY - 24 });
  }

  private completeLevel(): void {
    this.levelsCompleted += 1;
    this.addScore(this.config.levelPoints * this.level);
    this.transitionLeft = this.config.transitionSeconds.levelComplete;
    this.setState("levelComplete");
    this.fx.emit("levelComplete", undefined);
  }

  private finishTransition(): void {
    if (this.current === "levelComplete") {
      this.level += 1;
      this.startWave();
    } else {
      if (this.lives <= 0) return this.finish();
      // A fair restart: clear the air and pull the lowest piñatas back up.
      this.clearAir();
      for (const p of this.pinatas) p.rope = Math.min(p.rope, this.config.roofY * 0.45);
      this.safeLeft = this.config.player.safeSeconds;
    }
    this.setState("playing");
  }

  private startWave(): void {
    this.clearAir();
    this.toSpawn = waveFor(this.level).count;
    this.spawnLeft = 0.5;
    this.reload = 0;
  }

  private clearAir(): void {
    this.shots = [];
    this.candies = [];
    this.firecrackers = [];
  }

  private addScore(points: number): void {
    this.score += points;
    this.events.emit("scoreChanged", { score: this.score });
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
