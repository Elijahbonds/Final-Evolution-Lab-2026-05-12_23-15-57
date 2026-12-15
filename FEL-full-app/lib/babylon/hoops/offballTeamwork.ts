// 3V3 TEAMWORK OFF THE BALL: SPACING AND CUTS (lane/game-ai-teams, owner pick 2026-12-07 "smarter teams": "teammates set screens, cut,
// keep spacing and help on defence").
//
// What the off-ball man had (core/BasketballCore TeammateBrain, used by MY team-mates and, through Aware3v3's swap, by THEIR men off
// the ball): one spot for the whole game — his lane angle at 5.5 m from the rim — and one cut, taken only when no defender of the
// other team stood within 3.2 m of him. A marked man is nearly always inside 3.2 m (DefenderBrain plays a deny point between him and the
// rim), so measured in the headless 3v3 sim (PRO, 30 possessions) that cut was a flicker — 1.5 % of off-ball frames, a median run of 8
// frames, never 30 — not a cut anyone would see; and he stood on his spot whichever side the ball went: a drive at his side ran into him
// and his man (the help) for free. With either switch on, that open-lane flicker is replaced by the reads below.
//
// With these switches (each 0 = the game before exactly; both shipped ON, measured and flagged):
//   SPACING (`hoops.teamSpacingOn`) — five floor spots (two corners, two wings, the top) at `hoops.teamSpaceRadiusM` from the rim; he holds
//     the one with the most room from the ball and his team-mates, and moves only when another is clearly better (SPACE_SWITCH_M), so a
//     drive at his side sends him to the corner (the drift) and a swing away pulls him back up (the lift).
//   CUTS (`hoops.teamCutsOn`) — three reads, each a geometry read of HIS MAN, never a roll:
//     · BACKDOOR — his man is up in the passing lane (DENY_UP_M up the line to the ball) and not between him and the rim: he goes behind.
//     · BASKET — his man has left him for the ball (HELP_OFF_M or more off, nearer the ball than to him) while the ball is out on the
//       floor: he cuts into the space the help gave up.
//     · GIVE-AND-GO — he has just passed it: he cuts at once (the mode or the sim says so through TeammateBrain.giveAndGo()).
//     He cuts to the block with the most room (hoops/screenerRoll freeBlock), for at most CUT_MAX_SEC, then spaces again; one cut per
//     CUT_COOLDOWN_SEC. The man with the ball hits an open cutter (hoops/teamOffense3v3, PRO and up: `cutterToHit`) with the leading pass.
//   Who cuts and spaces is the tier's on their team (TeammateBrain.cutLevel / .spaces; ROOKIE: neither) and every read on mine.
// Pure geometry (offballTeamwork.test.ts). Every number is NEW (the owner has felt none).
import { feel } from '../../feel-panel/feel';
import type { Tier } from '../core/Difficulty';
import { freeBlock, rollLeadPoint } from './screenerRoll';

export interface XZ { x: number; z: number }
const d2 = (a: XZ, b: XZ): number => Math.hypot(a.x - b.x, a.z - b.z);

/** 1 = the off-ball man holds the spot with the most room (the drift and the lift); 0 = his one lane spot (the game before). Knob
 *  `hoops.teamSpacingOn`. SHIPPED ON by lane/game-ai-teams (measured: docs/FEEL-PANEL.md "Hoops · smarter teams"; flagged). */
export const TEAM_SPACING_ON = 1;
/** The spots' distance from the rim (m). Knob `hoops.teamSpaceRadiusM` (today's lane spot is 5.5). */
export const TEAM_SPACE_RADIUS_M = 6.0;
/** 1 = the backdoor, basket and give-and-go cuts, and the handler's read of the cutter; 0 = the game before. Knob `hoops.teamCutsOn`.
 *  SHIPPED ON by lane/game-ai-teams (measured: docs/FEEL-PANEL.md "Hoops · smarter teams"; flagged). */
export const TEAM_CUTS_ON = 1;

export const teamSpacingOn = (): boolean => feel('hoops.teamSpacingOn', TEAM_SPACING_ON) >= 0.5;
export const teamSpaceRadiusM = (): number => feel('hoops.teamSpaceRadiusM', TEAM_SPACE_RADIUS_M);
export const teamCutsOn = (): boolean => feel('hoops.teamCutsOn', TEAM_CUTS_ON) >= 0.5;

// ── SPACING ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The spots' angles off the line from the rim up the floor (rad): the two corners, the two wings, the top. */
export const SPOT_ANGLES: readonly number[] = [-1.35, -0.72, 0, 0.72, 1.35];
/** A better spot must win by this much room (m) before he leaves the one he holds. */
export const SPACE_SWITCH_M = 0.8;
/** Room from the ball counts this much more than room from a team-mate (the ball's side is where the help comes from). */
export const SPACE_BALL_W = 1.15;
/** Each metre of travel to a spot costs this much of its room (he does not run across the floor for a hair more room). */
export const SPACE_TRAVEL_W = 0.12;

/** The spot `i` (m) for a rim and a radius. +z is up the floor from the rim. */
export function spotAt(rim: XZ, i: number, radius: number): XZ {
  const a = SPOT_ANGLES[i] ?? 0;
  return { x: rim.x + Math.sin(a) * radius, z: rim.z + Math.cos(a) * radius };
}
/** The spot to hold (pure): the most room from the ball and from `mates` (my team-mates' bodies, not me and not the ball), less the
 *  travel; `held` (−1 = none) is kept unless another beats it by SPACE_SWITCH_M. */
export function pickSpot(self: XZ, ball: XZ, mates: readonly XZ[], rim: XZ, held: number, radius = teamSpaceRadiusM()): number {
  let best = -1, bestScore = -Infinity, heldScore = -Infinity;
  for (let i = 0; i < SPOT_ANGLES.length; i++) {
    const s = spotAt(rim, i, radius);
    let room = d2(s, ball) / SPACE_BALL_W;
    for (const m of mates) room = Math.min(room, d2(s, m));
    const score = room - SPACE_TRAVEL_W * d2(s, self);
    if (i === held) heldScore = score;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return held >= 0 && held < SPOT_ANGLES.length && bestScore - heldScore < SPACE_SWITCH_M ? held : best;
}

// ── CUTS ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type CutKind = 'backdoor' | 'basket' | 'give_go';
/** He cuts only from at least this far out (m from the rim): inside it he is already there. */
export const CUT_MIN_RIM_M = 3.8;
/** …and not off a ball this close to him (m): that is a hand-off, not a cut. */
export const CUT_MIN_BALL_M = 2.4;
/** BACKDOOR: his man is within this of him (m) … */
export const DENY_NEAR_M = 2.2;
/** … this far up the line from him toward the ball (m) … */
export const DENY_UP_M = 0.9;
/** … and inside this of that line (m, sideways): IN the passing lane, not just shaded to the ball side. */
export const DENY_LANE_M = 0.8;
/** … and no further toward the rim than this (m; not between him and the rim). */
export const DENY_RIM_SIDE_M = 0.35;
/** BASKET: his man is at least this far off him (m), nearer the ball than to him (he has gone to help) … */
export const HELP_OFF_M = 2.6;
/** … while the ball is at least this far from the rim (m: out on the floor, not already at the rim). */
export const BASKET_BALL_OUT_M = 5.0;
/** A cut lasts at most this long (s), or until he reaches his block (CUT_ARRIVE_M). */
export const CUT_MAX_SEC = 1.7, CUT_ARRIVE_M = 0.9;
/** One cut per this long (s). */
export const CUT_COOLDOWN_SEC = 4.0;
/** A fresh brain (a new touch rebuilds their men's brains) reads no cut for this long (s) — the give-and-go excepted. */
export const CUT_SETTLE_SEC = 1.0;
/** Which cuts a team-mate reads: 0 none (ROOKIE's team), 1 the give-and-go and the backdoor, 2 every read. */
export type CutLevel = 0 | 1 | 2;
export const CUT_LEVEL: Readonly<Record<Tier, CutLevel>> = { rookie: 0, pro: 2, elite: 2 };
/** Their team spaces by tier too: ROOKIE's men keep today's one lane spot (ROOKIE stays gentle); my team-mates always space. */
export const SPACE_TIER: Readonly<Record<Tier, boolean>> = { rookie: false, pro: true, elite: true };

/** The cut read (pure): the kind, or null. `man` is the defender guarding him (the nearest of theirs), `ball` the ball (the handler). */
export function cutRead(self: XZ, man: XZ | null, ball: XZ, rim: XZ, level: CutLevel, giveAndGo: boolean): CutKind | null {
  if (level <= 0) return null;
  const rimD = d2(self, rim);
  if (rimD < CUT_MIN_RIM_M || d2(self, ball) < CUT_MIN_BALL_M) return null;
  if (giveAndGo) return 'give_go';
  if (!man) return null;
  const md = d2(man, self);
  // BACKDOOR: the man up the line to the ball, not on my rim side
  const bx = ball.x - self.x, bz = ball.z - self.z, bl = Math.hypot(bx, bz) || 1;
  const rx = rim.x - self.x, rz = rim.z - self.z, rl = Math.hypot(rx, rz) || 1;
  const mx = man.x - self.x, mz = man.z - self.z;
  const up = (mx * bx + mz * bz) / bl, rimSide = (mx * rx + mz * rz) / rl, offLane = Math.abs(mx * bz - mz * bx) / bl;
  if (md <= DENY_NEAR_M && up >= DENY_UP_M && offLane <= DENY_LANE_M && rimSide <= DENY_RIM_SIDE_M) return 'backdoor';
  if (level >= 2 && md >= HELP_OFF_M && d2(man, ball) < md && d2(ball, rim) >= BASKET_BALL_OUT_M) return 'basket';   // he LEFT me for the ball
  return null;
}
/** Where he cuts to: the block with the most room from their defence (the roll man's free block). */
export function cutTarget(self: XZ, rim: XZ, defenders: readonly XZ[]): XZ { return freeBlock(rim, self, defenders); }

// ── THE HANDLER FINDS THE CUTTER ────────────────────────────────────────────────────────────────────────────────────────────────
/** A team-mate moving at the rim this fast (m/s) is cutting. */
export const CUTTER_MPS = 2.0;
/** …inside this of the rim (m), and not already under it. */
export const CUTTER_RIM_M = 5.5, CUTTER_RIM_MIN_M = 0.8;
/** The leading pass needs him this open (m) where it meets him … */
export const CUTTER_LEAD_OPEN_M = 1.6;
/** … and nobody of theirs this close to its line (m, sideways): wider than the swing's 0.75 — the low man steps into a cutter's path. */
export const CUTTER_LANE_M = 1.0;
/** Nobody within `half` (m) of the segment from → to (past its first 0.3 m). */
export function passLaneClear(from: XZ, to: XZ, defenders: readonly XZ[], half = CUTTER_LANE_M): boolean {
  const lx = to.x - from.x, lz = to.z - from.z, L = Math.hypot(lx, lz);
  if (L < 1e-3) return true;
  const ux = lx / L, uz = lz / L;
  for (const d of defenders) {
    const px = d.x - from.x, pz = d.z - from.z, along = px * ux + pz * uz;
    if (along < 0.3 || along > L + 0.5) continue;
    if (Math.abs(px * uz - pz * ux) < half) return false;
  }
  return true;
}

/** The cutter to hit, or −1 (pure): a mate (on a cut, when `cutting` says) moving at the rim at CUTTER_MPS inside CUTTER_RIM_M, open by
 *  CUTTER_LEAD_OPEN_M where the ball meets him, the lane to that spot clear by CUTTER_LANE_M. `vel` the mates' planar velocities. */
export function cutterToHit(handler: XZ, mates: readonly XZ[], vel: readonly XZ[], rim: XZ, defenders: readonly XZ[], cutting?: readonly boolean[]): { idx: number; lead: XZ | null } {
  let best = -1, bestOpen = -Infinity, bestLead: XZ | null = null;
  mates.forEach((m, i) => {
    if (cutting && !cutting[i]) return;   // `cutting`: only the men on a cut (the brains' job), when the caller knows it
    const r = d2(m, rim);
    if (r > CUTTER_RIM_M || r < CUTTER_RIM_MIN_M) return;
    const v = vel[i] ?? { x: 0, z: 0 };
    const toward = ((rim.x - m.x) * v.x + (rim.z - m.z) * v.z) / (r || 1);
    if (toward < CUTTER_MPS) return;
    const lead = rollLeadPoint(handler, m, v);
    let open = Infinity; for (const d of defenders) open = Math.min(open, d2(d, lead));
    if (open < CUTTER_LEAD_OPEN_M || !passLaneClear(handler, lead, defenders)) return;
    if (open > bestOpen) { bestOpen = open; best = i; bestLead = lead; }
  });
  return { idx: best, lead: bestLead };
}
