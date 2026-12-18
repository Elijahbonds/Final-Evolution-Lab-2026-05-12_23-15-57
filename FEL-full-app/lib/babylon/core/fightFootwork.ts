// GAMEPLAY PASS (2026-12-17): a fighter's feet. Forward is his fastest way to go; across is a shade slower and backing off slower again,
// so closing the distance beats running away from it, and the walk starts and stops over a few frames (fighterRamp, T7) for both
// fighters and The Hundred's hero. Both sides of a fight use the same numbers. Pure; scratch in, scratch out.
import { feel } from '@/lib/feel-panel/feel';
import { rampFighterVel, type PlanarVel } from './fighterRamp';

/** On (1): the start/stop ramp and the slower back and side steps below. Off (0): the stick's speed in one frame, the same every way. */
export const FIGHT_WEIGHT_V1 = 1;   //TUNE(elijah)
export const fightWeightOn = (): boolean => feel('combat.fightWeightV1', FIGHT_WEIGHT_V1) >= 0.5;

/** The walk's speed against forward's: straight across and straight back. */
export const FIGHT_STEP = { side: 0.92, back: 0.82 } as const;   //TUNE(elijah)

/** How fast a step along (vx, vz) is for a fighter whose rival is along (fx, fz). Smooth all the way round. */
export function stepScale(vx: number, vz: number, fx: number, fz: number): number {
  const v = Math.hypot(vx, vz), f = Math.hypot(fx, fz);
  if (v < 1e-6 || f < 1e-6) return 1;
  const c = (vx * fx + vz * fz) / (v * f);
  return c >= 0 ? FIGHT_STEP.side + (1 - FIGHT_STEP.side) * c : FIGHT_STEP.side + (FIGHT_STEP.side - FIGHT_STEP.back) * c;
}

/** Scale the wish `want` (in place) for a fighter at `me` facing a rival at `foe`. */
export function weighStep(want: PlanarVel, me: Readonly<PlanarVel>, foe: Readonly<PlanarVel>): void {
  if (!fightWeightOn()) return;
  const k = stepScale(want.x, want.z, foe.x - me.x, foe.z - me.z);
  want.x *= k; want.z *= k;
}

/** One frame of feet: `cur` ramps toward `want` (off: is `want`). */
export function stepFeet(cur: PlanarVel, want: Readonly<PlanarVel>, dt: number): PlanarVel {
  if (fightWeightOn()) return rampFighterVel(cur, want, dt);
  cur.x = want.x; cur.z = want.z;
  return cur;
}
