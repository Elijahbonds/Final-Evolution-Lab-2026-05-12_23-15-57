/**
 * THE CITY'S KICKERS (lane/travel): one low ramp in the road near each bike rack, so there is something to hit on the board within sight
 * of every stop. The city had no slope at all (cityWorld: every solid is a block). Pure.
 *
 * A kicker stands only where a rider can use it: a clear run-up and a clear landing along the road, off every walk-up ring, out of the
 * square and out of Venice's park. Where a stop has no such spot it has no kicker.
 */
import { onStreet, inSquare, type BikeRack } from '@/lib/adventure/city/cityVehicles';
import type { TravelPiece } from './templates';

/** assumption: every size here is a first cut. 1.5 m over 5 m is a slope the board climbs at its own pace. [TUNE] */
export const KICKER = { length: 5, width: 3, rise: 1.5, runUpM: 16, landM: 18, ringM: 7 } as const;
/** Skyfield's painted runway (cityBlocks 'airfield', row 3: x 736 to 1120, z -234 to -214), as the strip the plane reads. It was only paint. */
export const SKYFIELD_STRIP: TravelPiece = { id: 'travel.strip.skyfield', kind: 'strip', at: [928, 0, -224], yaw: Math.PI / 2, length: 384, width: 20 };

/** How far from the rack a kicker may stand (m), looked at in steps. */
const LOOK = { from: 10, to: 60, step: 2 } as const;

export function cityRamps(racks: readonly BikeRack[], clear: (x: number, z: number) => boolean, rings: ReadonlyArray<readonly [number, number]>): TravelPiece[] {
  const out: TravelPiece[] = [];
  const usable = (x: number, z: number, dx: number, dz: number): boolean => {
    const half = KICKER.width / 2 + 0.5;
    for (let s = -KICKER.length / 2 - KICKER.runUpM; s <= KICKER.length / 2 + KICKER.landM; s += 1) for (const w of [-half, 0, half]) {
      const px = x + dx * s + dz * w, pz = z + dz * s + dx * w;
      if (!clear(px, pz) || !onStreet(px, pz) || inSquare(px, pz)) return false;
    }
    return rings.every(([a, b]) => Math.hypot(a - x, b - z) > KICKER.ringM) && out.every((r) => Math.hypot(r.at[0] - x, r.at[2] - z) > 40);
  };
  for (const r of racks) {
    let best: TravelPiece | null = null, bd = Infinity;
    for (let dx = -LOOK.to; dx <= LOOK.to; dx += LOOK.step) for (let dz = -LOOK.to; dz <= LOOK.to; dz += LOOK.step) {
      const d = Math.hypot(dx, dz);
      if (d < LOOK.from || d >= bd) continue;
      const x = r.x + dx, z = r.z + dz;
      for (const [ux, uz, yaw] of [[0, 1, 0], [1, 0, Math.PI / 2]] as const) {
        if (!usable(x, z, ux, uz)) continue;
        best = { id: `travel.kicker.${r.stop}`, kind: 'ramp', at: [x, 0, z], yaw, length: KICKER.length, width: KICKER.width, rise: KICKER.rise };
        bd = d; break;
      }
    }
    if (best) out.push(best);
  }
  return out;
}
