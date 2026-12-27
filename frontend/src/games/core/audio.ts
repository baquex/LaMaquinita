export interface ToneOptions {
  freq: number;
  /** If set, the pitch slides from `freq` to `endFreq` over the duration. */
  endFreq?: number;
  duration: number;
  type?: OscillatorType;
  volume?: number;
  /** Seconds from now. */
  delay?: number;
}

type ContextFactory = () => AudioContext;

const defaultFactory: ContextFactory = () => {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) throw new Error("WebAudio unavailable");
  return new Ctor();
};

/**
 * Tiny synthesizer for arcade blips (no audio assets to load). Shared by all games.
 * Browsers only allow audio after a user gesture, so the context is created lazily in `unlock()`,
 * which games call from start()/launch().
 */
export class SynthPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices: number[] = [];
  private disposed = false;

  constructor(
    private muted = false,
    private readonly factory: ContextFactory = defaultFactory,
    private readonly maxVoicesPer100ms = 8,
  ) {}

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 1;
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** Create/resume the audio context. Call from a user-gesture handler. Never throws. */
  unlock(): void {
    if (this.disposed) return;
    try {
      if (!this.ctx) {
        this.ctx = this.factory();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      this.ctx = null; // no audio support: stay silent
    }
  }

  tone({ freq, endFreq, duration, type = "square", volume = 0.12, delay = 0 }: ToneOptions): void {
    if (this.muted || this.disposed || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    // Voice limit keeps explosions/chain reactions from turning into noise.
    this.voices = this.voices.filter((t) => now - t < 0.1);
    if (this.voices.length >= this.maxVoicesPer100ms) return;
    this.voices.push(now);

    const start = now + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 1), start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.voices = [];
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    if (ctx) void ctx.close().catch(() => undefined);
  }
}
