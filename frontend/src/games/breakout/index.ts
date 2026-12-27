import type { ArcadeGame } from "../core/types";
import { BreakoutGame } from "./BreakoutGame";

export const createBreakoutGame = (): ArcadeGame => new BreakoutGame();
