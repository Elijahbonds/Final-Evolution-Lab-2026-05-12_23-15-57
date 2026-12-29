/**
 * THE CREATURE'S FACE (lane/models-c, models pass phase 5, art.growthReads). The audit's F-findings: a garden body's face had eyes
 * only, so "eat", "happy", "refuse", "sad" and "notice" all read the same from the front. This names five faces and mixes them from
 * the life sim's act each frame, as weights 0..1; body.ts draws them with a mouth (an arc that smiles or, turned over, frowns, and a dark
 * opening that chews and gasps) and two brows (that lift, knit and slope).
 *
 *   blink       the eyes shut (the old blink, every 4.3 s for 0.12 s, and asleep)
 *   happy       the arc wide and up, the brows lifted (happy, greet, pet, train, a bring)
 *   eat         the opening chewing (eat)
 *   sad         the arc turned over, the brows sloped up in the middle (refuse; shy a little)
 *   surprised   the opening round, the brows high (notice, in its first beat)
 *
 * Pure and allocation-free (the caller keeps one Face per body).
 */

import type { Act } from './life';

/** art.growthReads: 1 = the garden bodies read their growth and their mood (face, membrane wings, feet, bigger line marks, the
 *  evolution eased in, baked to one mesh); 0 = today exactly. OFF until measured on the phone rows (models pass §4). */
export const ART_GROWTH_READS = 0;

export const FACE_NAMES = ['blink', 'happy', 'eat', 'sad', 'surprised'] as const;
export type FaceName = (typeof FACE_NAMES)[number];
export type Face = Record<FaceName, number>;

export function newFace(): Face { return { blink: 0, happy: 0, eat: 0, sad: 0, surprised: 0 }; }

/** How long the surprise holds after a notice starts, s. [new, this lane] */
const SURPRISE_SEC = 0.6;

/** The face for an act (`actSec` into it, `tt` the body's own clock), written into `out`. */
export function faceFor(act: Act, actSec: number, tt: number, out: Face): Face {
  out.blink = (tt % 4.3) < 0.12 ? 1 : 0;   // body.ts's blink, kept to the frame
  out.happy = 0; out.eat = 0; out.sad = 0; out.surprised = 0;
  switch (act) {
    case 'sleep': out.blink = 1; break;
    case 'happy': case 'greet': case 'train': case 'bring': out.happy = 1; break;
    case 'pet': out.happy = 1; out.blink = 0.8; break;
    case 'eat': out.eat = 0.5 + 0.5 * Math.abs(Math.sin(actSec * 12)); out.happy = 0.3; break;
    case 'refuse': out.sad = 1; break;
    case 'shy': out.sad = 0.4; break;
    case 'notice': out.surprised = actSec < SURPRISE_SEC ? 1 - Math.max(0, actSec - SURPRISE_SEC * 0.6) / (SURPRISE_SEC * 0.4) : 0; break;
    default: break;
  }
  return out;
}

/** What the face's parts do for a mix (body.ts poses its nodes from this; pure, for the tests). */
export interface FacePose {
  /** The eyes' height scale (1 open). */
  eyesY: number;
  /** The mouth arc: its width scale, its height scale, and whether it is turned over (a frown, 1) or not (0), mixed. */
  arcX: number; arcY: number; frown: number;
  /** The opening: its size (0 shut .. 1 a round gasp). */
  open: number;
  /** The brows: lifted (m, in body scale k units), and sloped (rad, + inner ends up: worry). */
  browLift: number; browTilt: number;
}

export function facePose(f: Face, out: FacePose): FacePose {
  out.eyesY = 1 - 0.85 * f.blink;
  out.frown = f.sad;
  out.arcX = 1 + 0.35 * f.happy - 0.4 * f.surprised;
  out.arcY = 1 + 0.6 * f.happy - 0.3 * f.surprised;
  out.open = Math.max(f.eat * 0.75, f.surprised * 0.9, f.happy * 0.25);
  out.browLift = 0.03 * f.happy + 0.05 * f.surprised - 0.01 * f.eat;
  out.browTilt = 0.45 * f.sad - 0.1 * f.happy;
  return out;
}

export function newFacePose(): FacePose { return { eyesY: 1, arcX: 1, arcY: 1, frown: 0, open: 0, browLift: 0, browTilt: 0 }; }
