import Phaser from "phaser";
import type { PowerUpId } from "../config/powerups";
import type { BreakoutEngine } from "../engine";
import type { Brick } from "../rules/levels";

const COLORS = { bg: 0x0a0a18, grid: 0x14142b, wall: 0xff2bd6, paddle: 0x00f0ff, ball: 0xffffff, good: 0x2d8cff, bad: 0xff4466 };

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: number;
  size: number;
}

const MAX_PARTICLES = 220;

/**
 * Thin Phaser layer: collects input, feeds the engine, draws its state and plays visual effects.
 * No rules live here, and no text either (all copy is rendered by React).
 */
export class BreakoutScene extends Phaser.Scene {
  private gfx!: Phaser.GameObjects.Graphics;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: { a: Phaser.Input.Keyboard.Key; d: Phaser.Input.Keyboard.Key };
  private pendingPointerX: number | null = null;
  private particles: Particle[] = [];
  private cleanup: Array<() => void> = [];
  private onVisibility = () => {
    if (document.hidden) this.engine.pause();
  };

  constructor(private readonly engine: BreakoutEngine) {
    super({ key: "breakout" });
  }

  create(): void {
    const { width, height } = this.engine.config;
    // Static backdrop: faint grid + wall glow.
    const bg = this.add.graphics();
    bg.fillStyle(COLORS.bg, 1).fillRect(0, 0, width, height);
    bg.lineStyle(1, COLORS.grid, 1);
    for (let x = 0; x <= width; x += 32) bg.lineBetween(x, 0, x, height);
    for (let y = 0; y <= height; y += 32) bg.lineBetween(0, y, width, y);
    bg.lineStyle(3, COLORS.wall, 0.9).strokeRect(1.5, 1.5, width - 3, height - 3);

    this.gfx = this.add.graphics();

    const kb = this.input.keyboard!;
    this.cursors = kb.createCursorKeys();
    this.keys = {
      a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
    // Event-based (not polled) so even a very short tap can't be missed between frames.
    kb.on("keydown-SPACE", () => this.engine.launch());

    // Mouse follows the pointer; touch follows the finger. Tapping/clicking launches a waiting ball.
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => (this.pendingPointerX = p.worldX));
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      this.pendingPointerX = p.worldX;
      this.engine.launch();
    });

    // While the end screen is up the page has a text field; don't swallow its keys (e.g. Space).
    this.cleanup.push(
      this.engine.events.on("stateChanged", ({ to }) => {
        const active = to !== "gameOver" && to !== "victory";
        kb.enabled = active;
        if (active) kb.enableGlobalCapture();
        else {
          kb.resetKeys();
          kb.disableGlobalCapture();
        }
        if (to === "ready") this.particles = [];
      }),
    );

    this.attachEffects();

    document.addEventListener("visibilitychange", this.onVisibility);
    this.cleanup.push(() => document.removeEventListener("visibilitychange", this.onVisibility));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup.forEach((c) => c()));
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.cleanup.forEach((c) => c()));
  }

  update(_time: number, delta: number): void {
    const left = this.cursors.left.isDown || this.keys.a.isDown;
    const right = this.cursors.right.isDown || this.keys.d.isDown;
    const axis = (right ? 1 : 0) - (left ? 1 : 0);

    this.engine.advance(delta / 1000, { axis, pointerX: this.pendingPointerX });
    this.pendingPointerX = null;

    // Cosmetic effects use real frame time (they don't affect the simulation).
    this.updateParticles(Math.min(delta / 1000, 0.05));
    this.draw();
  }

  // ---- effects ----

  private attachEffects(): void {
    const fx = this.engine.fx;
    this.cleanup.push(
      fx.on("brickHit", ({ x, y, color, destroyed }) => this.burst(x, y, color, destroyed ? 12 : 3, destroyed ? 140 : 70)),
      fx.on("explosion", ({ x, y }) => {
        this.burst(x, y, 0xffa31a, 28, 260);
        this.cameras.main.shake(180, 0.004);
      }),
      fx.on("paddle", () => {
        const p = this.engine.world.ball;
        if (p) this.burst(p.x, this.engine.world.paddle.y, COLORS.paddle, 4, 80);
      }),
      fx.on("powerUpCollected", ({ kind }) => {
        const w = this.engine.world;
        this.burst(w.paddle.x, w.paddle.y, kind === "good" ? COLORS.good : COLORS.bad, 16, 160);
      }),
      fx.on("lifeLost", () => {
        this.cameras.main.shake(260, 0.008);
        const w = this.engine.world;
        this.burst(w.paddle.x, w.paddle.y, 0xff4466, 20, 200);
      }),
      fx.on("levelComplete", () => this.cameras.main.flash(300, 255, 255, 255, false)),
    );
  }

  private burst(x: number, y: number, color: number, count: number, speed: number): void {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.35 + Math.random() * 0.35, color, size: 2 + Math.random() * 2,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
  }

  // ---- drawing ----

  private draw(): void {
    const { world, state } = this.engine;
    const g = this.gfx;
    g.clear();

    for (const b of world.bricks) if (b.hp > 0) this.drawBrick(g, b);

    this.drawPaddle(g);

    for (const bolt of world.bolts) {
      g.fillStyle(0x39ff88, 0.35).fillRect(bolt.x - 3, bolt.y - 6, 6, 18);
      g.fillStyle(0xffffff, 1).fillRect(bolt.x - 1, bolt.y - 4, 2, 14);
    }

    for (const d of world.drops) this.drawCapsule(g, d.x, d.y, d.type, d.kind === "good");

    if (state !== "lifeLost") {
      const r = this.engine.config.ball.radius;
      for (const b of world.balls) {
        if (!b.attached) {
          // Short fading trail opposite to the direction of travel.
          const m = Math.hypot(b.vx, b.vy) || 1;
          for (let i = 1; i <= 4; i++) {
            g.fillStyle(COLORS.ball, 0.2 - i * 0.04).fillCircle(b.x - (b.vx / m) * i * 5, b.y - (b.vy / m) * i * 5, r - i * 0.8);
          }
        }
        g.fillStyle(COLORS.ball, 0.25).fillCircle(b.x, b.y, r + 4);
        g.fillStyle(COLORS.ball, 1).fillCircle(b.x, b.y, r);
      }
    }

    for (const p of this.particles) {
      g.fillStyle(p.color, 1 - p.life / p.max).fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }

  private drawBrick(g: Phaser.GameObjects.Graphics, b: Brick): void {
    const { x, y, w, h } = b.rect;
    const damaged = b.hp < b.type.hits;
    g.fillStyle(b.type.color, damaged ? 0.6 : 1).fillRect(x, y, w, h);
    g.fillStyle(0xffffff, 0.35).fillRect(x, y, w, 3); // highlight
    g.fillStyle(0x000000, 0.3).fillRect(x, y + h - 3, w, 3); // shade
    if (b.type.id === "gold" && !damaged) g.lineStyle(2, 0xffffff, 0.8).strokeRect(x + 1, y + 1, w - 2, h - 2);
    if (b.type.id === "silver") {
      // Rivets; fewer remain as the armour wears down.
      g.fillStyle(0x4a5266, 1);
      for (let i = 0; i < b.hp; i++) g.fillRect(x + 6 + i * 14, y + h / 2 - 2, 4, 4);
    }
    if (b.type.explosive) {
      g.fillStyle(0xffd23f, 1).fillRect(x + w / 2 - 2, y + 4, 4, h - 10).fillRect(x + w / 2 - 2, y + h - 6, 4, 3); // "!" mark
    }
  }

  private drawPaddle(g: Phaser.GameObjects.Graphics): void {
    const w = this.engine.world;
    const p = w.paddle;
    const tint = w.laserActive ? 0x39ff88 : COLORS.paddle;
    g.fillStyle(tint, 0.25).fillRect(p.x - p.w / 2 - 3, p.y - 3, p.w + 6, p.h + 6);
    g.fillStyle(tint, 1).fillRect(p.x - p.w / 2, p.y, p.w, p.h);
    g.fillStyle(0xffffff, 0.6).fillRect(p.x - p.w / 2, p.y, p.w, 3);
    if (w.laserActive) {
      g.fillStyle(0xffffff, 1).fillRect(p.x - p.w / 2 + 2, p.y - 5, 4, 5).fillRect(p.x + p.w / 2 - 6, p.y - 5, 4, 5); // cannons
    }
  }

  /** Capsule: blue = good, red = bad. Each effect has its own glyph so colour is not the only cue. */
  private drawCapsule(g: Phaser.GameObjects.Graphics, x: number, y: number, id: PowerUpId, good: boolean): void {
    const { capsuleWidth: w, capsuleHeight: h } = this.engine.config.powerUps;
    const c = good ? COLORS.good : COLORS.bad;
    g.fillStyle(c, 0.3).fillRect(x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6);
    g.fillStyle(c, 1).fillRect(x - w / 2, y - h / 2, w, h);
    g.lineStyle(2, 0xffffff, 0.9).strokeRect(x - w / 2, y - h / 2, w, h);
    g.fillStyle(0xffffff, 1);
    switch (id) {
      case "paddleLarge": // ◄ ►
        g.fillTriangle(x - 12, y, x - 5, y - 4, x - 5, y + 4).fillTriangle(x + 12, y, x + 5, y - 4, x + 5, y + 4);
        break;
      case "paddleSmall": // ► ◄
        g.fillTriangle(x - 5, y, x - 12, y - 4, x - 12, y + 4).fillTriangle(x + 5, y, x + 12, y - 4, x + 12, y + 4);
        break;
      case "laser": // ▲
        g.fillTriangle(x, y - 5, x - 5, y + 4, x + 5, y + 4);
        break;
      case "multiball": // ● ● ●
        g.fillCircle(x - 8, y, 2.5).fillCircle(x, y, 2.5).fillCircle(x + 8, y, 2.5);
        break;
      case "ballFast": // » »
        g.fillTriangle(x - 8, y - 4, x - 8, y + 4, x - 1, y).fillTriangle(x, y - 4, x, y + 4, x + 7, y);
        break;
    }
  }
}
