# Score integrity: design and limitations

## Threat model
Games simulate in the browser, so any score the client sends can be forged by someone willing to read the
network traffic or the JavaScript. The platform is anonymous and low-stakes; the goal is to stop **casual**
tampering and abuse, not to be tamper-proof.

## What the server enforces (MVP)
1. **Anonymous session** (`POST /api/sessions`): random 256-bit bearer token, stored server-side only as a SHA-256 digest.
2. **Run lifecycle**: `POST /games/:slug/runs` when the player presses *Start New Game* records `started_at` on the
   server. A run belongs to one session and one game.
3. **Finish** (`POST /runs/:id/finish`, once per run): the client reports `score` + numeric `stats`. The server
   runs the game's validator (`app/services/scores/validators/`) and either marks the run `finished` with a
   *validated score* or `rejected`. Breakout checks, among others:
   - types/ranges, plausible level/stat combinations;
   - score between 1 and 7 points per destroyed brick (the configured max);
   - bricks destroyed within what the reached levels contain, and at least the completed levels' bricks;
   - reported play time not longer than server-observed elapsed time, minimum play time, max bricks per second;
   - an absolute score ceiling.

   Tetris checks that the level matches the lines, that the pieces could have filled those lines and fit on the
   board, that the score is within what those lines and drops could be worth, and the pace of play.

   Pong's score follows entirely from its stats, so the server recomputes it and requires an exact match. It also
   checks that the match result is possible and that the points and returns fit in the time played.

   Ajolote checks the score against the flowers delivered (each worth 100 to 150, plus the level bonuses), and that
   there were enough hops and time to fetch them.

   Piñatazo checks the piñatas broken against the size of the waves played, the candy against the piñatas, the score
   against both, and the pace of play.

   Xolo checks the food eaten against the levels played and the time needed to walk to it, the cats caught against the
   chiles, and the score against all of them.

   Limits live in `Game#config` (JSON) with code defaults, so tuning needs no deploy of game code.
4. **Submit** (`POST /scores`): requires a *finished* run owned by the session; the submitted `score` must equal
   the validated one (the client's number is never trusted on its own); the run can be submitted **once**
   (status check under a row lock + `UNIQUE(scores.game_run_id)`); the score must still qualify for the top 5.
5. **Names** are normalised (NFC), control characters removed, whitespace collapsed, 1–20 chars, `<`/`>` rejected.
   Stored as plain text; React escapes on output.
6. **Rate limits** (Rack::Attack, env-tunable): sessions per IP, runs/finish per IP, score submissions per IP per
   minute and per session per hour.

## Limitations (be honest about them)
- A determined attacker can start a run, wait, and submit a *plausible but fabricated* score and stats.
  The checks bound how high a forged score can go for a given elapsed time; they don't prove it was earned.
- Tokens live in localStorage; clearing storage creates a new session (and doesn't hurt anyone else's data).
- In-memory rate-limit store is per process.
- No profanity filtering is applied to names.

## Path to stronger validation
Every game already goes through `game_runs` + a per-game `Validator`, so these upgrades slot in without API changes:
- **Input replay**: the Breakout rules are a pure, deterministic fixed-step simulation (`games/breakout/rules`,
  `engine.ts`). The client could upload `{seed, input log}` with `finish`, and the server (or a job) re-simulates
  it. This needs a port or shared runtime of the rules (e.g. run the TS engine under Node in a worker).
- Server-issued per-run seeds, signed run tokens, and anomaly flagging.
