/**
 * What traversal LOOKS like, as pure decisions (lane A1). The view binders (movement/view.ts, rails/view.ts,
 * flight/view.ts) only apply these, so every choice is testable headless.
 *
 * CLIPS. Only clips that exist (anim/clipRegistry.REAL_CLIPS): asking for one that does not renders a body in bind pose,
 * the worst-looking bug this engine has had. The choices borrow the free-runner's gears and air, the board's grind stance,
 * the fighter's hit and floor, and the seated prop pose for riding. NO BALL (2026-12-17, owner: "Not doing sonic flips
 * anywhere"): `spinning` is still A2's damaging-jump flag, but nothing curls up or rolls for it. There is
 * no flight clip in the library yet: free flight and cruise hold the air pose and the view tilts the body (a flight
 * clip is an art ask in the lane report). A4's ClipScope for the Adventure must include MOVEMENT_CLIP_SUITES.
 */

import type { AdventureActor } from '../contracts';
import type { MovementTelemetry } from './index';
import { GEAR_CLIPS, gearFor, gearOfClip, gearRate, type RunGear } from '@/lib/babylon/anim/runGears';

/** The standing pose (lane/homes-cities, a repair). `idle_stand` keys no leg: a body that stopped kept the last stride's knees, or the fall's,
 *  so it stood with its legs folded in the air (a foot 0.4 to 0.6 m up). This one keys its own (authored/basketball.ts), and stands in the base
 *  idle on a rig that did not build it (clipAliases). A scope that walks on this view must borrow it (clipScope.ts). */
export const STAND_CLIP = 'bball_idle_stand';

export interface MoveClip { clip: string; loop: boolean; fadeSec: number; speedRatio: number }
export const moveClip = (): MoveClip => ({ clip: STAND_CLIP, loop: true, fadeSec: 0.2, speedRatio: 1 });

/** The suites the movement clips come from (clipScope.suiteOfClip). Core is always allowed. */
export const MOVEMENT_CLIP_SUITES = ['freerun', 'board', 'combat'] as const;

/** Off the ground faster than this is a running take-off (one leg); slower jumps off both. [TUNE] */
export const RUN_JUMP_MPS = 2.5;
export const TAKEOFF_SEC = 0.24, STAND_JUMP_SEC = 0.3;
/** The air by its vertical speed (m/s): the drive up, the long stride over the top, the reach for the floor, the long drop. A flat jump
 *  leaves at 11 and lands at 11, so the drop is only ever a real fall (17 m/s is about 5 m down). [TUNE] */
export const RISE_MPS = 4.5, FALL_MPS = -5, DROP_MPS = -17;
/** A touchdown harder than this, with no run to carry it, goes down to a hand on the floor. [TUNE] */
export const HEAVY_LAND_MPS = 17, HEAVY_LAND_SEC = 0.45, HEAVY_LAND_MAX_RUN = 3;
/** A jump lands through a soft knee for this long, unless the body is sprinting (it runs straight out). [TUNE] */
export const LIGHT_LAND_SEC = 0.17, LIGHT_LAND_MAX_RUN = 9;

/** ANIM-WIRING: a body that was down gets UP (it popped from flat to standing in one 0.2 s blend); walking off cuts it short. */
export const GET_UP_SEC = 0.45, GET_UP_MAX_RUN = 1.5;

const set = (o: MoveClip, clip: string, loop: boolean, fadeSec: number, speedRatio = 1): MoveClip => {
  o.clip = clip; o.loop = loop; o.fadeSec = fadeSec; o.speedRatio = speedRatio; return o;
};

/** The stride for a gear: the standing pose, or its clip paced to the ground. */
function stride(o: MoveClip, g: RunGear, mps: number): MoveClip {
  return g === 'idle' ? set(o, STAND_CLIP, true, 0.2) : set(o, GEAR_CLIPS[g].clip, true, 0.15, gearRate(g, mps));
}

/** lane/travel: a cruise banked past this takes the bank's shape, and keeps it down to the second (rad): no flicker between the two. [TUNE] */
export const BANK_POSE_IN = 0.42, BANK_POSE_OUT = 0.26;
/** The flying body: the hover, the cruise, the bank into a turn. */
function flyClip(o: MoveClip, t: MovementTelemetry): MoveClip {
  if (t.flight.mode !== 'cruise') return set(o, 'freerun_fly_hover', true, 0.3);
  const b = t.flight.bank, side = b > 0 ? 'freerun_fly_bank_right' : 'freerun_fly_bank_left';
  return Math.abs(b) > (o.clip === side ? BANK_POSE_OUT : BANK_POSE_IN) ? set(o, side, true, 0.25) : set(o, 'freerun_fly_cruise', true, 0.25);
}

/** The clip a body should be playing now. Writes into `out`, and reads the clip already there (the gears' hold band). */
export function movementClipFor(
  a: Pick<AdventureActor, 'state' | 'stateSec'> & Partial<Pick<AdventureActor, 'vel'>>, t: MovementTelemetry, tSec: number, out: MoveClip = moveClip(), flyPoses = false,
): MoveClip {
  switch (a.state) {
    case 'ground': {
      if ((out.clip === 'karate_floor_hold' || out.clip === 'karate_get_up') && a.stateSec < GET_UP_SEC && t.speed < GET_UP_MAX_RUN) return set(out, 'karate_get_up', false, 0.1);
      const since = tSec - t.landedAt;
      if (t.landedMps >= HEAVY_LAND_MPS && since < HEAVY_LAND_SEC && t.speed < HEAVY_LAND_MAX_RUN) return set(out, 'freerun_land_heavy', false, 0.05);
      if (since < LIGHT_LAND_SEC && t.speed < LIGHT_LAND_MAX_RUN) return set(out, 'freerun_land_light', false, 0.05);
      return stride(out, gearFor(t.speed, gearOfClip(out.clip)), t.speed);
    }
    case 'air': {
      if (t.homingTargetId !== null) return set(out, 'freerun_kick', true, 0.07);
      if (t.airDashing) return set(out, 'freerun_leap', true, 0.08);
      const up = tSec - t.jumpedAt, vy = a.vel?.y ?? 0;
      if (t.speed >= RUN_JUMP_MPS || out.clip === 'freerun_takeoff') { if (up < TAKEOFF_SEC) return set(out, 'freerun_takeoff', false, 0.06); }
      else if (up < STAND_JUMP_SEC) return set(out, 'jump_up', false, 0.08);
      if (vy <= DROP_MPS) return set(out, 'freerun_drop', true, 0.2);
      if (vy <= FALL_MPS) return set(out, 'freerun_fall', true, 0.2);
      if (t.speed < RUN_JUMP_MPS) return set(out, 'freerun_air_hold', true, 0.14);
      return set(out, vy >= RISE_MPS ? 'freerun_rise' : 'freerun_leap', true, 0.18);
    }
    case 'grind':
      if (t.rail.tricking) return set(out, 'freerun_twist', true, 0.08);
      if (t.rail.switching) return set(out, 'freerun_leap', true, 0.08);
      return set(out, 'board_grind', true, 0.1);
    case 'wallrun': {
      const g = gearFor(Math.max(t.speed, GEAR_CLIPS.run.mps), gearOfClip(out.clip));
      return stride(out, g, t.speed);
    }
    case 'flight':
      if (flyPoses) return flyClip(out, t);   // lane/travel (travel.poses)
      return set(out, 'freerun_air_hold', true, 0.2, t.flight.mode === 'cruise' ? 0.5 : 0.8);
    case 'riding':
      return set(out, 'prop_bike_rider', true, 0.2);
    case 'stunned':
      return set(out, 'karate_hit_react', false, 0.06);
    case 'ko':
      return a.stateSec < 0.8 ? set(out, 'karate_knockdown', false, 0.06) : set(out, 'karate_floor_hold', true, 0.15);
    default:
      return set(out, STAND_CLIP, true, 0.2);
  }
}

/** The body's extra tilt for the view (radians, applied to a pose node under the root): a lean, a bank, and an upright turn (rad/s
 *  about the vertical: a rail trick). */
export interface PoseTilt { pitch: number; roll: number; turnRate: number }
export const poseTilt = (): PoseTilt => ({ pitch: 0, roll: 0, turnRate: 0 });

/** Cruise flies horizontal (the body lies along the flight); free flight leans into the move; a grind leans. [TUNE] */
export const CRUISE_BODY_PITCH = 1.25;
export const FREE_BODY_PITCH = 0.45;
export const GRIND_LEAN_ROLL = 0.35;
export const RAIL_TRICK_TURN_RATE = 14;

export function poseTiltFor(a: Pick<AdventureActor, 'state'>, t: MovementTelemetry, out: PoseTilt = poseTilt()): PoseTilt {
  out.pitch = 0; out.roll = 0; out.turnRate = 0;
  if (a.state === 'grind') { out.roll = t.rail.lean * GRIND_LEAN_ROLL; if (t.rail.tricking) out.turnRate = RAIL_TRICK_TURN_RATE; }
  else if (a.state === 'flight') {
    if (t.flight.mode === 'cruise') { out.pitch = CRUISE_BODY_PITCH - t.flight.pitch; out.roll = t.flight.bank; }
    else out.pitch = FREE_BODY_PITCH * Math.min(1, t.speed01);
  }
  return out;
}

/** Rail sparks tier 0..3 (racing/speedFx.SparkEmitter's tiers): by speed, hotter when leaning against the curve. */
export function sparkTierFor(state: AdventureActor['state'], t: MovementTelemetry): number {
  if (state !== 'grind' || t.rail.switching) return 0;
  const against = t.rail.lean * t.rail.turn < 0 ? 1 : 0;
  const base = t.speed01 < 0.35 ? 1 : t.speed01 < 0.7 ? 2 : 3;
  return Math.min(3, base + against);
}

/** The boom ring's life (s) and how far through it a ring is, or null when there is none to draw. */
export const BOOM_SEC = 0.45;
export function boomProgress(t: MovementTelemetry, tSec: number): number | null {
  const at = t.flight.boomAtSec;
  if (at === null) return null;
  const u = (tSec - at) / BOOM_SEC;
  return u >= 0 && u <= 1 ? u : null;
}

/** The speed fraction the streaks read (speedFx.SpeedLines starts at 0.8): cruise and a FLOW-top run. */
export function streakFracFor(state: AdventureActor['state'], t: MovementTelemetry): number {
  if (state === 'flight') return t.flight.mode === 'cruise' ? 0.8 + 0.2 * Math.min(1, t.speed01) : 0;
  if (state === 'grind') return 0.7 + 0.3 * Math.min(1, t.speed01);
  if (state === 'ground' || state === 'air') return t.speed01;
  return 0;
}
