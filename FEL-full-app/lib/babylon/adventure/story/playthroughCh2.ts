/**
 * Chapter 2, played by the same script as Chapter 1 (story/playthrough.ts; lane/story-ch2): the routes a person takes round the storm
 * wall, through its entrance gaps, to a caller, its drop and back onto the court. Pure geometry from World 2's data (world2.ts), so
 * the headless playthrough and AdventureMode's `?demo=1` walk the same lines.
 */

import type { Vec3 } from '../contracts';
import { W2_COURTS, type CourtSpec } from '../world/ch2/world2';

export interface XZ { x: number; z: number }

/** Metres outside the ring a route keeps (a body's width and a step). [TUNE] */
const OUT = 3;
/** Metres inside the ring a route comes in to. [TUNE] */
const IN = 6;

export const insideRing = (p: XZ, c: CourtSpec): boolean => Math.abs(p.x - c.x) < c.ring.halfX && Math.abs(p.z - c.z) < c.ring.halfZ;

/** The court whose ring holds or is nearest this spot. */
export function courtNear(p: XZ): CourtSpec {
  const { park, event } = W2_COURTS;
  return Math.abs(p.z - park.z) <= Math.abs(p.z - event.z) ? park : event;
}

/** The gap side ('s' or 'n') of a court nearer to `p`. */
const sideOf = (p: XZ, c: CourtSpec): -1 | 1 => (p.z < c.z ? -1 : 1);

/**
 * Waypoints from `from` to `to` that never cross the ring's sections: out through the gap nearer the target, round the corner on the
 * target's side, and in through the gap nearer where you come from. Straight when neither end is inside and the line keeps clear.
 */
export function ringRoute(from: XZ, to: XZ, c: CourtSpec = courtNear(to)): XZ[] {
  const { halfX: hx, halfZ: hz } = c.ring;
  const fin = insideRing(from, c), tin = insideRing(to, c);
  const gapPts = (s: -1 | 1): [XZ, XZ] => [{ x: c.x, z: c.z + s * (hz - IN) }, { x: c.x, z: c.z + s * (hz + OUT) }];
  const corner = (s: -1 | 1, xs: number): XZ => ({ x: c.x + Math.sign(xs - c.x || 1) * (hx + OUT), z: c.z + s * (hz + OUT) });
  if (fin && tin) return [to];
  if (fin && !tin) {
    const s = sideOf(to, c);
    const [gi, go] = gapPts(s);
    const out: XZ[] = [gi, go];
    if (Math.abs(to.x - c.x) > hx) out.push(corner(s, to.x));
    out.push(to);
    return out;
  }
  if (!fin && tin) {
    const s = sideOf(from, c);
    const [gi, go] = gapPts(s);
    const out: XZ[] = [];
    if (Math.abs(from.x - c.x) > hx) out.push(corner(s, from.x));
    out.push(go, gi, to);
    return out;
  }
  return [to];
}

/** The rim to aim a make at: the one ahead of you on the court's axis (the far one when you are at the near one). */
export function rimTarget(p: XZ, c: CourtSpec, rims: readonly { id: string; pos: Vec3 }[]): { id: string; pos: Vec3 } | null {
  if (!rims.length) return null;
  let best = rims[0], bd = -Infinity;
  for (const r of rims) { const d = Math.hypot(r.pos.x - p.x, r.pos.z - p.z); if (d > bd) { bd = d; best = r; } }
  void c;
  return best;
}
