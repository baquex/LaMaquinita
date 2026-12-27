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

## Development environment setup
Starting from a brand new machine (macOS shown; Linux is the same with your package manager).

### 1. Install the tools
| Tool | Version | Why | macOS install |
|---|---|---|---|
| Git | any | clone the repo | `xcode-select --install` or `brew install git` |
| Ruby | 4.0.5 (`backend/.ruby-version`) | Rails backend | a version manager: `brew install mise` (or rbenv / asdf), then `mise use -g ruby@4.0.5` |
| Node.js + npm | 22 or newer | frontend | `brew install node@22` (or via mise / nvm) |
| PostgreSQL 16 | 16 | database | **Docker Desktop** (easiest) *or* `brew install postgresql@16` |
| libpq | any | needed to compile the `pg` gem | `brew install libpq` (not needed if you installed `postgresql@16`) |

Docker is optional: the repo's `docker-compose.yml` just runs PostgreSQL 16. If you use your own PostgreSQL,
create a user `lamaquinita` with password `lamaquinita` (superuser or `CREATEDB`), or set the `DATABASE_*` variables from
[`.env.example`](.env.example).

Check everything is in place:
```sh
git --version && ruby -v && node -v && npm -v && docker --version   # docker only if you use it
```

### 2. Get the code and start the database
```sh
git clone git@github.com:baquex/LaMaquinita.git
cd LaMaquinita
docker compose up -d db          # PostgreSQL on :5432 (skip if you use a local PostgreSQL)
```

### 3. Backend (terminal 1)
```sh
cd backend
bundle install
bin/rails db:create db:migrate db:seed   # seed: Breakout available, 5 games "Coming Soon"
bin/rails server                         # http://localhost:3000
```

### 4. Frontend (terminal 2)
```sh
cd frontend
npm install
npm run dev                              # http://localhost:5173 (proxies /api to :3000)
```
Open http://localhost:5173. The leaderboard starts empty on a new database.

### 5. Verify
```sh
cd backend && bundle exec rspec
cd frontend && npm test && npm run typecheck
```

### Troubleshooting
- `Bundler::GemNotFound` / wrong Ruby: make sure `ruby -v` prints 4.0.5 inside `backend/`.
- `pg` gem fails to build: install libpq and retry (on macOS, `bundle config build.pg --with-pg-config=$(brew --prefix libpq)/bin/pg_config`).
- `connection refused` on port 5432: the database isn't running (start Docker Desktop, then `docker compose up -d db`), or another PostgreSQL is already using the port. Set `POSTGRES_PORT` and `DATABASE_PORT` to use another one.
- Frontend shows API errors: the Rails server must be running on :3000 (or set `VITE_API_PROXY_TARGET`).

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
