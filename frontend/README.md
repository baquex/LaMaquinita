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
