/**
 * THE ALIGNMENT AXIS, REBIRTH AND THE APEX FORM — the model behind slices 8–10 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.8–3.10;
 * owner 2026-11-25: "Look at Sonic Adventure battle 2- how they had the heaven and hell and chaos chaos. We could plan something
 * similar." — taken as an idea and a feel only: no names, designs, UI or exact mechanics are copied).
 *
 * PLANNED, NOT WIRED: nothing in the garden reads this file yet. It exists so the plan's numbers (how long each form takes a dedicated
 * and a casual player) are measured by a headless sim (alignment.test.ts) rather than guessed. Every name is a neutral placeholder the
 * owner replaces ("Pole A", "Pole B", "Neutral", "Apex form"); every number is [TUNE].
 *
 *   THE AXIS     -100 (Pole B) … 0 (Neutral) … +100 (Pole A), separate from the training line (War / Swift / Sage, growth.ts).
 *                Moved by how you treat the partner (a pet toward A, sparring toward B), what you feed it (gold toward A, red toward
 *                B, blue toward the middle), how you play in the Adventure (calm precision and rhythm toward A, combat toward B),
 *                and which partner you raised (each species and element starts with a lean). At most AXIS_DAY_MAX a day either way.
 *                No drift from neglect (cozy): a partner left alone stays where it was.
 *   ITS LOOK     past ±POLE_AT: Pole A a halo, a lighter tint, soft rising motes, a calm idle; Pole B a spiked crest, a deeper tint,
 *                ember motes, a restless idle. Between: plain.
 *   THE GARDENS  a partner that reaches ±GARDEN_AT unlocks that pole's themed garden (the same garden layout, its own light and
 *                palette, from the shipped kits). Once unlocked, always unlocked.
 *   REBIRTH      a deliberate choice for a partner at its last stage that is well cared for (REBIRTH_HEARTS hearts, a full belly is not
 *                needed, a happy mood is): it starts again as a hatchling and keeps REBIRTH_KEEP of what it had gained over its
 *                species' start, its bond, its hearts and half its alignment, after REBIRTH_AFTER_DAYS at its last stage. A neglected
 *                partner (cared for on fewer than REBIRTH_CARE_DAYS of the last 14 days) cannot. Never random, never paid.
 *   APEX FORM    the rare top form: a partner in its APEX_LIVES-th life or later, at its last stage, with a bond of APEX_BOND, five
 *                hearts, and whose alignment has stayed past ±APEX_AXIS for APEX_HOLD_DAYS days in this life. Earned only
 *                through long-term care. Its pace is THE TOP-FORM PACE block below (owner 2026-12-01: "Make it faster").
 *
 * Pure: no Babylon, no clock.
 */

import type { CareAction } from './care';
import type { FruitKind } from './layout';
import type { Element } from '@/lib/babylon/adventure/contracts';

export const AXIS_MAX = 100;
/** Past this, the partner wears its pole's look. */
export const POLE_AT = 60;
/** Reaching this unlocks that pole's garden. */
export const GARDEN_AT = 80;
/** The most the axis moves in a day, either way (care and Adventure play together). */
export const AXIS_DAY_MAX = 6;
export const REBIRTH_HEARTS = 4;
export const REBIRTH_MOOD = 70;
/** The share of its gained stats a reborn partner keeps. */
export const REBIRTH_KEEP = 0.35;
/** A partner lives this many days at its last stage before it can be reborn (a full life, not a race). */
export const REBIRTH_AFTER_DAYS = 14;
/** Well cared for means cared for on at least this many of the last 14 days (two visits a week is enough; a visit a month is not). */
export const REBIRTH_CARE_DAYS = 4;
export const APEX_AXIS = 80;

// ── THE TOP-FORM PACE (owner 2026-12-01, "Top-form pace (~9 wk daily)": "Make it faster"). The one place the top form's pace is set.
// assumption: the owner picked a direction, not a number; the target is about 5 weeks for a daily player and about 10 for a
// twice-a-week one (the coordinator's reading). Measured by the sim in alignment.test.ts (SANCTUARY_SIM_PRINT=1 prints it):
//   before (3 lives, bond 100, held 14 days): daily 63 days (9.0 wk), twice a week 139 days (19.9 wk)
//   after  (2 lives, bond 50,  held 7 days):  daily 34 days (4.9 wk), twice a week 79 days (11.3 wk)
// Only the top form's own gates moved. The care rates the owner turned on the same day (7 training XP and 2 bond a day), the stage
// thresholds and the rebirth rules are unchanged; a twice-a-week player is held by those (each life regrows to its last stage in
// about four weeks of two visits), so going under about 11 weeks would mean faster care growth: the owner's call. ──
/** The life the top form can come in: 2 = after one rebirth (was 3: after two). */
export const APEX_LIVES = 2;
/** The bond it needs (was 100, a maxed bond). */
export const APEX_BOND = 50;
/** Days its alignment must stay past ±APEX_AXIS in this life (was 14). */
export const APEX_HOLD_DAYS = 7;

/** [PLACEHOLDER] names: the owner's call. */
export const POLE_LABEL = { a: '[PLACEHOLDER] Pole A', b: '[PLACEHOLDER] Pole B', neutral: '[PLACEHOLDER] Neutral', apex: '[PLACEHOLDER] Apex form' } as const;
export type Pole = 'a' | 'b' | 'neutral';

/** What one care action that worked moves the axis by (+ toward A). 'spar' is a planned care action (rough play on the sand pit). */
export const CARE_AXIS: Readonly<Record<string, number>> = {
  pet: 1.2, spar: -1.2, play: 0, red: -1.5, gold: 1.5, blue: 0,
};
/** One Adventure event (its Garden family, partner/evolution.ts trainingEventsFor) — scaled per event, the day's cap applies. */
export const PLAY_AXIS: Readonly<Record<string, number>> = { combat: -0.05, precision: 0.08, rhythm: 0.08, court: 0, board: 0 };
/** Where a new partner starts: its species and element lean. */
export const SPECIES_LEAN: Readonly<Record<string, number>> = { cinderpup: -10, strideraptor: 0, gardenite: 10 };
export const ELEMENT_LEAN: Partial<Record<Element, number>> = { light: 10, shadow: -10, fire: -5, water: 5 };

export function startAxis(speciesId: string | null, element: Element): number {
  return clampAxis((speciesId ? SPECIES_LEAN[speciesId] ?? 0 : 0) + (ELEMENT_LEAN[element] ?? 0));
}
export const clampAxis = (v: number): number => Math.max(-AXIS_MAX, Math.min(AXIS_MAX, v));

export function careAxis(action: CareAction | 'spar', fruit?: FruitKind): number {
  return CARE_AXIS[action === 'feed' ? fruit ?? 'blue' : action] ?? 0;
}

export interface AxisState { axis: number; day: number; moved: number; reachedA: boolean; reachedB: boolean; /** The day it last crossed ±APEX_AXIS and has stayed past it since (no drift: staying away keeps it). */ heldSince: number | null }
export const freshAxis = (axis: number): AxisState => ({ axis, day: 0, moved: 0, reachedA: false, reachedB: false, heldSince: null });

/** Move the axis by `d` on `day`, within the day's cap (counted both ways). */
export function moveAxis(s: AxisState, d: number, day: number): AxisState {
  const t = s.day === day ? { ...s } : { ...s, day, moved: 0 };
  const room = AXIS_DAY_MAX - t.moved;
  const step = Math.sign(d) * Math.min(Math.abs(d), Math.max(0, room));
  t.axis = clampAxis(t.axis + step);
  t.moved += Math.abs(step);
  if (t.axis >= GARDEN_AT) t.reachedA = true;
  if (t.axis <= -GARDEN_AT) t.reachedB = true;
  if (Math.abs(t.axis) >= APEX_AXIS) { if (t.heldSince === null) t.heldSince = day; } else t.heldSince = null;
  return t;
}

export function poleOf(axis: number): Pole { return axis >= POLE_AT ? 'a' : axis <= -POLE_AT ? 'b' : 'neutral'; }

export interface Life { lives: number; stage: number; lastStage: number; bond: number; hearts: number; mood: number; /** The day it reached its last stage in this life, or null. */ lastSince: number | null; /** Days of the last 14 with care that worked. */ careDays14: number }

export function canRebirth(l: Life, today: number): boolean {
  return l.stage >= l.lastStage && l.lastSince !== null && today - l.lastSince >= REBIRTH_AFTER_DAYS && l.hearts >= REBIRTH_HEARTS && l.mood >= REBIRTH_MOOD && l.careDays14 >= REBIRTH_CARE_DAYS;
}

/** A gained stat after a rebirth: a share kept. */
export function rebirthKeep(gain: number): number { return Math.round(gain * REBIRTH_KEEP * 100) / 100; }

export function apexReady(l: Life, s: AxisState, today: number): boolean {
  return l.lives >= APEX_LIVES && l.stage >= l.lastStage && l.bond >= APEX_BOND && l.hearts >= 5 && s.heldSince !== null && today - s.heldSince >= APEX_HOLD_DAYS;
}
