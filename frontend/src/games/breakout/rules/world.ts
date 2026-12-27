import type { BreakoutConfig } from "../config";
import type { PowerUpId } from "../config/powerups";
import { buildPowerUpDefs } from "../powerups/definitions";
import { PowerUpManager } from "../powerups/manager";
import type { PowerUpKind, PowerUpTarget } from "../powerups/types";
import { clampSpeed, enforceMinVertical, withSpeed } from "./ballSpeed";
import { circleRect, clamp, rad, reflect } from "./geometry";
import { ballSpeedForLevel, buildBricks, paddleWidthForLevel, type Brick } from "./levels";
import { paddleBounceVelocity } from "./paddleBounce";
import { StuckTracker } from "./stuckTracker";

export type WorldEvent =
  | { type: "wall" }
  | { type: "paddle" }
  | { type: "brickHit"; brickId: number; destroyed: boolean; points: number; x: number; y: number; color: number }
  | { type: "explosion"; x: number; y: number }
  | { type: "laser" }
  | { type: "powerUpDropped"; id: PowerUpId; kind: PowerUpKind }
  | { type: "powerUpCollected"; id: PowerUpId; kind: PowerUpKind; durationSeconds: number | null }
  | { type: "powerUpExpired"; id: PowerUpId }
  | { type: "ballLost" }
  | { type: "levelCleared" };

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Resting on the paddle, waiting to be launched. */
  attached: boolean;
}

export interface Paddle {
  /** Centre x. */
  x: number;
  /** Top edge y. */
  y: number;
  w: number;
  h: number;
}

export interface Drop {
  id: number;
  type: PowerUpId;
  kind: PowerUpKind;
  x: number;
  y: number;
}

export interface Bolt {
  x: number;
  y: number;
}

/**
 * Pure simulation of paddle, balls, bricks, power-up capsules and laser bolts. No Phaser, no DOM,
 * no wall-clock: it only advances when told to, in fixed steps, so it is deterministic and unit-testable.
 */
export class BreakoutWorld implements PowerUpTarget {
  readonly paddle: Paddle;
  balls: Ball[] = [];
  bricks: Brick[] = [];
  drops: Drop[] = [];
  bolts: Bolt[] = [];
  level = 1;
  /** Target ball speed for the current level (rises slightly with each brick hit), before power-up scaling. */
  speed = 0;
  laserActive = false;
  readonly powerUps: PowerUpManager;

  private alive = 0;
  private paddleScale = 1;
  private speedScale = 1;
  private laserTimer = 0;
  private nextDropId = 0;
  private readonly stuck: StuckTracker;

  constructor(
    readonly config: BreakoutConfig,
    private readonly rng: () => number = Math.random,
  ) {
    this.paddle = { x: config.width / 2, y: config.paddle.y, w: config.paddle.width, h: config.paddle.height };
    this.stuck = new StuckTracker(config.antiStuckSeconds);
    this.powerUps = new PowerUpManager(this, buildPowerUpDefs(config.powerUps.effects));
  }

  /** The primary ball (the one that rests on the paddle). */
  get ball(): Ball {
    return this.balls[0];
  }

  get bricksRemaining(): number {
    return this.alive;
  }

  loadLevel(level: number): void {
    this.level = level;
    this.bricks = buildBricks(level, this.config);
    this.alive = this.bricks.length;
    this.speed = ballSpeedForLevel(level, this.config);
    this.resetBall();
  }

  /** Cancel effects and capsules, centre the paddle and rest a single ball on it. */
  resetBall(): void {
    this.powerUps.clear();
    this.drops = [];
    this.bolts = [];
    this.applyPaddleWidth();
    this.paddle.x = this.config.width / 2;
    this.balls = [{ x: 0, y: 0, vx: 0, vy: 0, attached: true }];
    this.stuck.reset();
    this.followPaddle();
  }

  launch(): void {
    const b = this.ball;
    if (!b?.attached) return;
    const angle = (this.rng() * 2 - 1) * rad(this.config.ball.maxLaunchAngleDeg);
    const s = this.effectiveSpeed();
    b.vx = s * Math.sin(angle);
    b.vy = -s * Math.cos(angle);
    b.attached = false;
  }

  setPaddleCenter(x: number): void {
    const half = this.paddle.w / 2;
    this.paddle.x = clamp(x, half, this.config.width - half);
    if (this.ball?.attached) this.followPaddle();
  }

  // ---- PowerUpTarget ----

  setPaddleScale(scale: number): void {
    this.paddleScale = scale;
    this.applyPaddleWidth();
  }

  setSpeedScale(scale: number): void {
    this.speedScale = scale;
    for (const b of this.balls) if (!b.attached) this.normalizeVelocity(b);
  }

  setLaser(on: boolean): void {
    this.laserActive = on;
    this.laserTimer = on ? 0.1 : 0;
    if (!on) this.bolts = [];
  }

  spawnExtraBalls(count: number): void {
    const source = this.balls.find((b) => !b.attached);
    if (!source) return;
    const room = Math.max(0, this.config.powerUps.maxBalls - this.balls.length);
    const heading = Math.atan2(source.vy, source.vx);
    for (let i = 0; i < Math.min(count, room); i++) {
      const offset = (i % 2 === 0 ? 1 : -1) * rad(22 + 10 * Math.floor(i / 2));
      const a = heading + offset;
      const s = this.effectiveSpeed();
      const ball: Ball = { x: source.x, y: source.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, attached: false };
      this.normalizeVelocity(ball);
      this.balls.push(ball);
    }
  }

  // ---- simulation ----

  /** Advance one fixed step. `axis` is keyboard direction: -1, 0 or 1. */
  step(dt: number, axis: number): WorldEvent[] {
    const events: WorldEvent[] = [];
    for (const id of this.powerUps.tick(dt)) events.push({ type: "powerUpExpired", id });

    if (axis !== 0) this.setPaddleCenter(this.paddle.x + axis * this.config.paddle.keyboardSpeed * dt);
    if (this.ball?.attached) return events;

    this.stuck.tick(dt);
    this.updateLaser(dt, events);
    this.updateDrops(dt, events);

    const lost: Ball[] = [];
    for (const b of this.balls) {
      this.stepBall(b, dt, events);
      if (b.y - this.config.ball.radius > this.config.height) lost.push(b);
    }
    if (lost.length) this.balls = this.balls.filter((b) => !lost.includes(b));

    if (this.alive === 0) events.push({ type: "levelCleared" });
    else if (this.balls.length === 0) events.push({ type: "ballLost" });
    return events;
  }

  private effectiveSpeed(): number {
    const { minSpeed, maxSpeed } = this.config.ball;
    return clampSpeed(this.speed * this.speedScale, minSpeed, maxSpeed);
  }

  private applyPaddleWidth(): void {
    const base = paddleWidthForLevel(this.level, this.config);
    this.paddle.w = Math.round(base * this.paddleScale);
    const half = this.paddle.w / 2;
    this.paddle.x = clamp(this.paddle.x, half, this.config.width - half);
    if (this.ball?.attached) this.followPaddle();
  }

  private followPaddle(): void {
    const b = this.ball;
    b.x = this.paddle.x;
    b.y = this.paddle.y - this.config.ball.radius;
  }

  private stepBall(b: Ball, dt: number, events: WorldEvent[]): void {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    this.collideWalls(b, events);
    this.collidePaddle(b, events);
    this.collideBricks(b, events);
  }

  private collideWalls(b: Ball, events: WorldEvent[]): void {
    const r = this.config.ball.radius;
    let hit = false;
    if (b.x - r < 0) {
      b.x = r;
      b.vx = Math.abs(b.vx);
      hit = true;
    } else if (b.x + r > this.config.width) {
      b.x = this.config.width - r;
      b.vx = -Math.abs(b.vx);
      hit = true;
    }
    if (b.y - r < 0) {
      b.y = r;
      b.vy = Math.abs(b.vy);
      hit = true;
    }
    if (hit) {
      this.normalizeVelocity(b);
      events.push({ type: "wall" });
    }
  }

  private collidePaddle(b: Ball, events: WorldEvent[]): void {
    const p = this.paddle;
    const col = circleRect(b.x, b.y, this.config.ball.radius, { x: p.x - p.w / 2, y: p.y, w: p.w, h: p.h });
    // Only a descending ball that is still above the paddle's midline bounces; otherwise it has slipped past.
    if (!col || b.vy <= 0 || b.y > p.y + p.h / 2) return;

    let offset = (b.x - p.x) / (p.w / 2);
    if (this.stuck.consumeNudge()) {
      // Break out of an unproductive rally with a noticeable but fair angle change.
      const sign = Math.abs(offset) > 0.1 ? Math.sign(offset) : this.rng() < 0.5 ? -1 : 1;
      offset = clamp(offset + sign * (0.25 + this.rng() * 0.15), -1, 1);
    }
    const v = paddleBounceVelocity(offset, this.effectiveSpeed(), this.config.ball.maxBounceAngleDeg);
    b.vx = v.vx;
    b.vy = v.vy;
    b.y = p.y - this.config.ball.radius - 0.01;
    events.push({ type: "paddle" });
  }

  private collideBricks(b: Ball, events: WorldEvent[]): void {
    const r = this.config.ball.radius;
    let best: { brick: Brick; nx: number; ny: number; depth: number } | null = null;
    for (const brick of this.bricks) {
      if (brick.hp <= 0) continue;
      const col = circleRect(b.x, b.y, r, brick.rect);
      if (col && (!best || col.depth > best.depth)) best = { brick, ...col };
    }
    if (!best) return;

    // Resolve only the deepest contact per step: avoids double-reflecting off two bricks at once.
    [b.vx, b.vy] = reflect(b.vx, b.vy, best.nx, best.ny);
    b.x += best.nx * best.depth;
    b.y += best.ny * best.depth;

    this.stuck.brickHit();
    this.speed = clampSpeed(this.speed + this.config.ball.hitSpeedGain, this.config.ball.minSpeed, this.config.ball.maxSpeed);
    this.damageBrick(best.brick, events);
    this.normalizeVelocity(b);
  }

  /** One hit of damage from any source (ball, laser, explosion). Handles points, drops and chain explosions. */
  private damageBrick(brick: Brick, events: WorldEvent[]): void {
    if (brick.hp <= 0) return;
    brick.hp -= 1;
    const destroyed = brick.hp <= 0;
    const x = brick.rect.x + brick.rect.w / 2;
    const y = brick.rect.y + brick.rect.h / 2;
    if (destroyed) this.alive -= 1;
    events.push({
      type: "brickHit", brickId: brick.id, destroyed, points: destroyed ? brick.type.points : 0, x, y, color: brick.type.color,
    });
    if (!destroyed) return;

    this.maybeDrop(x, y, events);
    if (brick.type.explosive) {
      events.push({ type: "explosion", x, y });
      const { width, height, gapX, gapY } = this.config.bricks;
      for (const other of this.bricks) {
        if (other.hp <= 0) continue;
        const dx = Math.abs(other.rect.x + other.rect.w / 2 - x);
        const dy = Math.abs(other.rect.y + other.rect.h / 2 - y);
        if (dx <= (width + gapX) * 1.01 && dy <= (height + gapY) * 1.01) this.damageBrick(other, events);
      }
    }
  }

  private maybeDrop(x: number, y: number, events: WorldEvent[]): void {
    if (this.rng() >= this.config.powerUps.dropChance) return;
    const def = this.powerUps.pick(this.rng());
    if (!def) return;
    this.drops.push({ id: this.nextDropId++, type: def.id, kind: def.kind, x, y });
    events.push({ type: "powerUpDropped", id: def.id, kind: def.kind });
  }

  private updateDrops(dt: number, events: WorldEvent[]): void {
    if (!this.drops.length) return;
    const { fallSpeed, capsuleWidth, capsuleHeight } = this.config.powerUps;
    const p = this.paddle;
    const keep: Drop[] = [];
    for (const d of this.drops) {
      d.y += fallSpeed * dt;
      const caught =
        Math.abs(d.x - p.x) <= (p.w + capsuleWidth) / 2 && d.y + capsuleHeight / 2 >= p.y && d.y - capsuleHeight / 2 <= p.y + p.h;
      if (caught) {
        const act = this.powerUps.activate(d.type);
        if (act) {
          for (const id of act.replaced) events.push({ type: "powerUpExpired", id });
          events.push({ type: "powerUpCollected", id: d.type, kind: d.kind, durationSeconds: act.def.durationSeconds });
        }
      } else if (d.y - capsuleHeight / 2 <= this.config.height) {
        keep.push(d);
      }
    }
    this.drops = keep;
  }

  private updateLaser(dt: number, events: WorldEvent[]): void {
    const cfg = this.config.powerUps;
    if (this.laserActive) {
      this.laserTimer -= dt;
      if (this.laserTimer <= 0) {
        this.laserTimer = cfg.laserIntervalSeconds;
        const inset = Math.min(8, this.paddle.w / 4);
        this.bolts.push({ x: this.paddle.x - this.paddle.w / 2 + inset, y: this.paddle.y });
        this.bolts.push({ x: this.paddle.x + this.paddle.w / 2 - inset, y: this.paddle.y });
        events.push({ type: "laser" });
      }
    }
    if (!this.bolts.length) return;
    const keep: Bolt[] = [];
    for (const bolt of this.bolts) {
      bolt.y -= cfg.laserBoltSpeed * dt;
      const target = this.bricks.find(
        (br) => br.hp > 0 && bolt.x >= br.rect.x && bolt.x <= br.rect.x + br.rect.w && bolt.y <= br.rect.y + br.rect.h && bolt.y >= br.rect.y - 8,
      );
      if (target) this.damageBrick(target, events);
      else if (bolt.y > 0) keep.push(bolt);
    }
    this.bolts = keep;
  }

  /** Re-apply the target speed and the no-flat-trajectory rule after any bounce. */
  private normalizeVelocity(b: Ball): void {
    [b.vx, b.vy] = withSpeed(b.vx, b.vy, this.effectiveSpeed());
    [b.vx, b.vy] = enforceMinVertical(b.vx, b.vy, this.config.ball.minVerticalAngleDeg);
  }
}
