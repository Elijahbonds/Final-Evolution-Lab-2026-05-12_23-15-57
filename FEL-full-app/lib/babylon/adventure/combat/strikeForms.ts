/**
 * STRIKE FORMS (lane/fight-moves, 2026-12-28): what a press becomes from what the body is doing, and how a strike gets to its target. Pure.
 *
 * Knob `combat.strikeFormsV1` (1, on: owner 2026-12-28, "I approve all 3", docs/OWNER-DECISIONS.md; 0 = as before). On:
 *   RUN    a press at a full run is thrown off the run: light = the front kick, heavy = the rush.
 *   DODGE  a press during a roll or a step is thrown out of it as its own move: light = the rising punch (13), heavy = the rush (29, today's strongest).
 *   CHARGE the heavy held at the top of its wind-up: up to 0.55 s, for up to half as much damage again. Let go and it is thrown.
 *   REACH  the step in ends where the fist or foot really touches (fightLook.ts STRIKE_READS), not at 70 % of the hit area, which left
 *          0.5 to 1.2 m of air. A far target takes a slightly longer step, never a faster one than STEP_MPS, and the feet plant on the
 *          hit: at 0 the step's speed is kept, and a string begun 2.4 m or more away goes up to 2.6 m through its foe (glide.ts).
 * The hit area, the damage and the string table are the book's: only which move, when it lands (by up to STEP_EXTRA_SEC) and where the body stands.
 *
 * ── THE WINDOWS, WRITTEN DOWN (both knob values; seconds of the fighter's own clock) ─────────────────────────────────────────────────────
 *   strike -> strike   a press is kept from the first frame of a swing and thrown at the move's cancel point (0.12 to 0.32 s: strings.ts cancelAtSec)
 *   strike -> dodge    any moment: a dodge cancels a swing
 *   strike -> guard    the guard counts once the swing is over (damage.ts guardUp)
 *   dodge  -> strike   knob 1: kept during the dodge, thrown DODGE_CANCEL_SEC before its push ends; knob 0: kept, thrown as the roll ends (dropped before 2026-12-28)
 *   dodge  -> dodge    after the cooldown (dash.ts)
 *   string             0.75 s between presses keeps the string (HordeDynamics)
 */

import { MOVES, type MoveId } from '@/lib/babylon/core/HordeDynamics';
import { feel } from '@/lib/feel-panel/feel';
import type { AdventureActor } from '../contracts';
import { STRIKE_READS } from './fightLook';
import type { AdventureMove, StickWay, StrikeInput } from './strings';

/** Knob `combat.strikeFormsV1`. */
export const STRIKE_FORMS_V1 = 1;
export const strikeFormsOn = (): boolean => feel('combat.strikeFormsV1', STRIKE_FORMS_V1) >= 0.5;

// ── [TUNE] ──
/** From this ground speed (m/s) a press is thrown off the run (the jog is 6 to 7, the sprint 10). */
export const RUN_STRIKE_MPS = 7.5;
/** How long after a dodge's push a press still counts as thrown out of it; and how early in its end it may start. */
export const AFTER_DODGE_SEC = 0.25, DODGE_CANCEL_SEC = 0.08;
export const CHARGE_MAX_SEC = 0.55, CHARGE_MULT = 1.5;
/** How much of the step's speed is left once the feet plant on the hit. */
export const PLANT_KEEP = 0.15;
/** Where in the wind-up a held heavy waits (share of the start-up). */
export const CHARGE_AT = 0.7;
/** The step in: its top speed (TUNED 8 -> 10 m/s, today's own step glides at 10 to 12) and the most it may add to a start-up (0.08 -> 0.03 s): with the first
 *  numbers the player won a third fewer fights against six foes, 480 bot fights a side. And how near a body's middle comes to the other's skin. */
export const STEP_MPS = 10, STEP_EXTRA_SEC = 0.03, STEP_NEAR_M = 0.42;

/** The move a press becomes off a run or out of a dodge, or null: the string book's own answer stands. Only a string's opener changes. */
export function formMove(kind: StrikeInput, o: { opener: boolean; air: boolean; airborne: boolean; speedMps: number; afterDodge: boolean }): MoveId | null {
  if (!o.opener || o.air || o.airborne) return null;
  if (o.afterDodge) return kind === 'heavy' ? 'rush' : 'uppercutLink';
  if (o.speedMps >= RUN_STRIKE_MPS) return kind === 'heavy' ? 'rush' : 'kick';
  return null;
}

/** The step in for a move at a target whose skin is `gapM` from the body's middle: how far, and the start-up it needs. */
export function stepIn(gapM: number, move: AdventureMove): { m: number; startupSec: number } {
  const stop = Math.max(STEP_NEAR_M, STRIKE_READS[MOVES[move.id].clip]?.reachM ?? move.range * 0.7);
  const want = Math.max(0, Math.min(move.lunge, gapM - stop));
  const startupSec = Math.min(move.startupSec + STEP_EXTRA_SEC, Math.max(move.startupSec, want / STEP_MPS));
  return { m: Math.min(want, startupSec * STEP_MPS), startupSec };
}
/** The same move with a longer wind-up (everything after it moves back by as much). */
export const withStartup = (m: AdventureMove, startupSec: number): AdventureMove =>
  (startupSec <= m.startupSec + 1e-4 ? m : { ...m, startupSec, cancelAtSec: m.cancelAtSec + startupSec - m.startupSec });

interface StrikeNote { heldHeavy: boolean; charge: number; canCharge: boolean; charging: boolean; stepped: boolean; stickX: number; stickZ: number; pending: StrikeInput | null; afterDodge: number; /** Which way the stick asked, for a press kept inside a string (strings.ts StickWay). */ keptWay: StickWay }
const notes = new WeakMap<AdventureActor, StrikeNote>();
/** One body's own record for this file (the fight record is fightState.ts). */
export function strikeNoteOf(a: AdventureActor): StrikeNote {
  let n = notes.get(a);
  if (!n) { n = { heldHeavy: false, charge: 0, canCharge: false, charging: false, stepped: false, stickX: 0, stickZ: 0, pending: null, afterDodge: 0, keptWay: 'n' }; notes.set(a, n); }
  return n;
}
/** Is a held heavy waiting at the top of its wind-up now (the picture holds the clip there)? */
export const chargingOf = (a: AdventureActor): boolean => notes.get(a)?.charging ?? false;
/** A swing's clock for this step: held at the top of the wind-up while a chargeable heavy is held, else run on. */
export function chargeStep(n: StrikeNote, moveT: number, startupSec: number, adt: number): number {
  const top = startupSec * CHARGE_AT;
  n.charging = n.canCharge && n.heldHeavy && n.charge < CHARGE_MAX_SEC && moveT + adt >= top;
  if (!n.charging) { if (moveT + adt >= top) n.canCharge = false; return moveT + adt; }
  n.charge = Math.min(CHARGE_MAX_SEC, n.charge + adt);
  return Math.max(moveT, top);
}
export const chargeMult = (chargeSec: number): number => 1 + (CHARGE_MULT - 1) * Math.min(1, chargeSec / CHARGE_MAX_SEC);
