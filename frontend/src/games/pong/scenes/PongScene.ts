import Phaser from "phaser";
import type { PongEngine } from "../engine";

const COLORS = { bg: 0x0a0a18, line: 0x3a3a70, player: 0x00f0ff, cpu: 0xff2bd6, ball: 0xffffff, playerDim: 0x0b7985, cpuDim: 0x8a1f78 };

/** Lit segments per digit: top, top right, bottom right, bottom, bottom left, top left, middle. */
const DIGITS = ["1111110", "0110000", "1101101", "1111001", "0110011", "1011011", "1011111", "1110000", "1111111", "1111011"];
const DIGIT = { w: 34, h: 60, t: 8, gap: 14 };
const TRAIL_LENGTH = 7;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: number;
}
const SPARK_SECONDS = 0.35;

/**
 * Thin Phaser layer: collects input, feeds the engine, draws its state and plays visual effects.
 * No rules live here. The match points are drawn as segment digits; any words are rendered by React.
 */
export class PongScene extends Phaser.Scene {
  private gfx!: Phaser.GameObjects.Graphics;
  private minusKeys: Phaser.Input.Keyboard.Key[] = [];
  private plusKeys: Phaser.Input.Keyboard.Key[] = [];
  private pendingPointer: number | null = null;
  private trail: Array<{ x: number; y: number }> = [];
  private sparks: Spark[] = [];
  private cleanup: Array<() => void> = [];
  private onVisibility = () => {
    if (document.hidden) this.engine.pause();
  };

  constructor(
    private readonly engine: PongEngine,
    /** Phones: the court stands on end, with the player at the bottom. */
    private readonly upright: boolean,
  ) {
    super({ key: "pong" });
  }

  create(): void {
    this.drawCourt();
    this.gfx = this.add.graphics();
    this.attachInput();
    this.attachEffects();

    document.addEventListener("visibilitychange", this.onVisibility);
    this.cleanup.push(() => document.removeEventListener("visibilitychange", this.onVisibility));
    const runCleanup = () => this.cleanup.splice(0).forEach((c) => c());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, runCleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, runCleanup);
  }

  update(_time: number, delta: number): void {
    const held = (keys: Phaser.Input.Keyboard.Key[]) => (keys.some((k) => k.isDown) ? 1 : 0);
    this.engine.advance(delta / 1000, { axis: held(this.plusKeys) - held(this.minusKeys), pointer: this.pendingPointer });
    this.pendingPointer = null;
    this.updateEffects(Math.min(delta / 1000, 0.05)); // cosmetic: real frame time
    this.draw();
  }

  // ---- court to screen ----

  private toScreen(along: number, across: number): { x: number; y: number } {
    return this.upright ? { x: across, y: this.engine.config.length - along } : { x: along, y: across };
  }

  /** A box centred on a court position. */
  private box(g: Phaser.GameObjects.Graphics, along: number, across: number, sizeAlong: number, sizeAcross: number): void {
    const { x, y } = this.toScreen(along, across);
    const w = this.upright ? sizeAcross : sizeAlong;
    const h = this.upright ? sizeAlong : sizeAcross;
    g.fillRect(x - w / 2, y - h / 2, w, h);
  }

  // ---- input ----

  private attachInput(): void {
    const kb = this.input.keyboard!;
    const { UP, DOWN, LEFT, RIGHT, W, A, S, D, SPACE } = Phaser.Input.Keyboard.KeyCodes;
    const keys = (codes: number[]) => codes.map((code) => kb.addKey(code, false));
    this.minusKeys = keys(this.upright ? [LEFT, A] : [UP, W]);
    this.plusKeys = keys(this.upright ? [RIGHT, D] : [DOWN, S]);
    kb.addKey(SPACE, false).on("down", () => this.engine.launch());

    // The paddle follows the mouse or finger. A click or tap also serves a waiting ball.
    const follow = (p: Phaser.Input.Pointer) => (this.pendingPointer = this.upright ? p.worldX : p.worldY);
    this.input.on("pointermove", follow);
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      follow(p);
      this.engine.launch();
    });

    // While the end screen is up the page has a text field; don't swallow its keys (Space, arrows).
    this.cleanup.push(
      this.engine.events.on("stateChanged", ({ to }) => {
        const active = to !== "gameOver" && to !== "victory";
        kb.enabled = active;
        if (active) kb.enableGlobalCapture();
        else {
          kb.resetKeys();
          kb.disableGlobalCapture();
        }
      }),
    );
  }

  // ---- effects ----

  private attachEffects(): void {
    const { length } = this.engine.config;
    this.cleanup.push(
      this.engine.events.on("stateChanged", ({ to }) => {
        if (to !== "ready") return;
        this.trail = [];
        this.sparks = [];
      }),
      this.engine.fx.on("paddle", ({ by, along, across }) => this.burst(along, across, COLORS[by], 8, 150)),
      this.engine.fx.on("point", ({ winner, across }) => {
        this.trail = [];
        this.burst(winner === "player" ? length : 0, across, COLORS[winner], 24, 320);
        if (winner === "cpu") this.cameras.main.shake(160, 0.004);
      }),
    );
  }

  private burst(along: number, across: number, color: number, count: number, speed: number): void {
    const { x, y } = this.toScreen(along, across);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, color });
    }
  }

  private updateEffects(dt: number): void {
    const { ball, state } = this.engine;
    if (state === "playing" && ball) {
      this.trail.unshift(this.toScreen(ball.along, ball.across));
      this.trail.length = Math.min(this.trail.length, TRAIL_LENGTH);
    }
    for (const s of this.sparks) {
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.sparks = this.sparks.filter((s) => s.life < SPARK_SECONDS);
  }

  // ---- drawing ----

  private drawCourt(): void {
    const { length, width } = this.engine.config;
    const g = this.add.graphics();
    g.fillStyle(COLORS.bg, 1);
    this.box(g, length / 2, width / 2, length, width);
    g.fillStyle(COLORS.line, 1);
    for (let across = 12; across < width; across += 24) this.box(g, length / 2, across, 4, 12); // dashed net
    this.box(g, length / 2, 2, length, 4); // side walls; the ends stay open
    this.box(g, length / 2, width - 2, length, 4);
  }

  private draw(): void {
    const { engine } = this;
    const { paddle, ball: b, length } = engine.config;
    const g = this.gfx;
    g.clear();

    this.drawPoints(g);

    const inset = paddle.margin + paddle.thickness / 2;
    for (const [along, across, color] of [
      [inset, engine.playerPosition, COLORS.player],
      [length - inset, engine.cpuPosition, COLORS.cpu],
    ] as const) {
      g.fillStyle(color, 0.25);
      this.box(g, along, across, paddle.thickness + 6, paddle.size + 6);
      g.fillStyle(color, 1);
      this.box(g, along, across, paddle.thickness, paddle.size);
    }

    const size = b.radius * 2;
    this.trail.forEach((p, i) => {
      g.fillStyle(COLORS.ball, 0.22 * (1 - i / TRAIL_LENGTH)).fillRect(p.x - b.radius, p.y - b.radius, size, size);
    });
    if (engine.ball) {
      g.fillStyle(COLORS.ball, 1);
      this.box(g, engine.ball.along, engine.ball.across, size, size);
    }

    for (const s of this.sparks) g.fillStyle(s.color, 1 - s.life / SPARK_SECONDS).fillRect(s.x - 2, s.y - 2, 4, 4);
  }

  /** Match points on each side of the net. */
  private drawPoints(g: Phaser.GameObjects.Graphics): void {
    const { length, width } = this.engine.config;
    const { player, cpu } = this.engine.points;
    if (this.upright) {
      // Against the right wall, above and below the net.
      this.drawNumber(g, cpu, width - 30, length / 2 - 30 - DIGIT.h, "right", COLORS.cpuDim);
      this.drawNumber(g, player, width - 30, length / 2 + 30, "right", COLORS.playerDim);
    } else {
      this.drawNumber(g, player, length / 2 - 50, 36, "right", COLORS.playerDim);
      this.drawNumber(g, cpu, length / 2 + 50, 36, "left", COLORS.cpuDim);
    }
  }

  /** `x` is the edge the number is aligned to. */
  private drawNumber(g: Phaser.GameObjects.Graphics, value: number, x: number, y: number, align: "left" | "right", color: number): void {
    const text = String(value);
    const total = text.length * DIGIT.w + (text.length - 1) * DIGIT.gap;
    let left = align === "left" ? x : x - total;
    g.fillStyle(color, 1);
    for (const char of text) {
      const { w, h, t } = DIGIT;
      const half = (h + t) / 2;
      const segments = [
        [0, 0, w, t],
        [w - t, 0, t, half],
        [w - t, h - half, t, half],
        [0, h - t, w, t],
        [0, h - half, t, half],
        [0, 0, t, half],
        [0, (h - t) / 2, w, t],
      ];
      segments.forEach(([sx, sy, sw, sh], i) => {
        if (DIGITS[Number(char)][i] === "1") g.fillRect(left + sx, y + sy, sw, sh);
      });
      left += w + DIGIT.gap;
    }
  }
}
