/**
 * THE NEW STRIKES AND DODGES IN THE OTHER FIGHT MODES (lane/fight-moves, 2026-12-28): the horde, versus, mixed, Showdown and Duel. Pure.
 * The Adventure's are adventure/combat/{strikeForms,dash}.ts. These modes have three strike buttons, so all 21 strikes of the book were always in reach
 * and the stick strikes are not needed; what they lacked is below. Both knobs are on since the owner said so on 2026-12-29; 0 = as before.
 * NOT IN THE HORDE: Karate Endless was locked by the owner after that yes, so both answer no while it runs (runningMode.ts), whatever the knobs say.
 *
 * `combat.modeDodgesV1`: PICTURES ONLY. Every roll and dash played one clip whichever way it went (a duck in place, a run toward the foe; Duel showed
 *   nothing). Now the body goes the way it travels: a shoulder roll or a lunge ahead, a sidestep, a step back with the eyes on the foe. Distance, time
 *   and protection stay each mode's own.
 * `combat.modeStrikesV1`:
 *   REACH    a strike in range is drawn in to where the fist or foot touches, with its wind-up, and comes out again after the blow; both fighters. It
 *            landed from up to a metre away. A PICTURE: the fighters stand, hit and miss where they did. Really moving the player in was tried: the pad
 *            bot then won 95 % of versus matches instead of 65 % (every link of a string stayed in range).
 *   ROLL     a press during a roll waits for its end and is a move of its own: A the rising punch, heavy the rush. In versus and mixed it used to land
 *            unseen, inside the roll and its protection; the horde refused it.
 */

import { feel } from '@/lib/feel-panel/feel';
import { MOVES, type MoveId, type StrikeBtn } from '../core/HordeDynamics';
import { inLockedHorde } from '../core/runningMode';

export const MODE_STRIKES_V1 = 1;   // on: owner 2026-12-29 (docs/handoff/fight-moves.md)
export const MODE_DODGES_V1 = 1;
export const modeStrikesOn = (): boolean => !inLockedHorde() && feel('combat.modeStrikesV1', MODE_STRIKES_V1) >= 0.5;
export const modeDodgesOn = (): boolean => !inLockedHorde() && feel('combat.modeDodgesV1', MODE_DODGES_V1) >= 0.5;

// ── the dodges ──
const wrap = (x: number): number => Math.atan2(Math.sin(x), Math.cos(x));
/** Which way a body travels against the way it faces (rad, + = its right), for the tree; undefined = knob off or not moving: the old clip. */
export function evadeWay(dx: number, dz: number, yaw: number): number | undefined {
  return modeDodgesOn() && Math.hypot(dx, dz) > 1e-3 ? wrap(Math.atan2(dx, dz) - yaw) : undefined;
}
export interface EvadePicture { clip: string; clipSec: number; /** How far the body turns into it, rad. */ turn: number }
/** [TUNE] Sideways = within this of 90 degrees (the Adventure's own number); past BACK_RAD a roll is the step back. */
export const SIDE_HALF_RAD = 0.56, BACK_RAD = 2.36;
/** The clip for a dodge. `mirrored`: the body is drawn as a mirror image, so its step to the right is the clip named for the left. */
export function evadePicture(kind: 'roll' | 'dash', way: number, mirrored: boolean): EvadePicture {
  const off = Math.abs(way), side = Math.abs(off - Math.PI / 2) <= SIDE_HALF_RAD;
  if (side) return { clip: (way > 0) !== mirrored ? 'karate_side_step_right' : 'karate_side_step_left', clipSec: 0.36, turn: 0 };
  if (off > (kind === 'dash' ? Math.PI / 2 : BACK_RAD)) return { clip: 'karate_back_step', clipSec: 0.42, turn: 0 };
  return kind === 'dash' ? { clip: 'karate_dash', clipSec: 0.36, turn: way } : { clip: 'karate_shoulder_roll', clipSec: 0.6, turn: way };
}

// ── the strikes ──
/** How long after a roll a press is still thrown out of it (s). [TUNE] */
export const OUT_OF_ROLL_SEC = 0.25;
/** The move a string's opener becomes out of a roll, or null: the book answers (B stays the kick). */
export const outOfRoll = (btn: StrikeBtn): MoveId | null => (btn === 'A' ? 'uppercutLink' : btn === 'Y' ? 'rush' : null);
/** The horde's: a dodge ends 3 m from the crowd, where the rising punch (1.2 m of step) hits nobody and a miss ends the hit streak. With nobody in its
 *  reach light is the rush too, as any press just out of a dash already is there. `distM`: to who the press is aimed at. */
export const outOfDodge = (btn: StrikeBtn, distM: number, reachMult = 1): MoveId | null => {
  const id = outOfRoll(btn), m = id && MOVES[id];
  return m && distM > m.range * reachMult + m.lunge ? 'rush' : id;
};

/** [TUNE] The step's top speed (the Adventure's), its longest, how near two middles come, and the foe's own half-width. */
export const REACH_MPS = 10, REACH_MAX_M = 1.1, REACH_NEAR_M = 0.95, FOE_HALF_M = 0.3;
/** How far a body is DRAWN in for a strike: `dist` between the middles, a fist or foot that comes out `reachM`, the hit after `hitSec`. */
export const reachStep = (dist: number, reachM: number, hitSec: number): number =>
  Math.max(0, Math.min(dist - Math.max(REACH_NEAR_M, reachM + FOE_HALF_M), hitSec * REACH_MPS, REACH_MAX_M));
/** What a swing tells the tree: the distance to the foe if it is in range, else nothing (a miss stays a miss, and looks like one).
 *  `otherInM`: how far in the other fighter already is (two that strike at once meet, they do not pass through each other). */
export function reachDist(me: { x: number; z: number }, foe: { x: number; z: number }, range: number, otherInM = 0): number | undefined {
  const d = Math.hypot(foe.x - me.x, foe.z - me.z);
  return modeStrikesOn() && d <= range ? d - otherInM : undefined;
}
