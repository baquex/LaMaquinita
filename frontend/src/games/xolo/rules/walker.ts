import type { Direction } from "../../core/swipes";
import { moved, OPPOSITE, type Street, type Tile } from "./street";

/** Something that walks from tile to tile. `heading` is null while it stands still. */
export class Walker {
  heading: Direction | null = null;
  facing: Direction = "left";
  /** How far it has got towards the next tile, 0 to 1. */
  private progress = 0;

  constructor(
    private readonly street: Street,
    public tile: Tile,
  ) {}

  /** May be up to one tile outside the street while going round the edge. */
  get position(): Tile {
    return this.heading ? moved(this.tile, this.heading, this.progress) : this.tile;
  }

  /** The tile it is closest to. */
  get nearest(): Tile {
    return this.heading && this.progress >= 0.5 ? this.street.next(this.tile, this.heading) : this.tile;
  }

  place(tile: Tile): void {
    this.tile = tile;
    this.heading = null;
    this.progress = 0;
  }

  /** Turn round at once, even between two tiles. */
  reverse(): void {
    if (!this.heading) return;
    this.tile = this.street.next(this.tile, this.heading);
    this.heading = this.facing = OPPOSITE[this.heading];
    this.progress = 1 - this.progress;
  }

  /** Move `distance` tiles, asking `choose` for a direction (or null to stop) every time it stands on a tile. */
  walk(distance: number, choose: () => Direction | null): void {
    let left = distance;
    while (left > 0) {
      if (this.progress === 0) {
        this.heading = choose();
        if (!this.heading) return;
        this.facing = this.heading;
      }
      const step = Math.min(left, 1 - this.progress);
      this.progress += step;
      left -= step;
      if (this.progress >= 1 - 1e-9) {
        this.tile = this.street.next(this.tile, this.heading!);
        this.progress = 0;
      }
    }
  }
}
