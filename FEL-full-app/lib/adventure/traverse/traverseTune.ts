/**
 * THE TRAVERSAL KIT'S SWITCHES AND NUMBERS (quality pass 12; docs/PASS-LEDGER.md, audit Phase 11 "climbing, parkour routes,
 * super-jump, hover boards"). Pure: no Babylon.
 *
 * Every switch ships 0: with all four at 0 nothing here is mounted and the open world's player moves exactly as before
 * (traverseHost.test.ts pins the positions tick for tick). Every number below is an `assumption:` — a first-cut size or pace nobody
 * has felt — and each is a knob in the group "Traversal · quality pass 12" (lib/feel-panel/knobs.ts), read once per game load.
 *
 * Two numbers are NOT new: the vault's pace gate and its tallest obstacle are FreeRunCore's (VAULT_GATE 2.6 m/s, "0.6–1.4 m tall"),
 * copied by value because FreeRunCore pulls Babylon in (movement/params.ts copies its other gates the same way);
 * traverseModel.test.ts pins the gate to FreeRunCore's.
 */

import { feel } from '@/lib/feel-panel/feel';

// ── the switches (0 = the open world as before) ─────────────────────────────────────────────────────────────────────────────
export const TRAVERSE_CLIMB = 1;
export const TRAVERSE_VAULT = 1;
export const TRAVERSE_SUPER_JUMP = 1;
export const TRAVERSE_HOVER_BOARD = 1;

// ── climbing (assumption: every number) ─────────────────────────────────────────────────────────────────────────────────────
/** From the ground, a jump press facing a ledge this far above the feet or less is a climb straight up (m): a standing reach. */
export const TRAVERSE_CLIMB_GROUND_M = 2.2;
/** In the air, a ledge this far above the feet or less is caught and climbed (m): the hands' reach above the feet. */
export const TRAVERSE_GRAB_REACH_M = 1.9;
/** How fast the body rises up the face (m/s). */
export const TRAVERSE_CLIMB_SPEED = 4;
/** The top-out over the edge (s). */
export const TRAVERSE_TOP_OUT_SEC = 0.22;
/** How far ahead a ledge is found from the ground, and from the air (m). */
export const TRAVERSE_GROUND_REACH_M = 0.9;
export const TRAVERSE_AIR_REACH_M = 0.6;
/** Where the body stands after a climb, in from the edge (m), and the room it needs round that spot (m, each way). */
/** In the air a face is anything more than this above the feet (m): a body is held out of it, or catches it. Under this the sim's own
 *  landing takes it. (The ground's own step, 0.45 m, would let the plain 2.2 m jump land on a 2.6 m box.) */
export const TRAVERSE_AIR_STEP_M = 0.1;
export const TRAVERSE_STAND_INSET_M = 0.5;
export const TRAVERSE_STAND_ROOM_M = 0.45;

// ── vaulting ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** FreeRunCore.VAULT_GATE (m/s), by value: a vault needs this much run. */
export const TRAVERSE_VAULT_MIN_SPEED = 2.6;
/** The tallest obstacle vaulted (m above the feet): FreeRunCore's "0.6–1.4 m tall" top. */
export const TRAVERSE_VAULT_MAX_H = 1.4;
/** assumption: the deepest obstacle vaulted (m, along the run), the furthest drop on its far side (m), the clearance over it (m). */
export const TRAVERSE_VAULT_MAX_DEPTH = 2;
export const TRAVERSE_VAULT_MAX_DROP = 1.5;
export const TRAVERSE_VAULT_CLEAR_M = 0.25;
/** assumption: the vault's pace is the run's, held between these (m/s), and the body lands this far past the obstacle (m). */
export const TRAVERSE_VAULT_PACE_MIN = 4;
export const TRAVERSE_VAULT_PACE_MAX = 12;
export const TRAVERSE_VAULT_LAND_M = 0.5;

// ── the super-jump (assumption: every number) ───────────────────────────────────────────────────────────────────────────────
/** A full charge jumps this high (m at the apex; the ordinary jump is about 2.2). */
export const TRAVERSE_SUPER_APEX_M = 5;
/** Standing still with dash held, a full charge takes this long (s); below the minimum the jump is the ordinary one. */
export const TRAVERSE_SUPER_CHARGE_SEC = 0.6;
export const TRAVERSE_SUPER_MIN_CHARGE_SEC = 0.15;
/** After dash is let go the charge is kept this long (s), so one thumb can hold DASH, let go and tap JUMP. */
export const TRAVERSE_SUPER_GRACE_SEC = 0.35;
/** Charging needs the body this slow or slower (m/s). */
export const TRAVERSE_SUPER_STILL_MPS = 1;

// ── the hover board (assumption: every number) ──────────────────────────────────────────────────────────────────────────────
/** How high the board and rider float (m; drawing only: the body's own height is still the ground's). */
export const TRAVERSE_HOVER_FLOAT_M = 0.35;
/** How fast the float eases in and out (1/s). */
export const TRAVERSE_HOVER_EASE = 6;
/** A dash press on the board: top speed × this for the boost's length (s), then a wait before the next (s). */
export const TRAVERSE_HOVER_BOOST_MULT = 1.35;
export const TRAVERSE_HOVER_BOOST_SEC = 1.2;
export const TRAVERSE_HOVER_BOOST_COOLDOWN_SEC = 3;
/** Off a ledge the board glides: it never falls faster than this (m/s). */
export const TRAVERSE_HOVER_GLIDE_SINK = 2.5;

export interface TraverseTune {
  climb: boolean; vault: boolean; superJump: boolean; hoverBoard: boolean;
  /** The movement sim's own step, gravity and jump (read from its params, never retuned here). */
  stepUp: number; gravity: number; jumpSpeed: number;
  airStepM: number;
  climbGroundM: number; grabReachM: number; climbSpeed: number; topOutSec: number;
  groundReachM: number; airReachM: number; standInsetM: number; standRoomM: number;
  vaultMinSpeed: number; vaultMaxH: number; vaultMaxDepth: number; vaultMaxDrop: number; vaultClearM: number;
  vaultPaceMin: number; vaultPaceMax: number; vaultLandM: number;
  superApexM: number; superChargeSec: number; superMinChargeSec: number; superGraceSec: number; superStillMps: number;
  hoverFloatM: number; hoverEase: number; hoverBoostMult: number; hoverBoostSec: number; hoverBoostCooldownSec: number; hoverGlideSink: number;
}

/** The shipped numbers with the four switches as given (tests; `traverseTune()` reads the knobs). */
export function defaultTraverseTune(sim: { stepUp: number; gravity: number; jumpSpeed: number }, on: Partial<Pick<TraverseTune, 'climb' | 'vault' | 'superJump' | 'hoverBoard'>> = {}): TraverseTune {
  return {
    climb: !!on.climb, vault: !!on.vault, superJump: !!on.superJump, hoverBoard: !!on.hoverBoard,
    stepUp: sim.stepUp, gravity: sim.gravity, jumpSpeed: sim.jumpSpeed, airStepM: TRAVERSE_AIR_STEP_M,
    climbGroundM: TRAVERSE_CLIMB_GROUND_M, grabReachM: TRAVERSE_GRAB_REACH_M, climbSpeed: TRAVERSE_CLIMB_SPEED, topOutSec: TRAVERSE_TOP_OUT_SEC,
    groundReachM: TRAVERSE_GROUND_REACH_M, airReachM: TRAVERSE_AIR_REACH_M, standInsetM: TRAVERSE_STAND_INSET_M, standRoomM: TRAVERSE_STAND_ROOM_M,
    vaultMinSpeed: TRAVERSE_VAULT_MIN_SPEED, vaultMaxH: TRAVERSE_VAULT_MAX_H, vaultMaxDepth: TRAVERSE_VAULT_MAX_DEPTH, vaultMaxDrop: TRAVERSE_VAULT_MAX_DROP,
    vaultClearM: TRAVERSE_VAULT_CLEAR_M, vaultPaceMin: TRAVERSE_VAULT_PACE_MIN, vaultPaceMax: TRAVERSE_VAULT_PACE_MAX, vaultLandM: TRAVERSE_VAULT_LAND_M,
    superApexM: TRAVERSE_SUPER_APEX_M, superChargeSec: TRAVERSE_SUPER_CHARGE_SEC, superMinChargeSec: TRAVERSE_SUPER_MIN_CHARGE_SEC,
    superGraceSec: TRAVERSE_SUPER_GRACE_SEC, superStillMps: TRAVERSE_SUPER_STILL_MPS,
    hoverFloatM: TRAVERSE_HOVER_FLOAT_M, hoverEase: TRAVERSE_HOVER_EASE, hoverBoostMult: TRAVERSE_HOVER_BOOST_MULT, hoverBoostSec: TRAVERSE_HOVER_BOOST_SEC,
    hoverBoostCooldownSec: TRAVERSE_HOVER_BOOST_COOLDOWN_SEC, hoverGlideSink: TRAVERSE_HOVER_GLIDE_SINK,
  };
}

/** The four switches as the knobs have them (all 0 for everyone: `feel` returns the shipped constant). */
export function traverseSwitches(): { climb: boolean; vault: boolean; superJump: boolean; hoverBoard: boolean } {
  return {
    climb: feel('traverse.climb', TRAVERSE_CLIMB) >= 0.5,
    vault: feel('traverse.vault', TRAVERSE_VAULT) >= 0.5,
    superJump: feel('traverse.superJump', TRAVERSE_SUPER_JUMP) >= 0.5,
    hoverBoard: feel('traverse.hoverBoard', TRAVERSE_HOVER_BOARD) >= 0.5,
  };
}
export const traverseAnyOn = (s: { climb: boolean; vault: boolean; superJump: boolean; hoverBoard: boolean } = traverseSwitches()): boolean =>
  s.climb || s.vault || s.superJump || s.hoverBoard;

/** The kit's numbers as the knobs have them now (read once per game load by traverseMount). */
export function traverseTune(sim: { stepUp: number; gravity: number; jumpSpeed: number }): TraverseTune {
  const t = defaultTraverseTune(sim, traverseSwitches());
  t.climbGroundM = feel('traverse.climbGroundM', TRAVERSE_CLIMB_GROUND_M);
  t.grabReachM = feel('traverse.grabReachM', TRAVERSE_GRAB_REACH_M);
  t.climbSpeed = Math.max(0.5, feel('traverse.climbSpeed', TRAVERSE_CLIMB_SPEED));
  t.vaultMaxDepth = feel('traverse.vaultMaxDepthM', TRAVERSE_VAULT_MAX_DEPTH);
  t.superApexM = feel('traverse.superJumpApexM', TRAVERSE_SUPER_APEX_M);
  t.superChargeSec = Math.max(t.superMinChargeSec, feel('traverse.superJumpChargeSec', TRAVERSE_SUPER_CHARGE_SEC));
  t.hoverFloatM = feel('traverse.hoverFloatM', TRAVERSE_HOVER_FLOAT_M);
  t.hoverBoostMult = feel('traverse.hoverBoostMult', TRAVERSE_HOVER_BOOST_MULT);
  t.hoverGlideSink = feel('traverse.hoverGlideSink', TRAVERSE_HOVER_GLIDE_SINK);
  return t;
}
