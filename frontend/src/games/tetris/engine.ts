import { Emitter } from "../core/emitter";
import type { GameEvents, GameSnapshot, GameStateId, GameStats } from "../core/types";
import { DEFAULT_CONFIG, gravityInterval, type TetrisConfig } from "./config";
import type { TetrisFx } from "./fx";
import { PieceBag } from "./rules/bag";
import { Board, COLS, type Piece } from "./rules/board";
import { kicksFor, shapeOf, spawnPosition, type PieceId, type Rotation } from "./rules/pieces";

export interface TetrisInput {
  /** Held direction (-1, 0, 1). Only drives auto-repeat; the first step of a press is `shift()`. */
  axis: number;
  softDrop: boolean;
}

export const FIXED_STEP = 1 / 120;
const MAX_FRAME = 0.1;

/**
 * All Tetris rules and state with no Phaser/DOM. The scene feeds it input + elapsed time and draws what it exposes.
 * The game is endless: it only finishes when the stack reaches the top (or through `end()`).
 */
export class TetrisEngine {
  /** Platform-facing events (React listens). */
  readonly events = new Emitter<GameEvents>();
  /** Presentation events (scene + sound listen). */
  readonly fx = new Emitter<TetrisFx>();
  readonly board = new Board();
  private readonly bag: PieceBag;
  private current: GameStateId = "idle";
  private active: Piece | null = null;
  private heldId: PieceId | null = null;
  private holdUsed = false;
  private serial = 0;
  private clearing: number[] = [];
  private clearLeft = 0;

  private score = 0;
  private level = 1;
  private lines = 0;
  private pieces = 0;
  private tetrises = 0;
  private playSeconds = 0;

  private accumulator = 0;
  private fallTimer = 0;
  private lockTimer = 0;
  private lockResets = 0;
  /** Deepest row this piece has reached. Drop points and lock resets only count progress past it. */
  private deepestY = 0;
  private repeatAxis = 0;
  private repeatTimer = 0;

  constructor(
    readonly config: TetrisConfig = DEFAULT_CONFIG,
    rng: () => number = Math.random,
  ) {
    this.bag = new PieceBag(rng);
  }

  // ---- queries ----

  get state(): GameStateId {
    return this.current;
  }
  get piece(): Readonly<Piece> | null {
    return this.active;
  }
  get ghostY(): number | null {
    return this.active && this.board.landingY(this.active);
  }
  get held(): PieceId | null {
    return this.heldId;
  }
  get canHold(): boolean {
    return !this.holdUsed;
  }
  get next(): readonly PieceId[] {
    return this.current === "idle" ? [] : this.bag.peek(this.config.previewCount);
  }
  /** Changes with every new piece, so a touch gesture never carries over to the next one. */
  get pieceSerial(): number {
    return this.serial;
  }
  get clearingRows(): readonly number[] {
    return this.clearing;
  }
  /** 0 to 1 while completed lines are flashing. */
  get clearProgress(): number {
    return this.clearing.length ? 1 - this.clearLeft / this.config.lineClearSeconds : 0;
  }
  /** Lines cleared towards the next level. */
  get linesIntoLevel(): number {
    return this.level >= this.config.maxLevel ? this.config.linesPerLevel : this.lines % this.config.linesPerLevel;
  }

  getScore(): number {
    return this.score;
  }

  getStats(): GameStats {
    return {
      level: this.level,
      lines: this.lines,
      tetrises: this.tetrises,
      pieces: this.pieces,
      timeSeconds: Math.round(this.playSeconds),
    };
  }

  getSnapshot(): GameSnapshot {
    return { state: this.current, score: this.score, lives: null, level: this.level };
  }

  // ---- commands (each is a no-op when it isn't legal) ----

  /** Begin a fresh run. Always allowed; abandons any run in progress. */
  newGame(): void {
    this.board.reset();
    this.bag.reset();
    this.active = null;
    this.heldId = null;
    this.clearing = [];
    this.score = this.lines = this.pieces = this.tetrises = this.playSeconds = 0;
    this.level = 1;
    this.accumulator = this.repeatTimer = this.repeatAxis = 0;
    // The platform clears the previous result on "ready". There is nothing to launch here, so play follows at once.
    this.setState("ready");
    this.setState("playing");
    this.events.emit("scoreChanged", { score: 0 });
    this.spawn(this.bag.next());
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
    if (this.current === "playing" || this.current === "paused") this.finish();
  }

  shift(direction: -1 | 1): boolean {
    const piece = this.controllable();
    if (!piece || !this.tryMove({ ...piece, x: piece.x + direction })) return false;
    this.fx.emit("move", undefined);
    return true;
  }

  rotate(direction: -1 | 1): boolean {
    const piece = this.controllable();
    if (!piece) return false;
    const rotation = ((piece.rotation + direction + 4) % 4) as Rotation;
    for (const [dx, dy] of kicksFor(piece.id, piece.rotation, rotation)) {
      if (this.tryMove({ ...piece, rotation, x: piece.x + dx, y: piece.y + dy })) {
        this.fx.emit("rotate", undefined);
        return true;
      }
    }
    return false;
  }

  /** One row down by hand (touch drag). Holding the key uses `TetrisInput.softDrop` instead. */
  softDropRow(): void {
    if (this.controllable() && this.fallOneRow(this.config.softDropPoints)) this.fallTimer = 0;
  }

  hardDrop(): void {
    const piece = this.controllable();
    if (!piece) return;
    const fromY = piece.y;
    piece.y = this.board.landingY(piece);
    this.reachDepth(piece.y, this.config.hardDropPoints);
    this.fx.emit("hardDrop", { piece: { ...piece }, fromY });
    this.lock();
  }

  /** Put the piece aside (or swap it with the one held). Once per piece. */
  hold(): void {
    const piece = this.controllable();
    if (!piece || this.holdUsed) return;
    const swapped = this.heldId;
    this.heldId = piece.id;
    this.fx.emit("hold", undefined);
    this.spawn(swapped ?? this.bag.next());
    this.holdUsed = true;
  }

  // ---- simulation ----

  /** Advance by real elapsed seconds, in fixed steps so results don't depend on frame rate. */
  advance(dtSeconds: number, input: TetrisInput): void {
    if (this.current !== "playing") return;
    this.accumulator += Math.min(Math.max(dtSeconds, 0), MAX_FRAME);
    while (this.accumulator >= FIXED_STEP && this.current === "playing") {
      this.accumulator -= FIXED_STEP;
      this.step(FIXED_STEP, input);
    }
  }

  dispose(): void {
    this.events.clear();
    this.fx.clear();
  }

  private step(dt: number, input: TetrisInput): void {
    this.playSeconds += dt;
    this.autoRepeat(dt, input.axis); // keeps charging during a line clear, so a held key acts on the next piece

    if (this.clearing.length) {
      this.clearLeft -= dt;
      if (this.clearLeft <= 0) {
        this.board.removeRows(this.clearing);
        this.clearing = [];
        this.spawn(this.bag.next());
      }
      return;
    }
    if (!this.active) return;

    if (this.grounded(this.active)) {
      this.fallTimer = 0;
      this.lockTimer += dt;
      if (this.lockTimer >= this.config.lockDelay || this.lockResets >= this.config.maxLockResets) this.lock();
      return;
    }
    const gravity = gravityInterval(this.level);
    const interval = input.softDrop ? Math.min(gravity, this.config.softDropInterval) : gravity;
    this.fallTimer += dt;
    while (this.fallTimer >= interval) {
      this.fallTimer -= interval;
      if (!this.fallOneRow(input.softDrop ? this.config.softDropPoints : 0)) break;
    }
  }

  private autoRepeat(dt: number, axis: number): void {
    if (axis !== this.repeatAxis) {
      this.repeatAxis = axis;
      this.repeatTimer = 0;
    }
    if (axis === 0) return;
    this.repeatTimer += dt;
    const { repeatDelay, repeatInterval } = this.config;
    while (this.repeatTimer >= repeatDelay) {
      this.repeatTimer -= repeatInterval;
      if (!this.shift(axis < 0 ? -1 : 1)) {
        this.repeatTimer = repeatDelay - repeatInterval; // blocked: stay charged
        break;
      }
    }
  }

  // ---- internals ----

  private controllable(): Piece | null {
    return this.current === "playing" && !this.clearing.length ? this.active : null;
  }

  private grounded(piece: Piece): boolean {
    return !this.board.fits({ ...piece, y: piece.y + 1 });
  }

  private tryMove(moved: Piece): boolean {
    if (!this.active || !this.board.fits(moved)) return false;
    const touching = this.grounded(this.active) || this.grounded(moved);
    this.active = moved;
    if (touching) {
      this.lockTimer = 0;
      this.lockResets += 1;
    }
    this.reachDepth(moved.y, 0);
    return true;
  }

  private fallOneRow(points: number): boolean {
    if (!this.active || this.grounded(this.active)) return false;
    this.active.y += 1;
    this.reachDepth(this.active.y, points);
    return true;
  }

  private reachDepth(y: number, pointsPerRow: number): void {
    const rows = y - this.deepestY;
    if (rows <= 0) return;
    this.deepestY = y;
    this.lockTimer = 0;
    this.lockResets = 0;
    if (pointsPerRow) this.addScore(rows * pointsPerRow);
  }

  private addScore(points: number): void {
    this.score += points;
    this.events.emit("scoreChanged", { score: this.score });
  }

  private spawn(id: PieceId): void {
    const { x, y } = spawnPosition(id);
    this.serial += 1;
    this.holdUsed = false;
    this.fallTimer = this.lockTimer = this.lockResets = 0;
    // With a very high stack, a piece may still enter one or two rows above the visible board.
    for (const up of [0, 1, 2]) {
      const piece: Piece = { id, rotation: 0, x, y: y - up };
      if (this.board.fits(piece)) {
        this.active = piece;
        this.deepestY = piece.y;
        return;
      }
    }
    this.active = null;
    this.finish();
  }

  private lock(): void {
    const piece = this.active;
    if (!piece) return;
    this.board.place(piece);
    this.active = null;
    this.pieces += 1;
    this.fx.emit("lock", { piece });

    const rows = this.board.fullRows();
    if (rows.length) return this.clearLines(rows);
    if (shapeOf(piece.id, piece.rotation).every(([, dy]) => piece.y + dy < 0)) return this.finish();
    this.spawn(this.bag.next());
  }

  private clearLines(rows: number[]): void {
    const { linePoints, linesPerLevel, maxLevel, lineClearSeconds } = this.config;
    const points = linePoints[rows.length - 1] * this.level; // the level before this clear counts
    this.clearing = rows;
    this.clearLeft = lineClearSeconds;
    this.lines += rows.length;
    if (rows.length === 4) this.tetrises += 1;
    const level = Math.min(maxLevel, Math.floor(this.lines / linesPerLevel) + 1);
    const levelUp = level > this.level;
    this.level = level;
    this.addScore(points); // after the level changes: the platform reads both on this event
    this.fx.emit("linesCleared", {
      rows: rows.map((y) => ({ y, squares: Array.from({ length: COLS }, (_, x) => this.board.at(x, y)) })),
    });
    if (levelUp) this.fx.emit("levelUp", { level });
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
