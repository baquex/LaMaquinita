import type { SynthPlayer } from "../core/audio";
import type { Emitter } from "../core/emitter";
import type { Unsubscribe } from "../core/types";
import type { XoloFx } from "./fx";

/** Maps presentation events to sounds. The only place that decides what Xolo sounds like. */
export function attachXoloSfx(fx: Emitter<XoloFx>, audio: SynthPlayer): Unsubscribe {
  const off = [
    fx.on("crumb", ({ eaten }) => audio.tone({ freq: [196, 233, 175][eaten % 3], duration: 0.035, type: "triangle", volume: 0.12 })),
    fx.on("chile", () => [392, 523, 784].forEach((freq, i) => audio.tone({ freq, endFreq: freq * 1.25, duration: 0.12, delay: i * 0.07, type: "sawtooth", volume: 0.1 }))),
    fx.on("cat", ({ chain }) => audio.tone({ freq: 500 + chain * 130, endFreq: 1100 + chain * 130, duration: 0.2, type: "triangle", volume: 0.18 })),
    fx.on("treat", () => [587, 740, 988].forEach((freq, i) => audio.tone({ freq, duration: 0.09, delay: i * 0.06, type: "triangle", volume: 0.17 }))),
    fx.on("extraLife", () => [523, 659, 784, 659, 1047].forEach((freq, i) => audio.tone({ freq, duration: 0.1, delay: i * 0.09, type: "triangle", volume: 0.18 }))),
    fx.on("lifeLost", () => [330, 262].forEach((freq, i) => audio.tone({ freq, endFreq: freq * 0.6, duration: 0.3, delay: i * 0.28, type: "sawtooth", volume: 0.13 }))),
    fx.on("levelComplete", () => [392, 494, 587, 784, 988].forEach((freq, i) => audio.tone({ freq, duration: 0.14, delay: i * 0.11 }))),
    fx.on("gameEnded", () => [294, 247, 208, 147].forEach((freq, i) => audio.tone({ freq, duration: 0.22, delay: i * 0.19, type: "triangle", volume: 0.16 }))),
  ];
  return () => off.forEach((o) => o());
}
