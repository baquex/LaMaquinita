import Phaser from "phaser";
import type { PinataId } from "../config";
import type { PinatazoEngine } from "../engine";
import { pinataPosition } from "../rules/pinatas";

type Gfx = Phaser.GameObjects.Graphics;

const C = {
  skyTop: 0x0d0b26, skyLow: 0x4a1d57, moon: 0xffe9b8, city: 0x17122f, window: 0xffc233, roof: 0x8a3f2c, roofDark: 0x6a2d22,
  rope: 0xb9a78a, fur: 0xf2a65a, furDark: 0xc97a35, mask: 0x1fc8b4, maskTrim: 0xffe066, eye: 0x1a1020, marble: 0x9be8ff,
  fuse: 0xff4466, spark: 0xffe066, gold: 0xffc233,
};
const PARTY = [0xff2bd6, 0xffd23f, 0x39ff88, 0x2d8cff];
const PAPER: Record<PinataId, readonly number[]> = {
  star: [0xff2bd6, 0xffd23f, 0x00e0ff],
  donkey: [0x8f7bff, 0xff9f2e, 0x39ff88],
  cactus: [0x2fbf5b, 0x8bea5a, 0xff6ec7],
  devil: [0xe0263c, 0x7d1030, 0xffb13d],
};

interface Scrap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: number;
}
const SCRAP_SECONDS = 0.7;
const MAX_SCRAPS = 240;

/**
 * Thin Phaser layer: collects input, feeds the engine, draws its state and plays visual effects.
 * No rules live here, and no text either (all copy is rendered by React).
 */
export class PinatazoScene extends Phaser.Scene {
  private gfx!: Gfx;
  private leftKeys: Phaser.Input.Keyboard.Key[] = [];
  private rightKeys: Phaser.Input.Keyboard.Key[] = [];
  private fireKey!: Phaser.Input.Keyboard.Key;
  /** Remembers a press so short that it starts and ends between two frames. */
  private tapped = false;
  private targetX: number | null = null;
  private scraps: Scrap[] = [];
  private clock = 0;
  private cleanup: Array<() => void> = [];
  private onVisibility = () => {
    if (document.hidden) this.engine.pause();
  };

  constructor(private readonly engine: PinatazoEngine) {
    super({ key: "pinatazo" });
  }

  create(): void {
    this.drawBackdrop();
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
    const axis = held(this.rightKeys) - held(this.leftKeys);
    if (axis !== 0) this.targetX = null; // the keyboard takes over from the pointer
    const fire = this.fireKey.isDown || this.input.activePointer.isDown || this.tapped;
    this.tapped = false;
    this.engine.advance(delta / 1000, { axis, targetX: this.targetX, fire });
    this.updateEffects(Math.min(delta / 1000, 0.05)); // cosmetic: real frame time
    this.draw();
  }

  // ---- input ----

  private attachInput(): void {
    const kb = this.input.keyboard!;
    const { LEFT, RIGHT, A, D, SPACE } = Phaser.Input.Keyboard.KeyCodes;
    const key = (code: number) => kb.addKey(code, false);
    this.leftKeys = [key(LEFT), key(A)];
    this.rightKeys = [key(RIGHT), key(D)];
    this.fireKey = key(SPACE).on("down", () => (this.tapped = true)) as Phaser.Input.Keyboard.Key;

    this.input.on("pointermove", (p: Phaser.Input.Pointer) => (this.targetX = p.worldX));
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      this.targetX = p.worldX;
      this.tapped = true;
    });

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
        if (to === "ready") {
          this.scraps = [];
          this.targetX = null;
          this.tapped = false;
        }
      }),
    );
  }

  // ---- effects ----

  private attachEffects(): void {
    const { fx } = this.engine;
    this.cleanup.push(
      fx.on("hit", ({ x, y, id }) => this.burst(x, y, PAPER[id], 6, 90)),
      fx.on("break", ({ x, y, id }) => this.burst(x, y, PAPER[id], 26, 210)),
      fx.on("fizzle", ({ x, y }) => this.burst(x, y, [C.spark], 8, 130)),
      fx.on("catch", ({ x, y }) => this.burst(x, y, [C.gold], 4, 70)),
      fx.on("lifeLost", ({ x, y }) => {
        this.burst(x, y, [C.fuse, C.spark], 26, 230);
        this.cameras.main.shake(220, 0.007);
      }),
      fx.on("levelComplete", () => {
        for (let i = 0; i < 4; i++) this.burst((this.engine.config.width * (i + 0.5)) / 4, 120, PARTY, 22, 220);
      }),
    );
  }

  private burst(x: number, y: number, colors: readonly number[], count: number, speed: number): void {
    for (let i = 0; i < count && this.scraps.length < MAX_SCRAPS; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.scraps.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, color: colors[i % colors.length] });
    }
  }

  private updateEffects(dt: number): void {
    if (this.engine.state !== "paused") this.clock += dt;
    for (const s of this.scraps) {
      s.life += dt;
      s.vy += 260 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.scraps = this.scraps.filter((s) => s.life < SCRAP_SECONDS);
  }

  // ---- drawing ----

  private drawBackdrop(): void {
    const { width, height, roofY } = this.engine.config;
    const g = this.add.graphics();
    const from = Phaser.Display.Color.ValueToColor(C.skyTop);
    const to = Phaser.Display.Color.ValueToColor(C.skyLow);
    const bands = 12;
    for (let i = 0; i < bands; i++) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(from, to, bands - 1, i);
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1).fillRect(0, (i * roofY) / bands, width, roofY / bands + 1);
    }
    for (let i = 0; i < 46; i++) g.fillStyle(0xffffff, 0.2 + (i % 4) * 0.12).fillRect((i * 137) % width, 40 + ((i * 89) % 330), 2, 2);
    g.fillStyle(C.moon, 0.9).fillCircle(width - 76, 104, 24);

    // Neighbouring rooftops with water tanks and antennas
    for (let x = 0, i = 0; x < width; x += 74, i++) {
      const h = 46 + ((i * 37) % 60);
      const top = roofY - h;
      g.fillStyle(C.city, 1).fillRect(x, top, 72, h);
      if (i % 3 === 0) g.fillRect(x + 12, top - 18, 22, 18).fillRect(x + 17, top - 22, 12, 4);
      if (i % 3 === 1) g.fillRect(x + 48, top - 30, 2, 30).fillRect(x + 40, top - 26, 18, 2).fillRect(x + 43, top - 20, 12, 2);
      for (let w = 0; w < 3; w++) if ((i + w) % 2) g.fillStyle(C.window, 0.55).fillRect(x + 12 + w * 20, top + 14, 8, 10).fillStyle(C.city, 1);
    }

    g.fillStyle(C.roof, 1).fillRect(0, roofY, width, height - roofY);
    for (let y = roofY, row = 0; y < height; y += 13, row++) {
      g.fillStyle(C.roofDark, 1).fillRect(0, y, width, 2);
      for (let x = row % 2 ? 0 : 17; x < width; x += 34) g.fillRect(x, y, 2, 13);
    }
    // Cut-paper bunting along the top
    for (let x = 0, i = 0; x < width; x += 38, i++) {
      g.fillStyle(PARTY[i % PARTY.length], 0.85).fillRect(x + 2, 0, 34, 16);
      for (let t = 0; t < 3; t++) g.fillTriangle(x + 2 + t * 11.3, 16, x + 13 + t * 11.3, 16, x + 7.7 + t * 11.3, 23);
      g.fillStyle(C.skyTop, 0.8).fillCircle(x + 19, 8, 3.5).fillRect(x + 8, 6, 4, 4).fillRect(x + 26, 6, 4, 4);
    }
  }

  private draw(): void {
    const { engine } = this;
    const { config } = engine;
    const g = this.gfx;
    g.clear();

    for (const p of engine.pinatas) {
      const { x, y } = pinataPosition(p, config);
      g.lineStyle(2, C.rope, 0.9).lineBetween(p.anchorX, 0, x, y - 12);
      this.drawPinata(g, p.id, x, y, p.hitsLeft < config.types[p.id].hits);
    }
    for (const c of engine.candies) this.drawCandy(g, c.x, c.y, PARTY[c.color]);
    for (const s of engine.shots) g.fillStyle(C.marble, 0.3).fillCircle(s.x, s.y + 7, 4).fillStyle(C.marble, 1).fillCircle(s.x, s.y, config.shot.radius);
    for (const f of engine.firecrackers) {
      g.fillStyle(C.fuse, 1).fillRect(f.x - 4, f.y - 8, 8, 16).fillStyle(0xffffff, 0.6).fillRect(f.x - 4, f.y - 2, 8, 3);
      g.fillStyle(C.spark, 0.6 + 0.4 * Math.sin(this.clock * 40)).fillCircle(f.x, f.y - 11, 4);
    }
    if (engine.state !== "lifeLost" && engine.state !== "gameOver" && !(engine.safe && Math.floor(this.clock * 12) % 2)) this.drawCat(g);
    this.drawMultiplier(g);
    for (const s of this.scraps) g.fillStyle(s.color, 1 - s.life / SCRAP_SECONDS).fillRect(s.x - 2.5, s.y - 2.5, 5, 5);
  }

  /** Paper fringe in rows, trimmed to each shape. Damaged piñatas show a tear. */
  private drawPinata(g: Gfx, id: PinataId, x: number, y: number, damaged: boolean): void {
    const [a, b, c] = PAPER[id];
    const fringe = (left: number, top: number, w: number, h: number) => {
      for (let i = 0; i * 5 < h; i++) g.fillStyle([a, b, c][i % 3], 1).fillRect(x + left, y + top + i * 5, w, Math.min(5, h - i * 5));
    };
    if (id === "star") {
      g.fillStyle(b, 1);
      for (let i = 0; i < 7; i++) {
        const t = -Math.PI / 2 + (i * Math.PI * 2) / 7;
        g.fillTriangle(x + Math.cos(t - 0.35) * 13, y + Math.sin(t - 0.35) * 13, x + Math.cos(t + 0.35) * 13, y + Math.sin(t + 0.35) * 13, x + Math.cos(t) * 25, y + Math.sin(t) * 25);
      }
      g.fillStyle(a, 1).fillCircle(x, y, 14).fillStyle(c, 1).fillCircle(x, y, 9).fillStyle(a, 1).fillCircle(x, y, 4);
    } else if (id === "donkey") {
      fringe(-18, -7, 30, 17); // body
      fringe(-17, 10, 7, 13);
      fringe(4, 10, 7, 13);
      fringe(8, -20, 15, 15); // head
      g.fillStyle(b, 1).fillRect(x + 9, y - 27, 4, 8).fillRect(x + 16, y - 27, 4, 8).fillRect(x - 23, y - 5, 5, 11);
      g.fillStyle(C.eye, 1).fillRect(x + 17, y - 16, 3, 3);
    } else if (id === "cactus") {
      fringe(-9, -24, 18, 46);
      fringe(-23, -8, 9, 16);
      fringe(14, -14, 9, 16);
      g.fillStyle(a, 1).fillRect(x - 16, y + 3, 8, 5).fillRect(x + 8, y - 3, 8, 5);
      g.fillStyle(c, 1).fillCircle(x, y - 24, 6);
    } else {
      g.fillStyle(c, 1).fillTriangle(x - 17, y - 9, x - 7, y - 16, x - 17, y - 27).fillTriangle(x + 17, y - 9, x + 7, y - 16, x + 17, y - 27);
      g.fillStyle(a, 1).fillCircle(x, y, 20).fillStyle(b, 1).fillRect(x - 19, y + 2, 38, 4).fillRect(x - 15, y + 11, 30, 4);
      g.fillStyle(0xffffff, 1).fillCircle(x - 7, y - 5, 4).fillCircle(x + 7, y - 5, 4);
      g.fillStyle(C.eye, 1).fillCircle(x - 6, y - 4, 2).fillCircle(x + 6, y - 4, 2);
    }
    if (damaged) g.lineStyle(3, C.eye, 0.9).lineBetween(x - 9, y - 9, x - 1, y - 1).lineBetween(x - 1, y - 1, x - 6, y + 5).lineBetween(x - 6, y + 5, x + 6, y + 13);
  }

  private drawCandy(g: Gfx, x: number, y: number, color: number): void {
    g.fillStyle(color, 1).fillTriangle(x - 12, y - 5, x - 12, y + 5, x - 4, y).fillTriangle(x + 12, y - 5, x + 12, y + 5, x + 4, y);
    g.fillCircle(x, y, 7).fillStyle(0xffffff, 0.7).fillRect(x - 2, y - 6, 3, 12);
  }

  /** The masked cat with its slingshot. */
  private drawCat(g: Gfx): void {
    const x = this.engine.playerX;
    const y = this.engine.config.roofY;
    const tail = Math.sin(this.clock * 4) * 5;
    g.fillStyle(C.furDark, 1).fillTriangle(x - 10, y - 4, x - 10, y - 12, x - 27, y - 24 + tail);
    g.fillStyle(C.fur, 1).fillEllipse(x, y - 11, 26, 23).fillRect(x - 11, y - 5, 8, 5).fillRect(x + 3, y - 5, 8, 5);
    g.fillStyle(C.mask, 1).fillTriangle(x - 14, y - 26, x - 4, y - 32, x - 14, y - 42).fillTriangle(x + 14, y - 26, x + 4, y - 32, x + 14, y - 42);
    g.fillEllipse(x, y - 26, 30, 21);
    g.fillStyle(C.maskTrim, 1).fillEllipse(x - 6, y - 27, 9, 8).fillEllipse(x + 6, y - 27, 9, 8).fillRect(x - 1.5, y - 37, 3, 7);
    g.fillStyle(C.eye, 1).fillRect(x - 7, y - 30, 3, 6).fillRect(x + 4, y - 30, 3, 6);
    g.fillStyle(C.fur, 1).fillEllipse(x, y - 20, 11, 6).fillStyle(C.eye, 1).fillRect(x - 1.5, y - 22, 3, 2);
    g.lineStyle(3, C.roofDark, 1).lineBetween(x + 17, y - 8, x + 17, y - 22).lineBetween(x + 17, y - 22, x + 11, y - 32).lineBetween(x + 17, y - 22, x + 23, y - 32);
  }

  /** One lantern per multiplier step, on the roof wall. */
  private drawMultiplier(g: Gfx): void {
    const { maxMultiplier, height } = this.engine.config;
    for (let i = 0; i < maxMultiplier; i++) {
      const on = i < this.engine.multiplier;
      g.fillStyle(on ? C.gold : 0x2a1420, on ? 1 : 0.8).fillCircle(24 + i * 24, height - 22, 8);
      if (on) g.fillStyle(C.gold, 0.25).fillCircle(24 + i * 24, height - 22, 12);
    }
  }
}
