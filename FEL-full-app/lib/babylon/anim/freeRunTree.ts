// freeRunTree — the free-running animation blend tree, and the ONE OWNER of the runner's clips.
//
// Same discipline as boardTree / combatTree: ONE pure decision function maps the run's context to clip + loop + fade,
// one thin class dedupes per-frame play(). States: idle / walk / run, the jump (take-off one-shot → the air hold), the
// air hold, the tuck (a flip / twist), the wall run, the slide, the landing (clean / sketchy), the bail → the floor →
// the get-up, and the finish celebrate.
//
// ANIM-READABILITY (creative, 2026-09-07). FreeRunMode played clips through a name-deduped helper from nine places, and
// measured per rendered frame on the fake pad: the per-frame ground play (run / walk / idle) cut every landing to
// 0.03–0.07 s (jump_land is 0.35 s); the take-off ran out mid-air and neverBindPose's chain dropped the runner into
// idle_stand for the rest of the flight (0.8 s standing in the sky); and the chained idle played from INSIDE the
// animator's fade handler stranded the run at weight 1 through every jump (4 clip fights, the longest 49 frames:
// jump_up + run, board_air + run at full weight together). The tree passes its own onEnd for every one-shot, settles it
// from the context with its trigger cleared (a landing under a held stick lands on the run), ignores the callback when
// the tree itself cut the clip (state + token guard), and holds the floor after a bail until the mode lets him rise.

import type { CharacterAnimator } from './CharacterAnimator';
import { StrideRateFilter } from '../core/StrideMatch';
import { GEAR_CLIPS, StridePhase, gearFor, gearOfClip, gearRate } from './runGears';

export type FreeRunAnimState =
  | 'idle' | 'walk' | 'run'
  | 'jump' | 'air' | 'tuck' | 'wallrun' | 'slide'
  | 'land_clean' | 'land_sketchy'
  | 'bail' | 'floor' | 'get_up'
  | 'celebrate';

export interface FreeRunAnimInput {
  speed01: number;
  /** MOVEMENT POLISH (2026-10-06): the runner's planar speed (m/s). The walk and the run played at ONE rate whatever the speed — the
   *  feet kept the clip's own 4.8 m/s pace from a 3.2 m/s jog to the 6.4 m/s top speed (a 7 m/s run skated 22% of the body's travel on
   *  a planted foot, _movement-probe). With it the ground gaits pace their stride to the ground (LocoBus's references for the same
   *  base clips, smoothed). Omitted = the authored rate, as before. */
  speedMps?: number;
  airborne: boolean;
  /** One-beat: the take-off just happened (jump / vault / wall kick / drop) — plays the take-off clip, then the air hold. */
  jumpBeat: boolean;
  /** An air trick is on: the body holds `trickClip` (the trick's own open shape; the twist when none is named). */
  tricking: boolean;
  trickClip?: string | null;
  /** MOVEMENT DEPTH (2026-12-17): the vertical speed (m/s, + = up) — with it the air is a rise, a stride over the top and a reach for
   *  the floor; without it, the one air hold. */
  vy?: number;
  /** How far the last drop was (m): a small one lands through a soft knee, a big one goes down to a hand. */
  dropM?: number;
  wallrun: boolean;
  sliding: boolean;
  /** One-beat: touchdown. */
  landing: 'none' | 'clean' | 'sketchy';
  /** Bailed: fall, then the floor until it drops. */
  down: boolean;
  celebrating?: boolean;
  /** PARKOUR (2026-09-15): a captured move for this beat, when the rig owns one — the speed vault for a vault take-off,
   *  the dive roll for a rolled landing, the underbar for a slide under a bar. Omitted = the base clip. */
  takeoffClip?: string | null;
  landClip?: string | null;
  slideClip?: string | null;
}

export interface FreeRunClipChoice { state: FreeRunAnimState; clip: string; loop: boolean; fadeSec: number }

const CLIP_FOR: Record<FreeRunAnimState, { clip: string; loop: boolean; fadeSec: number }> = {
  idle:         { clip: 'idle_stand', loop: true, fadeSec: 0.2 },
  walk:         { clip: 'walk', loop: true, fadeSec: 0.15 },
  run:          { clip: 'run', loop: true, fadeSec: 0.12 },
  jump:         { clip: 'jump_up', loop: false, fadeSec: 0.08 },
  air:          { clip: 'freerun_air_hold', loop: true, fadeSec: 0.14 },
  tuck:         { clip: 'freerun_twist', loop: true, fadeSec: 0.16 },   // (the state keeps its name; nothing tucks — owner, 2026-12-16: "Not doing sonic flips anywhere")
  wallrun:      { clip: 'run', loop: true, fadeSec: 0.1 },
  slide:        { clip: 'freerun_slide', loop: true, fadeSec: 0.1 },
  land_clean:   { clip: 'jump_land', loop: false, fadeSec: 0.06 },
  land_sketchy: { clip: 'jump_land', loop: false, fadeSec: 0.06 },
  bail:         { clip: 'football_tackled_fall', loop: false, fadeSec: 0.06 },
  floor:        { clip: 'karate_floor_hold', loop: true, fadeSec: 0.15 },
  get_up:       { clip: 'karate_get_up', loop: false, fadeSec: 0.1 },
  celebrate:    { clip: 'dunk_celebrate_big', loop: false, fadeSec: 0.15 },
};
const pick = (state: FreeRunAnimState): FreeRunClipChoice => ({ state, ...CLIP_FOR[state] });

/**
 * The ground gaits hold across their own edge (2026-09-15). `speed01 > 0.5` and `> 0.06` are hard edges, and a runner
 * whose speed rides one of them — cornering, brushing a wall, easing off the stick — re-chose every frame: measured on
 * the scorecard capture, free run changed clip 3 times a SECOND, which the Body rubric charges a point for and which
 * looks from outside like a runner who cannot decide whether he is running. The entry speeds stay where they were; a
 * gait already playing keeps playing until the speed drops well under it. Nothing else in the tree is speed-driven, so
 * this is the whole of the churn.
 */
const GAIT_DROP = { run: 0.40, walk: 0.035 };

// MOVEMENT DEPTH (2026-12-17, owner: "not just 1 speed 1 animation but different intensities"): the run is three strides by speed
// (runGears), the air follows the vertical speed, and the landing answers the drop.
/** Off the ground faster than this is a take-off off one leg (m/s). [TUNE] */
export const RUN_JUMP_MPS = 2.5;
/** Rising faster than this is the drive up, falling faster than that the reach for the floor, faster still the long drop (m/s). [TUNE] */
export const AIR_RISE_MPS = 2.5, AIR_FALL_MPS = -3, AIR_DROP_MPS = -11;
/** A drop under this is a soft knee (m). [TUNE] */
export const SOFT_DROP_M = 1.6;
const runClipAt = (mps: number, prevClip?: string | null): string => { const g = gearFor(mps, gearOfClip(prevClip ?? null)); return GEAR_CLIPS[g === 'idle' || g === 'walk' ? 'jog' : g].clip; };
export function airClipAt(vy: number): string {
  return vy >= AIR_RISE_MPS ? 'freerun_rise' : vy > AIR_FALL_MPS ? 'freerun_leap' : vy > AIR_DROP_MPS ? 'freerun_fall' : 'freerun_drop';
}

/** The single decision: run context in, clip choice out. Pure. `prev` is the gait already playing, for its hold band. */
export function chooseFreeRunClip(i: FreeRunAnimInput, prev?: FreeRunAnimState | null, prevClip?: string | null): FreeRunClipChoice {
  let state: FreeRunAnimState;
  const runFloor = prev === 'run' ? GAIT_DROP.run : 0.5;
  const walkFloor = prev === 'walk' || prev === 'run' ? GAIT_DROP.walk : 0.06;
  if (i.down) state = 'bail';
  else if (i.celebrating) state = 'celebrate';
  else if (i.landing !== 'none' && !i.airborne) state = i.landing === 'sketchy' ? 'land_sketchy' : 'land_clean';
  else if (i.wallrun) state = 'wallrun';
  else if (i.airborne) state = i.tricking ? 'tuck' : i.jumpBeat ? 'jump' : 'air';
  else if (i.sliding) state = 'slide';
  else if (i.speed01 > runFloor) state = 'run';
  else if (i.speed01 > walkFloor) state = 'walk';
  else state = 'idle';
  const c = pick(state);
  const mps = i.speedMps;
  if (state === 'run' && mps !== undefined) c.clip = runClipAt(mps, prevClip);
  if (state === 'wallrun' && mps !== undefined) c.clip = runClipAt(Math.max(mps, GEAR_CLIPS.run.mps), prevClip);
  if (state === 'jump') c.clip = i.takeoffClip ?? (mps !== undefined && mps >= RUN_JUMP_MPS ? 'freerun_takeoff' : c.clip);
  if (state === 'air' && i.vy !== undefined) c.clip = airClipAt(i.vy);
  if (state === 'tuck' && i.trickClip) c.clip = i.trickClip;
  if (state === 'land_clean') c.clip = i.landClip ?? (i.dropM === undefined ? c.clip : i.dropM < SOFT_DROP_M ? 'freerun_land_light' : c.clip);
  if (state === 'land_sketchy' && i.dropM !== undefined && i.dropM >= SOFT_DROP_M) c.clip = 'freerun_land_heavy';
  if (state === 'slide' && i.slideClip) { c.clip = i.slideClip; c.loop = false; }
  return c;
}

/** The stride rate for a clip at `speedMps`, or null where the rate is choreography (the jump, the air, a landing, the floor). */
export function freeRunRate(clip: string | null, speedMps: number): number | null {
  const g = gearOfClip(clip);
  return g ? gearRate(g, speedMps) : null;
}

export const FLOOR_FAMILY: ReadonlySet<FreeRunAnimState> = new Set<FreeRunAnimState>(['bail', 'floor', 'get_up']);
const isOneShot = (s: FreeRunAnimState): boolean => !CLIP_FOR[s].loop;

/** Where a finished one-shot settles: the bail holds the floor; every other one-shot re-chooses from the context with its
 *  OWN trigger cleared (a take-off that ran out mid-air holds the air pose; a landing under a held stick lands on the run). */
export function settleAfter(st: FreeRunAnimState, i: FreeRunAnimInput, prev?: FreeRunAnimState | null): FreeRunClipChoice {
  switch (st) {
    case 'bail': return pick('floor');
    case 'jump': return chooseFreeRunClip({ ...i, jumpBeat: false }, prev);
    case 'land_clean': case 'land_sketchy': return chooseFreeRunClip({ ...i, landing: 'none' }, prev);
    case 'celebrate': return chooseFreeRunClip({ ...i, celebrating: false }, prev);
    default: return chooseFreeRunClip(i, prev);
  }
}

/** The one owner of the runner's clips (per-frame safe). */
export class FreeRunAnimTree {
  private current: FreeRunAnimState | null = null;
  /** The last ground gait played — the hold band is measured against it, not against whatever one-shot is in front. */
  private gait: FreeRunAnimState | null = null;
  /** A one-shot that ran out while its trigger still holds; re-armed when the trigger drops or the beat is cleared. */
  private spent: FreeRunAnimState | null = null;
  private token = 0;
  private lastInput: FreeRunAnimInput | null = null;
  /** Fires when a one-shot ENDS on its own (never when the tree cut it). */
  onSettle: ((state: FreeRunAnimState) => void) | null = null;
  /** MOVEMENT POLISH (2026-10-06): stride matching for the ground gaits (FreeRunAnimInput.speedMps). */
  private strideFilter = new StrideRateFilter();
  private strideClip: string | null = null;
  /** The clip playing, and where in its stride the body is: a change of gear carries on at the same point of the step. */
  private clip: string | null = null;
  private phase = new StridePhase();
  constructor(private animator: CharacterAnimator) {}
  get state(): FreeRunAnimState | null { return this.current; }
  update(input: FreeRunAnimInput): FreeRunAnimState {
    this.lastInput = input;
    this.phase.step(this.strideClip, this.strideFilter.value, 1 / 60);
    let c = chooseFreeRunClip(input, this.gait, this.clip);
    if (this.spent && c.state !== this.spent) this.spent = null;
    if (this.spent && c.state === this.spent) c = settleAfter(this.spent, input, this.gait);
    const cur = this.current;
    if (cur === 'get_up' && c.state !== 'bail') return cur;                                          // the get-up finishes before any standing state
    if (cur && FLOOR_FAMILY.has(cur) && cur !== 'get_up' && !FLOOR_FAMILY.has(c.state)) c = pick('get_up');   // the floor is left through the get-up
    // a new state, or a loop whose own clip moved on (a gear, or the air from the rise to the fall)
    if (c.state !== cur || (c.loop && c.clip !== this.clip)) this.enter(c);
    // MOVEMENT POLISH (2026-10-06): pace the playing gait to the ground, on the RUNNING clip (never through play(), which would restart it)
    if (this.strideClip && input.speedMps !== undefined) {
      const want = freeRunRate(this.strideClip, input.speedMps);
      if (want !== null) this.animator.setPlaybackScale(this.strideClip, this.strideFilter.step(want, 1 / 60));
    }
    return c.state;
  }
  private enter(c: FreeRunClipChoice): void {
    const st = c.state;
    const tok = ++this.token;
    const onEnd = isOneShot(st) ? () => {
      // Fires on a natural end — and also when the animator cuts this clip for the next one (Babylon raises the group's
      // end observable from stop()). Only the natural case is ours: the tree must still be sitting in this state.
      if (this.current !== st || this.token !== tok) return;
      this.spent = st;
      this.onSettle?.(st);
      this.enter(settleAfter(st, this.lastInput ?? EMPTY_INPUT, this.gait));
    } : undefined;
    const r0 = this.lastInput?.speedMps === undefined ? null : freeRunRate(c.clip, this.lastInput.speedMps);
    this.animator.play(c.clip, onEnd ? { loop: c.loop, fadeSec: c.fadeSec, onEnd } : { loop: c.loop, fadeSec: c.fadeSec, ...(r0 !== null && this.phase.value > 0 ? { phase01: this.phase.value } : {}) });
    this.current = st; this.clip = c.clip;
    if (st === 'run' || st === 'walk' || st === 'idle') this.gait = st;
    this.strideClip = r0 === null ? null : c.clip;
    if (r0 !== null) this.strideFilter.set(r0);
  }
  /** One-beat states must be re-playable: call when the beat window closes or a NEW beat of the same kind lands. */
  clearBeat(...states: FreeRunAnimState[]): void {
    if (this.current && states.includes(this.current)) this.current = null;
    if (this.spent && states.includes(this.spent)) this.spent = null;
  }
  reset(): void { this.current = null; this.spent = null; this.gait = null; this.lastInput = null; this.clip = null; this.strideClip = null; }
}

const EMPTY_INPUT: FreeRunAnimInput = { speed01: 0, airborne: false, jumpBeat: false, tricking: false, wallrun: false, sliding: false, landing: 'none', down: false };
