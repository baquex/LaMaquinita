import Phaser from "phaser";
import type { TetrisEngine } from "../engine";
import { GestureTracker, type GestureAction } from "../gestures";
import { COLS, ROWS } from "../rules/board";
import { shapeOf, type PieceId } from "../rules/pieces";

const COLORS = { bg: 0x0a0a18, well: 0x0d0d20, grid: 0x1a1a38, frame: 0xff2bd6, panel: 0x14142b, line: 0x2a2a5a, icon: 0x9a9ac8, progress: 0x39ff88 };
const PIECE_COLORS: Record<PieceId, number> = {
  I: 0x00f0ff,
  O: 0xffd23f,
  T: 0xc04dff,
  S: 0x39ff88,
  Z: 0xff4466,
  J: 0x2d8cff,
  L: 0xff9f2e,
};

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

const MAX_PARTICLES = 200;
const TRAIL_SECONDS = 0.18;

/**
 * Thin Phaser layer: collects input, feeds the engine, draws its state and plays visual effects.
 * No rules live here, and no text either (all copy is rendered by React).
 */
export class TetrisScene extends Phaser.Scene {
  private gfx!: Phaser.GameObjects.Graphics;
  private held!: Record<"left" | "right" | "down" | "a" | "d" | "s", Phaser.Input.Keyboard.Key>;
  private lastDirection: -1 | 1 = 1;
  private gestures!: GestureTracker;
  private particles: Particle[] = [];
  private trails: Array<{ x: number; top: number; bottom: number; color: number; life: number }> = [];
  private cleanup: Array<() => void> = [];
  private onVisibility = () => {
    if (document.hidden) this.engine.pause();
  };

  constructor(private readonly engine: TetrisEngine) {
    super({ key: "tetris" });
  }

  create(): void {
    this.drawBackdrop();
    this.gfx = this.add.graphics();
    this.gestures = new GestureTracker(this.engine.config.layout.cell);
    this.attachKeyboard();
    this.attachPointer();
    this.attachEffects();

    document.addEventListener("visibilitychange", this.onVisibility);
    this.cleanup.push(() => document.removeEventListener("visibilitychange", this.onVisibility));
    const runCleanup = () => this.cleanup.splice(0).forEach((c) => c());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, runCleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, runCleanup);
  }

  update(_time: number, delta: number): void {
    const left = this.held.left.isDown || this.held.a.isDown;
    const right = this.held.right.isDown || this.held.d.isDown;
    const axis = left && right ? this.lastDirection : (right ? 1 : 0) - (left ? 1 : 0);
    this.engine.advance(delta / 1000, { axis, softDrop: this.held.down.isDown || this.held.s.isDown });

    this.updateEffects(Math.min(delta / 1000, 0.05)); // cosmetic: real frame time
    this.draw();
  }

  // ---- input ----

  private attachKeyboard(): void {
    const kb = this.input.keyboard!;
    const { LEFT, RIGHT, DOWN, UP, A, D, S, W, X, Z, C, SHIFT, SPACE } = Phaser.Input.Keyboard.KeyCodes;
    const key = (code: number) => kb.addKey(code, false);
    this.held = { left: key(LEFT), right: key(RIGHT), down: key(DOWN), a: key(A), d: key(D), s: key(S) };

    // Key objects emit "down" once per press (not on the keyboard's own repeat), and no press is ever missed.
    const shift = (direction: -1 | 1) => () => {
      this.lastDirection = direction;
      this.engine.shift(direction);
    };
    for (const k of [this.held.left, this.held.a]) k.on("down", shift(-1));
    for (const k of [this.held.right, this.held.d]) k.on("down", shift(1));
    for (const code of [UP, W, X]) key(code).on("down", () => this.engine.rotate(1));
    key(Z).on("down", () => this.engine.rotate(-1));
    key(SPACE).on("down", () => this.engine.hardDrop());
    for (const code of [C, SHIFT]) key(code).on("down", () => this.engine.hold());

    // While the end screen is up the page has a text field; don't swallow its keys (Space, arrows).
    this.cleanup.push(
      this.engine.events.on("stateChanged", ({ to }) => {
        const playing = to !== "gameOver";
        kb.enabled = playing;
        if (playing) kb.enableGlobalCapture();
        else {
          kb.resetKeys();
          kb.disableGlobalCapture();
        }
      }),
    );
  }

  private attachPointer(): void {
    const serial = () => this.engine.pieceSerial;
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => this.gestures.down(p.worldX, p.worldY, p.event.timeStamp, serial()));
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => this.perform(this.gestures.move(p.worldX, p.worldY, serial())));
    const up = (p: Phaser.Input.Pointer) => this.perform(this.gestures.up(p.worldY, p.event.timeStamp, serial()));
    this.input.on("pointerup", up);
    this.input.on("pointerupoutside", up);
  }

  private perform(actions: GestureAction[]): void {
    for (const a of actions) {
      if (a.type === "shift") this.engine.shift(a.direction);
      else if (a.type === "softDrop") this.engine.softDropRow();
      else if (a.type === "hardDrop") this.engine.hardDrop();
      else {
        const { x, y, w, h } = this.engine.config.layout.hold;
        if (a.x >= x && a.x <= x + w && a.y >= y && a.y <= y + h) this.engine.hold();
        else this.engine.rotate(1);
      }
    }
  }

  // ---- effects ----

  private attachEffects(): void {
    const { cell, board } = this.engine.config.layout;
    this.cleanup.push(
      this.engine.events.on("stateChanged", ({ to }) => {
        if (to !== "ready") return;
        this.particles = [];
        this.trails = [];
      }),
      this.engine.fx.on("hardDrop", ({ piece, fromY }) => {
        if (piece.y === fromY) return;
        for (const [dx, dy] of shapeOf(piece.id, piece.rotation)) {
          const top = Math.max(0, fromY + dy);
          const bottom = Math.max(0, piece.y + dy);
          this.trails.push({ x: piece.x + dx, top, bottom, color: PIECE_COLORS[piece.id], life: 0 });
        }
      }),
      this.engine.fx.on("linesCleared", ({ rows }) => {
        for (const { y, squares } of rows) {
          squares.forEach((id, x) => {
            if (id) this.burst(board.x + (x + 0.5) * cell, board.y + (y + 0.5) * cell, PIECE_COLORS[id], 4);
          });
        }
        if (rows.length === 4) this.cameras.main.shake(200, 0.005);
      }),
      this.engine.fx.on("levelUp", () => this.cameras.main.flash(200, 57, 255, 136, false)),
    );
  }

  private burst(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 50 + Math.random() * 130;
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 0.35 + Math.random() * 0.35, color, size: 2 + Math.random() * 3,
      });
    }
  }

  private updateEffects(dt: number): void {
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
    for (const t of this.trails) t.life += dt;
    this.trails = this.trails.filter((t) => t.life < TRAIL_SECONDS);
  }

  // ---- drawing ----

  private drawBackdrop(): void {
    const { width, height, cell, board, hold, next, progress } = this.engine.config.layout;
    const w = COLS * cell;
    const h = ROWS * cell;
    const g = this.add.graphics();
    g.fillStyle(COLORS.bg, 1).fillRect(0, 0, width, height);
    g.fillStyle(COLORS.well, 1).fillRect(board.x, board.y, w, h);
    g.lineStyle(1, COLORS.grid, 1);
    for (let x = 1; x < COLS; x++) g.lineBetween(board.x + x * cell, board.y, board.x + x * cell, board.y + h);
    for (let y = 1; y < ROWS; y++) g.lineBetween(board.x, board.y + y * cell, board.x + w, board.y + y * cell);
    g.lineStyle(3, COLORS.frame, 0.9).strokeRect(board.x - 2, board.y - 2, w + 4, h + 4);
    for (const box of [hold, next, progress]) {
      g.fillStyle(COLORS.panel, 1).fillRect(box.x, box.y, box.w, box.h);
      g.lineStyle(2, COLORS.line, 1).strokeRect(box.x, box.y, box.w, box.h);
    }
    // Icons instead of words: two opposite arrows = swap (hold), one arrow pointing at the board = coming next.
    g.fillStyle(COLORS.icon, 1);
    const hx = hold.x + hold.w / 2;
    g.fillRect(hx - 8, hold.y + 11, 14, 2).fillTriangle(hx + 6, hold.y + 8, hx + 6, hold.y + 16, hx + 12, hold.y + 12);
    g.fillRect(hx - 6, hold.y + 19, 14, 2).fillTriangle(hx - 6, hold.y + 16, hx - 6, hold.y + 24, hx - 12, hold.y + 20);
    const nx = next.x + next.w / 2;
    g.fillRect(nx - 4, next.y + 15, 14, 2).fillTriangle(nx - 4, next.y + 11, nx - 4, next.y + 21, nx - 12, next.y + 16);
  }

  private draw(): void {
    const { engine } = this;
    const { cell, board: origin, hold, next, progress } = engine.config.layout;
    const g = this.gfx;
    g.clear();

    this.drawProgress(g, progress);
    if (engine.state === "paused") return; // hide the pieces: pausing isn't extra time to think

    if (engine.held) this.drawPreview(g, engine.held, hold.x + hold.w / 2, hold.y + 66, engine.canHold ? 1 : 0.35);
    engine.next.forEach((id, i) => this.drawPreview(g, id, next.x + next.w / 2, next.y + 64 + i * 78, i === 0 ? 1 : 0.75));

    const clearing = new Set(engine.clearingRows);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const id = engine.board.at(x, y);
        if (id) this.drawBlock(g, origin.x + x * cell, origin.y + y * cell, cell, PIECE_COLORS[id], clearing.has(y) ? 1 - engine.clearProgress : 1);
      }
    }
    for (const y of clearing) {
      g.fillStyle(0xffffff, 0.85 * (1 - engine.clearProgress)).fillRect(origin.x, origin.y + y * cell, COLS * cell, cell);
    }

    for (const t of this.trails) {
      g.fillStyle(t.color, 0.3 * (1 - t.life / TRAIL_SECONDS)).fillRect(origin.x + t.x * cell, origin.y + t.top * cell, cell, (t.bottom - t.top) * cell);
    }

    const { piece, ghostY } = engine;
    if (piece && ghostY !== null) {
      const color = PIECE_COLORS[piece.id];
      for (const [dx, dy] of shapeOf(piece.id, piece.rotation)) {
        const px = origin.x + (piece.x + dx) * cell;
        if (ghostY + dy >= 0) g.lineStyle(2, color, 0.5).strokeRect(px + 3, origin.y + (ghostY + dy) * cell + 3, cell - 6, cell - 6);
      }
      for (const [dx, dy] of shapeOf(piece.id, piece.rotation)) {
        if (piece.y + dy >= 0) this.drawBlock(g, origin.x + (piece.x + dx) * cell, origin.y + (piece.y + dy) * cell, cell, color, 1);
      }
    }

    for (const p of this.particles) {
      g.fillStyle(p.color, 1 - p.life / p.max).fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }

  private drawBlock(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, color: number, alpha: number): void {
    const edge = Math.max(2, Math.round(size / 9));
    const s = size - 2;
    g.fillStyle(color, alpha).fillRect(x + 1, y + 1, s, s);
    g.fillStyle(0xffffff, 0.35 * alpha).fillRect(x + 1, y + 1, s, edge).fillRect(x + 1, y + 1, edge, s);
    g.fillStyle(0x000000, 0.3 * alpha).fillRect(x + 1, y + 1 + s - edge, s, edge).fillRect(x + 1 + s - edge, y + 1, edge, s);
  }

  private drawPreview(g: Phaser.GameObjects.Graphics, id: PieceId, cx: number, cy: number, alpha: number): void {
    const size = Math.round(this.engine.config.layout.cell * 0.75);
    const cells = shapeOf(id, 0);
    const xs = cells.map(([x]) => x);
    const ys = cells.map(([, y]) => y);
    const left = cx - ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * size;
    const top = cy - ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * size;
    for (const [x, y] of cells) this.drawBlock(g, left + x * size, top + y * size, size, PIECE_COLORS[id], alpha);
  }

  /** One segment per line needed for the next level. */
  private drawProgress(g: Phaser.GameObjects.Graphics, box: { x: number; y: number; w: number; h: number }): void {
    const total = this.engine.config.linesPerLevel;
    const step = (box.w - 8) / total;
    for (let i = 0; i < total; i++) {
      g.fillStyle(COLORS.progress, i < this.engine.linesIntoLevel ? 1 : 0.12).fillRect(box.x + 5 + i * step, box.y + 6, step - 2, box.h - 12);
    }
  }
}
