import Phaser from "phaser";
import type { ArcadeGame, GameEvents, GameInitOptions, GameSnapshot, GameStats, Unsubscribe } from "../core/types";
import { SynthPlayer } from "../core/audio";
import { configFor } from "./config";
import { PinatazoEngine } from "./engine";
import { attachPinatazoSfx } from "./sfx";
import { PinatazoScene } from "./scenes/PinatazoScene";

/** ArcadeGame implementation: owns the Phaser.Game and the engine, and nothing else leaks out. */
export class PinatazoGame implements ArcadeGame {
  private engine = new PinatazoEngine();
  private phaser: Phaser.Game | null = null;
  private readonly audio = new SynthPlayer();
  private detachSfx: (() => void) | null = null;
  private destroyed = false;

  initialize({ container, muted, orientation = "portrait" }: GameInitOptions): Promise<void> {
    // Nobody has subscribed yet (the platform subscribes after initialize), so swapping the engine is safe.
    this.engine = new PinatazoEngine(configFor(orientation));
    this.audio.setMuted(!!muted);
    this.detachSfx = attachPinatazoSfx(this.engine.fx, this.audio);
    const { width, height } = this.engine.config;
    const { SPACE, LEFT, RIGHT } = Phaser.Input.Keyboard.KeyCodes;
    return new Promise((resolve) => {
      if (this.destroyed) return resolve();
      this.phaser = new Phaser.Game({
        type: Phaser.AUTO,
        parent: container,
        width,
        height,
        backgroundColor: "#0a0a18",
        pixelArt: true,
        banner: false,
        audio: { noAudio: true },
        input: { keyboard: { capture: [SPACE, LEFT, RIGHT] } },
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width, height },
        scene: new PinatazoScene(this.engine),
        callbacks: { postBoot: () => resolve() },
      });
    });
  }

  start(): void {
    this.audio.unlock(); // Start New Game is a user gesture: browsers allow audio from here on
    this.engine.newGame();
  }
  pause(): void {
    this.engine.pause();
  }
  resume(): void {
    this.engine.resume();
  }
  restart(): void {
    this.start();
  }
  setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
    if (!muted) this.audio.unlock();
  }
  end(): void {
    this.engine.end();
  }
  getScore(): number {
    return this.engine.getScore();
  }
  getStats(): GameStats {
    return this.engine.getStats();
  }
  getSnapshot(): GameSnapshot {
    return this.engine.getSnapshot();
  }
  on<K extends keyof GameEvents>(event: K, handler: (payload: GameEvents[K]) => void): Unsubscribe {
    return this.engine.events.on(event, handler);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.detachSfx?.();
    this.audio.dispose();
    this.engine.dispose();
    this.phaser?.destroy(true); // removes canvas, input listeners, RAF loop, scene
    this.phaser = null;
  }
}
