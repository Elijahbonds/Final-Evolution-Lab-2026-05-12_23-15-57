/**
 * STRIKE READS (lane/fight-moves, 2026-12-28): what each strike clip really does, measured on the hero (scripts/probes/fight-moves/clips.ts), and the two
 * sums that put it on the hit: how to pace it so the blow is out when the mode lands the damage, and how far to turn so that it points at the foe.
 * Pure. Read by the Adventure (adventure/combat/fightLook.ts) and by the fight modes' one tree (anim/combatTree.ts).
 */

import { MOVES, type MoveId } from '@/lib/babylon/core/HordeDynamics';
import { feel } from '@/lib/feel-panel/feel';

/** Knob `combat.strikeSyncV1`: 1 = in the horde, versus, mixed, Showdown and Duel a strike is out, and points at the foe, on the frame it lands, and
 *  Showdown and Duel play each strike's own clip (a repair, ships on); 0 = as before. Pictures only: no hit, damage or control time moves. */
export const STRIKE_SYNC_V1 = 1;
export const strikeSyncOn = (): boolean => feel('combat.strikeSyncV1', STRIKE_SYNC_V1) >= 0.5;

/** A strike clip as measured on the hero: its length, the moment of contact, the part that hits, how far out it is then (m from the body's
 *  middle), where it points then (deg off the front, + = the body's right as the file has it), and whether the move needs the legs (a kick is never thrown by the top half alone). */
export interface StrikeRead { clipSec: number; contactSec: number; limb: 'LeftHand' | 'RightHand' | 'LeftFoot' | 'RightFoot' | 'RightForeArm'; reachM: number; legs: boolean; bearDeg: number }
export const STRIKE_READS: Readonly<Record<string, StrikeRead>> = {
  jab: { clipSec: 0.45, contactSec: 0.2, limb: 'LeftHand', reachM: 0.45, legs: false, bearDeg: 0 },
  karate_cross: { clipSec: 0.48, contactSec: 0.2, limb: 'RightHand', reachM: 0.48, legs: false, bearDeg: 37 },
  hook: { clipSec: 0.63, contactSec: 0.23, limb: 'RightHand', reachM: 0.37, legs: false, bearDeg: 3 },
  uppercut: { clipSec: 0.5, contactSec: 0.32, limb: 'RightHand', reachM: 0.3, legs: false, bearDeg: 27 },
  karate_heavy: { clipSec: 0.6, contactSec: 0.3, limb: 'RightHand', reachM: 0.39, legs: false, bearDeg: 45 },
  karate_hammer: { clipSec: 0.62, contactSec: 0.45, limb: 'RightHand', reachM: 0.63, legs: false, bearDeg: 3 },
  karate_rush: { clipSec: 0.9, contactSec: 0.25, limb: 'RightHand', reachM: 0.36, legs: true, bearDeg: 14 },
  karate_elbow: { clipSec: 0.42, contactSec: 0.17, limb: 'RightForeArm', reachM: 0.16, legs: false, bearDeg: 17 },
  karate_spin_elbow: { clipSec: 0.6, contactSec: 0.37, limb: 'RightForeArm', reachM: 0.38, legs: true, bearDeg: 17 },
  high_kick: { clipSec: 0.66, contactSec: 0.38, limb: 'RightFoot', reachM: 0.72, legs: true, bearDeg: 1 },
  roundhouse: { clipSec: 0.8, contactSec: 0.4, limb: 'RightFoot', reachM: 0.74, legs: true, bearDeg: 0 },
  karate_whirl: { clipSec: 0.85, contactSec: 0.5, limb: 'RightFoot', reachM: 0.65, legs: true, bearDeg: 29 },
  karate_typhoon: { clipSec: 1, contactSec: 0.55, limb: 'RightFoot', reachM: 0.52, legs: true, bearDeg: 66 },
  karate_backspin: { clipSec: 0.64, contactSec: 0.2, limb: 'LeftFoot', reachM: 0.81, legs: true, bearDeg: -79 },
};

/** A wind-up is never played faster than this: past it the clip starts further in. [TUNE] */
export const STRIKE_WIND_MAX = 2;
const smooth = (k: number): number => { const u = Math.max(0, Math.min(1, k)); return u * u * (3 - 2 * u); };
/** [TUNE] How long the turn that aims a strike is held after the hit, and how long it takes to go. */
export const AIM_HOLD_SEC = 0.07, AIM_OUT_SEC = 0.25;
/**
 * The body's turn (rad) `t` seconds into a strike, so that the fist or foot POINTS AT THE FOE on the hit frame: the clips strike off their own front
 * (the cross 37 degrees, the heavy 45, the back kick 79), so they used to land beside the foe, and the spinning ones with the leg pointing away.
 * A straight strike turns in with the wind-up and back after the hit; a spinning one goes through the same angle and on, round.
 */
export function aimTurn(bearRad: number, spinRad: number, t: number, startupSec: number, spinSec: number): number {
  const into = bearRad * smooth(t / Math.max(0.02, startupSec)), after = t - startupSec;
  if (after <= 0) return into;
  if (!spinRad) return bearRad * (1 - smooth((after - AIM_HOLD_SEC) / AIM_OUT_SEC));
  const end = (bearRad < 0 ? -1 : 1) * Math.abs(spinRad);
  return bearRad + (end - bearRad) * smooth(after / Math.max(0.15, spinSec));
}

/**
 * The pace of a strike clip whose hit lands `hitSec` after it starts and that used to run at `speed`: where in the clip to start, the rate up to the
 * blow, and the rate after it, so that the whole still ends exactly when it did (a mode gives control back at the clip's end).
 */
export function paceStrike(r: Pick<StrikeRead, 'clipSec' | 'contactSec'>, speed: number, hitSec: number): { startSec: number; wind: number; after: number } {
  const hit = Math.max(0.02, hitSec), wind = Math.min(STRIKE_WIND_MAX, r.contactSec / hit);
  return { startSec: Math.max(0, r.contactSec - wind * hit), wind, after: (r.clipSec - r.contactSec) / Math.max(0.05, r.clipSec / speed - hit) };
}
/** What a StrikeController's swing asks of the tree: its own clip at the book's pace, when it lands, and a number that is new for each swing (Showdown and
 *  Duel passed the weight alone: 21 strikes played four clips, and a chained strike of the same weight did not start again). A weapon's swing, which
 *  the book does not hold, keeps its weight's clip. */
export class SwingFeed {
  private last: object | null = null; private seq = 0;
  read(cur: { move: { atk: { id: string; range: number }; startupSec: number } } | null, distM?: number, otherInM = 0): { strikeClip?: string; strikeSpeed?: number; strikeHitSec?: number; strikeSeq?: number; strikeDistM?: number } {
    if (!cur || !strikeSyncOn()) { this.last = cur; return {}; }
    if (cur !== this.last) { this.last = cur; this.seq++; }
    const m = MOVES[cur.move.atk.id as MoveId]; if (!m) return { strikeSeq: this.seq };
    return { strikeClip: m.clip, strikeSpeed: m.speed, strikeHitSec: cur.move.startupSec, strikeSeq: this.seq, strikeDistM: distM !== undefined && distM <= cur.move.atk.range ? distM - otherInM : undefined };
  }
}
