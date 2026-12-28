// THE 1v1 RIVAL WHO DEFENDS (lane/ai-defender, owner 2026-12-04: "The next deploy basketball wise should compete against 2k"; the card's
// "1v1: a rival who actually defends", recommended "Build it now"; docs/CONSOLE-1V1-AUDIT.md top-12 #10, HOOPS-GOAL-GAP #1, #3, #6).
//
// Measured before (lane/cam-impact, the hoops-gap rig, PRO, 4 seeds, 38 of my possessions): the rival stopped 0.79 possessions in 10
// (the bar is 1–4), blocked 1 shot in 36, and once a move beat him nothing contested from behind: 7 of 11 shots went up WIDE OPEN after
// the beat (the console audit). Read in code, why:
//   · BEATEN, he ran to a point 60 % of the way from where he SAW the handler to the rim (DefenderBrain's `recover` lever) at his
//     sprint (3.6 × 1.2 = 4.3 m/s) — behind a handler on the turbo at 6.4 m/s, so a beaten man arrived 3.5–4.6 m late, every time;
//   · a man stunned at the gather never read the shot again (the read returned early and was not left pending), so a defender who
//     came out of the stumble during the layup's hop kept his hands down;
//   · his block jump went straight up from 1.1 m off the shooter (the bodies' standoff): timed well (0.17–0.30 s into the jump at
//     the release), it missed the ball by 0.15–0.48 m, because a hand that does not lean toward the ball cannot reach across the gap;
//   · on a moving handler he slid to where the handler WAS (the lens shows him 220 ms late, carried forward), never to where he was
//     going, so a straight drive turned the corner on him;
//   · `Difficulty.tendencyLean` had no caller: the same move, the same way, worked forever.
//
// After, each behind its own knob (0 / off = the rival before, exactly):
//   1. RECOVER (`hoops.aiRecoverOn`): beaten, he sprints a RECOVERY PATH on his own legs (the AiMover; nothing is placed) — if he can beat
//      the handler to a spot on the handler's line to the rim, he cuts him off there (the contest at the rim); if he cannot, he TRAILS on
//      his own side of the handler, aimed where the handler will be `hoops.aiRecoverLeadSec` from now (the chase-down). The sprint gets
//      a recovery burst (`hoops.aiRecoverBurstX`: his top × this while he recovers).
//   2. THE LATE READ AND THE CHASE-DOWN (`hoops.aiChaseJumpOn`): a man stunned or floored at the gather keeps reading the shot, and the
//      frame he is back on his feet and in reach he gets his one read; in reach of a FINISH with time left before its release, that read
//      can be a block jump timed to the release (the chase-down). The hand still has to meet the ball (hoops/blocks): no dice.
//   3. THE BLOCK LEANS IN (`hoops.aiBlockLeanM`): the rival's block jump carries his shoulder toward the ball by up to this much, the way
//      a shot-blocker jumps at the ball and not straight up. The block is still the hand on the ball (hoops/blocks reachGap).
//   4. CUT-OFF ANGLES (`hoops.aiCutoffLeadSec`): on a moving handler the on-ball man aims where the handler is going (his seen velocity ×
//      this, capped), so he gets in front of a drive instead of chasing its corner.
//   5. THE HABIT READ (`hoops.aiHabitReadOn`): the side of the player's last moves is kept; a move to his favourite side is read — the
//      man is set for it, not beaten by it — at Difficulty.tendencyLean's strength (ROOKIE 0, PRO 0.35, ELITE 0.75 adaptRate).
//
// ROOKIE plays the rival before in all five (`hoops.aiRecoverRookie` 0, aiDefenderTier): the audit's "ROOKIE unchanged", and measured —
// with them the rookie out-defended ELITE. DefenderBrain takes the recovery and the lead only when the mode hands it `recovery` (1v1 always; 3v3 the recovery only, behind `hoops.aiRecover3v3On` — teamRecovery below),
// and the lean rides the 1v1 rival's Blocker only. Pure: no Babylon, no scene, no clock but the numbers passed in.
import { feel } from '../../feel-panel/feel';
import { tendencyLean, type TierProfile, type Tier } from '../core/Difficulty';

export interface XZ { x: number; z: number }

/** 1 = the beaten rival sprints a recovery path (cut-off or trail) with a burst; 0 = today's recover lever. Knob `hoops.aiRecoverOn`. */
export const AI_RECOVER_ON = 1;
/** His sprint top × this while he recovers (the AiMover's speedScale: 4.32 → 5.6 m/s at 1.3; the player's turbo is 6.4). Knob
 *  `hoops.aiRecoverBurstX`. */
export const AI_RECOVER_BURST_X = 1.3;
/** The trail aims where the handler will be this far ahead (s). Knob `hoops.aiRecoverLeadSec`. */
export const AI_RECOVER_LEAD_SEC = 0.35;
/** ROOKIE recovers too (1) / ROOKIE plays as before (0: the audit's "ROOKIE unchanged"). Knob `hoops.aiRecoverRookie`. */
export const AI_RECOVER_ROOKIE = 0;
/** 1 = a man stunned at the gather reads the shot late, and a late read in reach of a finish can be a timed chase-down jump; 0 = today.
 *  Knob `hoops.aiChaseJumpOn`. */
export const AI_CHASE_JUMP_ON = 1;
/** A chase-down jump needs at least this long before the release it expects (s): later than this he cannot get off the floor in time.
 *  Knob `hoops.aiChaseMinLeadSec`. */
export const AI_CHASE_MIN_LEAD_SEC = 0.12;
/** The rival's block jump carries his shoulder toward the ball by up to this (m, planar). 0 = straight up (today). Knob `hoops.aiBlockLeanM`. */
export const AI_BLOCK_LEAN_M = 0.25;
/** The on-ball man leads a moving handler by his seen velocity × this (s). 0 = today's (where he is). Knob `hoops.aiCutoffLeadSec`. */
export const AI_CUTOFF_LEAD_SEC = 0.2;
/** The lead is never more than this (m). */
export const CUTOFF_MAX_M = 1.2;
/** 1 = the rival reads the player's favourite move (Difficulty.tendencyLean over his last HABIT_WINDOW moves); 0 = never. Knob
 *  `hoops.aiHabitReadOn`. */
export const AI_HABIT_READ_ON = 1;
/** The moves the habit read looks back over (Difficulty.tendencyLean's window; the audit's "last 6 moves"). */
export const HABIT_WINDOW = 6;

/** The new defence plays at this tier: PRO and ELITE always; ROOKIE only with `hoops.aiRecoverRookie` (measured: with it, the rookie
 *  stopped 3.3 possessions in 10 and blocked 5 in 22 — harder than ELITE — so ROOKIE stays the rival before). */
export const aiDefenderTier = (tier: Tier): boolean => tier !== 'rookie' || feel('hoops.aiRecoverRookie', AI_RECOVER_ROOKIE) >= 0.5;
export const aiRecoverOn = (tier: Tier): boolean => feel('hoops.aiRecoverOn', AI_RECOVER_ON) >= 0.5 && aiDefenderTier(tier);
export const aiRecoverBurstX = (): number => feel('hoops.aiRecoverBurstX', AI_RECOVER_BURST_X);
export const aiRecoverLeadSec = (): number => feel('hoops.aiRecoverLeadSec', AI_RECOVER_LEAD_SEC);
export const aiChaseJumpOn = (): boolean => feel('hoops.aiChaseJumpOn', AI_CHASE_JUMP_ON) >= 0.5;
export const aiChaseMinLeadSec = (): number => feel('hoops.aiChaseMinLeadSec', AI_CHASE_MIN_LEAD_SEC);
export const aiBlockLeanM = (): number => feel('hoops.aiBlockLeanM', AI_BLOCK_LEAN_M);
export const aiCutoffLeadSec = (): number => feel('hoops.aiCutoffLeadSec', AI_CUTOFF_LEAD_SEC);
export const aiHabitReadOn = (): boolean => feel('hoops.aiHabitReadOn', AI_HABIT_READ_ON) >= 0.5;

/** 3v3 (lane claude/bold-mayer, owner 2026-12-25: "make the basketball simulation gameplay beat 2k"): 1 = a 3v3 defender beaten on the
 *  ball runs the same recovery path as the 1v1 rival (cut-off or trail, with the burst); 0 = the 3v3 defence before, exactly (he jogs to a
 *  spot 60 % of the way to the rim). PRO and ELITE only (aiDefenderTier). Knob `hoops.aiRecover3v3On`. */
export const AI_RECOVER_3V3_ON = 1;
export const aiRecover3v3On = (tier: Tier): boolean => feel('hoops.aiRecover3v3On', AI_RECOVER_3V3_ON) >= 0.5 && aiRecoverOn(tier);

/** What DefenderBrain takes from the mode for the 1v1 rival (null in every other brain: today's). Read each frame (the knobs can move). */
export interface DefenderRecovery {
  /** The beaten man's recovery path is on. */
  recover: boolean;
  /** The trail's lead (s). */
  leadSec: number;
  /** His sprint while he recovers (m/s), for the cut-off's race. */
  sprintMps: number;
  /** The on-ball lead on a moving handler (s; 0 = none). */
  cutoffLeadSec: number;
}

/** THE 3v3 DEFENDER'S RECOVERY (`hoops.aiRecover3v3On`): the recovery path only — no cut-off lead (0), so an unbeaten 3v3 man plays exactly
 *  as before. `runMps` is his mover's run top, `sprintX` the AI sprint factor. null = the 3v3 brain before (knob off, or ROOKIE). */
export function teamRecovery(tier: Tier, runMps: number, sprintX: number): DefenderRecovery | null {
  if (!aiRecover3v3On(tier)) return null;
  return { recover: true, leadSec: aiRecoverLeadSec(), sprintMps: runMps * sprintX * aiRecoverBurstX(), cutoffLeadSec: 0 };
}

/** The share of the handler's line to the rim the cut-off is searched over, in steps (0 = at the handler, 1 = at the rim). */
const CUT_STEPS = 12;
/** He stops this short of the rim on the line (m): under the ring is no place to contest from. */
const RIM_STANDOFF_M = 0.9;
/** The trail runs this far to his own side of the handler's line (m): beside the hip, not through the man. */
const TRAIL_SIDE_M = 0.7;

/**
 * THE RECOVERY PATH. Where a beaten man runs: the first spot on the handler's line to the rim he can reach BEFORE the handler (the
 * cut-off: he gets back in front and contests at the rim), else where the handler will be `leadSec` from now, beside him on the
 * defender's own side (the trail: the chase-down). `kind` says which. Planar; y is ignored.
 */
export function recoveryPoint(self: XZ, handler: XZ, handlerVel: XZ, hoop: XZ, leadSec: number, defMps: number): { x: number; z: number; kind: 'cutoff' | 'trail' } {
  const hx = hoop.x - handler.x, hz = hoop.z - handler.z;
  const L = Math.hypot(hx, hz);
  const hSpeed = Math.max(1, Math.hypot(handlerVel.x, handlerVel.z));
  const dSpeed = Math.max(0.5, defMps);
  if (L > RIM_STANDOFF_M + 0.2) {
    const usable = L - RIM_STANDOFF_M;
    for (let i = 1; i <= CUT_STEPS; i++) {
      const s = (usable * i) / CUT_STEPS;
      const cx = handler.x + (hx / L) * s, cz = handler.z + (hz / L) * s;
      const tDef = Math.hypot(cx - self.x, cz - self.z) / dSpeed;
      const tHan = s / hSpeed;
      if (tDef <= tHan) return { x: cx, z: cz, kind: 'cutoff' };
    }
  }
  // the trail: where he will be, carried no closer to the rim than the standoff, on my side of his line
  let px = handler.x + handlerVel.x * leadSec, pz = handler.z + handlerVel.z * leadSec;
  const toRim = Math.hypot(hoop.x - px, hoop.z - pz);
  if (L > 1e-3 && toRim < RIM_STANDOFF_M) { px = hoop.x - (hx / L) * RIM_STANDOFF_M; pz = hoop.z - (hz / L) * RIM_STANDOFF_M; }
  if (L > 1e-3) {
    const nx = -hz / L, nz = hx / L;                       // the line's normal
    const side = (self.x - handler.x) * nx + (self.z - handler.z) * nz >= 0 ? 1 : -1;
    px += nx * side * TRAIL_SIDE_M; pz += nz * side * TRAIL_SIDE_M;
  }
  return { x: px, z: pz, kind: 'trail' };
}

/** CUT-OFF ANGLES: the anchor moved along the handler's seen velocity by `leadSec`, capped at CUTOFF_MAX_M (0 = the anchor as given). */
export function cutoffAnchor(anchor: XZ, handlerVel: XZ, leadSec: number): { x: number; z: number } {
  if (!(leadSec > 0)) return { x: anchor.x, z: anchor.z };
  let dx = handlerVel.x * leadSec, dz = handlerVel.z * leadSec;
  const d = Math.hypot(dx, dz);
  if (d > CUTOFF_MAX_M) { dx *= CUTOFF_MAX_M / d; dz *= CUTOFF_MAX_M / d; }
  return { x: anchor.x + dx, z: anchor.z + dz };
}

/**
 * THE LATE READ, AS A CHASE-DOWN. The man was out at the gather (stunned, floored, or out of reach) and is now in reach, facing the
 * shooter: on a FINISH with at least `minLeadSec` left before the release it expects, he may jump — timed so the top of his jump
 * meets that release (`leadSec`, hoops/blocks AI_BLOCK_LEAD_SEC), never before now. Returns the meter time to leave the floor, or null
 * (no jump: a jumper is not chased down, or it is too late). Whether he chooses to jump is the caller's roll (the tier's block-jump
 * choice, hoops.aiBlockJumpChance), as at the gather.
 */
export function chaseJumpAtSec(nowSec: number, expectedReleaseSec: number, finish: boolean, minLeadSec: number, leadSec: number): number | null {
  if (!finish) return null;
  if (expectedReleaseSec - nowSec < minLeadSec) return null;
  return Math.max(nowSec, expectedReleaseSec - leadSec);
}

/** The shoulder of a jumping blocker, leaned toward the ball by up to `leanM` (planar; never past the ball). */
export function leanedShoulder(at: XZ, ball: XZ, leanM: number): { x: number; z: number } {
  if (!(leanM > 0)) return { x: at.x, z: at.z };
  const dx = ball.x - at.x, dz = ball.z - at.z, d = Math.hypot(dx, dz);
  if (d < 1e-4) return { x: at.x, z: at.z };
  const k = Math.min(leanM, d) / d;
  return { x: at.x + dx * k, z: at.z + dz * k };
}

/**
 * THE HABIT. The player's last moves, kept across the game (by habitKey: "side:left", or "move:hesi" for a move with no side). `lean(p, key)` is
 * Difficulty.tendencyLean: 0 until he has made 3, 0 for ROOKIE, and it grows only once one move is more than half of his last 6.
 */
export class HabitBook {
  private moves: string[] = [];
  /** Keep this move (its key). */
  note(key: string): void { this.moves.push(key); if (this.moves.length > 32) this.moves.splice(0, this.moves.length - 32); }
  /** How strongly the defender leans against `key` now (0..1). */
  lean(p: TierProfile, key: string): number { return tendencyLean(p, this.moves, key, HABIT_WINDOW); }
  get size(): number { return this.moves.length; }
  reset(): void { this.moves.length = 0; }
}
/** The habit key of a move: the SIDE it takes the ball, for a move that has one — the player's habit is the way he goes (the same flick
 *  of the stick throws a hesi, an in-and-out or a between-the-legs by the hand the ball is in: measured on the rig, a bot that only ever
 *  flicked left made four different moves, all to the left); a move with no side is its own name. */
export const habitKey = (move: string, side: 'left' | 'right' | null | undefined): string => (side ? `side:${side}` : `move:${move}`);
/** The read: he is set for this move (it does not beat him) when the roll lands inside his lean. `roll` is the mode's seeded die. */
export function readsHabit(lean: number, roll: () => number): boolean {
  return lean > 0 && roll() < lean;
}
