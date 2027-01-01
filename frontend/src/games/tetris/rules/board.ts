import { shapeOf, type PieceId, type Rotation } from "./pieces";

export const COLS = 10;
export const ROWS = 20;
/** Rows above the visible board where a piece may stick out while turning or when the stack is high. */
export const HIDDEN_ROWS = 4;

export interface Piece {
  id: PieceId;
  rotation: Rotation;
  /** Position of the piece's box; y = 0 is the first visible row and grows downwards. */
  x: number;
  y: number;
}

export type Square = PieceId | null;

const emptyRow = (): Square[] => Array<Square>(COLS).fill(null);

/** The settled blocks. Row numbers run from -HIDDEN_ROWS to ROWS - 1. */
export class Board {
  private rows: Square[][] = [];

  constructor() {
    this.reset();
  }

  reset(): void {
    this.rows = Array.from({ length: ROWS + HIDDEN_ROWS }, emptyRow);
  }

  at(x: number, y: number): Square {
    return this.rows[y + HIDDEN_ROWS]?.[x] ?? null;
  }

  set(x: number, y: number, value: Square): void {
    this.rows[y + HIDDEN_ROWS][x] = value;
  }

  fits(piece: Piece): boolean {
    return shapeOf(piece.id, piece.rotation).every(([dx, dy]) => {
      const x = piece.x + dx;
      const y = piece.y + dy;
      return x >= 0 && x < COLS && y >= -HIDDEN_ROWS && y < ROWS && this.at(x, y) === null;
    });
  }

  /** The lowest y this piece can fall to from where it is. */
  landingY(piece: Piece): number {
    let y = piece.y;
    while (this.fits({ ...piece, y: y + 1 })) y++;
    return y;
  }

  place(piece: Piece): void {
    for (const [dx, dy] of shapeOf(piece.id, piece.rotation)) this.set(piece.x + dx, piece.y + dy, piece.id);
  }

  fullRows(): number[] {
    return this.rows.flatMap((row, i) => (row.every((s) => s !== null) ? [i - HIDDEN_ROWS] : []));
  }

  removeRows(rows: readonly number[]): void {
    const gone = new Set(rows.map((y) => y + HIDDEN_ROWS));
    const kept = this.rows.filter((_, i) => !gone.has(i));
    this.rows = [...Array.from({ length: gone.size }, emptyRow), ...kept];
  }
}
