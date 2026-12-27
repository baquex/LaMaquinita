import type { FinishResultDto, LeaderboardEntry, RunDto, SubmittedScoreDto } from "../../types/api";
import type { GameStats } from "../../games/core/types";
import { apiRequest } from "./client";

const base = (slug: string) => `/games/${encodeURIComponent(slug)}`;

export const fetchLeaderboard = (slug: string) => apiRequest<LeaderboardEntry[]>(`${base(slug)}/leaderboard`);

/** Called when a new game starts; the server records the start time. */
export const startRun = (slug: string) => apiRequest<RunDto>(`${base(slug)}/runs`, { method: "POST", body: {}, auth: true });

export const finishRun = (slug: string, runId: string, score: number, stats: GameStats) =>
  apiRequest<FinishResultDto>(`${base(slug)}/runs/${encodeURIComponent(runId)}/finish`, {
    method: "POST",
    body: { score, stats },
    auth: true,
  });

export const submitScore = (slug: string, runId: string, playerName: string, score: number) =>
  apiRequest<SubmittedScoreDto>(`${base(slug)}/scores`, {
    method: "POST",
    body: { run_id: runId, player_name: playerName, score },
    auth: true,
  });
