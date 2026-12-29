/**
 * THE COAST'S LANDING STRIP (lane/travel; the owner's yes, 2026-12-29). Behind `travel.coastStrip`, 0 until the owner has seen it. Pure.
 *
 * It lies on the mainland's high grass, east of the town: level at 3.40 m there without touching the ground (coastStrip.test.ts), the harbour's
 * start line past its south end. Only paint: no ground is changed, nothing on it is solid. The plane stands at its south end, the end nearest the
 * dock, and looks north. assumption: the place and the size are the lane's choice. [TUNE]
 */
import type { TravelPiece } from './templates';

/** The grass's own height there (m). */
export const COAST_STRIP_Y = 3.4;
export const COAST_STRIP: TravelPiece = { id: 'travel.strip.coast', kind: 'strip', at: [170, COAST_STRIP_Y, -66], yaw: Math.PI, length: 120, width: 14 };

/** Palms and bushes keep this far off its edge (m): a wing passes. */
const CLEAR_M = 4;
/** Is (x, z) on the strip, or within `pad` of it? */
export const onCoastStrip = (x: number, z: number, pad = 0): boolean =>
  Math.abs(x - COAST_STRIP.at[0]) <= COAST_STRIP.width / 2 + pad && Math.abs(z - COAST_STRIP.at[2]) <= COAST_STRIP.length / 2 + pad;
/** The zone's plants without those that would stand on it. */
export const offCoastStrip = <T extends { x: number; z: number }>(props: readonly T[]): T[] => props.filter((p) => !onCoastStrip(p.x, p.z, CLEAR_M));
