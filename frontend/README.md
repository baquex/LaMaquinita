# La Maquinita: frontend

React 19 + TypeScript + Phaser 3, built with Vite. Translations with Lingui (`en`, `es-MX`).

## Commands
```sh
npm install
npm run dev            # http://localhost:5173, proxies /api to http://localhost:3000
npm test               # Vitest
npm run typecheck
npm run build
npm run i18n:extract   # update src/i18n/locales/*/messages.po
```
Environment variables (optional, in `frontend/.env`): `VITE_API_PROXY_TARGET` (dev proxy target) and
`VITE_API_BASE_URL` (default `/api`, for split-origin deploys).

## Layout
```
src/
  app/ pages/ components/ hooks/   React UI (HomePage, GamePage, Leaderboard, ScoreSubmission…)
  services/                        API client, anonymous session, preferences
  i18n/                            Lingui setup and locale catalogs
  games/
    core/                          ArcadeGame contract, game registry, emitter, WebAudio synth
    shared/GameOverlay.tsx         Translated state messages drawn over the canvas
    breakout/                      The Breakout game
    tetris/                        The Tetris game
    pong/                          The Pong game
    ajolote/                       The Ajolote game
    pinatazo/                      The Piñatazo game
    xolo/                          The Xolo game
tests/                             Vitest + Testing Library
```

## i18n
Write strings with Lingui macros (`<Trans>`, `t`, `msg`), then run `npm run i18n:extract` and translate the empty
`msgstr` entries in `es-MX`. `tests/i18n/catalogs.test.ts` fails if any are missing. To add a language, add it to
`lingui.config.ts` and `src/i18n/config/locales.ts`. The locale comes from localStorage, then the browser, then English.

## Adding a game
1. Implement `ArcadeGame` (`src/games/core/types.ts`) in `src/games/<slug>/`.
2. Add a `GameDefinition` to `src/games/core/registry.ts` (translated copy, stat labels, lazy loader).
3. Add a row to `backend/db/seeds.rb` and run `bin/rails db:seed`. Add a score validator in the backend if the game should have a leaderboard.

## Breakout architecture
- `rules/`: pure TypeScript, no Phaser. Fixed-step physics (`world.ts`), the state machine, paddle bounce, speed rules, anti-stuck.
- `engine.ts`: score, lives, levels and state transitions. It advances by elapsed time in 1/120 s steps, so behaviour doesn't depend on the display refresh rate.
- `scenes/BreakoutScene.ts`: Phaser input and drawing only. `BreakoutGame.ts` implements `ArcadeGame`.
- `powerups/`: each power-up is a `PowerUpDef {kind, duration, dropWeight, apply, expire}`. `PowerUpManager` handles countdown, replacement, refresh and cleanup on the simulation clock. Settings live in `config/powerups.ts`; the drop weights add up to 100 (45 good, 55 bad).
- Two event streams: `engine.events` (score, lives, state, notices; consumed by React) and `engine.fx` (particles, shake, sound; consumed by the scene and `sfx.ts`).
- Sound is synthesized with WebAudio, so there are no audio files. The platform owns the saved mute preference.
- Tuning lives in `config/` (brick points and hits, level layouts, speeds, lives). `configFor(orientation)` gives an 800×600 field on wide screens and 480×640 on portrait screens.
- Ball physics is our own circle-vs-rect code instead of Phaser Arcade Physics: no tunnelling at high speed, easy to unit test and deterministic.

If you change brick counts, points or the number of levels, update the backend validator too (see the root README).

## Tetris architecture
Same split as Breakout: `rules/` and `engine.ts` are pure TypeScript, `scenes/TetrisScene.ts` only handles input and drawing.
- `rules/`: piece shapes and standard (SRS) wall kicks, the 7-piece bag, and the board (20 visible rows plus 4 hidden above).
- `engine.ts`: falling, lock delay (restarted by moving, at most 15 times), auto-repeat, hold, line clears, score and levels. A new game passes through `ready` straight into `playing`, because there is nothing to launch.
- `gestures.ts`: turns a finger or mouse drag into moves. No Phaser, so it is unit tested.
- Score: 100 / 300 / 500 / 800 for 1 to 4 lines, times the level, plus 1 per soft-dropped row and 2 per hard-dropped row. A new level every 10 lines, up to 15. There is no victory: the game ends when the stack reaches the top.
- The pieces are hidden while paused. `hasLives: false` in the registry removes Lives from the HUD.

If you change points, lines per level or the maximum level, update `validators/tetris.rb` in the backend.

## Pong architecture
Same split again: `rules/` and `engine.ts` are pure TypeScript, `scenes/PongScene.ts` only handles input and drawing.
- The rules describe the court "along" (between the players) and "across". The scene draws it flat, or upright with the player at the bottom on portrait screens, so both play the same.
- `rules/ball.ts`: wall reflections and the bounce angle, which depends only on where the ball hits the paddle. Each hit speeds the ball up.
- `rules/cpu.ts`: the computer predicts where the ball will arrive, with an aiming error that grows with ball speed, and moves at a limited speed that rises with the player's points. Tune it in `config.ts`.
- Two counts: the match (first to 11, drawn on the court as segment digits) and the arcade score for the leaderboard (10 per return, 100 per point, 100 per point of advantage when winning).
- `hasLives` and `hasLevels` are `false` in the registry, so the HUD only shows the score.

If you change the points to win, scoring or speeds, update `validators/pong.rb` in the backend.

## Ajolote architecture
An original game: an axolotl hops to the flower market (row 0) and back to its altar (last row), three times per level.
- `rules/lanes.ts`: the six level layouts as data, and where every vehicle is at a given time (a pure function, so nothing accumulates). They repeat, faster, after the sixth.
- `engine.ts`: hops, currents, diving, moisture (drains on land, refills in canals and at home), flowers, lives and levels. A new game passes through `ready` straight into `playing`.
- Landscape shows 16 columns and portrait 9 of the same streets, always 12 rows.
- `swipes.ts`: swipes to hops, taps to dives. No Phaser, so it is unit tested.
- Score: 100 per flower, up to 50 more for arriving wet, and 250 x level for finishing it.
- `tests/games/ajolote/levels.test.ts` has a bot that must finish every layout at the top speed. Run it after editing a layout.

If you change scoring, flowers per level, rows or hop time, update `validators/ajolote.rb` in the backend.

## Piñatazo architecture
An original game: break the piñatas coming down on ropes before they land, and catch the candy they drop.
- `config.ts`: piñata types (hits, points, candies, first level), and `waveFor(level)`, which sets how many come, how fast and how often. Waves stop getting harder at their limits.
- `rules/pinatas.ts`: each piñata is a pendulum whose rope gets longer, so it swings wider as it comes down.
- `engine.ts`: shots, candy, firecrackers, lives and levels. Five catches in a row add a multiplier step (up to 5) for candy points; dropping one resets it. A new game passes through `ready` straight into `playing`.
- After losing a life the air is cleared, low piñatas are pulled back up and the player can't be hurt for 1.5 s.
- `tests/games/pinatazo/waves.test.ts` has a bot that must get through the waves. Run it after changing the difficulty.

If you change lives, piñata types, points or wave sizes, update `validators/pinatazo.rb` in the backend.

## Xolo architecture
An original maze chase: a street dog eats the crumbs of a night market while four cats hunt him.
- `config.ts`: points, treats, timings, and `paceFor(level)` (speeds and how long a chile lasts; they stop changing at a limit).
- `rules/street.ts`: the market's layout as text, mirrored left to right, lying on its side in landscape. It also answers what is open and how far things are.
- `rules/cats.ts`: each cat's temper, as the tile it wants to reach. Cats alternate between prowling their own corner and hunting.
- `rules/walker.ts`: movement from tile to tile, shared by the dog and the cats. A turn asked for early waits for the next opening.
- `engine.ts`: eating, chiles, chains of caught cats, treats, lives and levels.
- `tests/games/xolo/levels.test.ts` has a bot that must get through levels. Run it after changing the difficulty.

If you change the layout, points or top speed, update `validators/xolo.rb` in the backend.
