/**
 * HOMES: shooting around in your own yard (lane/homes-cities). A bar sweeps; let go in the green and it drops. No score is kept past the
 * visit, nothing is paid, nothing is posted: it is your yard. The ball flies one honest arc: up from your hands, over the front of the
 * rim, and through it on a make; on a miss it meets the iron on the side you missed by, and comes back down to the pad. Pure.
 */
import { RIM_HEIGHT_M } from '@/lib/babylon/core/courtDims';

/** The bar's full sweep there and back (s), the green's half-width round its middle (0..1), and the ball's flight (s). [TUNE] */
export const SHOT = { sweep: 1.5, green: 0.085, flight: 0.95, after: 0.75, rimAhead: 0.6 } as const;
export type ShotEnd = 'swish' | 'short' | 'long';

/** Where the bar's mark is at a time (0..1, there and back). */
export const barAt = (sec: number): number => { const k = (((sec / SHOT.sweep) % 1) + 1) % 1; return k < 0.5 ? k * 2 : 2 - k * 2; };
/** What letting go at this mark does: the middle is a make. */
export const shotEnd = (mark: number): ShotEnd => (Math.abs(mark - 0.5) <= SHOT.green ? 'swish' : mark < 0.5 ? 'short' : 'long');
type P3 = [number, number, number];
/** The ball at `t` seconds after it left your hands at `from`, toward the ring's middle `rim` (null: it is done). */
export function ballAt(from: P3, rim: P3, end: ShotEnd, t: number): P3 | null {
  const F = SHOT.flight, dx = rim[0] - from[0], dz = rim[2] - from[2], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, off = end === 'swish' ? 0 : end === 'short' ? -0.27 : 0.27;
  const hit: P3 = [rim[0] + ux * off, rim[1] + (end === 'swish' ? 0 : 0.12), rim[2] + uz * off];
  if (t < 0) return from;
  if (t <= F) { const k = t / F, peak = 1.15 + L * 0.12; return [from[0] + (hit[0] - from[0]) * k, from[1] + (hit[1] - from[1]) * k + 4 * peak * k * (1 - k), from[2] + (hit[2] - from[2]) * k]; }
  const s = t - F;
  if (s > SHOT.after) return null;
  if (end === 'swish') return [hit[0], Math.max(0.12, hit[1] - 1.6 * s - 4.9 * s * s), hit[2]];
  const back = end === 'short' ? -1 : 0.35;   // off the front iron it comes back to you; long, it drops off the back
  return [hit[0] + ux * back * 2.1 * s, Math.max(0.12, hit[1] + 2.2 * s - 4.9 * s * s), hit[2] + uz * back * 2.1 * s];
}
export const RIM_Y = RIM_HEIGHT_M;

/** The shooting camera: behind your shoulder, with the ring under the card and over your head. It comes in once you stand still, and lets
 *  go when you walk. back/up/side from you (m), aim = the height looked at under the ring, still = how long you stand (s). [TUNE] */
export const HOOP_CAM = { back: 4.4, up: 2.7, side: 0.75, aim: 3.35, still: 0.3, ease: 4.5 } as const;
/** Where that camera stands and what it looks at. `tall` is a phone held upright, where the card covers the top of the picture. */
export function hoopCam(p: P3, rim: P3, tall: boolean): { pos: P3; look: P3 } {
  const dx = rim[0] - p[0], dz = rim[2] - p[2], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, C = HOOP_CAM;
  return { pos: [p[0] - ux * C.back + uz * C.side, p[1] + C.up, p[2] - uz * C.back - ux * C.side], look: [rim[0], tall ? C.aim : C.aim - 0.85, rim[2]] };
}
