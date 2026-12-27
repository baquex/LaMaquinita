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
      instructions: msg`Rotate and move the falling pieces to complete lines.`,
    },
    statLabels: {},
  },
  {
    slug: "pong",
    messages: {
      title: msg`Pong`,
      description: msg`The original arcade duel.`,
      instructions: msg`Move your paddle to return the ball.`,
    },
    statLabels: {},
  },
  {
    slug: "frogger",
    messages: {
      title: msg`Frogger`,
      description: msg`Cross the road and the river.`,
      instructions: msg`Hop across traffic and logs to reach home.`,
    },
    statLabels: {},
  },
  {
    slug: "space-invaders",
    messages: {
      title: msg`Space Invaders`,
      description: msg`Defend Earth from the alien armada.`,
      instructions: msg`Move and shoot to stop the invasion.`,
    },
    statLabels: {},
  },
  {
    slug: "pac-man",
    messages: {
      title: msg`Pac-Man`,
      description: msg`Eat the dots, avoid the ghosts.`,
      instructions: msg`Steer through the maze and avoid the ghosts.`,
    },
    statLabels: {},
  },
];

export function findGameDefinition(slug: string): GameDefinition | undefined {
  return GAME_DEFINITIONS.find((g) => g.slug === slug);
}
