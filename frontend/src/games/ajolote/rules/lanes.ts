export type VehicleId = "bike" | "taxi" | "van" | "bus" | "canoe" | "barge";

/** Lengths in cells. */
export const VEHICLE_LENGTH: Record<VehicleId, number> = { bike: 1, taxi: 1.7, van: 2.2, bus: 3.6, canoe: 2, barge: 3.4 };

export interface Lane {
  kind: "street" | "canal" | "walk";
  /** Cells per second; negative goes left. */
  speed: number;
  /** Canals only: how fast the water carries a swimmer. */
  current: number;
  vehicle: VehicleId | null;
  /** Starting positions along the loop. */
  starts: readonly number[];
}

/** Traffic runs in a loop longer than any screen, so vehicles always enter and leave out of sight. */
export const LOOP = 22;
const ENTRY = 5;

const walk: Lane = { kind: "walk", speed: 0, current: 0, vehicle: null, starts: [] };
const street = (vehicle: VehicleId, speed: number, ...starts: number[]): Lane => ({ kind: "street", speed, current: 0, vehicle, starts });
const canal = (vehicle: VehicleId, speed: number, ...starts: number[]): Lane => ({ kind: "canal", speed, current: speed * 0.4, vehicle, starts });

/** The ten lanes between the market (above) and home (below), from top to bottom. Repeats after the last one. */
export const LAYOUTS: ReadonlyArray<readonly Lane[]> = [
  // 1. A quiet neighbourhood
  [
    street("taxi", 1.8, 0, 7, 14), street("bike", -2.4, 2, 9, 16), walk,
    canal("canoe", 1.3, 0, 8, 15), canal("barge", -1.1, 3, 14), walk,
    street("van", -1.7, 1, 11), street("taxi", 2, 4, 12, 18), walk,
    street("bike", 2.6, 0, 6, 15),
  ],
  // 2. Two canals around an avenue
  [
    canal("barge", 1.4, 0, 11), walk,
    street("bus", -1.6, 0, 11), street("taxi", 2.3, 3, 10, 16), street("bike", -3, 0, 8, 15), walk,
    canal("canoe", -1.7, 2, 9, 16), canal("canoe", 1.5, 0, 7, 14), walk,
    street("van", 2, 2, 9, 16),
  ],
  // 3. Bus terminal
  [
    street("bus", 1.9, 0, 11), street("bus", -1.9, 5, 16), walk,
    street("bike", 3.2, 0, 5, 11, 17), canal("barge", 1.8, 2, 13), street("taxi", -2.4, 0, 7, 14), walk,
    street("van", 2.3, 1, 8, 16), canal("canoe", -1.8, 0, 6, 14), walk,
  ],
  // 4. The wide canal
  [
    street("taxi", -2.6, 0, 6, 14), walk,
    canal("canoe", 2, 0, 6, 12, 17), canal("barge", -1.6, 0, 10), canal("canoe", 2.3, 3, 10, 16), canal("barge", -2, 5, 15), walk,
    street("bike", 3.4, 1, 7, 15), street("van", -2.3, 0, 8, 15), walk,
  ],
  // 5. Alternating streets and water
  [
    street("van", 2.4, 0, 8, 15), canal("canoe", -2, 1, 8, 15), street("bike", -3.5, 0, 6, 13),
    canal("barge", 1.9, 4, 15), walk, street("bus", 2.2, 0, 11), canal("canoe", -2.3, 0, 7, 13),
    street("taxi", 2.8, 2, 9, 16), walk, street("taxi", -2.6, 0, 8, 15),
  ],
  // 6. Rush hour
  [
    street("bike", -3.8, 0, 5, 12, 17), street("taxi", 2.9, 1, 8, 15), street("van", -2.5, 3, 10, 17), walk,
    canal("barge", 2.2, 0, 11), walk,
    street("bus", -2.3, 2, 13), street("taxi", 3, 0, 7, 15), street("bike", -3.6, 2, 9, 16), canal("canoe", 2.4, 0, 7, 14),
  ],
];

export function layoutFor(level: number): readonly Lane[] {
  return LAYOUTS[(level - 1) % LAYOUTS.length];
}

/** Left edge (in cells) of each vehicle in a lane after `time` seconds. */
export function vehiclesAt(lane: Lane, time: number, speedFactor: number): number[] {
  return lane.starts.map((start) => {
    const p = (start + lane.speed * speedFactor * time) % LOOP;
    return (p < 0 ? p + LOOP : p) - ENTRY;
  });
}

const HALF_BODY = 0.28;

/** Does a body whose cell starts at `x` touch any vehicle in the lane? */
export function isHit(lane: Lane, x: number, time: number, speedFactor: number): boolean {
  if (!lane.vehicle) return false;
  const length = VEHICLE_LENGTH[lane.vehicle];
  const centre = x + 0.5;
  return vehiclesAt(lane, time, speedFactor).some((v) => centre + HALF_BODY > v && centre - HALF_BODY < v + length);
}
