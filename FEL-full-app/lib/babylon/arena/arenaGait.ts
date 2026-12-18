// ARENA GAIT (2026-12-17, owner: "The physics arena game gameplay still feels rough") — the clip over a physics capsule.
//
// Every arena mode picked its clip from bare speed edges, every frame. What that looked like: a defender moving sideways held a still
// stance and glided; the feet played one pace at every speed; a speed riding an edge flickered between two strides; and a jump for a
// board or a contest had no jump in it. This is the one picker they share now: the stride by speed and DIRECTION, held through a band
// round each edge and paced to the ground, the jump up and down, and a soft landing.
//
// Pure (a class with a few numbers of memory per body); `drive` is the only thing that touches an animator. Drawing only: the capsule,
// its speed and its jump are the physics' and are never changed here.

// The sports' own strides are in arenaGaitHoops.ts and arenaGaitField.ts (a mode's imports are what its clip scope is checked against).

import { StrideRateFilter, strideRate } from '../core/StrideMatch';

export interface ArenaGaitIn {
  /** The body's velocity (m/s) and the way it faces (rad). */
  vx: number; vy: number; vz: number; yaw: number;
  grounded: boolean;
  /** The ball is his: dribbling (hoops), or at his feet (soccer). */
  ball: boolean;
  /** Facing a man rather than the way he runs. */
  guarding: boolean;
}
export interface ArenaClip { clip: string; loop: boolean; fadeSec: number; /** The ground speed the clip covers at rate 1 (m/s); null = not a stride. */ mps: number | null }

/** A lower edge is left this far under where it was entered. [TUNE] */
export const ARENA_HOLD = 0.14;
/** Travel within this of the facing is forward, past the other is backward (rad); the one playing is kept this much longer. [TUNE] */
export const SIDE_FROM = Math.PI / 4, BACK_FROM = (3 * Math.PI) / 4, TURN_HOLD = 0.2;
/** Off the floor longer than this is a jump (a bump is not); a jump this long lands through a soft knee, for this long (s). [TUNE] */
export const AIR_FROM_SEC = 0.06, LAND_FROM_SEC = 0.3, LAND_SEC = 0.17;
/** The take-off clip plays this long, then the body reaches for the floor (s). */
const JUMP_UP_SEC = 0.42;
/** The walk's own pace (LocoBus's walkRef). */
export const WALK_MPS = 1.75;

export type Way = 'front' | 'left' | 'right' | 'back';
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Which way a body travels against the way it faces; `prev` is held through TURN_HOLD. Right is clockwise from above (+x when facing +z). */
export function travelWay(vx: number, vz: number, yaw: number, prev: Way | null): Way {
  const off = wrap(Math.atan2(vx, vz) - yaw), a = Math.abs(off);
  const side = SIDE_FROM + (prev === 'front' ? TURN_HOLD : prev === 'left' || prev === 'right' ? -TURN_HOLD : 0);
  const back = BACK_FROM + (prev === 'back' ? -TURN_HOLD : prev === 'left' || prev === 'right' ? TURN_HOLD : 0);
  return a < side ? 'front' : a > back ? 'back' : off > 0 ? 'right' : 'left';
}

export const loop = (clip: string, mps: number | null, fadeSec = 0.16): ArenaClip => ({ clip, loop: true, fadeSec, mps });

export abstract class ArenaGait {
  private airSec = 0;
  private landSec = 0;
  protected way: Way | null = null;
  protected cur: string | null = null;
  private filter = new StrideRateFilter();

  /** Over this speed? — held a little under it while `clip` is the one playing. */
  protected over(v: number, edge: number, ...clips: string[]): boolean { return v > edge * (this.cur && clips.includes(this.cur) ? 1 - ARENA_HOLD : 1); }

  /** The floor, every frame — also while a shot or a knockdown owns the body, so the landing after a shot is still a landing. */
  floor(grounded: boolean, dt: number): void {
    if (grounded) { if (this.airSec >= LAND_FROM_SEC) this.landSec = LAND_SEC; else this.landSec = Math.max(0, this.landSec - dt); this.airSec = 0; }
    else { this.airSec += dt; this.landSec = 0; }
  }

  /** The clip this body should be in. Call `floor` first. */
  pick(i: ArenaGaitIn): ArenaClip {
    const v = Math.hypot(i.vx, i.vz);
    if (this.airSec > AIR_FROM_SEC) {
      return this.airSec < JUMP_UP_SEC && i.vy > -1.5 ? { clip: 'jump_up', loop: false, fadeSec: 0.07, mps: null } : loop('freerun_fall', null, 0.16);
    }
    if (this.landSec > 0 && !i.ball && v < 5) return { clip: 'freerun_land_light', loop: false, fadeSec: 0.05, mps: null };
    this.way = v < 0.4 ? null : travelWay(i.vx, i.vz, i.yaw, this.way);
    return this.stride(i, v);
  }
  /** The sport's own strides, on the floor at `v` m/s (HoopsGait, FieldGait). */
  protected abstract stride(i: ArenaGaitIn, v: number): ArenaClip;
  /** A stride to start part-way through, so a change of gear keeps its step (FieldGait). */
  protected phaseOf(_clip: string): number | undefined { return undefined; }
  protected stepPhase(_clip: string, _rate: number, _dt: number): void {}

  /** Pick, play and pace. Returns the clip's name (the mode keeps it as the body's current one). `cur` = what the mode last played. */
  drive(an: { play(clip: string, o: { loop: boolean; fadeSec: number; phase01?: number }): unknown; setPlaybackScale(clip: string, k: number): void }, cur: string, i: ArenaGaitIn, dt: number): string {
    this.stepPhase(cur, this.filter.value, dt);
    this.cur = cur;
    const c = this.pick(i), rate = c.mps === null ? null : strideRate(Math.hypot(i.vx, i.vz), c.mps);
    if (c.clip !== cur) {
      const phase01 = this.phaseOf(c.clip);
      an.play(c.clip, { loop: c.loop, fadeSec: c.fadeSec, ...(phase01 ? { phase01 } : {}) });
      this.filter.set(rate ?? 1); this.cur = c.clip;
    }
    if (rate !== null) an.setPlaybackScale(c.clip, this.filter.step(rate, dt));
    return c.clip;
  }
}
