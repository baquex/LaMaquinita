import type { ArcadeGame } from "../core/types";
import { TetrisGame } from "./TetrisGame";

export const createTetrisGame = (): ArcadeGame => new TetrisGame();
