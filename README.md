# La Maquinita

A browser-based retro arcade platform with a neon look. Play in the browser with no account, and compete on a
per-game top-5 leaderboard. Available in English and Spanish (Mexico).

Today the platform ships one game, **Breakout**, with 10 levels, power-ups, armoured and explosive bricks, and
synthesized sound. Five more games (Tetris, Pong, Frogger, Space Invaders, Pac-Man) appear as "Coming Soon".

| Part | Stack | Docs |
|---|---|---|
| [`frontend/`](frontend/README.md) | React 19, TypeScript, Phaser 3, Vite, Lingui | UI, game engine, i18n, how to add a game |
| [`backend/`](backend/README.md) | Rails 8 (API-only), PostgreSQL 16 | API, models, score validation |
| [`docs/`](docs) | | [`api.md`](docs/api.md) API contracts, [`anticheat.md`](docs/anticheat.md) score validation |

## Features
- Anonymous play: a random session token is created on first visit (no login).
- Top-5 leaderboard per game. After a qualifying game you enter a name and see the updated top 5, then play again or go back to the game list.
- Breakout: lives, 10 levels, 7 brick types, power-ups (45% good / 55% bad drops), pause/resume, keyboard, mouse and touch controls, fullscreen.
- Responsive: landscape field on wide screens, portrait on phones.
- Score integrity: server-side runs and validation, rate limiting, one-time submission (see [`docs/anticheat.md`](docs/anticheat.md)).

## Quick start
Requirements: Ruby 4.0 (see `backend/.ruby-version`), Node 22+, Docker (or any local PostgreSQL 16).

```sh
docker compose up -d db                 # PostgreSQL on :5432
cd backend && bundle install
bin/rails db:create db:migrate db:seed
bin/rails server                        # API on http://localhost:3000

cd ../frontend && npm install
npm run dev                             # http://localhost:5173 (proxies /api to :3000)
```

Configuration is via environment variables; see [`.env.example`](.env.example).

## Tests
```sh
cd backend && bundle exec rspec
cd frontend && npm test && npm run typecheck
```

## How it fits together
- **React** renders the pages, HUD, overlays and leaderboard. **Phaser** only draws the game and handles input. Game text is never drawn by Phaser, so it can be translated.
- Every game implements one `ArcadeGame` interface (`initialize / start / pause / resume / restart / end / getScore / getStats / destroy`), so new games plug into the platform without changes to it.
- **Rails** stores games, runs and scores and validates every submitted score.
- Score flow: start a run, finish it (the server validates score and stats and says whether it qualifies), then submit the player's name.

## Keeping client and server in sync
The Breakout validator (`backend/app/services/scores/validators/breakout.rb`) mirrors facts from the client: bricks per
level, max 7 points per brick and the number of levels. A frontend test pins the brick counts. If you change layouts,
brick points or the level count, update the validator too.

## Roadmap
More games, following the steps in [`frontend/README.md`](frontend/README.md#adding-a-game).

## Decisions and assumptions
- The session token is random, stored in the browser's localStorage, and stored server-side only as a SHA-256 digest.
- Game names and descriptions are translated in the frontend registry; the database holds English fallbacks.
- Rate limiting uses an in-process memory store (fine for one server). Use Redis or Solid Cache for multi-process deployments.
