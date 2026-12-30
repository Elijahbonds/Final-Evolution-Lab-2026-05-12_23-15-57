/**
 * WHICH FIST OR FOOT A STRIKE LANDS WITH (lane/magic-fx, `fx.limbOne`, ships 1 since 2026-12-29). The streak used to follow whichever end of the body was fastest, so a kick's swinging
 * arm could take it. This names the end by the strike's own clip. The values are lane/fight-moves' measurements (`combat/strikeReads.ts` STRIKE_READS, already on the
 * release branch, not on this one); strikeLimb.test.ts compares the two wherever that file is present, and this table can then be replaced by it.
 */
import { MOVES, type MoveId } from '@/lib/babylon/core/HordeDynamics';

export type Limb = 'RightHand' | 'LeftHand' | 'RightFoot' | 'LeftFoot';
/** (an elbow is drawn from the hand beyond it) */
export const LIMB_OF: Readonly<Record<string, Limb>> = {
  jab: 'LeftHand', karate_cross: 'RightHand', hook: 'RightHand', uppercut: 'RightHand', karate_heavy: 'RightHand', karate_hammer: 'RightHand', karate_rush: 'RightHand', karate_elbow: 'RightHand', karate_spin_elbow: 'RightHand',
  high_kick: 'RightFoot', roundhouse: 'RightFoot', karate_whirl: 'RightFoot', karate_typhoon: 'RightFoot', karate_backspin: 'LeftFoot',
};
/** The end strike `id` lands with, or null for one the table does not know. */
export const limbOf = (id: string): Limb | null => LIMB_OF[MOVES[id as MoveId]?.clip ?? ''] ?? null;
/** Slower than this (m/s against the body) the named end is not throwing the strike: the body has no clip for it, and the old choice stands. */
export const LIMB_MOVES_MPS = 1.5;
