# REST API (v1)

All responses are JSON. Success: `{ "data": ... }`. Error: `{ "error": { "code", "message_key", "details" } }`.
`code` is stable and translated by the frontend (`src/i18n/errors.ts`); never display server text.
Authenticated endpoints expect `Authorization: Bearer <token>` from `POST /api/sessions`.

## Implemented (Phase 2)

| Endpoint | Auth | Response |
|---|---|---|
| `POST /api/sessions` | – | 201 `{ session_id, token }`. Throttled per IP (`RATE_LIMIT_SESSIONS_PER_MINUTE`, default 20) → 429 `rate_limited` + `Retry-After` |
| `GET /api/games` | – | 200 `[{ slug, name, description, thumbnail_url, status }]`, ordered by `position` |
| `GET /api/games/:slug` | – | 200 game, or 404 `not_found` |

`status` is `available` or `coming_soon`. TypeScript types: `frontend/src/types/api.ts`.

## Leaderboard and scores (Phase 4)

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /api/games/:slug/leaderboard` | – | 200 top 5: `[{ rank, player_name, score, achieved_at }]`. Order: score desc, `achieved_at` asc (earliest wins ties), id asc |
| `POST /api/games/:slug/runs` | Bearer | Called on *Start New Game*. 201 `{ run_id }`; 422 `game_unavailable`; 429 |
| `POST /api/games/:slug/runs/:id/finish` | Bearer | Body `{ score, stats }` (integers). 200 `{ qualifies, rank }`; 422 `invalid_score` with `details.reasons[]`; 409 `run_already_finished`; 404 if the run isn't yours / this game's |
| `POST /api/games/:slug/scores` | Bearer | Body `{ run_id, player_name, score }`. 201 `{ score, leaderboard }`. 409 `already_submitted` / `run_not_finished`; 422 `score_mismatch`, `not_qualified`, `validation_failed` (`details.player_name[]`: `blank`, `too_long`, `invalid_characters`); 429 |

`stats` for Breakout: `level`, `levelsCompleted`, `bricksDestroyed`, `timeSeconds`; for Tetris: `level`, `lines`, `tetrises`
(four lines at once), `pieces`, `timeSeconds`; for Pong: `pointsWon`, `pointsLost`, `returns`, `longestRally`, `timeSeconds`;
for Ajolote: `level`, `levelsCompleted`, `flowers`, `hops`, `dives`, `timeSeconds`;
for Piñatazo: `level`, `levelsCompleted`, `broken`, `candies`, `bestStreak`, `timeSeconds`;
for Xolo: `level`, `levelsCompleted`, `crumbs`, `chiles`, `catsCaught`, `treats`, `timeSeconds`.
limits are described in `docs/anticheat.md`. A score of 0 never qualifies; a tie with 5th place does not displace it.
