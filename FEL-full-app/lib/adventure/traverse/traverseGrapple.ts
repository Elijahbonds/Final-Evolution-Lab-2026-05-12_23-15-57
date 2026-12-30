/**
 * THE GRAPPLE, AS A PURE MODEL (quality wave 14; audit Phase 11's traversal kit: "climbing, parkour, super-jumps, GRAPPLE, hover
 * and energy boards"). Pass 12 built the climb, the vault, the super-jump and the hover board; wave 10 the wall-run. This is the
 * grapple, in the kit's own terms: no Babylon, no clock, no Math.random; the same inputs give the same run. The adapter is
 * traverseHook.ts.
 *
 *   grapple     a press (the LOCK button: the open world has nothing to lock on to) aims along the stick, or the way the body
 *               flies or faces. The first face ahead within range, whose top is far enough above the feet to be worth a line and no
 *               further than the line reaches, with room to stand on it: the body is pulled in a straight line to the lip, then
 *               steps over the edge and stands. From the ground or from the air.
 *
 * WHAT CANNOT HAPPEN (traverseGrapple.test.ts):
 *   · a grapple only ever ends STANDING on a top with room to stand (the kit's own `standOn`), exactly on the ground there: there
 *     is no swing, no release in mid-air and no height that is not a surface;
 *   · the anchor is the FIRST face ahead (the kit's own `findLedge`): the line never passes through a solid, and the world's edge
 *     (the no-go blocks, the rim), a void and the world's sides are never anchors;
 *   · the rise is capped (`maxRiseM`) and so is the reach (`rangeM`); a ledge low enough to climb or vault is left to those moves;
 *   · a wait after each grapple (`cooldownSec`).
 *
 * `traverse.grapple` ships 0: nothing here is mounted and the open world's player moves exactly as before. Every number is an
 * `assumption:`; nobody has played it. NO LINE IS DRAWN (the mount has no Babylon): with the switch on the body is pulled by
 * nothing the eye can see. That is the first thing a screen will say.
 */

import { feel } from '@/lib/feel-panel/feel';
import { findLedge, ledge, standOn, type TVec3, type TraverseWorld } from './traverseModel';

/** traverse.grapple: 1 = the grapple line to a ledge ahead (new, unplayed); 0 = none, as before. */
export const TRAVERSE_GRAPPLE = 0;

// ── the numbers (assumption: every one) ─────────────────────────────────────────────────────────────────────────────────────
/** How far ahead an anchor is looked for (m, over the ground). */
export const GRAPPLE_RANGE_M = 14;
/** The top has to be at least this far above the feet (m): under it, it is a climb's or a vault's ledge. And at most this far. */
export const GRAPPLE_MIN_RISE_M = 2.4;
export const GRAPPLE_MAX_RISE_M = 9;
/** How fast the line pulls the body (m/s), and the least the pull lasts (s). */
export const GRAPPLE_SPEED = 18;
export const GRAPPLE_MIN_SEC = 0.18;
/** The step over the edge at the top (s), where the body stands in from it (m), and the room it needs round that spot (m). */
export const GRAPPLE_TOP_OUT_SEC = 0.22;
export const GRAPPLE_STAND_INSET_M = 0.5;
export const GRAPPLE_STAND_ROOM_M = 0.45;
/** The wait after a grapple before the next (s). */
export const GRAPPLE_COOLDOWN_SEC = 0.6;

export interface GrappleTune {
  rangeM: number; minRiseM: number; maxRiseM: number; speed: number; minSec: number;
  topOutSec: number; standInsetM: number; standRoomM: number; cooldownSec: number;
  /** A face is anything more than this above the feet (m): the kit's air step in the air, the sim's own step on the ground. */
  stepUp: number;
}

export function defaultGrappleTune(sim: { stepUp: number }): GrappleTune {
  return {
    rangeM: GRAPPLE_RANGE_M, minRiseM: GRAPPLE_MIN_RISE_M, maxRiseM: GRAPPLE_MAX_RISE_M, speed: GRAPPLE_SPEED, minSec: GRAPPLE_MIN_SEC,
    topOutSec: GRAPPLE_TOP_OUT_SEC, standInsetM: GRAPPLE_STAND_INSET_M, standRoomM: GRAPPLE_STAND_ROOM_M, cooldownSec: GRAPPLE_COOLDOWN_SEC,
    stepUp: sim.stepUp,
  };
}

/** The switch as the knob has it (0 for everyone: `feel` returns the shipped constant). */
export const grappleOn = (): boolean => feel('traverse.grapple', TRAVERSE_GRAPPLE) >= 0.5;

/** The numbers as the knobs have them now (read once per game load by traverseMount). */
export function grappleTune(sim: { stepUp: number }): GrappleTune {
  const t = defaultGrappleTune(sim);
  t.rangeM = Math.max(2, feel('traverse.grappleRangeM', GRAPPLE_RANGE_M));
  t.maxRiseM = Math.max(t.minRiseM, feel('traverse.grappleMaxRiseM', GRAPPLE_MAX_RISE_M));
  t.speed = Math.max(4, feel('traverse.grappleSpeed', GRAPPLE_SPEED));
  return t;
}

export interface GrappleState {
  on: boolean;
  /** Seconds into the move, its length, and the length of the pull before the step over the edge. */
  t: number; dur: number; pullSec: number;
  from: TVec3;
  /** The lip: the last free point before the face, at the top's height. */
  lipX: number; lipY: number; lipZ: number;
  /** Where the body stands at the end. */
  to: TVec3;
  yaw: number;
  /** Seconds until the next grapple may start. */
  cd: number;
  /** How many grapples have finished (tests; the view's cue). */
  grapples: number;
}
export const newGrappleState = (): GrappleState => ({
  on: false, t: 0, dur: 0, pullSec: 0, from: { x: 0, y: 0, z: 0 }, lipX: 0, lipY: 0, lipZ: 0, to: { x: 0, y: 0, z: 0 }, yaw: 0, cd: 0, grapples: 0,
});

const L = ledge();

/**
 * Plan a grapple from `pos` along the unit direction (dx, dz). Fills the state and returns true; the state is untouched on false.
 * Refused: on one already, still waiting, no face within range, the first thing ahead is the world's edge or a void, a top too low
 * or too high, or a top with no room to stand.
 */
export function planGrapple(w: TraverseWorld, t: GrappleTune, pos: TVec3, dx: number, dz: number, s: GrappleState): boolean {
  if (s.on || s.cd > 0) return false;
  if (!findLedge(w, t, pos.x, pos.y, pos.z, dx, dz, t.rangeM, L)) return false;
  if (L.rise < t.minRiseM - 1e-9 || L.rise > t.maxRiseM + 1e-9) return false;
  const sx = L.inX + dx * t.standInsetM, sz = L.inZ + dz * t.standInsetM;
  const sy = standOn(w, t, sx, sz, L.topY, dx, dz);
  if (sy === null) return false;
  s.on = true; s.t = 0;
  s.from.x = pos.x; s.from.y = pos.y; s.from.z = pos.z;
  s.lipX = L.faceX; s.lipY = L.topY; s.lipZ = L.faceZ;
  s.to.x = sx; s.to.y = sy; s.to.z = sz;
  const len = Math.hypot(L.faceX - pos.x, L.topY - pos.y, L.faceZ - pos.z);
  s.pullSec = Math.max(t.minSec, len / t.speed);
  s.dur = s.pullSec + t.topOutSec;
  s.yaw = Math.atan2(dx, dz);
  return true;
}

const smooth = (u: number): number => u * u * (3 - 2 * u);

/**
 * One step of a grapple under way: writes the body's place and its velocity (the place's change over the step, for the camera).
 * Returns true on the step it ends; the body is then exactly at `s.to` and the caller puts it on the ground there.
 * The pull is a straight line from where it began to the lip, outside the face all the way; then over the edge at the top's height.
 */
export function stepGrapple(s: GrappleState, t: GrappleTune, pos: TVec3, vel: TVec3, dt: number): boolean {
  if (!s.on) return false;
  const ox = pos.x, oy = pos.y, oz = pos.z;
  s.t += dt;
  const done = s.t >= s.dur - 1e-9;
  if (done) { pos.x = s.to.x; pos.y = s.to.y; pos.z = s.to.z; }
  else if (s.t < s.pullSec) {
    const u = smooth(s.t / s.pullSec);
    pos.x = s.from.x + (s.lipX - s.from.x) * u; pos.y = s.from.y + (s.lipY - s.from.y) * u; pos.z = s.from.z + (s.lipZ - s.from.z) * u;
  } else {
    const v = (s.t - s.pullSec) / Math.max(1e-6, s.dur - s.pullSec);
    pos.x = s.lipX + (s.to.x - s.lipX) * v; pos.y = s.lipY + (s.to.y - s.lipY) * v; pos.z = s.lipZ + (s.to.z - s.lipZ) * v;
  }
  if (dt > 0) { vel.x = (pos.x - ox) / dt; vel.y = (pos.y - oy) / dt; vel.z = (pos.z - oz) / dt; }
  if (done) { s.on = false; s.cd = t.cooldownSec; s.grapples++; }
  return done;
}

/** The wait runs down (called every step, on a grapple or not). */
export function stepGrappleWait(s: GrappleState, dt: number): void { if (!s.on && s.cd > 0) s.cd = Math.max(0, s.cd - dt); }

/** The most a grapple lifts the feet above where it began (m). */
export const grappleGainCap = (t: Pick<GrappleTune, 'maxRiseM'>): number => t.maxRiseM;

// ── what it looks like (traverseLook's way: only clips that exist in the open world's scope) ────────────────────────────────
/** The pull borrows the free-runner's rise (one arm reaching), the step over the edge its soft landing: the climb's own two. */
export const GRAPPLE_CLIPS = { pull: 'freerun_rise', top: 'freerun_land_light' } as const;
export function grappleClipFor(s: Readonly<Pick<GrappleState, 'on' | 't' | 'pullSec'>> | null | undefined, out: { clip: string; loop: boolean; fadeSec: number }): { clip: string; loop: boolean; fadeSec: number } | null {
  if (!s || !s.on) return null;
  if (s.t < s.pullSec) { out.clip = GRAPPLE_CLIPS.pull; out.loop = true; out.fadeSec = 0.08; } else { out.clip = GRAPPLE_CLIPS.top; out.loop = false; out.fadeSec = 0.05; }
  return out;
}
