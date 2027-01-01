import { PIECE_IDS, type PieceId } from "./pieces";

/** Deals the seven pieces in random order, then reshuffles, so no piece is ever missing for long. */
export class PieceBag {
  private queue: PieceId[] = [];

  constructor(private readonly rng: () => number = Math.random) {}

  next(): PieceId {
    this.fill(1);
    return this.queue.shift()!;
  }

  peek(count: number): readonly PieceId[] {
    this.fill(count);
    return this.queue.slice(0, count);
  }

  reset(): void {
    this.queue = [];
  }

  private fill(count: number): void {
    while (this.queue.length < count) {
      const bag = [...PIECE_IDS];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      this.queue.push(...bag);
    }
  }
}
