# La Maquinita

A browser-based retro arcade platform with a neon look. Play in the browser with no account, and compete on a
per-game top-5 leaderboard. Available in English and Spanish (Mexico).

Today the platform ships six games, all with synthesized sound: **Breakout**, with 10 levels, power-ups, armoured and
explosive bricks; **Tetris**, endless, with hold, a 3-piece preview and 15 speed levels; **Pong**, a match to 11 points
against the computer; and three original games: **Ajolote**, about an axolotl carrying marigolds home across streets and canals,
**Piñatazo**, where a masked cat with a slingshot defends a rooftop from piñatas; and **Xolo**, where a street dog
eats his way through a night market hunted by four cats.

| Part | Stack | Docs |
|---|---|---|
| [`frontend/`](frontend/README.md) | React 19, TypeScript, Phaser 3, Vite, Lingui | UI, game engine, i18n, how to add a game |
| [`backend/`](backend/README.md) | Rails 8 (API-only), PostgreSQL 16 | API, models, score validation |
| [`docs/`](docs) | | [`api.md`](docs/api.md) API contracts, [`anticheat.md`](docs/anticheat.md) score validation |

## Features
- Anonymous play: a random session token is created on first visit (no login).
- Top-5 leaderboard per game. After a qualifying game you enter a name and see the updated top 5, then play again or go back to the game list.
- Breakout: lives, 10 levels, 7 brick types, power-ups (45% good / 55% bad drops), pause/resume, keyboard, mouse and touch controls, fullscreen.
- Tetris: wall kicks, landing preview, hold, soft and hard drop; keyboard, mouse and touch (drag, tap, flick) controls.
- Pong: the computer tries harder as you get closer to winning, and the court stands upright on phones.
- Ajolote: endless levels over 6 street and canal layouts, currents, diving under boats and a moisture meter.
- Piñatazo: endless waves of four kinds of piñata, candy to catch and a multiplier for not dropping any.
- Xolo: four cats with different tempers, chiles that turn the chase around, bonus fruit and an extra life at 10,000.
- Responsive: landscape field on wide screens, portrait on phones.
- Score integrity: server-side runs and validation, rate limiting, one-time submission (see [`docs/anticheat.md`](docs/anticheat.md)).

## Development environment setup

### Option A: everything in Docker (recommended)
You only need **Git** and **Docker** (Docker Desktop on macOS/Windows, Docker Engine + Compose on Linux).
Ruby, Node and PostgreSQL run inside containers, with the versions pinned in `backend/Dockerfile.dev` and `frontend/Dockerfile.dev`.

```sh
git clone git@github.com:baquex/LaMaquinita.git
cd LaMaquinita
docker compose up --build        # first run takes a few minutes
```
Open http://localhost:5173. This starts PostgreSQL, the Rails API (http://localhost:3000, database created, migrated and seeded
automatically) and the Vite dev server. Your source folders are mounted into the containers, so code changes reload as you save.

```sh
docker compose up -d             # run in the background (then: docker compose logs -f backend)
docker compose down              # stop (data is kept in the pgdata volume)
docker compose down -v           # stop AND delete the database and installed gems/packages

# Tests (backend uses the separate lamaquinita_test database, never your dev data)
docker compose run --rm -e RAILS_ENV=test backend sh -c "bin/rails db:create db:schema:load && bundle exec rspec"
docker compose run --rm --no-deps frontend sh -c "npm test && npm run typecheck"

# Other commands
docker compose exec backend bin/rails console
docker compose exec backend bin/rails db:seed
docker compose up -d db          # only PostgreSQL, if you run Rails and Vite natively (Option B)
```
After changing `Gemfile` or `package.json`, run `docker compose up --build`.
This is a development stack (Rails development mode and the Vite dev server), not a production setup.

Troubleshooting: if port 3000, 5173 or 5432 is already in use, stop the other program (for example a native `rails server`
or PostgreSQL) or change the port mapping in `docker-compose.yml`.

### Option B: install the tools natively
Starting from a brand new machine (macOS shown; Linux is the same with your package manager).

#### 1. Install the tools
| Tool | Version | Why | macOS install |
|---|---|---|---|
| Git | any | clone the repo | `xcode-select --install` or `brew install git` |
| Ruby | 4.0.5 (`backend/.ruby-version`) | Rails backend | a version manager: `brew install mise` (or rbenv / asdf), then `mise use -g ruby@4.0.5` |
| Node.js + npm | 22 or newer | frontend | `brew install node@22` (or via mise / nvm) |
| PostgreSQL 16 | 16 | database | **Docker Desktop** (easiest) *or* `brew install postgresql@16` |
| libpq | any | needed to compile the `pg` gem | `brew install libpq` (not needed if you installed `postgresql@16`) |

Docker is optional here: `docker compose up -d db` just runs PostgreSQL 16. If you use your own PostgreSQL,
create a user `lamaquinita` with password `lamaquinita` (superuser or `CREATEDB`), or set the `DATABASE_*` variables from
[`.env.example`](.env.example).

Check everything is in place:
```sh
git --version && ruby -v && node -v && npm -v && docker --version   # docker only if you use it
```

#### 2. Get the code and start the database
```sh
git clone git@github.com:baquex/LaMaquinita.git
cd LaMaquinita
docker compose up -d db          # PostgreSQL on :5432 (skip if you use a local PostgreSQL)
```

#### 3. Backend (terminal 1)
```sh
cd backend
bundle install
bin/rails db:create db:migrate db:seed   # seed: 6 games
bin/rails server                         # http://localhost:3000
```

#### 4. Frontend (terminal 2)
```sh
cd frontend
npm install
npm run dev                              # http://localhost:5173 (proxies /api to :3000)
```
Open http://localhost:5173. The leaderboard starts empty on a new database.

#### 5. Verify
```sh
cd backend && bundle exec rspec
cd frontend && npm test && npm run typecheck
```

#### Troubleshooting
- `Bundler::GemNotFound` / wrong Ruby: make sure `ruby -v` prints 4.0.5 inside `backend/`.
- `pg` gem fails to build: install libpq and retry (on macOS, `bundle config build.pg --with-pg-config=$(brew --prefix libpq)/bin/pg_config`).
- `connection refused` on port 5432: the database isn't running (start Docker Desktop, then `docker compose up -d db`), or another PostgreSQL is already using the port. Set `POSTGRES_PORT` and `DATABASE_PORT` to use another one.
- Frontend shows API errors: the Rails server must be running on :3000 (or set `VITE_API_PROXY_TARGET`).

Configuration is via environment variables; see [`.env.example`](.env.example).

## Play it like production (one machine)
`compose.prod.yml` runs the app the way a deployment would: PostgreSQL, the Rails API in **production mode**, and
**nginx** serving the minified frontend and proxying `/api`. Everything is on one origin, http://localhost:8080. Only
nginx is exposed; the database and API are reachable only from inside the Docker network.

```sh
docker compose -f compose.prod.yml up -d --build   # http://localhost:8080
docker compose -f compose.prod.yml down            # stop; the leaderboard is kept
docker compose -f compose.prod.yml down -v         # stop AND DELETE the leaderboard
```
It uses its own Docker volumes (`lamaquinita-play_pgdata`, `lamaquinita-play_appdata`), separate from the development stack.
Set `WEB_PORT` to use another port. The first start creates and seeds the database (`bin/docker-entrypoint`) and generates a random
`SECRET_KEY_BASE`, kept in the `appdata` volume. That generated-secret shortcut is for this local stack only; a real deployment must
set `SECRET_KEY_BASE` (or `RAILS_MASTER_KEY`), a strong `POSTGRES_PASSWORD`, run behind HTTPS (leave `FORCE_SSL` at its default of `true`),
and use a shared store (Redis or Solid Cache) for rate limiting if it runs more than one Rails process.

### One-click launcher
For someone who just wants to play, with nothing but Docker Desktop installed:

| OS | Start | What it does |
|---|---|---|
| Windows | double-click **`Play La Maquinita.bat`** | starts Docker Desktop if needed, builds and starts the stack, opens the game full screen in its own window (Edge or Chrome) |
| macOS / Linux | `scripts/play.sh` | same, in a tab of your browser |

- **Closing the browser tab (or the browser) stops the app.** The page sends a heartbeat every 5 seconds (and a "bye" when it
  closes); the launcher watches it and runs `docker compose down` about 8 seconds after the last tab closes (up to 90 seconds if
  the browser is killed). Reloading the page doesn't stop it.
- On Windows, **F11** leaves or enters full screen and **Alt+F4** closes the game. The window uses its own browser profile
  (`%LOCALAPPDATA%\LaMaquinita\browser`), so it keeps its own language and sound settings.
- **The leaderboard persists** in the `pgdata` volume across stops and restarts. The scripts never delete it.
- The first run downloads and builds everything (several minutes). Later runs start in seconds.
- If you close the launcher window while the app is running, double-click **`Stop La Maquinita.bat`** (or run the `down` command above).
- Requirements: Docker Desktop (on Windows, with WSL 2 enabled, which its installer sets up). The code must stay in a folder the user can write to.

The heartbeat exists only when the frontend is built with `VITE_PRESENCE_HEARTBEAT=true` (set in `compose.prod.yml`), and the server
only reports it (`GET /api/presence`); the launcher script does the stopping.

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
The Tetris validator (`validators/tetris.rb`) does the same for the points, lines per level and maximum level in
`frontend/src/games/tetris/config.ts`, and the Pong validator (`validators/pong.rb`) for the points to win, scoring and
ball speed in `frontend/src/games/pong/config.ts`, and the Ajolote validator (`validators/ajolote.rb`) for scoring, flowers
per level, rows and hop time in `frontend/src/games/ajolote/config.ts`, and the Piñatazo validator (`validators/pinatazo.rb`)
for lives, piñata types, points and wave sizes in `frontend/src/games/pinatazo/config.ts`, and the Xolo validator
(`validators/xolo.rb`) for points, food per level and speed in `frontend/src/games/xolo/`.

## Roadmap
More games, following the steps in [`frontend/README.md`](frontend/README.md#adding-a-game).

## Decisions and assumptions
- The session token is random, stored in the browser's localStorage, and stored server-side only as a SHA-256 digest.
- Game names and descriptions are translated in the frontend registry; the database holds English fallbacks.
- Rate limiting uses an in-process memory store (fine for one server). Use Redis or Solid Cache for multi-process deployments.
