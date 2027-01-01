import type { SynthPlayer } from "../core/audio";
import type { Emitter } from "../core/emitter";
import type { Unsubscribe } from "../core/types";
import type { TetrisFx } from "./fx";

/** Maps presentation events to sounds. The only place that decides what Tetris sounds like. */
export function attachTetrisSfx(fx: Emitter<TetrisFx>, audio: SynthPlayer): Unsubscribe {
  const off = [
    fx.on("move", () => audio.tone({ freq: 220, duration: 0.03, volume: 0.05 })),
    fx.on("rotate", () => audio.tone({ freq: 440, duration: 0.05, type: "triangle", volume: 0.12 })),
    fx.on("hold", () => audio.tone({ freq: 330, endFreq: 500, duration: 0.09, type: "triangle" })),
    fx.on("hardDrop", () => audio.tone({ freq: 180, endFreq: 60, duration: 0.1, volume: 0.14 })),
    fx.on("lock", () => audio.tone({ freq: 140, duration: 0.05, type: "triangle", volume: 0.14 })),
    fx.on("linesCleared", ({ rows }) => {
      const notes = rows.length === 4 ? [523, 659, 784, 1047] : [523, 659, 784].slice(0, rows.length);
      notes.forEach((freq, i) => audio.tone({ freq, duration: 0.12, delay: i * 0.07 }));
    }),
    fx.on("levelUp", () => {
      audio.tone({ freq: 660, duration: 0.1, delay: 0.32, type: "triangle", volume: 0.16 });
      audio.tone({ freq: 990, duration: 0.16, delay: 0.42, type: "triangle", volume: 0.16 });
    }),
    fx.on("gameEnded", () => {
      [330, 262, 196, 131].forEach((freq, i) => audio.tone({ freq, duration: 0.2, delay: i * 0.18, type: "triangle", volume: 0.16 }));
    }),
  ];
  return () => off.forEach((o) => o());
}
