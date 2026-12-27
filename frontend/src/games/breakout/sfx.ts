import type { SynthPlayer } from "../core/audio";
import type { Emitter } from "../core/emitter";
import type { Unsubscribe } from "../core/types";
import type { BreakoutFx } from "./fx";

/** Maps presentation events to sounds. The only place that decides what Breakout sounds like. */
export function attachBreakoutSfx(fx: Emitter<BreakoutFx>, audio: SynthPlayer): Unsubscribe {
  const off = [
    fx.on("launch", () => audio.tone({ freq: 330, endFreq: 660, duration: 0.12 })),
    fx.on("wall", () => audio.tone({ freq: 200, duration: 0.05, volume: 0.08 })),
    fx.on("paddle", () => audio.tone({ freq: 260, duration: 0.07, type: "triangle", volume: 0.16 })),
    fx.on("brickHit", ({ destroyed, points }) =>
      audio.tone({ freq: destroyed ? 380 + points * 70 : 200, duration: destroyed ? 0.09 : 0.06, volume: destroyed ? 0.12 : 0.09 }),
    ),
    fx.on("explosion", () => audio.tone({ freq: 160, endFreq: 40, duration: 0.3, type: "sawtooth", volume: 0.18 })),
    fx.on("laser", () => audio.tone({ freq: 900, endFreq: 300, duration: 0.08, type: "sawtooth", volume: 0.06 })),
    fx.on("powerUpCollected", ({ kind }) => {
      if (kind === "good") {
        audio.tone({ freq: 520, duration: 0.08 });
        audio.tone({ freq: 780, duration: 0.12, delay: 0.08 });
      } else {
        audio.tone({ freq: 300, endFreq: 120, duration: 0.25, type: "sawtooth" });
      }
    }),
    fx.on("lifeLost", () => audio.tone({ freq: 400, endFreq: 80, duration: 0.5, type: "sawtooth", volume: 0.16 })),
    fx.on("levelComplete", () => {
      [523, 659, 784, 1047].forEach((f, i) => audio.tone({ freq: f, duration: 0.14, delay: i * 0.12 }));
    }),
    fx.on("gameEnded", ({ outcome }) => {
      const notes = outcome === "victory" ? [523, 659, 784, 1047, 1319] : [330, 262, 196, 131];
      notes.forEach((f, i) => audio.tone({ freq: f, duration: 0.2, delay: i * 0.18, type: "triangle", volume: 0.16 }));
    }),
  ];
  return () => off.forEach((o) => o());
}
