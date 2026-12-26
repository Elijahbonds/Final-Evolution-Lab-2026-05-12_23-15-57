// FULL COURT — fouls and the free-throw line (five-on-five foundations, owner 2026-12-25). Pure logic: no scene, no bodies.
//
// The owner: "Fouls with free throws and a bonus" — shooting fouls go to the line; from the FIFTH team foul in a quarter EVERY foul
// does; SIX personal fouls and the player is out, replaced by an AI.
//
// What a foul IS stays where it already is: core/Ref.ts (the handbook's rule ids, `shotFoul`, `contactFoul`) and core/FreeThrows.ts
// (`freeThrowsFor`: two shots, three on a fouled three, one on an and-one; one point a make). Neither is edited. This file adds what
// the half-court games never needed: the COUNT (personal, team by quarter), the BONUS, the FOUL-OUT, and where ten bodies stand
// for a free throw. ./rules FullCourtGame keeps a FoulBook and runs the free throws as a ball state.
//
// Reference: the public rules of basketball (FIBA Official Basketball Rules art. 34 personal foul, 37–41 team fouls and penalties,
// 43 free throws). EVERY NUMBER HERE IS NEW except the ones imported; none has been felt by the owner.
import { rule, shotFoul, type RuleId } from '../../core/Ref';
import { freeThrowsFor, FREE_THROW_M } from '../../core/FreeThrows';
import { BASELINE_LOCAL_Z, FULL_COURT, RIM_LOCAL, type Team, type XZ } from './court';

/** The personal foul that ends a player's game (owner 2026-12-25: six). The seat is played by an AI from then on. */
export const FOUL_OUT_AT = 6;
/** From this team foul in a quarter, every foul by that team is free throws (owner 2026-12-25: the fifth). */
export const BONUS_FROM_TEAM_FOUL = 5;
/** Free throws for a foul in the bonus that was not on a shot. FIBA art. 41.2.1: two. */
export const BONUS_SHOTS = 2;

/** A foul by what it does to the game: on a shot; by the defence away from a shot; by the team with the ball. */
export type FoulKind = 'shooting' | 'defensive' | 'offensive';
/** The handbook rules this slice counts as fouls, and what kind each is. (A loose-ball foul and a hand-check count are not built.) */
export const FOUL_KINDS: Readonly<Partial<Record<RuleId, FoulKind>>> = Object.freeze({
  shooting_foul: 'shooting', and_one: 'shooting', reach_in: 'defensive', blocking_foul: 'defensive', charge: 'offensive',
});
export function foulKindOf(id: RuleId): FoulKind | null { return FOUL_KINDS[id] ?? null; }

/** The rule for a foul on a shot: the handbook's (core/Ref shotFoul): an and-one when it went in, a shooting foul when it did not. */
export const shootingFoulRule = (made: boolean): RuleId => shotFoul(made);

/**
 * How many free throws a foul is worth.
 *   · on a shot: core/FreeThrows.freeThrowsFor — two, three when the shot was a three, one when the shot went in;
 *   · by the defence, not on a shot: none, until the team's fouls this quarter reach BONUS_FROM_TEAM_FOUL (this foul included): then two;
 *   · by the team with the ball (a charge): never. FIBA art. 41.2.2: a team-control foul is the ball, bonus or not.
 */
export function freeThrowsAwarded(id: RuleId, shotWasThree: boolean, teamFoulsThisQuarter: number): number {
  const kind = foulKindOf(id);
  if (kind === 'shooting') return freeThrowsFor({ id, shots: rule(id).shots }, shotWasThree);
  if (kind === 'defensive') return teamFoulsThisQuarter >= BONUS_FROM_TEAM_FOUL ? BONUS_SHOTS : 0;
  return 0;
}

export interface FoulCall {
  /** The team that fouled, and its seat (0–4). */
  by: Team; seat: number;
  /** The seat that was fouled, on the other team: he shoots the free throws. */
  on: number;
  rule: RuleId;
  /** For a foul on a shot: was it a three, did it go in. */
  shot?: { made: boolean; three: boolean };
}
export interface FoulRuling {
  kind: FoulKind;
  /** The fouler's personal fouls, and his team's fouls this quarter, with this one. */
  personal: number; teamFouls: number;
  /** This foul was shot because of the team's count (not because it was on a shot). */
  bonus: boolean;
  shots: number;
  /** This was his sixth: the seat goes to an AI. */
  fouledOut: boolean;
}

/** The count: personal fouls by seat, team fouls by quarter, who has fouled out. */
export class FoulBook {
  /** Personal fouls of whoever is in each seat now, [team][seat]. A seat that fouled out starts again at 0 for its AI. */
  personal: [number[], number[]] = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
  /** Team fouls this quarter. */
  team: [number, number] = [0, 0];
  /** Every foul a team has committed in the game. */
  total: [number, number] = [0, 0];
  /** The seats now played by an AI because their player fouled out, [team][seat]. */
  replaced: [boolean[], boolean[]] = [[false, false, false, false, false], [false, false, false, false, false]];
  /** How many times a player has fouled out, a team. */
  fouledOut: [number, number] = [0, 0];

  /** Is `team` in the bonus (its NEXT foul is free throws)? */
  inBonus(team: Team): boolean { return this.team[team] + 1 >= BONUS_FROM_TEAM_FOUL; }

  /** Count a foul and rule on it. An id that is not a foul this slice counts is ruled as nothing (null). */
  record(call: FoulCall): FoulRuling | null {
    const kind = foulKindOf(call.rule);
    if (!kind) return null;
    const seat = ((Math.floor(call.seat) % 5) + 5) % 5;
    const personal = ++this.personal[call.by][seat];
    const teamFouls = ++this.team[call.by];
    this.total[call.by]++;
    const shots = freeThrowsAwarded(call.rule, !!call.shot?.three, teamFouls);
    const fouledOut = personal >= FOUL_OUT_AT;
    if (fouledOut) {
      // assumption: the AI that takes the seat starts with no fouls (it can foul out too, and is replaced by another)
      this.personal[call.by][seat] = 0; this.replaced[call.by][seat] = true; this.fouledOut[call.by]++;
    }
    return { kind, personal, teamFouls, bonus: kind === 'defensive' && shots > 0, shots, fouledOut };
  }

  /** A new period starts. Team fouls go back to 0 each quarter. assumption: overtime carries on from the last quarter's count (FIBA
   *  art. 41.1.2: an overtime is part of the fourth quarter); personal fouls never reset. */
  newPeriod(period: number, regulationPeriods: number): void {
    if (period <= regulationPeriods) this.team = [0, 0];
  }
}

// ── THE LINE: where ten bodies stand for a free throw (the attacked end's half-court frame) ──────────────────────────────────
/** The lane places along each side of the lane: the first starts this far from the end line, each is this long, with a gap after the
 *  first (m). FIBA art. 2.4.5 / diagram 3: 1.75, 0.85, 0.40. */
export const LANE_PLACE_FROM_BASELINE_M = 1.75;
export const LANE_PLACE_LEN_M = 0.85;
export const LANE_NEUTRAL_GAP_M = 0.4;
/** A body in a lane place stands this far outside the lane's edge (m). */
export const LANE_PLACE_OFF_EDGE_M = 0.45;
/** Everyone not in a lane place stands behind the free-throw line extended AND the three-point line (FIBA art. 43.2.5): this far
 *  up the floor from the rim (m), spread across the top. */
export const BEHIND_LINE_Z_M = 8.4;

export interface FreeThrowLineUp {
  /** The shooter, on the stripe (core/DunkApproach FREE_THROW_M from the rim's centre). */
  shooter: XZ;
  /** The lane places, nearest the rim first: the DEFENCE has the two nearest the rim and one more, the OFFENCE the two between
   *  (FIBA art. 43.2.4: at most five, three of the defence and two of the shooter's team). */
  lane: readonly { team: 'defence' | 'offence'; at: XZ }[];
  /** Behind the line: the shooter's other two team-mates and the other two defenders. */
  back: readonly { team: 'defence' | 'offence'; at: XZ }[];
}
/** The line-up for a free throw. The LAST one is live on a miss, so the lane is filled for every one (the same picture each shot). */
export function freeThrowLineUp(): FreeThrowLineUp {
  const edge = FULL_COURT.LANE_HALF_W_M + LANE_PLACE_OFF_EDGE_M;
  const z1 = BASELINE_LOCAL_Z + LANE_PLACE_FROM_BASELINE_M + LANE_PLACE_LEN_M / 2;
  const z2 = z1 + LANE_PLACE_LEN_M + LANE_NEUTRAL_GAP_M;
  const z3 = z2 + LANE_PLACE_LEN_M;
  return {
    shooter: { x: 0, z: RIM_LOCAL.z + FREE_THROW_M },
    lane: [
      { team: 'defence', at: { x: -edge, z: z1 } }, { team: 'defence', at: { x: edge, z: z1 } },
      { team: 'offence', at: { x: -edge, z: z2 } }, { team: 'offence', at: { x: edge, z: z2 } },
      { team: 'defence', at: { x: -edge, z: z3 } },
    ],
    back: [
      { team: 'offence', at: { x: -3.2, z: BEHIND_LINE_Z_M } }, { team: 'offence', at: { x: 3.2, z: BEHIND_LINE_Z_M } },
      { team: 'defence', at: { x: -1.2, z: BEHIND_LINE_Z_M + 0.9 } }, { team: 'defence', at: { x: 1.2, z: BEHIND_LINE_Z_M + 0.9 } },
    ],
  };
}
