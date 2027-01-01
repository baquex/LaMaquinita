import type { SynthPlayer } from "../core/audio";
import type { Emitter } from "../core/emitter";
import type { Unsubscribe } from "../core/types";
import type { PongFx } from "./fx";

/** Maps presentation events to sounds: plain square beeps, like the original cabinet. */
export function attachPongSfx(fx: Emitter<PongFx>, audio: SynthPlayer): Unsubscribe {
  const off = [
    fx.on("wall", () => audio.tone({ freq: 226, duration: 0.03, volume: 0.1 })),
    fx.on("paddle", () => audio.tone({ freq: 459, duration: 0.08, volume: 0.1 })),
    fx.on("point", ({ winner }) => audio.tone({ freq: winner === "player" ? 490 : 160, duration: 0.25, volume: 0.1 })),
    fx.on("gameEnded", ({ outcome }) => {
      const notes = outcome === "victory" ? [523, 659, 784, 1047, 1319] : [330, 262, 196, 131];
      notes.forEach((freq, i) => audio.tone({ freq, duration: 0.2, delay: 0.25 + i * 0.18, type: "triangle", volume: 0.16 }));
    }),
  ];
  return () => off.forEach((o) => o());
}
