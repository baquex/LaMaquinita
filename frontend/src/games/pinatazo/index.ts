import type { ArcadeGame } from "../core/types";
import { PinatazoGame } from "./PinatazoGame";

export const createPinatazoGame = (): ArcadeGame => new PinatazoGame();
