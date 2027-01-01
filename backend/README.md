# La Maquinita: backend

Rails 8 API-only app with PostgreSQL 16. It stores games, anonymous sessions, game runs and scores, and validates
every score before it can reach the leaderboard.

## Setup
```sh
docker compose up -d db          # from the repo root; or use any local PostgreSQL
bundle install                   # Ruby version in .ruby-version
bin/rails db:create db:migrate db:seed
bin/rails server                 # http://localhost:3000
bundle exec rspec
```
Database settings come from `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER` and `DATABASE_PASSWORD`
(see `../.env.example` and `config/database.yml`).

## API
Under `/api`; full contracts in [`../docs/api.md`](../docs/api.md).

| Method and path | Purpose |
|---|---|
| `POST /sessions` | Create an anonymous session and get its token |
| `GET /games`, `GET /games/:slug` | Game catalog |
| `GET /games/:slug/leaderboard` | Top 5 |
| `POST /games/:slug/runs` | Open a run when a game starts |
| `POST /games/:slug/runs/:id/finish` | Send score and stats; the server validates and says if it qualifies |
| `POST /games/:slug/scores` | Submit the player's name (one time per run) |

## Structure
- `app/models`: `Game`, `PlayerSession` (token stored only as a SHA-256 digest), `GameRun`, `Score`.
- `app/controllers/api`: thin controllers.
- `app/services/scores`: `Validator` (one validator per game, found by slug), `Leaderboard`, `NameSanitizer`.
- `config/initializers/rack_attack.rb`: rate limits. Environment variables set them (see `../.env.example`).
- `spec/`: RSpec for models, services and requests.

## Rules worth knowing
- Ranking: score descending, then earliest, then id. A tie with 5th place doesn't qualify. A score of 0 never qualifies.
- The submitted score must equal the one validated at `finish`, and each run can be submitted once.
- The Breakout validator (`app/services/scores/validators/breakout.rb`) mirrors the client's brick counts, max points per brick and number of levels. Keep them in sync.
- The Tetris validator (`validators/tetris.rb`) checks that the level, lines and pieces fit together and bounds the score by what they could be worth.
- The Pong validator (`validators/pong.rb`) recomputes the exact score from the stats and limits how many returns fit in the time played.
- The Ajolote validator (`validators/ajolote.rb`) bounds the score by the flowers delivered, and the flowers by the hops and time they need.
- The Piñatazo validator (`validators/pinatazo.rb`) checks the piñatas broken against the waves played, and bounds the score by them and the candy caught.
- The Xolo validator (`validators/xolo.rb`) checks the food eaten against the levels played and the time, and bounds the score by it, the cats caught and the fruit.
- See [`../docs/anticheat.md`](../docs/anticheat.md) for what this does and doesn't protect against.

## Adding a game
Add a row in `db/seeds.rb`, and for a leaderboard, a validator in `app/services/scores/validators/` registered in `Validator`.
