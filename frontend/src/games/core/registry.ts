import { msg } from "@lingui/core/macro";
import type { MessageDescriptor } from "@lingui/core";
import type { ArcadeGame } from "./types";

export interface GameDefinition {
  slug: string;
  /** Translated copy lives here, keyed by slug, so the DB only stores status/ordering/English fallback. */
  messages: {
    title: MessageDescriptor;
    description: MessageDescriptor;
    instructions: MessageDescriptor;
  };
  /** Labels for the numeric keys returned by `getStats()`. */
  statLabels: Record<string, MessageDescriptor>;
  /** Labels for timed effects announced through `notice` events (`powerUpStarted` params.id). */
  effectLabels?: Record<string, MessageDescriptor>;
  /** Set to false for games without lives, to leave them out of the HUD. */
  hasLives?: boolean;
  /** Same, for games without levels. */
  hasLevels?: boolean;
  /** Playfield width/height per orientation (the frame is sized from this before the game loads). */
  aspectRatio?: { portrait: number; landscape: number };
  /** Lazy loader for the playable module. Absent while a game is only "coming soon". */
  load?: () => Promise<() => ArcadeGame>;
}

/**
 * To add a game: add an entry here, implement ArcadeGame under games/<slug>/,
 * and seed a row in the `games` table. Nothing else in the platform changes.
 */
export const GAME_DEFINITIONS: readonly GameDefinition[] = [
  {
    slug: "breakout",
    messages: {
      title: msg`Breakout`,
      description: msg`Smash every brick with your paddle and ball. Don't let the ball fall!`,
      instructions: msg`Move the paddle with the arrow keys, A/D, the mouse or by dragging on a touch screen. Launch the ball with Space, a click or a tap. Catch blue capsules for power-ups and avoid the red ones!`,
    },
    statLabels: {
      levelsCompleted: msg`Levels completed`,
      bricksDestroyed: msg`Bricks destroyed`,
      powerUpsCollected: msg`Power-ups collected`,
      maxCombo: msg`Best combo`,
      timeSeconds: msg`Time (seconds)`,
    },
    effectLabels: {
      paddleLarge: msg`Big paddle`,
      laser: msg`Laser`,
      multiball: msg`Multiball`,
      paddleSmall: msg`Small paddle`,
      ballFast: msg`Fast ball`,
    },
    aspectRatio: { portrait: 480 / 640, landscape: 800 / 600 },
    load: () => import("../breakout").then((m) => m.createBreakoutGame),
  },
  {
    slug: "tetris",
    messages: {
      title: msg`Tetris`,
      description: msg`Stack falling blocks and clear lines.`,
      instructions: msg`Fill whole rows to clear them; four at once scores the most. Move with the left and right arrows, turn with the up arrow or Z, drop faster with the down arrow, drop instantly with Space and hold a piece with C. On a touch screen: drag to move, tap to turn, flick down to drop and tap the hold box (the one with two arrows) to hold.`,
    },
    statLabels: {
      lines: msg`Lines cleared`,
      tetrises: msg`Four lines at once`,
      pieces: msg`Pieces placed`,
      timeSeconds: msg`Time (seconds)`,
    },
    hasLives: false,
    aspectRatio: { portrait: 480 / 640, landscape: 800 / 600 },
    load: () => import("../tetris").then((m) => m.createTetrisGame),
  },
  {
    slug: "pong",
    messages: {
      title: msg`Pong`,
      description: msg`The original arcade duel.`,
      instructions: msg`Beat the computer: the first to 11 points wins. Move your paddle with the arrow keys, W/S (A/D on an upright screen), the mouse or your finger. Serve with Space, a click or a tap. Hit the ball with the edge of the paddle to send it off at a steeper angle. Your score adds 10 per return, 100 per point and, if you win, 100 for each point of advantage.`,
    },
    statLabels: {
      pointsWon: msg`Your points`,
      pointsLost: msg`Computer's points`,
      returns: msg`Returns`,
      longestRally: msg`Longest rally`,
      timeSeconds: msg`Time (seconds)`,
    },
    hasLives: false,
    hasLevels: false,
    aspectRatio: { portrait: 600 / 800, landscape: 800 / 600 },
    load: () => import("../pong").then((m) => m.createPongGame),
  },
  {
    slug: "ajolote",
    messages: {
      title: msg`Ajolote`,
      description: msg`Carry marigolds home across busy streets and canals.`,
      instructions: msg`Hop up to the market, pick a marigold and bring it back to your altar. Three flowers finish the level. You dry out on land and recover in the canals, where the current pushes you. Hop with the arrow keys or W, A, S, D, and dive under the boats with Space. On a touch screen: swipe to hop and tap to dive. The wetter you arrive, the more points you get.`,
    },
    statLabels: {
      flowers: msg`Flowers delivered`,
      levelsCompleted: msg`Levels completed`,
      dives: msg`Dives`,
      timeSeconds: msg`Time (seconds)`,
    },
    aspectRatio: { portrait: 450 / 600, landscape: 800 / 600 },
    load: () => import("../ajolote").then((m) => m.createAjoloteGame),
  },
  {
    slug: "pinatazo",
    messages: {
      title: msg`Piñatazo`,
      description: msg`Break the piñatas before they land on your roof, and catch the candy.`,
      instructions: msg`Piñatas come down on ropes: break them with your slingshot before one touches the roof. Catch the candy without dropping any to light the lanterns; each one multiplies what candy is worth, up to five times. Dodge or shoot the firecrackers the little devils drop. Move with the left and right arrows, A/D or the mouse, and hold Space or the mouse button to shoot. On a touch screen: drag to move and shoot.`,
    },
    statLabels: {
      broken: msg`Piñatas broken`,
      candies: msg`Candies caught`,
      bestStreak: msg`Best candy streak`,
      levelsCompleted: msg`Levels completed`,
      timeSeconds: msg`Time (seconds)`,
    },
    aspectRatio: { portrait: 450 / 600, landscape: 800 / 600 },
    load: () => import("../pinatazo").then((m) => m.createPinatazoGame),
  },
  {
    slug: "xolo",
    messages: {
      title: msg`Xolo`,
      description: msg`Eat every crumb in the night market while four cats hunt you. Bite a chile and hunt them!`,
      instructions: msg`You are a hungry street dog. Eat all the crumbs to finish the level without letting the cats catch you. The black cat runs straight at you, the cream one aims ahead of you, the ginger one cuts you off at the next corner, and the white one wanders. Each corner has a chile: bite it and for a few seconds the cats are scared and you can catch them for 200, 400, 800 and 1,600 points. Fruit appears twice per level, and you get an extra life at 10,000 points. The alley that leaves the market comes back in on the opposite side. Move with the arrow keys or WASD. On a touch screen: swipe to turn.`,
    },
    statLabels: {
      crumbs: msg`Crumbs eaten`,
      chiles: msg`Chiles eaten`,
      catsCaught: msg`Cats caught`,
      treats: msg`Fruit eaten`,
      levelsCompleted: msg`Levels completed`,
      timeSeconds: msg`Time (seconds)`,
    },
    aspectRatio: { portrait: 608 / 736, landscape: 736 / 608 },
    load: () => import("../xolo").then((m) => m.createXoloGame),
  },
];

export function findGameDefinition(slug: string): GameDefinition | undefined {
  return GAME_DEFINITIONS.find((g) => g.slug === slug);
}
