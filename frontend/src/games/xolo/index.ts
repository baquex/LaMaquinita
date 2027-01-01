import type { ArcadeGame } from "../core/types";
import { XoloGame } from "./XoloGame";

export const createXoloGame = (): ArcadeGame => new XoloGame();
