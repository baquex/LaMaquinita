import Phaser from "phaser";
import { SwipeTracker, type Direction } from "../../core/swipes";
import type { Cat, XoloEngine } from "../engine";
import type { Temper } from "../rules/cats";
import type { Tile } from "../rules/street";

type Gfx = Phaser.GameObjects.Graphics;

const C = {
  ground: 0x2b2230, pebble: 0x3b3040, crumb: 0xf2d9a0, chile: 0xe5322d, chileLight: 0xff8a70, stem: 0x4caf50,
  dog: 0x6f6a86, dogDark: 0x4a465e, scarf: 0x1fc8b4, ink: 0x120d18, white: 0xf7f0e6, flame: 0xff8a1f, flameCore: 0xffe066,
  box: 0xa9774a, boxDark: 0x7a5232, scared: 0xcfc8d8, dust: 0xb8a99a,
};
/** Stall awnings: cloth and stripe. */
const CLOTH = [[0x8e2f5c, 0xa84a75], [0x23635f, 0x31807a], [0x8a5a1e, 0xa87430], [0x443a86, 0x5a4fa3]];
const COATS: Record<Temper, { fur: number; mark: number; eye: number }> = {
  chaser: { fur: 0x1c1822, mark: 0x3a3246, eye: 0xffe066 },
  ambusher: { fur: 0xe9dcc3, mark: 0x6b4a35, eye: 0x4fb3ff },
  cutter: { fur: 0xd9782d, mark: 0x9c4a14, eye: 0x7dff8a },
  drifter: { fur: 0xf4efe8, mark: 0x8a8a94, eye: 0xff9ad5 },
};
const TREATS = [0xd6336c, 0xffa726, 0xff7043, 0xf2c230, 0x43a047];
const WARNING_SECONDS = 1.6;
const SPARK_SECONDS = 0.6;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: number;
}

/**
 * Thin Phaser layer: collects input, feeds the engine, draws its state and plays visual effects.
 * No rules live here, and no text either (all copy is rendered by React).
 */
export class XoloScene extends Phaser.Scene {
  private gfx!: Gfx;
  private sparks: Spark[] = [];
  private clock = 0;
  private sides = new Map<object, -1 | 1>();
  private cleanup: Array<() => void> = [];
  private onVisibility = () => {
    if (document.hidden) this.engine.pause();
  };

  constructor(private readonly engine: XoloEngine) {
    super({ key: "xolo" });
  }

  create(): void {
    this.drawMarket(this.add.graphics());
    this.gfx = this.add.graphics();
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
    this.engine.advance(delta / 1000);
    this.updateEffects(Math.min(delta / 1000, 0.05)); // cosmetic: real frame time
    this.draw();
  }

  // ---- input ----

  private attachKeyboard(): void {
    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    const keys: Record<Direction, number[]> = { up: [K.UP, K.W], down: [K.DOWN, K.S], left: [K.LEFT, K.A], right: [K.RIGHT, K.D] };
    for (const direction of Object.keys(keys) as Direction[]) {
      for (const code of keys[direction]) kb.addKey(code, false).on("down", () => this.engine.turn(direction));
    }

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
        if (to === "ready") this.sparks = [];
      }),
    );
  }

  private attachPointer(): void {
    const swipes = new SwipeTracker(this.engine.config.cell * 0.6);
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => swipes.down(p.worldX, p.worldY));
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      const direction = swipes.move(p.worldX, p.worldY);
      if (direction) this.engine.turn(direction);
    });
    const up = () => void swipes.up();
    this.input.on("pointerup", up);
    this.input.on("pointerupoutside", up);
  }

  // ---- effects ----

  private attachEffects(): void {
    const { fx } = this.engine;
    this.cleanup.push(
      fx.on("chile", (at) => this.burst(at, C.flame, 14, 150)),
      fx.on("cat", ({ chain, ...at }) => this.burst(at, C.flameCore, 8 + chain * 6, 120 + chain * 30)),
      fx.on("treat", (at) => this.burst(at, TREATS[this.engine.treatKind], 14, 120)),
      fx.on("extraLife", () => this.burst(this.engine.player.position, C.scarf, 26, 190)),
      fx.on("lifeLost", (at) => {
        this.burst(at, C.dust, 20, 130);
        this.cameras.main.shake(200, 0.005);
      }),
      fx.on("levelComplete", () => this.cameras.main.flash(300, 255, 224, 102, false)),
    );
  }

  private centre(t: Tile): Tile {
    const { cell } = this.engine.config;
    return { x: (t.x + 0.5) * cell, y: (t.y + 0.5) * cell };
  }

  private burst(tile: Tile, color: number, count: number, speed: number): void {
    const { x, y } = this.centre(tile);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, color });
    }
  }

  private updateEffects(dt: number): void {
    if (this.engine.state !== "paused") this.clock += dt;
    for (const s of this.sparks) {
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.sparks = this.sparks.filter((s) => s.life < SPARK_SECONDS);
  }

  // ---- drawing ----

  /** Striped awnings where there are stalls, cobbles where there is street. It never changes, so it is drawn once. */
  private drawMarket(g: Gfx): void {
    const { street, config } = this.engine;
    const { cell } = config;
    g.fillStyle(C.ground, 1).fillRect(0, 0, street.cols * cell, street.rows * cell);
    for (let y = 0; y < street.rows; y++) {
      for (let x = 0; x < street.cols; x++) {
        const px = x * cell;
        const py = y * cell;
        if (street.isBox({ x, y })) {
          g.fillStyle(C.boxDark, 1).fillRect(px, py, cell, cell);
          if (!street.isDoor({ x, y })) g.fillStyle(C.box, 1).fillRect(px + 2, py + 2, cell - 4, cell - 4).fillStyle(C.boxDark, 1).fillRect(px + 2, py + 15, cell - 4, 2);
        } else if (street.isOpen({ x, y })) {
          const seed = (x * 7 + y * 13) % 5;
          g.fillStyle(C.pebble, 1).fillRect(px + 4 + seed * 4, py + 6, 4, 3).fillRect(px + 20 - seed * 3, py + 23, 4, 3);
        } else {
          const [cloth, stripe] = CLOTH[(Math.floor(x / 4) + Math.floor(y / 3) * 3) % CLOTH.length];
          g.fillStyle(cloth, 1).fillRect(px, py, cell, cell);
          g.fillStyle(stripe, 1).fillRect(px, py, cell / 4, cell).fillRect(px + cell / 2, py, cell / 4, cell);
          if (street.isOpen({ x, y: y + 1 }, true) && y + 1 < street.rows) {
            g.fillStyle(C.ink, 0.35).fillRect(px, py + cell - 7, cell, 7);
            for (let i = 0; i < 4; i++) g.fillStyle(i % 2 ? cloth : stripe, 1).fillCircle(px + 4 + i * 8, py + cell - 7, 4);
          }
        }
      }
    }
  }

  private draw(): void {
    const { engine } = this;
    const g = this.gfx;
    g.clear();
    for (const f of engine.food) {
      const { x, y } = this.centre(f);
      if (f.kind === "crumb") g.fillStyle(C.crumb, 1).fillRect(x - 3, y - 2, 5, 4).fillRect(x, y + 1, 3, 2);
      else this.drawChile(g, x, y + Math.sin(this.clock * 5) * 2);
    }
    if (engine.treatVisible) this.drawTreat(g);
    for (const cat of engine.cats) this.eachSide(cat.walker.position, (at) => this.drawCat(g, cat, at));
    if (engine.state !== "lifeLost" && engine.state !== "gameOver") this.eachSide(engine.player.position, (at) => this.drawDog(g, at));
    for (const s of this.sparks) g.fillStyle(s.color, 1 - s.life / SPARK_SECONDS).fillRect(s.x - 2, s.y - 2, 4, 4);
  }

  /** Someone going round the edge shows on both sides. */
  private eachSide(t: Tile, draw: (at: Tile) => void): void {
    const { cols, rows } = this.engine.street;
    draw(this.centre(t));
    const x = t.x < 0 ? t.x + cols : t.x > cols - 1 ? t.x - cols : t.x;
    const y = t.y < 0 ? t.y + rows : t.y > rows - 1 ? t.y - rows : t.y;
    if (x !== t.x || y !== t.y) draw(this.centre({ x, y }));
  }

  private sideOf(who: object, facing: Direction): -1 | 1 {
    if (facing === "left") this.sides.set(who, -1);
    if (facing === "right") this.sides.set(who, 1);
    return this.sides.get(who) ?? -1;
  }

  private drawChile(g: Gfx, x: number, y: number): void {
    g.fillStyle(C.chile, 0.2).fillCircle(x, y, 13);
    g.fillStyle(C.chile, 1).fillCircle(x - 4, y - 3, 5).fillTriangle(x - 8, y + 1, x + 1, y - 6, x + 10, y + 9);
    g.fillStyle(C.chileLight, 1).fillRect(x - 5, y - 5, 3, 3);
    g.fillStyle(C.stem, 1).fillRect(x - 8, y - 11, 3, 5);
  }

  private drawTreat(g: Gfx): void {
    const { x, y } = this.centre(this.engine.street.treat);
    const r = 9 + Math.sin(this.clock * 6);
    g.fillStyle(TREATS[this.engine.treatKind], 1).fillEllipse(x, y + 2, r * 2, r * 1.7);
    g.fillStyle(C.white, 0.5).fillCircle(x - 4, y - 1, 2);
    g.fillStyle(C.stem, 1).fillTriangle(x, y - 6, x + 9, y - 12, x + 3, y - 4);
  }

  private drawDog(g: Gfx, { x, y }: Tile): void {
    const { player, heat } = this.engine;
    const s = this.sideOf(player, player.facing);
    const run = player.heading ? Math.sin(this.clock * 24) * 3 : 0;
    const nod = player.facing === "up" ? -3 : player.facing === "down" ? 3 : 0;
    if (heat > 0 && (heat > WARNING_SECONDS || Math.floor(heat * 8) % 2)) {
      g.fillStyle(C.flame, 0.25).fillCircle(x, y, 20 + Math.sin(this.clock * 14) * 2);
      for (const i of [0, 1, 2]) g.fillStyle(i ? C.flame : C.flameCore, 1).fillCircle(x + s * (19 + i * 4), y + nod + Math.sin(this.clock * 20 + i) * 2, 4 - i);
    }
    g.lineStyle(3, C.dogDark, 1).lineBetween(x - s * 9, y, x - s * 15, y - 8 + run);
    g.fillStyle(C.dogDark, 1).fillRect(x - s * 8 - 2 + run, y + 5, 4, 9).fillRect(x + s * 3 - 2 - run, y + 5, 4, 9);
    g.fillStyle(C.dog, 1).fillEllipse(x - s * 2, y + 2, 22, 13);
    const hx = x + s * 8;
    const hy = y - 5 + nod;
    g.fillStyle(C.dogDark, 1).fillTriangle(hx - s * 6, hy - 2, hx - s * 5, hy - 15, hx, hy - 4).fillTriangle(hx - s, hy - 3, hx + s * 2, hy - 15, hx + s * 5, hy - 3);
    g.fillStyle(C.dog, 1).fillCircle(hx, hy, 7).fillRect(s > 0 ? hx : hx - 12, hy - 1, 12, 6);
    g.fillStyle(C.ink, 1).fillRect(hx + s * 11 - 1, hy - 2, 3, 3);
    g.fillStyle(C.white, 1).fillCircle(hx + s * 2, hy - 2, 2.5).fillStyle(C.ink, 1).fillCircle(hx + s * 3, hy - 2, 1.4);
    g.fillStyle(C.scarf, 1).fillTriangle(hx - s * 8, hy + 5, hx + s * 2, hy + 7, hx - s * 5, hy + 14);
  }

  private drawCat(g: Gfx, cat: Cat, { x, y }: Tile): void {
    if (cat.mode === "fleeing") {
      for (const i of [0, 1, 2, 3]) g.fillStyle(C.dust, 0.55 - i * 0.1).fillCircle(x + Math.sin(this.clock * 18 + i * 2) * 7, y + Math.cos(this.clock * 15 + i * 2) * 5, 7 - i);
      return;
    }
    const { heat } = this.engine;
    const coat = COATS[cat.temper];
    const pale = cat.scared && (heat > WARNING_SECONDS || Math.floor(heat * 8) % 2 === 0);
    const fur = pale ? C.scared : coat.fur;
    const mark = pale ? C.dust : coat.mark;
    const s = this.sideOf(cat, cat.walker.facing);
    const run = cat.walker.heading ? Math.sin(this.clock * 20 + cat.home.x) * 3 : 0;
    const shiver = cat.scared ? Math.sin(this.clock * 50) : 0;
    x += shiver;
    if (fur === COATS.chaser.fur) g.fillStyle(0x8f7bff, 0.35).fillEllipse(x, y + 1, 30, 24); // the black cat needs an outline
    // A scared cat puffs its tail up.
    g.lineStyle(cat.scared ? 8 : 3, fur, 1).lineBetween(x - s * 9, y + 2, x - s * 14, y - 11 + run * 0.5);
    g.fillStyle(mark, 1).fillRect(x - s * 7 - 2 + run, y + 6, 4, 8).fillRect(x + s * 4 - 2 - run, y + 6, 4, 8);
    g.fillStyle(fur, 1).fillEllipse(x - s * 2, y + 3, 21, 13);
    g.fillStyle(mark, 1).fillRect(x - s * 6 - 1, y - 2, 3, 6).fillRect(x - s - 1, y - 2, 3, 6);
    const hx = x + s * 7;
    const hy = y - 4;
    g.fillStyle(fur, 1).fillTriangle(hx - 8, hy - 2, hx - 7, hy - 12, hx - 1, hy - 5).fillTriangle(hx + 8, hy - 2, hx + 7, hy - 12, hx + 1, hy - 5).fillCircle(hx, hy, 8);
    if (cat.scared) g.fillStyle(C.ink, 1).fillCircle(hx - 3, hy - 1, 3).fillCircle(hx + 3, hy - 1, 3).fillStyle(C.white, 1).fillRect(hx - 4, hy - 2, 2, 2).fillRect(hx + 2, hy - 2, 2, 2);
    else g.fillStyle(coat.eye, 1).fillRect(hx - 5, hy - 2, 4, 3).fillRect(hx + 1, hy - 2, 4, 3).fillStyle(C.ink, 1).fillRect(hx - 3, hy - 2, 1, 3).fillRect(hx + 3, hy - 2, 1, 3);
    g.fillStyle(0xff8fa8, 1).fillRect(hx - 1, hy + 3, 2, 2);
  }
}
