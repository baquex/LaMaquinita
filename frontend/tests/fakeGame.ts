import { vi } from "vitest";
import { Emitter } from "../src/games/core/emitter";
import type { ArcadeGame, GameEvents, GameSnapshot } from "../src/games/core/types";

export class FakeGame implements ArcadeGame {
  static instances: FakeGame[] = [];
  events = new Emitter<GameEvents>();
  snap: GameSnapshot = { state: "idle", score: 0, lives: null, level: null };
  start = vi.fn(() => this.setState("ready", { lives: 3, level: 1 }));
  pause = vi.fn(() => this.setState("paused"));
  resume = vi.fn(() => this.setState("playing"));
  restart = vi.fn();
  end = vi.fn();
  destroy = vi.fn();
  setMuted = vi.fn();
  constructor() {
    FakeGame.instances.push(this);
  }
  initialize = vi.fn(async () => {});
  getScore = () => this.snap.score;
  getStats = () => ({});
  getSnapshot = () => this.snap;
  on: ArcadeGame["on"] = (e, h) => this.events.on(e, h);
  setState(to: GameSnapshot["state"], extra: Partial<GameSnapshot> = {}) {
    const from = this.snap.state;
    this.snap = { ...this.snap, ...extra, state: to };
    this.events.emit("stateChanged", { from, to });
  }
  /** Simulate a finished game. */
  finish(score: number, stats: Record<string, number> = { level: 1, levelsCompleted: 0, bricksDestroyed: 20, timeSeconds: 60 }) {
    this.setState("gameOver", { score });
    this.events.emit("gameEnded", { outcome: "gameOver", score, stats });
  }
}
