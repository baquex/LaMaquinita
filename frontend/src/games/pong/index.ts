import type { ArcadeGame } from "../core/types";
import { PongGame } from "./PongGame";

export const createPongGame = (): ArcadeGame => new PongGame();
