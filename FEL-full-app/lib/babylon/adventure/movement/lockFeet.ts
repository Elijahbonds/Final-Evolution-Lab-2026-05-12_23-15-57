/**
 * lane/lock-swarm (combat.lockFeet, ships 0): the feet of a body that faces its enemy while it goes somewhere else. Pure.
 *
 * What was drawn: the forward run, whichever way the body went, so a circle was a run on the spot sliding sideways. Now: near enough
 * forward = the run; a slow side step = the guard's shuffle; a side step faster than the shuffle can honestly go (its feet cover 1.7 m/s)
 * = the jog, with the hips turned toward the way it goes; backing off = the jog in reverse. Standing = the guard, not the idle.
 * assumption: there is no authored fast side run or back run; both are asked for in the lane report (they would replace the turned jog).
 */
import type { AdventureActor } from '../contracts';
import { GEAR_CLIPS, GEAR_RATE_MAX } from '@/lib/babylon/anim/runGears';
import type { MoveClip } from './look';
import type { Wish } from './input';

/** What each clip's feet cover at rate 1, m/s (core/StrideMatch's measure), and where one step becomes another. [TUNE] */
export const LOCK_FEET = {
  shuffleMps: 1.7, stepMps: 1.95, forwardRad: 0.7, backRad: 2.35, holdRad: 0.12, still: 0.35,
  /** The locked pace sideways and backwards, as a share of the forward 6 m/s: 1 before; 0.75 and 0.65 are what the feet can carry. */
  sidePace: 0.75, backPace: 0.65,
  /** The furthest the hips turn off the enemy, radians. */
  hipsMax: 1.05,
} as const;

const wrap = (a: number): number => { let d = a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const smooth = (x: number): number => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

/** The share of the locked pace for a stick pushed `w` while facing `yaw`: 1 ahead, easing to the side and back paces. */
export function lockedPace(w: Pick<Wish, 'x' | 'z' | 'mag'>, yaw: number): number {
  if (!(w.mag > 0)) return 1;
  const off = Math.abs(wrap(Math.atan2(w.x, w.z) - yaw)), F = LOCK_FEET;
  return off < Math.PI / 2 ? 1 + (F.sidePace - 1) * smooth((off - 0.5) / 0.9) : F.sidePace + (F.backPace - F.sidePace) * smooth((off - 1.7) / 0.9);
}

export type LockStep = 'ahead' | 'left' | 'right' | 'back';
/** Which way the feet go, held a little past each border so a circle does not flicker between two. */
export function lockStep(rel: number, prev: LockStep | null): LockStep {
  const a = Math.abs(rel), F = LOCK_FEET;
  const fwd = F.forwardRad + (prev === 'ahead' ? F.holdRad : prev && prev !== 'back' ? -F.holdRad : 0);
  const back = F.backRad + (prev === 'back' ? -F.holdRad : prev && prev !== 'ahead' ? F.holdRad : 0);
  return a < fwd ? 'ahead' : a > back ? 'back' : rel > 0 ? 'right' : 'left';
}

/** One body's memory between frames (its last step), and how far its hips are to turn. */
export class LockFeet {
  private step: LockStep | null = null;
  /** Radians to turn the drawn body off its facing (+ = right). */
  hips = 0;
  reset(): void { this.step = null; this.hips = 0; }
  /** The clip for a locked body on the ground; false = nothing special (the forward run as it was). */
  choose(a: Pick<AdventureActor, 'vel' | 'facingYaw'>, out: MoveClip): boolean {
    const v = Math.hypot(a.vel.x, a.vel.z), F = LOCK_FEET;
    if (v < F.still) { this.step = null; this.hips = 0; out.clip = 'guard'; out.loop = true; out.fadeSec = 0.2; out.speedRatio = 0.8; return true; }
    const rel = wrap(Math.atan2(a.vel.x, a.vel.z) - a.facingYaw);
    const st = this.step = lockStep(rel, this.step);
    if (st === 'ahead') { this.hips = Math.max(-0.5, Math.min(0.5, rel)); return false; }
    out.loop = true; out.fadeSec = 0.16;
    if (st === 'back') {
      // the line it goes along, seen from behind: the hips take up what is off straight back
      this.hips = Math.max(-0.6, Math.min(0.6, wrap(rel - Math.PI)));
      if (v < F.stepMps * 1.3) { out.clip = 'karate_guard_step'; out.speedRatio = -v / F.stepMps; }
      else { out.clip = GEAR_CLIPS.jog.clip; out.speedRatio = -Math.min(GEAR_RATE_MAX, v / GEAR_CLIPS.jog.mps); }
      return true;
    }
    if (v < F.shuffleMps * GEAR_RATE_MAX) { this.hips = 0; out.clip = st === 'left' ? 'karate_shuffle_left' : 'karate_shuffle_right'; out.speedRatio = Math.max(0.5, v / F.shuffleMps); return true; }
    this.hips = Math.sign(rel) * Math.min(F.hipsMax, Math.abs(rel));
    out.clip = GEAR_CLIPS.jog.clip; out.speedRatio = Math.min(GEAR_RATE_MAX, v / GEAR_CLIPS.jog.mps);
    return true;
  }
}
