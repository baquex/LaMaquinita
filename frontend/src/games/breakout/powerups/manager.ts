import type { PowerUpId } from "../config/powerups";
import type { PowerUpDef, PowerUpTarget } from "./types";

interface Active {
  def: PowerUpDef;
  remaining: number;
}

export interface Activation {
  def: PowerUpDef;
  /** Ids of effects replaced by this one (same group). */
  replaced: PowerUpId[];
}

/** Owns activation, countdown, expiry and cleanup of timed effects. Driven by the simulation clock (no timers). */
export class PowerUpManager {
  private active = new Map<PowerUpId, Active>();

  constructor(
    private readonly target: PowerUpTarget,
    private readonly defs: readonly PowerUpDef[],
  ) {}

  get(id: PowerUpId): PowerUpDef | undefined {
    return this.defs.find((d) => d.id === id);
  }

  isActive(id: PowerUpId): boolean {
    return this.active.has(id);
  }

  activeList(): { id: PowerUpId; remaining: number }[] {
    return [...this.active.values()].map((a) => ({ id: a.def.id, remaining: a.remaining }));
  }

  /** Pick a power-up by weight. `roll` is a uniform [0,1) number. */
  pick(roll: number): PowerUpDef | undefined {
    const pool = this.defs.filter((d) => d.dropWeight > 0);
    const total = pool.reduce((sum, d) => sum + d.dropWeight, 0);
    if (total <= 0) return undefined;
    let n = roll * total;
    for (const d of pool) {
      if ((n -= d.dropWeight) < 0) return d;
    }
    return pool[pool.length - 1];
  }

  activate(id: PowerUpId): Activation | undefined {
    const def = this.get(id);
    if (!def) return undefined;

    const replaced: PowerUpId[] = [];
    if (def.group) {
      for (const other of [...this.active.values()]) {
        if (other.def.group === def.group && other.def.id !== id) {
          other.def.expire(this.target);
          this.active.delete(other.def.id);
          replaced.push(other.def.id);
        }
      }
    }

    const existing = this.active.get(id);
    if (existing) {
      existing.remaining = def.durationSeconds ?? 0; // picking it up again refreshes, never stacks
      return { def, replaced };
    }
    def.apply(this.target);
    if (def.durationSeconds !== null) this.active.set(id, { def, remaining: def.durationSeconds });
    return { def, replaced };
  }

  /** Advance the clock; returns ids that expired. */
  tick(dt: number): PowerUpId[] {
    const expired: PowerUpId[] = [];
    for (const a of [...this.active.values()]) {
      a.remaining -= dt;
      if (a.remaining <= 0) {
        a.def.expire(this.target);
        this.active.delete(a.def.id);
        expired.push(a.def.id);
      }
    }
    return expired;
  }

  /** Undo every active effect (life lost, level change, new game). */
  clear(): void {
    for (const a of this.active.values()) a.def.expire(this.target);
    this.active.clear();
  }
}
