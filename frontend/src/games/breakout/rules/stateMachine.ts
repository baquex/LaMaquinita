import type { GameStateId } from "../../core/types";

export type GameEventId =
  | "newGame"
  | "launch"
  | "pause"
  | "resume"
  | "ballLost"
  | "retry"
  | "outOfLives"
  | "levelCleared"
  | "nextLevel"
  | "win"
  | "end";

type Table = Record<GameStateId, Partial<Record<GameEventId, GameStateId>>>;

/** The single source of truth for legal state changes. Anything not listed is rejected. */
export const TRANSITIONS: Table = {
  idle: { newGame: "ready" },
  ready: { newGame: "ready", launch: "playing", end: "gameOver" },
  playing: { newGame: "ready", pause: "paused", ballLost: "lifeLost", levelCleared: "levelComplete", end: "gameOver" },
  paused: { newGame: "ready", resume: "playing", end: "gameOver" },
  lifeLost: { newGame: "ready", retry: "ready", outOfLives: "gameOver", end: "gameOver" },
  levelComplete: { newGame: "ready", nextLevel: "ready", win: "victory", end: "gameOver" },
  gameOver: { newGame: "ready" },
  victory: { newGame: "ready" },
};

export class GameStateMachine {
  private current: GameStateId = "idle";

  get state(): GameStateId {
    return this.current;
  }

  can(event: GameEventId): boolean {
    return TRANSITIONS[this.current][event] !== undefined;
  }

  /** Applies the event; returns [from, to] or null if the transition is illegal (state unchanged). */
  send(event: GameEventId): [GameStateId, GameStateId] | null {
    const next = TRANSITIONS[this.current][event];
    if (!next) return null;
    const from = this.current;
    this.current = next;
    return [from, next];
  }
}
