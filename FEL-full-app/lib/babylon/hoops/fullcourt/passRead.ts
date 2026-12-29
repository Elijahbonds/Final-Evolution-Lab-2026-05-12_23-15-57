// FIVE-ON-FIVE — the pass read (rec-run slice, 2026-12-29). Pure: no scene, no brain, no dice.
//
// docs/FIVE-ON-FIVE-PLAN.md, the finding this answers: with ten on the floor one half-court pass in seven was picked off. The 3-a-side
// read (modes/threevthreeRules laneClear) asks one question at the moment of the throw: is a defender within 0.75 m of the line RIGHT
// NOW. Three-a-side has two defenders off the ball; five-a-side has four, and they are moving: of 34 picks measured, 20 were the
// receiver's own man stepping into the lane and 14 a helper, at the MIDDLE of the flight, not at the catch.
//
// So five-a-side reads the pass the way the ball will fly it:
//   · to where the receiver WILL BE (fiveLeadPoint), since that is where the ball is thrown,
//   · a WIDER lane (FIVE_PASS.LANE_M), and
//   · every defender read twice: standing where he is, and carried on at the speed he is moving now for as long as the ball is in
//     the air. The pass is safe only if he stays outside the lane BOTH ways (he may stop, or he may keep coming).
// The 3-a-side rules are not edited: this is handed to the same handler brain (hoops/teamOffense3v3 takes its reads as an argument)
// in place of the 3-a-side set, for the headless 5-on-5 game only, behind fiveSim's SIM.FIVE_PASS_ON (ships 0).
import { KICK_MIN_M, KICK_OPEN_M, openness } from '../../modes/threevthreeRules';
import type { XZ } from './court';

/** assumption: every number here is a FIRST VALUE, measured in the headless game only; nobody has felt it. */
export const FIVE_PASS = Object.freeze({
  /** A defender who comes this close to the ball anywhere in its flight makes the pass unsafe (m). The 3-a-side lane is 0.75 and
   *  the sim's pick-off radius 0.7. Measured over twelve games of the headless game as shipped: none of the 411 half-court passes
   *  read at 1.2 or more was picked off, and one read at 0.75–1.2 was picked off one time in eleven (55 of 626). At 1.2 almost nothing is thrown away, which is not
   *  a rec run; at 1.0 a pass is picked off on about 4 % of possessions (sweep: 0.8 → 6 %, 0.9 → 5 %, 1.0 → 4 %, 1.1 → 2 %, 1.2 → 1 %). */
  LANE_M: 1.0,
  /** How many points of the flight are read. */
  SAMPLES: 12,
  /** A defender is carried on at his current speed from this long after the throw (s): he sees it leave the hand first. */
  REACT_SEC: 0.1,
  /** A pass the read holds unsafe, with no safer man to throw to, is held back at most this long a touch (s); then it is thrown as
   *  called. The bound is what keeps the read from stalling a possession. */
  HOLD_MAX_SEC: 0.8,
});

/** A defender for the read: where he is and how he is moving (m/s). */
export interface MovingBody extends XZ { vx: number; vz: number }

/** The closest any defender comes to the ball while it flies `from` → `to` at `passMps`, each read standing still AND carried on at
 *  his own speed (the smaller of the two counts). Infinity with nobody to read. */
export function fivePassGap(from: XZ, to: XZ, passMps: number, defenders: readonly MovingBody[], samples: number = FIVE_PASS.SAMPLES): number {
  const len = Math.hypot(to.x - from.x, to.z - from.z);
  if (len < 1e-3 || passMps <= 0) return Infinity;
  const T = len / passMps;
  let gap = Infinity;
  for (let i = 1; i <= samples; i++) {
    const k = i / samples, t = T * k;
    const bx = from.x + (to.x - from.x) * k, bz = from.z + (to.z - from.z) * k;
    const carry = Math.max(0, t - FIVE_PASS.REACT_SEC);
    for (const d of defenders) {
      const still = Math.hypot(d.x - bx, d.z - bz);
      const moving = Math.hypot(d.x + d.vx * carry - bx, d.z + d.vz * carry - bz);
      gap = Math.min(gap, still, moving);
    }
  }
  return gap;
}

/** Where a pass meets a moving receiver: thrown at `passMps` to where he will be when it arrives (three rounds, as the headless
 *  game's own throw leads him). The read must look at THIS point, not at where he stands: measured over twelve games, the passes
 *  picked off after the first version of this read were the ones led 1.3–1.6 m away from the spot that had been read. */
export function fiveLeadPoint(from: XZ, to: XZ, toVel: XZ, passMps: number): XZ {
  let at: XZ = { x: to.x, z: to.z };
  for (let k = 0; k < 3; k++) { const T = Math.hypot(at.x - from.x, at.z - from.z) / passMps; at = { x: to.x + toVel.x * T, z: to.z + toVel.z * T }; }
  return at;
}

/** Is the pass safe: nobody comes inside the lane while it flies. */
export function fivePassSafe(from: XZ, to: XZ, passMps: number, defenders: readonly MovingBody[], lane: number = FIVE_PASS.LANE_M): boolean {
  return fivePassGap(from, to, passMps, defenders) > lane;
}

/** The swing's target for five-a-side: the most open team-mate who is open (the 3-a-side KICK_OPEN_M), far enough to be a pass
 *  (KICK_MIN_M) and SAFE to throw to by the read above; −1 when there is none. The 3-a-side kickTarget with the lane swapped. */
export function fiveKickTarget(passer: XZ, mates: readonly MovingBody[], defenders: readonly MovingBody[], passMps: number, lane: number = FIVE_PASS.LANE_M): number {
  let best = -1, bestOpen = -Infinity;
  mates.forEach((m, i) => {
    const open = openness(m, defenders);
    if (open < KICK_OPEN_M || Math.hypot(passer.x - m.x, passer.z - m.z) < KICK_MIN_M) return;
    if (!fivePassSafe(passer, fiveLeadPoint(passer, m, { x: m.vx, z: m.vz }, passMps), passMps, defenders, lane)) return;
    if (open > bestOpen) { bestOpen = open; best = i; }
  });
  return best;
}
