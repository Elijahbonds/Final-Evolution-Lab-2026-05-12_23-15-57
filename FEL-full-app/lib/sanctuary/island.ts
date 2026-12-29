/**
 * THE GARDEN AS AN ISLAND (lane/travel, world.seams step 4). Pure: the garden's own ground (layout.ts) inside its fence, a beach round it that slopes into the
 * sea, a way in at the gate, and the sea: flown over, never stood on. The garden's own page keeps its walled ground.
 */
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import { ISLE_HALF } from '@/lib/adventure/world/islands';
import { FENCE_BAND, GARDEN_HALF, gardenGroundY, inPond } from './layout';

/** The beach: flat to `flat` from the middle, under water at `foot`; you wade as far as `wade`. [TUNE] */
export const ISLE = { flat: 45, foot: 60, wade: 52, sandY: -0.06, bedY: -1.6, seaY: -0.36, gateHalf: 2 } as const;
const inGate = (x: number, z: number): boolean => Math.abs(x) < ISLE.gateHalf && z < 0;
const inYard = (x: number, z: number): boolean => Math.abs(x) < GARDEN_HALF && Math.abs(z) < GARDEN_HALF;

export function isleGroundY(x: number, z: number): number {
  if (inYard(x, z)) return inGate(x, z) && z <= -(GARDEN_HALF - FENCE_BAND) ? 0 : gardenGroundY(x, z);
  const r = Math.hypot(x, z);
  if (r <= ISLE.flat) return ISLE.sandY;
  return ISLE.sandY + (ISLE.bedY - ISLE.sandY) * Math.min(1, (r - ISLE.flat) / (ISLE.foot - ISLE.flat));
}
/** May you stand here? Not in the pond, no deeper in the sea than a wade. (The fence stops you on its own.) */
export const isleStand = (x: number, z: number): boolean => !inPond(x, z) && Math.hypot(x, z) <= ISLE.wade;

export const isleSource = (): WorldSource => ({
  groundY: isleGroundY, clear: () => true, rails: { id: 'sanctuary.rails', segments: [] }, walls: [],
  edge: (x, z) => Math.hypot(x, z) > ISLE.wade,
  bounds: { minX: -ISLE_HALF, maxX: ISLE_HALF, minZ: -ISLE_HALF, maxZ: ISLE_HALF },
});
/** Where the boat sets you down: on the beach before the gate, the garden in front of you. */
export const ISLE_LANDING = { pos: { x: 0, y: ISLE.sandY, z: -41 }, yaw: 0 } as const;
