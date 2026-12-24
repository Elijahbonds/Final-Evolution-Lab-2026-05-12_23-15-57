// footFlat — A SHOE STOPS AT THE FLOOR (lane/motion-bar, 2026-12-24).
//
// WHAT WAS WRONG. The hoops captures key eleven bones; the feet are not among them. A foot therefore keeps the angle it has to the shin at
// rest, and as soon as a knee bends the shin leans and the toes point into the floor. Read on the clips that play (clip-sheet.mts): the
// toe joint is 4 to 11 cm under the floor in all 37 captured hoops clips, the standing dribble and the defensive stance included. At rest
// it is 2 cm above it. No layer after the clips turned a foot: the planter, the glide and the lock move the ankle and keep the foot's turn.
//
// THE RULE. The floor pushes back and nothing else changes: a toe that would go under the floor turns the foot up at the ankle until it
// rests on it; a foot that rolled onto its edge lies flat as it lands; and with the heel up the toes bend so the tip rests too. The ankle,
// the knee and the hips stay where they are, a foot off the floor keeps the clip's own turn, and it eases in by itself because the toe
// comes down to the floor. Drawn after the game's own layers and put back after the draw (animPolish.ts), so play reads the same body.
import { Quaternion, Vector3 } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';

/** Shoes through the floor: as before (0) / stopped at it (1). Knob `anim.shoesOnFloorOn`. */
export const SHOES_ON_FLOOR_ON = 0;
export const shoesOnFloorOn = (): boolean => feel('anim.shoesOnFloorOn', SHOES_ON_FLOOR_ON) >= 0.5;
/** Both bodies at rest: the toe joint over the floor, how much lower it is than the ankle, and the shoe past it (m; measured on both files). */
export const TOE_REST_M = 0.022, TOE_DROP_M = 0.046, SHOE_TIP_M = 0.055;
/** The foot lies flat within this of the floor, and has its own roll again this far over it (m). */
export const FLAT_FROM_M = 0.01, FLAT_FREE_M = 0.08;
/** The toes bend this far at most (rad). */
export const TOE_BEND_MAX = 1.0;

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
/** How far (rad, >= 0) a part `len` long, its near end `nearY` over the floor and its far end pointing `pitch` up, has to turn up for the
 *  far end to be no lower than `restY`; never past `flat`, the pitch it has at rest. */
export function turnUp(nearY: number, pitch: number, len: number, restY: number, flat: number): number {
  const need = Math.min(flat, Math.asin(clamp((restY - nearY) / Math.max(1e-4, len), -1, 1)));
  return Math.max(0, need - pitch);
}
/** How flat (0..1) a foot lies with its toe joint this far over its rest height. */
export function flatWeight(overRest: number): number { const u = clamp((FLAT_FREE_M - overRest) / (FLAT_FREE_M - FLAT_FROM_M), 0, 1); return u * u * (3 - 2 * u); }

const UP: Readonly<Vector3> = new Vector3(0, 1, 0);
const _ax = new Vector3(), _d = new Vector3(), _u = new Vector3(), _v = new Vector3(), _q = new Quaternion();
/**
 * The turns for one foot, in the body's own upright frame. `ankleY`: over the floor. `foot`: ankle to toe joint. `up`: the sole's up.
 * `toeFwd`: where the toes point. Writes the foot's turn into `outFoot` and the toes' turn (on top of the foot's) into `outToe`;
 * false when there is nothing to do.
 */
export function footFlatTurns(ankleY: number, foot: Vector3, up: Vector3, toeFwd: Vector3, outFoot: Quaternion, outToe: Quaternion): boolean {
  outFoot.copyFromFloats(0, 0, 0, 1); outToe.copyFromFloats(0, 0, 0, 1);
  const len = foot.length(); if (len < 1e-4) return false;
  const over = ankleY + foot.y - TOE_REST_M, w = flatWeight(over); if (w <= 0) return false;
  // its heading: where it points on the floor; a foot straight down has none, so the steeper it is the more the body's front counts (+z here)
  const steep = 1 - Math.min(1, Math.hypot(foot.x, foot.z) / len), hx = foot.x, hz = foot.z + 0.5 * steep * steep * len, hl = Math.hypot(hx, hz); if (hl < 1e-4) return false;
  _ax.set(-hz / hl, 0, hx / hl);   // heading x up: a positive turn lifts the toes
  const lift = turnUp(ankleY, Math.atan2(foot.y, (foot.x * hx + foot.z * hz) / hl), len, TOE_REST_M, -Math.asin(clamp(TOE_DROP_M / len, 0, 1)));
  if (lift > 0) Quaternion.RotationAxisToRef(_ax, lift, outFoot);
  // the sole level across: the roll about the foot's own line
  foot.rotateByQuaternionToRef(outFoot, _d).scaleInPlace(1 / len); up.rotateByQuaternionToRef(outFoot, _u);
  _u.subtractInPlace(_v.copyFrom(_d).scaleInPlace(Vector3.Dot(_u, _d))); _v.copyFrom(UP as Vector3).subtractInPlace(_d.scale(_d.y));
  if (_u.lengthSquared() > 1e-4 && _v.lengthSquared() > 1e-4) {
    const roll = Math.atan2(Vector3.Dot(Vector3.Cross(_u, _v), _d), Vector3.Dot(_u, _v));
    if (Math.abs(roll) < 1.2) { Quaternion.RotationAxisToRef(_d, roll * w, _q); outFoot.copyFrom(_q.multiply(outFoot)); }
  }
  toeFwd.rotateByQuaternionToRef(outFoot, _u);
  const bend = Math.min(TOE_BEND_MAX, turnUp(ankleY + _d.y * len, Math.atan2(_u.y, Math.hypot(_u.x, _u.z)), SHOE_TIP_M, TOE_REST_M, 0));
  if (bend > 0) Quaternion.RotationAxisToRef(_ax, bend, outToe);
  return true;
}
