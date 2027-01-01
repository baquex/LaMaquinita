import type { SynthPlayer } from "../core/audio";
import type { Emitter } from "../core/emitter";
import type { Unsubscribe } from "../core/types";
import type { PinatazoFx } from "./fx";

/** Maps presentation events to sounds. The only place that decides what Piñatazo sounds like. */
export function attachPinatazoSfx(fx: Emitter<PinatazoFx>, audio: SynthPlayer): Unsubscribe {
  const off = [
    fx.on("shoot", () => audio.tone({ freq: 520, endFreq: 760, duration: 0.05, type: "triangle", volume: 0.07 })),
    fx.on("hit", () => audio.tone({ freq: 190, duration: 0.06, volume: 0.1 })),
    fx.on("break", () => {
      audio.tone({ freq: 240, endFreq: 90, duration: 0.14, type: "sawtooth", volume: 0.14 });
      audio.tone({ freq: 620, endFreq: 930, duration: 0.12, delay: 0.06, type: "triangle" });
    }),
    fx.on("fizzle", () => audio.tone({ freq: 1100, endFreq: 300, duration: 0.08, type: "sawtooth", volume: 0.07 })),
    fx.on("catch", ({ multiplier }) => audio.tone({ freq: 600 + multiplier * 90, duration: 0.06, type: "triangle", volume: 0.13 })),
    fx.on("streakLost", () => audio.tone({ freq: 300, endFreq: 180, duration: 0.16, type: "triangle" })),
    fx.on("lifeLost", () => audio.tone({ freq: 170, endFreq: 45, duration: 0.45, type: "sawtooth", volume: 0.18 })),
    fx.on("levelComplete", () => [523, 659, 587, 784, 1047].forEach((freq, i) => audio.tone({ freq, duration: 0.13, delay: 0.1 + i * 0.11 }))),
    fx.on("gameEnded", () => [349, 294, 220, 147].forEach((freq, i) => audio.tone({ freq, duration: 0.2, delay: i * 0.18, type: "triangle", volume: 0.16 }))),
  ];
  return () => off.forEach((o) => o());
}
