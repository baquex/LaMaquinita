import type { Unsubscribe } from "./types";

/** Tiny typed event emitter shared by game modules (no Phaser/DOM dependency). */
export class Emitter<Events extends object> {
  private handlers = new Map<keyof Events, Set<(payload: never) => void>>();

  on<K extends keyof Events>(event: K, handler: (payload: Events[K]) => void): Unsubscribe {
    const set = this.handlers.get(event) ?? new Set();
    set.add(handler as (payload: never) => void);
    this.handlers.set(event, set);
    return () => set.delete(handler as (payload: never) => void);
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    // Copy so handlers may unsubscribe while being notified.
    this.handlers.get(event)?.forEach((h) => (h as (p: Events[K]) => void)(payload));
  }

  clear(): void {
    this.handlers.clear();
  }
}
