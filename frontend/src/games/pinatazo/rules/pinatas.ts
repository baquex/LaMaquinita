import type { PinataId, PinataType, PinatazoConfig } from "../config";

export interface Pinata {
  id: PinataId;
  /** Where the rope is tied, at the top of the screen. */
  anchorX: number;
  rope: number;
  /** Position in its swing. */
  phase: number;
  hitsLeft: number;
  fuse: number;
}

/** A pendulum: the longer the rope, the wider it swings. */
export function pinataPosition(p: Pinata, config: PinatazoConfig): { x: number; y: number } {
  const angle = Math.sin(p.phase) * config.pinata.swingAngle;
  return { x: p.anchorX + Math.sin(angle) * p.rope, y: Math.cos(angle) * p.rope };
}

export function pickType(types: Record<PinataId, PinataType>, level: number, roll: number): PinataId {
  const open = (Object.keys(types) as PinataId[]).filter((id) => level >= types[id].fromLevel);
  let left = roll * open.reduce((sum, id) => sum + types[id].weight, 0);
  for (const id of open) {
    left -= types[id].weight;
    if (left < 0) return id;
  }
  return open[open.length - 1];
}
