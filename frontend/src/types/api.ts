// Mirrors docs/api.md. Keep in sync with the Rails serializers.
export type GameStatus = "available" | "coming_soon";

export interface GameDto {
  slug: string;
  name: string;
  description: string | null;
  thumbnail_url: string | null;
  status: GameStatus;
}

export interface SessionDto {
  session_id: string;
  token: string;
}

export interface ApiEnvelope<T> {
  data: T;
}

export interface ApiErrorBody {
  error: { code: string; message_key: string; details: Record<string, string[]> | Record<string, unknown> };
}

export interface LeaderboardEntry {
  rank: number;
  player_name: string;
  score: number;
  /** ISO 8601 */
  achieved_at: string;
}

export interface RunDto {
  run_id: string;
}

export interface FinishResultDto {
  qualifies: boolean;
  rank: number | null;
}

export interface SubmittedScoreDto {
  score: LeaderboardEntry;
  leaderboard: LeaderboardEntry[];
}
