/** Brick types: scoring, durability and colour. Edit here without touching game logic. */
export type BrickTypeId = "blue" | "magenta" | "red" | "green" | "gold" | "silver" | "explosive";

export interface BrickType {
  id: BrickTypeId;
  points: number;
  /** Hits required to destroy. Points are awarded on destruction. */
  hits: number;
  color: number;
  /** When destroyed, damages the 8 surrounding bricks (chains through other explosive bricks). */
  explosive?: boolean;
}

export const BRICK_TYPES: Record<BrickTypeId, BrickType> = {
  blue: { id: "blue", points: 1, hits: 1, color: 0x2d8cff },
  magenta: { id: "magenta", points: 2, hits: 1, color: 0xff2bd6 },
  red: { id: "red", points: 3, hits: 1, color: 0xff4466 },
  green: { id: "green", points: 4, hits: 1, color: 0x39ff88 },
  gold: { id: "gold", points: 7, hits: 2, color: 0xffa31a },
  // Armoured: three hits. Explosive: one hit, blasts its neighbours. Points stay <= 7 (the server validator relies on it).
  silver: { id: "silver", points: 5, hits: 3, color: 0xc0c8d8 },
  explosive: { id: "explosive", points: 3, hits: 1, color: 0x8b1a2b, explosive: true },
};

/** Single-character codes used by level layouts. */
export const BRICK_CODES: Record<string, BrickTypeId> = {
  b: "blue",
  m: "magenta",
  r: "red",
  g: "green",
  o: "gold",
  s: "silver",
  x: "explosive",
};
