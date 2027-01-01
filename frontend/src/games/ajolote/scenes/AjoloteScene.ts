import Phaser from "phaser";
import type { AjoloteEngine, Direction } from "../engine";
import { VEHICLE_LENGTH, type VehicleId } from "../rules/lanes";
import { SwipeTracker } from "../../core/swipes";

type Gfx = Phaser.GameObjects.Graphics;

const C = {
  street: 0x15152a, streetLine: 0x34345e, walk: 0x2a2246, walkTile: 0x382f5c, water: 0x07343f, ripple: 0x12606c,
  market: 0x1d3a2a, home: 0x3a1d3f, skin: 0xff9ec4, gill: 0xe0488b, eye: 0x1a1020, petal: 0xff9a1f, petalCore: 0xffd23f,
  leaf: 0x39ff88, clay: 0xb5563a, wet: 0x4fd8ff, dry: 0xff4466,
};
/** Body and accent colour per vehicle. */
const PAINT: Record<VehicleId, readonly [number, number]> = {
  bike: [0x39ff88, 0xe8e8ff],
  taxi: [0xff2bd6, 0xe8e8ff],
  van: [0x8f7bff, 0x2a2a5a],
  bus: [0x00b8c8, 0xffd23f],
  canoe: [0xb5763a, 0xffd23f],
  barge: [0xff6a3d, 0x39ff88],
};
const ANGLE: Record<Direction, number> = { up: 0, right: 90, down: 180, left: 270 };

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: number;
}
const BIT_SECONDS = 0.5;

/**
 * Thin Phaser layer: collects input, feeds the engine, draws its state and plays visual effects.
 * No rules live here, and no text either (all copy is rendered by React).
 */
export class AjoloteScene extends Phaser.Scene {
  private ground!: Gfx;
  private gfx!: Gfx;
  private hero!: Gfx;
  private keys!: Record<Direction, Phaser.Input.Keyboard.Key[]>;
  private lastPressed: Direction = "up";
  private groundLevel = 0;
  private shown = { x: 0, row: 0 };
  private bits: Bit[] = [];
  private clock = 0;
  private cleanup: Array<() => void> = [];
  private onVisibility = () => {
    if (document.hidden) this.engine.pause();
  };

  constructor(private readonly engine: AjoloteEngine) {
    super({ key: "ajolote" });
  }

  create(): void {
    this.ground = this.add.graphics();
    this.gfx = this.add.graphics();
    this.hero = this.add.graphics();
    this.shown = { ...this.engine.position };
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
    const dt = delta / 1000;
    this.engine.advance(dt, this.heldDirection());
    this.updateEffects(Math.min(dt, 0.05)); // cosmetic: real frame time
    this.draw();
  }

  // ---- input ----

  private attachKeyboard(): void {
    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    const key = (code: number) => kb.addKey(code, false);
    this.keys = { up: [key(K.UP), key(K.W)], down: [key(K.DOWN), key(K.S)], left: [key(K.LEFT), key(K.A)], right: [key(K.RIGHT), key(K.D)] };
    for (const direction of Object.keys(this.keys) as Direction[]) {
      for (const k of this.keys[direction]) {
        k.on("down", () => {
          this.lastPressed = direction;
          this.engine.hop(direction);
        });
      }
    }
    key(K.SPACE).on("down", () => this.engine.dive());

    // While the end screen is up the page has a text field; don't swallow its keys (Space, arrows).
    this.cleanup.push(
      this.engine.events.on("stateChanged", ({ to }) => {
        const active = to !== "gameOver";
        kb.enabled = active;
        if (active) kb.enableGlobalCapture();
        else {
          kb.resetKeys();
          kb.disableGlobalCapture();
        }
      }),
    );
  }

  private heldDirection(): Direction | null {
    const isHeld = (d: Direction) => this.keys[d].some((k) => k.isDown);
    if (isHeld(this.lastPressed)) return this.lastPressed;
    return (Object.keys(this.keys) as Direction[]).find(isHeld) ?? null;
  }

  private attachPointer(): void {
    const swipes = new SwipeTracker(this.engine.config.cell * 0.7);
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => swipes.down(p.worldX, p.worldY));
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      const direction = swipes.move(p.worldX, p.worldY);
      if (direction) this.engine.hop(direction);
    });
    const up = () => {
      if (swipes.up()) this.engine.dive();
    };
    this.input.on("pointerup", up);
    this.input.on("pointerupoutside", up);
  }

  // ---- effects ----

  private attachEffects(): void {
    const { engine } = this;
    const homeRow = engine.config.rows - 1;
    this.cleanup.push(
      engine.events.on("stateChanged", ({ to }) => {
        if (to === "playing" && engine.position.row === homeRow) this.shown = { ...engine.position }; // respawn: don't glide
        if (to === "ready") this.bits = [];
      }),
      engine.fx.on("splash", () => this.burst(engine.position.x, engine.position.row, C.wet, 10)),
      engine.fx.on("dive", () => this.burst(engine.position.x, engine.position.row, C.wet, 8)),
      engine.fx.on("pick", ({ x }) => this.burst(x, 0, C.petalCore, 10)),
      engine.fx.on("deliver", ({ x }) => this.burst(x, homeRow, C.petal, 22)),
      engine.fx.on("lifeLost", ({ reason, x, row }) => {
        this.burst(x, row, reason === "dry" ? C.petalCore : C.skin, 20);
        if (reason !== "dry") this.cameras.main.shake(180, 0.005);
      }),
      engine.fx.on("levelComplete", () => this.cameras.main.flash(250, 255, 154, 31, false)),
    );
  }

  private burst(x: number, row: number, color: number, count: number): void {
    const { cell } = this.engine.config;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 40 + Math.random() * 120;
      this.bits.push({ x: (x + 0.5) * cell, y: (row + 0.5) * cell, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, color });
    }
  }

  private updateEffects(dt: number): void {
    if (this.engine.state !== "paused") this.clock += dt;
    const { x, row } = this.engine.position;
    const glide = Math.min(1, dt * 24);
    this.shown.x += (x - this.shown.x) * glide;
    this.shown.row += (row - this.shown.row) * glide;
    for (const b of this.bits) {
      b.life += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    this.bits = this.bits.filter((b) => b.life < BIT_SECONDS);
  }

  // ---- drawing ----

  private draw(): void {
    const { engine } = this;
    const { cell, rows } = engine.config;
    const { level } = engine.getSnapshot();
    if (level !== this.groundLevel) this.drawGround(level ?? 1);

    const g = this.gfx;
    g.clear();
    for (let row = 1; row < rows - 1; row++) {
      const lane = engine.laneAt(row);
      if (lane.kind === "canal") this.drawRipples(g, row, lane.current);
      if (lane.vehicle) for (const x of engine.vehicles(row)) this.drawVehicle(g, lane.vehicle, x * cell, row * cell, Math.sign(lane.speed));
    }
    this.drawFlowers(g);
    this.drawHero();
    for (const b of this.bits) g.fillStyle(b.color, 1 - b.life / BIT_SECONDS).fillRect(b.x - 2, b.y - 2, 4, 4);
  }

  private drawGround(level: number): void {
    this.groundLevel = level;
    const { cols, rows, cell } = this.engine.config;
    const width = cols * cell;
    const g = this.ground;
    g.clear();
    for (let row = 0; row < rows; row++) {
      const y = row * cell;
      const kind = row === 0 ? "market" : row === rows - 1 ? "home" : this.engine.laneAt(row).kind;
      g.fillStyle(kind === "canal" ? C.water : C[kind], 1).fillRect(0, y, width, cell);
      if (kind === "walk") {
        g.fillStyle(C.walkTile, 1);
        for (let x = 0; x < width; x += cell / 2) g.fillRect(x + 2, y + 3, cell / 2 - 4, cell / 2 - 5).fillRect(x + 2, y + cell / 2 + 2, cell / 2 - 4, cell / 2 - 5);
      } else if (kind === "street" && this.engine.laneAt(row - 1).kind === "street") {
        g.fillStyle(C.streetLine, 1);
        for (let x = 8; x < width; x += cell) g.fillRect(x, y - 1, cell / 2, 2);
      } else if (kind === "market") {
        // Striped awning over the stalls
        for (let x = 0; x < width; x += 20) g.fillStyle((x / 20) % 2 ? 0xe8e8ff : 0xff2bd6, 0.8).fillRect(x, y, 20, 8).fillCircle(x + 10, y + 8, 10);
      }
    }
  }

  private drawRipples(g: Gfx, row: number, current: number): void {
    const { cell, cols } = this.engine.config;
    const width = cols * cell;
    g.fillStyle(C.ripple, 1);
    for (let i = 0; i < cols; i++) {
      const drift = (i * 53 + row * 31 + this.clock * current * cell) % width;
      g.fillRect(drift < 0 ? drift + width : drift, row * cell + 8 + ((i * 17) % 34), 14, 2);
    }
  }

  private drawVehicle(g: Gfx, id: VehicleId, x: number, y: number, direction: number): void {
    const { cell } = this.engine.config;
    const w = VEHICLE_LENGTH[id] * cell;
    const [body, accent] = PAINT[id];
    const front = (size: number, inset = 0) => (direction > 0 ? x + w - size - inset : x + inset);
    const back = (size: number, inset = 0) => (direction > 0 ? x + inset : x + w - size - inset);

    if (id === "canoe" || id === "barge") {
      g.fillStyle(body, 1).fillRect(x + 10, y + 9, w - 20, 32);
      g.fillTriangle(x + 10, y + 9, x + 10, y + 41, x, y + 25).fillTriangle(x + w - 10, y + 9, x + w - 10, y + 41, x + w, y + 25);
      g.fillStyle(0x000000, 0.25).fillRect(x + 14, y + 14, w - 28, 22);
      if (id === "canoe") g.fillStyle(accent, 1).fillCircle(x + w / 2, y + 25, 8);
      else for (let i = 0; i < 5; i++) g.fillStyle([accent, C.petalCore, 0xff2bd6][i % 3], 1).fillRect(x + 26 + i * ((w - 52) / 5), y + 12, (w - 52) / 5 - 3, 26);
      return;
    }
    if (id === "bike") {
      g.fillStyle(accent, 1).fillCircle(x + 11, y + 32, 8).fillCircle(x + w - 11, y + 32, 8);
      g.fillStyle(C.street, 1).fillCircle(x + 11, y + 32, 4).fillCircle(x + w - 11, y + 32, 4);
      g.fillStyle(body, 1).fillRect(x + 12, y + 24, w - 24, 4).fillCircle(x + w / 2, y + 13, 7);
      return;
    }
    g.fillStyle(0x000000, 0.5).fillRect(x + 8, y + 5, 10, 40).fillRect(x + w - 18, y + 5, 10, 40); // wheels
    g.fillStyle(body, 1).fillRect(x, y + 8, w, 34);
    g.fillStyle(0xffffff, 0.2).fillRect(x, y + 8, w, 4);
    if (id === "bus") {
      g.fillStyle(accent, 1).fillRect(x, y + 34, w, 4);
      g.fillStyle(C.street, 1);
      for (let wx = 12; wx < w - 20; wx += 24) g.fillRect(x + wx, y + 15, 16, 13);
    } else {
      g.fillStyle(accent, 1).fillRect(x + w * 0.28, y + 13, w * 0.44, 24);
      g.fillStyle(C.street, 1).fillRect(front(8, w * 0.22), y + 13, 8, 24);
    }
    g.fillStyle(C.petalCore, 1).fillRect(front(4), y + 11, 4, 7).fillRect(front(4), y + 32, 4, 7); // headlights
    g.fillStyle(C.dry, 1).fillRect(back(3), y + 11, 3, 7).fillRect(back(3), y + 32, 3, 7);
  }

  private drawMarigold(g: Gfx, x: number, y: number, r: number): void {
    g.fillStyle(C.petal, 1);
    for (let i = 0; i < 8; i++) g.fillCircle(x + Math.cos((i * Math.PI) / 4) * r * 0.65, y + Math.sin((i * Math.PI) / 4) * r * 0.65, r * 0.42);
    g.fillStyle(C.petalCore, 1).fillCircle(x, y, r * 0.45);
  }

  /** Flowers waiting in the market, and the altar at home with a pot per flower. */
  private drawFlowers(g: Gfx): void {
    const { cell, cols, rows, flowersPerLevel } = this.engine.config;
    const list = this.engine.flowersInLevel;
    for (const f of list) {
      if (f.state !== "waiting") continue;
      const x = (f.x + 0.5) * cell;
      g.fillStyle(C.leaf, 1).fillRect(x - 1.5, 30, 3, 16);
      this.drawMarigold(g, x, 29 + Math.sin(this.clock * 4 + f.x), 11);
    }
    const delivered = list.filter((f) => f.state === "delivered").length;
    const y = (rows - 1) * cell;
    for (let i = 0; i < flowersPerLevel; i++) {
      const x = cols * cell - 24 - i * 32;
      g.fillStyle(C.clay, 1).fillRect(x - 9, y + 30, 18, 14).fillRect(x - 11, y + 27, 22, 5);
      if (i < delivered) this.drawMarigold(g, x, y + 19, 10);
    }
  }

  /** The axolotl, drawn facing up and turned. Under water only its shadow shows. */
  private drawHero(): void {
    const { engine, hero: g } = this;
    const { cell } = engine.config;
    g.clear();
    if (engine.state === "lifeLost" || engine.state === "gameOver") return;
    const x = (this.shown.x + 0.5) * cell;
    const y = (this.shown.row + 0.5) * cell;
    g.setPosition(x, y).setAngle(ANGLE[engine.facing]).setAlpha(engine.diving ? 0.35 : 1);

    const sway = Math.sin(this.clock * 7) * 2;
    g.fillStyle(C.skin, 1);
    g.fillTriangle(-4, 9, 4, 9, sway * 1.5, 23); // tail
    g.fillRect(-12, 2, 5, 4).fillRect(7, 2, 5, 4).fillRect(-11, 10, 5, 4).fillRect(6, 10, 5, 4); // legs
    g.fillEllipse(0, 5, 15, 20);
    g.fillStyle(C.gill, 1); // three feathery gills on each side
    for (const side of [-1, 1]) {
      for (const [ex, ey] of [[17, -18], [20, -10], [17, -2]]) g.fillTriangle(side * 8, -12, side * 8, -6, side * ex, ey + sway * 0.5);
    }
    g.fillStyle(C.skin, 1).fillEllipse(0, -9, 23, 17);
    g.fillStyle(C.eye, 1).fillCircle(-7, -11, 2.2).fillCircle(7, -11, 2.2);
    if (engine.carrying) this.drawMarigold(g, 0, 5, 9);

    // Moisture bar, always level above the head
    const level = engine.moisture;
    const low = level < 0.3;
    if (low && Math.floor(this.clock * 8) % 2) return;
    this.gfx.fillStyle(0x000000, 0.7).fillRect(x - 19, y - 31, 38, 7);
    this.gfx.fillStyle(low ? C.dry : C.wet, 1).fillRect(x - 17, y - 29, 34 * level, 3);
  }
}
