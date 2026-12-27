import { useEffect, useRef, useState } from "react";
import type { GameDefinition } from "../games/core/registry";
import type { ArcadeGame, GameEvents, GameSnapshot } from "../games/core/types";
import { getStoredMuted } from "../services/preferences";

export type GameLoadStatus = "loading" | "ready" | "error";
export type GameResult = GameEvents["gameEnded"];

/** A timed effect currently active in the game (from `notice` events). `key` restarts the countdown animation. */
export interface ActiveEffect {
  id: string;
  kind: "good" | "bad";
  seconds: number;
  key: number;
}

// Mutually exclusive effects replace each other (mirrors the game's exclusive group).
const isPaddleEffect = (id: string) => id === "paddleLarge" || id === "paddleSmall";

const IDLE: GameSnapshot = { state: "idle", score: 0, lives: null, level: null };

/**
 * Owns a game instance's lifecycle for a React component: lazy-load, initialize into the container,
 * mirror its state, and always destroy on unmount (also under StrictMode's mount/unmount/mount).
 */
export function useArcadeGame(definition: GameDefinition | undefined, orientation: "portrait" | "landscape" = "portrait") {
  const containerRef = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<ArcadeGame | null>(null);
  const [status, setStatus] = useState<GameLoadStatus>("loading");
  const [snapshot, setSnapshot] = useState<GameSnapshot>(IDLE);
  const [result, setResult] = useState<GameResult | null>(null);
  const [effects, setEffects] = useState<ActiveEffect[]>([]);

  useEffect(() => {
    const load = definition?.load;
    const container = containerRef.current;
    if (!load || !container) return;

    let cancelled = false;
    let instance: ArcadeGame | null = null;
    const unsubscribe: Array<() => void> = [];
    setStatus("loading");

    (async () => {
      try {
        const create = await load();
        if (cancelled) return;
        instance = create();
        await instance.initialize({ container, muted: getStoredMuted(), orientation });
        if (cancelled) {
          instance.destroy();
          return;
        }
        const sync = () => setSnapshot(instance!.getSnapshot());
        unsubscribe.push(
          instance.on("stateChanged", ({ to }) => {
            sync();
            if (to === "ready") setResult(null);
            if (to !== "playing" && to !== "paused") setEffects([]); // effects end with the ball/level/game
          }),
          instance.on("notice", ({ code, params }) => {
            if (code === "powerUpStarted" && params) {
              const seconds = Number(params.seconds);
              if (seconds <= 0) return; // instant effects (multiball) have nothing to show
              const id = String(params.id);
              const kind = params.kind === "bad" ? "bad" : "good";
              setEffects((list) => [...list.filter((e) => e.id !== id && !(isPaddleEffect(id) && isPaddleEffect(e.id))), { id, kind, seconds, key: Date.now() + Math.random() }]);
            } else if (code === "powerUpEnded" && params) {
              setEffects((list) => list.filter((e) => e.id !== String(params.id)));
            }
          }),
          instance.on("scoreChanged", sync),
          instance.on("livesChanged", sync),
          instance.on("gameEnded", (r) => setResult(r)),
        );
        sync();
        setGame(instance);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe.forEach((u) => u());
      instance?.destroy();
      setGame(null);
      setSnapshot(IDLE);
      setResult(null);
      setEffects([]);
    };
  }, [definition, orientation]);

  return { containerRef, game, status, snapshot, result, effects };
}
