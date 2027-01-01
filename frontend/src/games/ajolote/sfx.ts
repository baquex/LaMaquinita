import type { SynthPlayer } from "../core/audio";
import type { Emitter } from "../core/emitter";
import type { Unsubscribe } from "../core/types";
import type { AjoloteFx } from "./fx";

/** Maps presentation events to sounds. The only place that decides what Ajolote sounds like. */
export function attachAjoloteSfx(fx: Emitter<AjoloteFx>, audio: SynthPlayer): Unsubscribe {
  const off = [
    fx.on("hop", () => audio.tone({ freq: 300, endFreq: 420, duration: 0.05, type: "triangle", volume: 0.1 })),
    fx.on("splash", () => audio.tone({ freq: 700, endFreq: 240, duration: 0.12, type: "sine", volume: 0.16 })),
    fx.on("dive", () => audio.tone({ freq: 420, endFreq: 110, duration: 0.28, type: "sine", volume: 0.18 })),
    fx.on("pick", () => {
      audio.tone({ freq: 587, duration: 0.07 });
      audio.tone({ freq: 880, duration: 0.1, delay: 0.07 });
    }),
    fx.on("deliver", () => [440, 554, 740].forEach((freq, i) => audio.tone({ freq, duration: 0.11, delay: i * 0.08, type: "triangle", volume: 0.16 }))),
    fx.on("lifeLost", ({ reason }) =>
      reason === "dry"
        ? audio.tone({ freq: 260, endFreq: 70, duration: 0.6, type: "triangle", volume: 0.18 })
        : audio.tone({ freq: 200, endFreq: 50, duration: 0.35, type: "sawtooth", volume: 0.16 }),
    ),
    fx.on("levelComplete", () => [494, 622, 740, 988].forEach((freq, i) => audio.tone({ freq, duration: 0.15, delay: 0.25 + i * 0.13 }))),
    fx.on("gameEnded", () => [370, 311, 233, 156].forEach((freq, i) => audio.tone({ freq, duration: 0.2, delay: i * 0.18, type: "triangle", volume: 0.16 }))),
  ];
  return () => off.forEach((o) => o());
}
