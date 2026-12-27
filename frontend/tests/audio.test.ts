import { describe, expect, it, vi } from "vitest";
import { SynthPlayer } from "../src/games/core/audio";
import { Emitter } from "../src/games/core/emitter";
import { attachBreakoutSfx } from "../src/games/breakout/sfx";
import type { BreakoutFx } from "../src/games/breakout/fx";

function fakeContext() {
  const osc = () => ({ type: "", frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn((n: unknown) => n), start: vi.fn(), stop: vi.fn() });
  const gain = () => ({ gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn((n: unknown) => n) });
  const oscillators: ReturnType<typeof osc>[] = [];
  const ctx = {
    currentTime: 0,
    state: "suspended",
    destination: {},
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    createOscillator: vi.fn(() => {
      const o = osc();
      oscillators.push(o);
      return o;
    }),
    createGain: vi.fn(gain),
  };
  return { ctx, oscillators };
}

describe("SynthPlayer", () => {
  it("is silent until unlocked, and when muted", () => {
    const { ctx, oscillators } = fakeContext();
    const p = new SynthPlayer(false, () => ctx as unknown as AudioContext);
    p.tone({ freq: 440, duration: 0.1 });
    expect(oscillators).toHaveLength(0); // no user gesture yet
    p.unlock();
    expect(ctx.resume).toHaveBeenCalled();
    p.tone({ freq: 440, duration: 0.1 });
    expect(oscillators).toHaveLength(1);
    p.setMuted(true);
    p.tone({ freq: 440, duration: 0.1 });
    expect(oscillators).toHaveLength(1);
  });

  it("starts muted when asked and unmutes at runtime", () => {
    const { ctx, oscillators } = fakeContext();
    const p = new SynthPlayer(true, () => ctx as unknown as AudioContext);
    p.unlock();
    p.tone({ freq: 440, duration: 0.1 });
    expect(oscillators).toHaveLength(0);
    p.setMuted(false);
    p.tone({ freq: 440, duration: 0.1 });
    expect(oscillators).toHaveLength(1);
  });

  it("limits simultaneous voices", () => {
    const { ctx, oscillators } = fakeContext();
    const p = new SynthPlayer(false, () => ctx as unknown as AudioContext, 3);
    p.unlock();
    for (let i = 0; i < 10; i++) p.tone({ freq: 300, duration: 0.1 });
    expect(oscillators).toHaveLength(3);
  });

  it("survives a missing AudioContext and cleans up on dispose", () => {
    const broken = new SynthPlayer(false, () => {
      throw new Error("nope");
    });
    expect(() => {
      broken.unlock();
      broken.tone({ freq: 1, duration: 1 });
    }).not.toThrow();

    const { ctx } = fakeContext();
    const p = new SynthPlayer(false, () => ctx as unknown as AudioContext);
    p.unlock();
    p.dispose();
    p.dispose();
    expect(ctx.close).toHaveBeenCalledTimes(1);
    p.tone({ freq: 1, duration: 1 });
  });
});

describe("Breakout sound mapping", () => {
  it("plays sounds for game events and detaches cleanly", () => {
    const fx = new Emitter<BreakoutFx>();
    const audio = { tone: vi.fn() } as unknown as SynthPlayer;
    const detach = attachBreakoutSfx(fx, audio);
    fx.emit("paddle", undefined);
    fx.emit("brickHit", { x: 0, y: 0, color: 0, destroyed: true, points: 4 });
    fx.emit("powerUpCollected", { id: "laser", kind: "good" });
    expect((audio.tone as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThanOrEqual(4);
    detach();
    (audio.tone as ReturnType<typeof vi.fn>).mockClear();
    fx.emit("paddle", undefined);
    expect(audio.tone).not.toHaveBeenCalled();
  });
});
