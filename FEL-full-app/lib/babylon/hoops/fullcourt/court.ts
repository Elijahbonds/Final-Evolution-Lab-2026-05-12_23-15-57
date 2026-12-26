// FULL COURT — the geometry (five-on-five slice 1, 2026-12-25). Pure: no scene, no imports.
//
// The game's basketball has only ever had a HALF court: one rim at (0, −0.6) with the floor running out to +z, and every brain, spacing
// spot and shot rule is written in that frame (core/BasketballCore RIM, clampToHalfCourt; hoops/offballTeamwork spotAt). A full court
// has two rims, so this file gives:
//
//   1. the WORLD frame: the centre of the floor at (0, 0), the length along z, the two rims at z = ±RIM_FROM_CENTRE_M;
//   2. each END's HALF-COURT frame, which is the existing one: that end's rim at (0, RIM_LOCAL_Z) and the floor toward +z. `toHalf` /
//      `toWorld` turn a point between the two (the far end is the near end turned half a turn about the centre, so left stays left for
//      a player facing the rim). Every existing module is then usable at either end without being edited: hand it half-court points.
//
// Reference: the public rules of basketball (FIBA Official Basketball Rules, art. 2: a 28 m × 15 m court, the ring's centre 1.575 m
// inside the end line). EVERY NUMBER HERE IS NEW (the game had none of them); they are listed in docs/FIVE-ON-FIVE-PLAN.md.

export interface XZ { x: number; z: number }

/** A team: 0 or 1. An end: 0 = the rim at −z, 1 = the rim at +z. */
export type Team = 0 | 1;
export type End = 0 | 1;

export const FULL_COURT = Object.freeze({
  /** End line to end line (m). FIBA art. 2.1. */
  LENGTH_M: 28,
  /** Sideline to sideline (m). FIBA art. 2.1. */
  WIDTH_M: 15,
  /** The ring's centre inside its end line (m). FIBA art. 2 (the backboard's face 1.2 m in, the ring's centre 0.375 m from it). */
  RIM_FROM_BASELINE_M: 1.575,
  /** The rim's z in an end's half-court frame: the existing game's (core/courtDims VENUE_HOOP.RIM_Z; every brain's RIM). Not new. */
  RIM_LOCAL_Z: -0.6,
  /** The centre circle's radius (m), for the opening tip. FIBA art. 2.4.3. */
  CENTRE_CIRCLE_R_M: 1.8,
  /** The lane (the paint): half its width and its depth from the end line (m). FIBA art. 2.4.5 (4.9 m wide, 5.8 m deep). */
  LANE_HALF_W_M: 2.45,
  LANE_DEPTH_M: 5.8,
});

export const HALF_LENGTH_M = FULL_COURT.LENGTH_M / 2;
export const HALF_WIDTH_M = FULL_COURT.WIDTH_M / 2;
/** A rim's distance from the centre line (m): 14 − 1.575 = 12.425. */
export const RIM_FROM_CENTRE_M = HALF_LENGTH_M - FULL_COURT.RIM_FROM_BASELINE_M;
/** The centre line's z in an end's half-court frame (11.825), and that end's end line (−2.175). */
export const MID_LOCAL_Z = RIM_FROM_CENTRE_M + FULL_COURT.RIM_LOCAL_Z;
export const BASELINE_LOCAL_Z = FULL_COURT.RIM_LOCAL_Z - FULL_COURT.RIM_FROM_BASELINE_M;

/** The rim's floor point in the world frame. */
export function rimWorld(end: End): XZ { return { x: 0, z: end === 0 ? -RIM_FROM_CENTRE_M : RIM_FROM_CENTRE_M }; }
/** The rim's floor point in its own half-court frame (the existing game's RIM, on the floor). */
export const RIM_LOCAL: Readonly<XZ> = Object.freeze({ x: 0, z: FULL_COURT.RIM_LOCAL_Z });

/** World → the half-court frame of `end` (its rim at (0, RIM_LOCAL_Z), the floor toward +z). */
export function toHalf(end: End, p: XZ): XZ {
  return end === 0 ? { x: p.x, z: p.z + MID_LOCAL_Z } : { x: -p.x, z: -p.z + MID_LOCAL_Z };
}
/** The half-court frame of `end` → world. The inverse of toHalf. */
export function toWorld(end: End, p: XZ): XZ {
  return end === 0 ? { x: p.x, z: p.z - MID_LOCAL_Z } : { x: -p.x, z: -(p.z - MID_LOCAL_Z) };
}
/** A direction (a velocity, a wish) between the frames: the same turn without the shift. Its own inverse. */
export function turnDir(end: End, v: XZ): XZ { return end === 0 ? { x: v.x, z: v.z } : { x: -v.x, z: -v.z }; }

/**
 * Which end a team ATTACKS in a period (1-based). Team 0 attacks the +z rim first; the teams change ends at half time (FIBA art. 9.4:
 * the second half is played toward the other basket). `periods` is the game's count (2 halves or 4 quarters): the change is after
 * half of them. A target-score game (one period) never changes ends.
 */
export function attackEnd(team: Team, period: number, periods: number): End {
  const secondHalf = periods >= 2 && period > periods / 2;
  const first: End = team === 0 ? 1 : 0;
  return secondHalf ? ((1 - first) as End) : first;
}
/** The end a team defends. */
export function defendEnd(team: Team, period: number, periods: number): End { return (1 - attackEnd(team, period, periods)) as End; }

/** Is a world point in the FRONTCOURT of a team attacking `end`? The centre line is BACKCOURT (FIBA art. 28.1.1). */
export function inFrontcourt(end: End, p: XZ): boolean { return end === 1 ? p.z > 0 : p.z < 0; }

/** Keep a world point on the floor (`margin` inside the lines; negative lets a body stand past them, e.g. the inbounder). */
export function clampToFullCourt<T extends XZ>(p: T, margin = 0): T {
  const hw = HALF_WIDTH_M - margin, hl = HALF_LENGTH_M - margin;
  p.x = Math.max(-hw, Math.min(hw, p.x));
  p.z = Math.max(-hl, Math.min(hl, p.z));
  return p;
}

/** Is a world point out of bounds? The lines are OUT (FIBA art. 23.1: on or over a boundary line is out). */
export function isOutOfBounds(p: XZ): boolean {
  return Math.abs(p.x) >= HALF_WIDTH_M || Math.abs(p.z) >= HALF_LENGTH_M;
}

/** Is a half-court-frame point in that end's lane (the paint)? */
export function inLane(local: XZ): boolean {
  return Math.abs(local.x) <= FULL_COURT.LANE_HALF_W_M && local.z >= BASELINE_LOCAL_Z && local.z <= BASELINE_LOCAL_Z + FULL_COURT.LANE_DEPTH_M;
}
