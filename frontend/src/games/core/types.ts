/**
 * Shared contract between the platform (React) and every game module.
 * Games never import React or the API layer; the platform never imports a game's internals.
 */
export type GameStateId =
  | "idle"
  | "ready"
  | "playing"
  | "paused"
  | "lifeLost"
  | "levelComplete"
  | "gameOver"
  | "victory";

/** Numeric, language-neutral stats; labelled in the UI via GameDefinition.statLabels. */
export type GameStats = Record<string, number>;

export interface GameSnapshot {
  state: GameStateId;
  score: number;
  lives: number | null;
  level: number | null;
}

export type GameOutcome = "gameOver" | "victory";

export interface GameEvents {
  stateChanged: { from: GameStateId; to: GameStateId };
  scoreChanged: { score: number };
  livesChanged: { lives: number };
  /** `code` is a stable identifier the UI maps to a translated message. Never text. */
  notice: { code: string; params?: Record<string, string | number> };
  gameEnded: { outcome: GameOutcome; score: number; stats: GameStats };
}

export type Unsubscribe = () => void;

export interface GameInitOptions {
  container: HTMLElement;
  /** Shape of the screen: lets a game pick a wide or tall playfield. */
  orientation?: "portrait" | "landscape";
  muted?: boolean;
}

export interface ArcadeGame {
  /** Create the canvas/engine and load assets. Leaves the game in `idle`; never starts play. */
  initialize(options: GameInitOptions): Promise<void>;
  /** Begin a new run. The only way play begins. */
  start(): void;
  pause(): void;
  resume(): void;
  /** Abandon the current run and begin a fresh one. */
  restart(): void;
  /** Force the current run to end (emits `gameEnded`). */
  end(): void;
  getScore(): number;
  getStats(): GameStats;
  getSnapshot(): GameSnapshot;
  on<K extends keyof GameEvents>(event: K, handler: (payload: GameEvents[K]) => void): Unsubscribe;
  /** Optional: games with sound implement this; the platform owns the saved preference. */
  setMuted?(muted: boolean): void;
  /** Idempotent. Releases the engine, listeners, timers and input handlers. */
  destroy(): void;
}
