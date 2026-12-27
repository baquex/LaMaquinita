import { useCallback, useEffect, useRef, useState } from "react";
import type { ArcadeGame } from "../games/core/types";
import type { GameResult } from "./useArcadeGame";
import { ApiError } from "../services/api/errors";
import { finishRun, startRun, submitScore } from "../services/api/scores";
import type { LeaderboardEntry } from "../types/api";

export type ScorePhase =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "error"; error: ApiError }
  | { kind: "notQualified" }
  | { kind: "naming"; rank: number; submitting: boolean; error: ApiError | null }
  | { kind: "submitted"; rank: number; leaderboard: LeaderboardEntry[] };

/**
 * Platform-side score handling, kept outside the game: opens a server-side run when a game starts,
 * validates the finished score, asks whether it qualifies, and submits the player's name.
 */
export function useScoreFlow(
  slug: string,
  game: ArcadeGame | null,
  result: GameResult | null,
  onLeaderboard: (entries: LeaderboardEntry[]) => void,
) {
  const [phase, setPhase] = useState<ScorePhase>({ kind: "idle" });
  const run = useRef<Promise<string | null>>(Promise.resolve(null));
  const submitting = useRef(false);

  /** Start a game AND its server-side run. Use this instead of calling game.start() directly. */
  const startGame = useCallback(() => {
    if (!game) return;
    game.start();
    run.current = startRun(slug).then((r) => r.run_id, () => null);
  }, [game, slug]);

  const check = useCallback(async (r: GameResult) => {
    setPhase({ kind: "checking" });
    try {
      const runId = await run.current;
      if (!runId) throw new ApiError("run_unavailable", 0);
      const res = await finishRun(slug, runId, r.score, r.stats);
      setPhase(res.qualifies && res.rank ? { kind: "naming", rank: res.rank, submitting: false, error: null } : { kind: "notQualified" });
    } catch (e) {
      setPhase({ kind: "error", error: e instanceof ApiError ? e : new ApiError("unknown", 0) });
    }
  }, [slug]);

  // Evaluate each finished game once.
  useEffect(() => {
    if (!result) return setPhase({ kind: "idle" });
    void check(result);
  }, [result, check]);

  const retry = useCallback(() => {
    if (result) void check(result);
  }, [result, check]);

  const submit = useCallback(
    async (name: string) => {
      if (!result || submitting.current) return;
      submitting.current = true;
      setPhase((p) => (p.kind === "naming" ? { ...p, submitting: true, error: null } : p));
      try {
        const runId = await run.current;
        if (!runId) throw new ApiError("run_unavailable", 0);
        const res = await submitScore(slug, runId, name, result.score);
        onLeaderboard(res.leaderboard);
        setPhase({ kind: "submitted", rank: res.score.rank, leaderboard: res.leaderboard });
      } catch (e) {
        const error = e instanceof ApiError ? e : new ApiError("unknown", 0);
        const final = ["already_submitted", "not_qualified", "invalid_score"].includes(error.code);
        setPhase((p) =>
          p.kind !== "naming" ? p : final ? { kind: "error", error } : { ...p, submitting: false, error },
        );
      } finally {
        submitting.current = false;
      }
    },
    [result, slug, onLeaderboard],
  );

  return { phase, startGame, retry, submit };
}
