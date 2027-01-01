import type { ArcadeGame } from "../core/types";
import { AjoloteGame } from "./AjoloteGame";

export const createAjoloteGame = (): ArcadeGame => new AjoloteGame();
