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

const WAYS = [[0, 1, 0], [1, 0, Math.PI / 2]] as const;
/** The places looked at round a rack, nearest first. */
const AROUND_RACK: ReadonlyArray<readonly [number, number]> = (() => {
  const at: Array<readonly [number, number]> = [];
  for (let dx = -LOOK.to; dx <= LOOK.to; dx += LOOK.step) for (let dz = -LOOK.to; dz <= LOOK.to; dz += LOOK.step) if (Math.hypot(dx, dz) >= LOOK.from) at.push([dx, dz]);
  return at.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
})();

export function cityRamps(racks: readonly BikeRack[], clear: (x: number, z: number) => boolean, rings: ReadonlyArray<readonly [number, number]>): TravelPiece[] {
  const out: TravelPiece[] = [];
  // Asking whether a point is clear of the whole city is dear (it once froze the city's load for 8 s), so: the cheap questions first, the dear
  // one last and once a point, and the nearest places before the far ones.
  const known = new Map<number, boolean>();
  const open = (x: number, z: number): boolean => {
    if (!onStreet(x, z) || inSquare(x, z)) return false;
    const k = Math.round((x + 4000) * 100) * 1e7 + Math.round((z + 4000) * 100);   // to the centimetre
    let v = known.get(k);
    if (v === undefined) known.set(k, (v = clear(x, z)));
    return v;
  };
  const usable = (x: number, z: number, dx: number, dz: number): boolean => {
    if (!rings.every(([a, b]) => Math.hypot(a - x, b - z) > KICKER.ringM) || !out.every((r) => Math.hypot(r.at[0] - x, r.at[2] - z) > 40)) return false;
    const half = KICKER.width / 2 + 0.5;
    for (let s = -KICKER.length / 2 - KICKER.runUpM; s <= KICKER.length / 2 + KICKER.landM; s += 1) for (const w of [-half, 0, half]) {
      if (!open(x + dx * s + dz * w, z + dz * s + dx * w)) return false;
    }
    return true;
  };
  for (const r of racks) {
    for (const [dx, dz] of AROUND_RACK) {
      const x = r.x + dx, z = r.z + dz, way = WAYS.find(([ux, uz]) => usable(x, z, ux, uz));
      if (!way) continue;
      out.push({ id: `travel.kicker.${r.stop}`, kind: 'ramp', at: [x, 0, z], yaw: way[2], length: KICKER.length, width: KICKER.width, rise: KICKER.rise });
      break;
    }
  }
  return out;
}
