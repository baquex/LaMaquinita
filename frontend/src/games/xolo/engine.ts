import { Emitter } from "../core/emitter";
import type { Direction } from "../core/swipes";
import type { GameEvents, GameSnapshot, GameStateId, GameStats } from "../core/types";
import { DEFAULT_CONFIG, paceFor, type XoloConfig } from "./config";
import type { XoloFx } from "./fx";
import { huntTarget, TEMPERS, type Temper } from "./rules/cats";
import { OPPOSITE, same, Street, type Tile } from "./rules/street";
import { Walker } from "./rules/walker";

export interface Food extends Tile {
  kind: "crumb" | "chile";
}

export interface Cat {
  temper: Temper;
  walker: Walker;
  home: Tile;
  /** waiting in its box, leaving it, out in the street, or running back after being caught. */
  mode: "waiting" | "leaving" | "out" | "fleeing";
  waitLeft: number;
  scared: boolean;
}

export const FIXED_STEP = 1 / 120;
const MAX_FRAME = 0.1;
const REST_SECONDS = 1;

/** All the rules and state with no Phaser/DOM. Endless: it finishes when the lives run out. */
export class XoloEngine {
  /** Platform-facing events (React listens). */
  readonly events = new Emitter<GameEvents>();
  /** Presentation events (scene + sound listen). */
  readonly fx = new Emitter<XoloFx>();
  readonly street: Street;
  readonly player: Walker;
  readonly cats: Cat[];
  food: Food[] = [];
  private current: GameStateId = "idle";
  private wanted: Direction | null = null;
  private foodTotal = 0;
  private readyLeft = 0;
  private chileLeft = 0;
  private treatLeft = 0;
  private turnLeft = 0;
  private hunting = false;
  private chain = 0;
  private transitionLeft = 0;
  private accumulator = 0;

  private score = 0;
  private lives: number;
  private extraLifeGiven = false;
  private level = 1;
  private levelsCompleted = 0;
  private crumbs = 0;
  private chiles = 0;
  private caught = 0;
  private treats = 0;
  private playSeconds = 0;

  constructor(
    readonly config: XoloConfig = DEFAULT_CONFIG,
    private readonly rng: () => number = Math.random,
  ) {
    this.street = new Street(config.orientation);
    this.player = new Walker(this.street, this.street.start);
    this.lives = config.lives;
    const homes = [this.street.gate, ...this.street.boxes];
    this.cats = TEMPERS.map((temper, i) => ({
      temper, home: homes[i], walker: new Walker(this.street, homes[i]), mode: "waiting", waitLeft: 0, scared: false,
    }));
    this.loadLevel();
  }

  // ---- queries ----

  get state(): GameStateId {
    return this.current;
  }
  /** Seconds the current chile still lasts. */
  get heat(): number {
    return this.chileLeft;
  }
  get treatVisible(): boolean {
    return this.treatLeft > 0;
  }
  /** Which treat this level offers (an index into `config.treats`). */
  get treatKind(): number {
    return Math.min(this.level, this.config.treats.length) - 1;
  }
  getScore(): number {
    return this.score;
  }
  getStats(): GameStats {
    return {
      level: this.level,
      levelsCompleted: this.levelsCompleted,
      crumbs: this.crumbs,
      chiles: this.chiles,
      catsCaught: this.caught,
      treats: this.treats,
      timeSeconds: Math.round(this.playSeconds),
    };
  }
  getSnapshot(): GameSnapshot {
    return { state: this.current, score: this.score, lives: this.lives, level: this.level };
  }

  // ---- commands (each is a no-op when it isn't legal) ----

  /** Begin a fresh run. Always allowed; abandons any run in progress. */
  newGame(): void {
    this.score = this.levelsCompleted = this.crumbs = this.chiles = this.caught = this.treats = 0;
    this.playSeconds = this.accumulator = 0;
    this.extraLifeGiven = false;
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

  /** Head this way from now on. If there is a wall, the turn waits for the next opening. */
  turn(direction: Direction): void {
    if (this.current !== "playing") return;
    this.wanted = direction;
    if (this.player.heading === OPPOSITE[direction]) this.player.reverse();
  }

  // ---- simulation ----

  /** Advance by real elapsed seconds, in fixed steps so results don't depend on frame rate. */
  advance(dtSeconds: number): void {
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
      this.step(FIXED_STEP);
    }
  }

  dispose(): void {
    this.events.clear();
    this.fx.clear();
  }

  private step(dt: number): void {
    this.playSeconds += dt;
    if (this.readyLeft > 0) {
      this.readyLeft -= dt;
      return;
    }
    const pace = paceFor(this.level);
    this.treatLeft = Math.max(0, this.treatLeft - dt);
    if (this.chileLeft > 0) {
      this.chileLeft -= dt;
      if (this.chileLeft <= 0) this.coolDown();
    } else {
      this.turnLeft -= dt;
      if (this.turnLeft <= 0) {
        this.hunting = !this.hunting;
        this.turnLeft = this.hunting ? this.config.huntSeconds : this.config.prowlSeconds;
      }
    }

    this.player.walk(pace.playerSpeed * dt, () => this.playerWay());
    this.eat();
    if (this.current !== "playing") return; // finished the level

    for (const cat of this.cats) this.moveCat(cat, pace.catSpeed, dt);
    this.meetCats();
  }

  private playerWay(): Direction | null {
    const exits = this.street.exits(this.player.tile);
    if (this.wanted && exits.includes(this.wanted)) return this.wanted;
    const { heading } = this.player;
    return heading && exits.includes(heading) ? heading : null;
  }

  private eat(): void {
    const { config, street } = this;
    const here = this.player.nearest;
    if (this.treatVisible && same(here, street.treat)) {
      this.treatLeft = 0;
      this.treats += 1;
      this.fx.emit("treat", { ...here });
      this.addScore(config.treats[this.treatKind]);
    }
    const i = this.food.findIndex((f) => same(f, here));
    if (i < 0) return;
    const [{ kind }] = this.food.splice(i, 1);
    if (kind === "chile") {
      this.chiles += 1;
      this.fx.emit("chile", { ...here });
      this.addScore(config.score.chile);
      this.scareCats();
    } else {
      this.crumbs += 1;
      this.fx.emit("crumb", { eaten: this.crumbs });
      this.addScore(config.score.crumb);
    }
    const eaten = this.foodTotal - this.food.length;
    if (config.treatAt.some((share) => eaten === Math.round(share * this.foodTotal))) this.treatLeft = config.treatSeconds;
    if (this.food.length) return;
    this.levelsCompleted += 1;
    this.transitionLeft = config.transitionSeconds.levelComplete;
    this.setState("levelComplete");
    this.fx.emit("levelComplete", undefined);
  }

  private addScore(points: number): void {
    this.score += points;
    this.events.emit("scoreChanged", { score: this.score });
    if (this.extraLifeGiven || this.score < this.config.extraLifeAt) return;
    this.extraLifeGiven = true;
    this.lives += 1;
    this.events.emit("livesChanged", { lives: this.lives });
    this.fx.emit("extraLife", undefined);
  }

  // ---- cats ----

  private scareCats(): void {
    this.chileLeft = paceFor(this.level).chileSeconds;
    this.chain = 0;
    for (const cat of this.cats) {
      if (cat.mode === "fleeing") continue;
      if (cat.mode === "out" && !cat.scared) cat.walker.reverse();
      cat.scared = true;
    }
  }

  private coolDown(): void {
    this.chileLeft = 0;
    for (const cat of this.cats) cat.scared = false;
  }

  private moveCat(cat: Cat, speed: number, dt: number): void {
    const { walker } = cat;
    if (cat.mode === "waiting") {
      cat.waitLeft -= dt;
      if (cat.waitLeft > 0) return;
      cat.mode = this.street.isBox(walker.tile) ? "leaving" : "out";
    }
    const pace = cat.mode === "fleeing" ? this.config.homeSpeed : speed * (cat.scared ? this.config.scaredPace : 1);
    walker.walk(pace * dt, () => this.catWay(cat));
  }

  private catWay(cat: Cat): Direction | null {
    const { street } = this;
    const { tile, heading } = cat.walker;
    if (cat.mode === "fleeing") {
      const bed = street.boxes[1];
      if (!same(tile, bed)) return this.towards(tile, street.exits(tile, true), bed, true);
      cat.mode = "waiting";
      cat.waitLeft = REST_SECONDS;
      return null;
    }
    if (cat.mode === "waiting") return null;
    if (cat.mode === "leaving") {
      if (street.isBox(tile)) return this.towards(tile, street.exits(tile, true), street.gate, true);
      cat.mode = "out";
    }
    const exits = street.exits(tile);
    const onward = exits.filter((d) => !heading || d !== OPPOSITE[heading]);
    const ways = onward.length ? onward : exits;
    if (ways.length === 1) return ways[0];
    const corner = street.corners[TEMPERS.indexOf(cat.temper)];
    const goal = cat.scared ? null : this.hunting ? huntTarget(cat.temper, street, this.player, this.rng) : corner;
    return goal ? this.towards(tile, ways, goal) : ways[Math.floor(this.rng() * ways.length)];
  }

  private towards(from: Tile, ways: Direction[], goal: Tile, boxes = false): Direction | null {
    const distance = this.street.distancesTo(goal, boxes);
    const far = (d: Direction) => distance(this.street.next(from, d));
    return ways.reduce<Direction | null>((best, d) => (best && far(best) <= far(d) ? best : d), null);
  }

  private meetCats(): void {
    const me = this.player.position;
    for (const cat of this.cats) {
      if (cat.mode === "fleeing" || this.street.gap(cat.walker.position, me) >= this.config.catchDistance) continue;
      if (!cat.scared) return this.loseLife();
      cat.scared = false;
      cat.mode = "fleeing";
      this.caught += 1;
      this.chain += 1;
      this.fx.emit("cat", { ...me, chain: this.chain });
      this.addScore(this.config.score.cat * 2 ** (this.chain - 1));
    }
  }

  // ---- flow ----

  private loseLife(): void {
    this.lives -= 1;
    this.events.emit("livesChanged", { lives: this.lives });
    this.transitionLeft = this.config.transitionSeconds.lifeLost;
    this.setState("lifeLost");
    this.fx.emit("lifeLost", { ...this.player.position });
  }

  private finishTransition(): void {
    if (this.current === "levelComplete") {
      this.level += 1;
      this.loadLevel();
    } else {
      if (this.lives <= 0) return this.finish();
      this.takePlaces();
    }
    this.setState("playing");
  }

  private loadLevel(): void {
    const { street } = this;
    this.food = [
      ...street.tiles(".").map((t) => ({ ...t, kind: "crumb" as const })),
      ...street.tiles("o").map((t) => ({ ...t, kind: "chile" as const })),
    ];
    this.foodTotal = this.food.length;
    this.takePlaces();
  }

  private takePlaces(): void {
    this.player.place(this.street.start);
    this.player.facing = "left";
    this.wanted = null;
    this.chileLeft = this.treatLeft = 0;
    this.hunting = false;
    this.turnLeft = this.config.prowlSeconds;
    this.readyLeft = this.config.readySeconds;
    const { releaseEvery } = paceFor(this.level);
    this.cats.forEach((cat, i) => {
      cat.walker.place(cat.home);
      cat.mode = "waiting";
      cat.waitLeft = i * releaseEvery;
      cat.scared = false;
    });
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
