import type { Direction } from "../../core/swipes";
import { same, type Street, type Tile } from "./street";
import type { Walker } from "./walker";

/** chaser: straight after the player. ambusher: a few tiles ahead. cutter: the next corner. drifter: mostly wherever. */
export type Temper = "chaser" | "ambusher" | "cutter" | "drifter";
export const TEMPERS: readonly Temper[] = ["chaser", "ambusher", "cutter", "drifter"];
const AMBUSH_TILES = 4;
const DRIFT = 0.6;

/** Where a hunting cat wants to go, or null for "anywhere". */
export function huntTarget(temper: Temper, street: Street, player: Walker, rng: () => number): Tile | null {
  const here = player.nearest;
  if (temper === "chaser") return here;
  if (temper === "drifter") return rng() < DRIFT ? null : here;
  return ahead(street, here, player.facing, temper === "ambusher" ? AMBUSH_TILES : Infinity, temper === "cutter");
}

/** Follow the player's direction until a wall, `limit` tiles, or (if `untilCorner`) a place to turn. */
function ahead(street: Street, from: Tile, d: Direction, limit: number, untilCorner: boolean): Tile {
  let tile = from;
  for (let i = 0; i < limit; i++) {
    const next = street.next(tile, d);
    if (!street.isOpen(next) || same(next, from)) break;
    tile = next;
    if (untilCorner && street.exits(tile).length > 2) break;
  }
  return tile;
}
