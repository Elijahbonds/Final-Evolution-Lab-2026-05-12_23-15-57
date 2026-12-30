/**
 * THE CLOUD HAS A BASE (lane/travel, travel.coastStrip with world.seams). Pure. The Coast's strip lies 22 m from the side you cross to the city by,
 * inside the cloud and past the crossing line. So with a strip there the cloud hangs above the ground: under it you see, circle and land, and the
 * side turns you back like any other. You are taken over only from up in it, and only when you are really pointed out, not drifting off the runway.
 */
import { approach, CROSS, type Approach, type Motion, type PlaceId, type Places, type Rect, type Side } from './crossings';

/** assumption: clear air under `lo` m, all of the cloud from `hi`; `out` = the share of your pace that must point outward (0.35: 20 degrees). [TUNE] */
export const CLOUD_BASE = { lo: 16, hi: 30, out: 0.35 } as const;

export interface BasedApproach<P extends string> extends Approach<P> { /** borne up into the cloud, 0 .. 1; never while you let yourself down */ lift: number }

const outOf: Record<Side, (m: Motion) => number> = { w: (m) => -m.vx, e: (m) => m.vx, n: (m) => -m.vz, s: (m) => m.vz };

export function basedApproach<P extends string = PlaceId>(place: P, m: Motion, places: Places<P>): BasedApproach<P> | null {
  const a = approach(place, m, places);
  if (!a) return null;
  const pace = Math.hypot(m.vx, m.vz), leaving = pace > 0.5 && outOf[a.exit.side](m) / pace >= CLOUD_BASE.out;
  const q = Math.min(1, Math.max(0, (m.y - CLOUD_BASE.lo) / (CLOUD_BASE.hi - CLOUD_BASE.lo))), k = q * q * (3 - 2 * q);
  const going = leaving && m.y >= CLOUD_BASE.lo && m.vy > -1;   // letting yourself down is not leaving
  return { ...a, veil: a.veil * k, lift: going ? a.veil : 0, cross: a.cross && going };
}

/** The ground's sides as the plane should mind them: it turns itself back near a side, but a side with a crossing on it is open to it, up where the cloud is. */
export function openSides<P extends string>(bounds: Rect, place: P, places: Places<P>): { y: number; rect: Rect } {
  const r = { ...bounds }, m = CROSS.line + 3;
  for (const e of places[place].exits) { if (e.side === 'w') r.minX = bounds.minX - m; else if (e.side === 'e') r.maxX = bounds.maxX + m; else if (e.side === 'n') r.minZ = bounds.minZ - m; else r.maxZ = bounds.maxZ + m; }
  return { y: CLOUD_BASE.lo, rect: r };
}
