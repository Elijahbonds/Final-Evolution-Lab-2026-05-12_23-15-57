// FIVE-ON-FIVE, HEADLESS (five-on-five slice 1, 2026-12-25): ten AI play a whole full-court game, no scene.
//
// The proof that this slice's pieces work TOGETHER: the rules (./rules FullCourtGame), the two-rim court (./court), the throw-ins
// (./inbound) and the roles / lanes / get-back (./roles), driven by the EXISTING brains, unedited —
//   · the handler in the half court: hoops/teamOffense3v3 TeamOffense3v3 (it takes a list of mates: four here), with 3v3's reads;
//   · off the ball: core/BasketballCore TeammateBrain (cuts, screens) held at this role's spot;
//   · the defence once it is back: DefenderBrain man-to-man, core/Matchups scramSwitch;
//   · the shot: core/SharedShot expectedMake under hoops/contest contestOn, hoops/steals driveStrip for the poke
//     (owner 2026-12-26: an AI's THREE reads ./threes instead, 5-on-5's own make model; twos are unchanged);
//   · every body moves through core/AiMovement AiMover.
// What the brains do not have, and this file supplies from ./roles: bringing the ball up (lanes), the break, getting back, the rim
// protector's spot, the throw-in. Everything is run in the attacked end's half-court frame, which is the frame the brains were written
// in; a change of possession turns every body half a turn about the centre.
//
// It is a SIM, not the game: no body, no animation, no physics ball, no blocks, no human. Its own numbers (marked SIM) are
// stand-ins for what a mode will do with bodies; they are NEW and nobody has felt them. scripts/probes/five/five-sim.mts prints a table.
//
// FIVE-ON-FIVE FOUNDATIONS (owner 2026-12-25), three things changed here:
//   · THE GAME is four 5-minute quarters (rules REC_LENGTH), with FOULS: the count, the bonus and the line are the rules' (./fouls,
//     ./rules); WHEN a foul happens is a stand-in here (the SIM.FOUL_* numbers): contact on a shot, a reach that gets the body, a
//     drive into a defender (core/Ref contactFoul reads charge or block). A mode will read these off bodies instead.
//   · THE ROLE SPOTS ARE USED (SIM.ROLE_SPOTS_ON). Slice 1 handed each TeammateBrain its role's spot, but the brain's 3v3 spacing
//     (hoops/offballTeamwork, its five spots on a 6.0 m ring) overrode it, so all four mates stood INSIDE the three-point line
//     (6.71–7.24 m) and 1 % of shots were threes. The brain's own per-body switch (`spaces`, the one a ROOKIE rival plays with off)
//     now holds each man at his role's spot. Nothing in the shared brain is edited.
//   · BRINGING THE BALL UP IS A PROTECTED DRIBBLE (SIM.CARRY_PROTECTED_ON). The poke's verdict (hoops/steals driveStrip) reads a
//     handler's sideways speed as a crossover when it is not told otherwise. That is right for a half-court drive; here it read the
//     point guard's angled run up the floor as a ball held out to be taken (a third of all steals, at the centre line). The carry
//     now reports the planner's own plain-drive exposure (teamOffense3v3 DRIVE_EXPOSURE), as the half-court handler always has.
//
// REC-RUN SLICE (2026-12-29), three additions. With the two new switches at 0 (as shipped) every game is the foundations game to
// the byte (scripts/probes/five/five-fingerprint.mts is the control):
//   · EVENTS (`onEvent`): each shot, board, turnover, foul, free throw and possession is told to a listener as it happens, by seat.
//     ./boxScore turns them into a box score. A listener changes nothing: no dice are rolled for it.
//   · THE 5-ON-5 PASS READ (SIM.FIVE_PASS_ON, ./passRead): the handler brain is handed five-a-side's read of a passing lane (wider,
//     and against where each defender will be while the ball flies) instead of 3-a-side's; a pass the brain picks by another road
//     (a cutter, the roll man) is sent to a safer open man when there is one, else held for a bounded moment (no new way to stall).
//   · REC-RUN REALISM (SIM.REC_RUN_ON, ./recRun): ten players with habits; help defence on a beaten drive; shots off the catch
//     chosen by what they are worth; the ball walked up after a make or a whistle.
import { Vector3 } from '@babylonjs/core';
import { DefenderBrain, TeammateBrain, isThree, DUNK_PCT } from '../../core/BasketballCore';
import { AiMover } from '../../core/AiMovement';
import { contestOn, closingSpeed } from '../contest';
import { THREEV_TIER, catchAndShoot, openness, laneClear, cutOff, SWING_PICK_M, TEAM_READS, KICK_OPEN_M, KICK_READ_FROM_K, KICK_READ_TO_K } from '../../modes/threevthreeRules';
import { TeamOffense3v3, DRIVE_EXPOSURE, type TeamReads } from '../teamOffense3v3';
import { CUT_LEVEL } from '../offballTeamwork';
import { driveStrip } from '../steals';
import { driveIntent } from '../../core/DriveLine';
import { scramSwitch } from '../../core/Matchups';
import type { Tier } from '../../core/Difficulty';
import { RIM_HEIGHT_M } from '../../core/courtDims';
import { contactFoul, type RuleId } from '../../core/Ref';
import { FOUL_CLOSING_SPEED } from '../../core/ContactSystem';
import { FT_TIMING } from '../../core/FreeThrows';
import { BASELINE_LOCAL_Z, HALF_WIDTH_M, MID_LOCAL_Z, RIM_LOCAL, inLane, toHalf, toWorld, type End, type Team, type XZ } from './court';
import { FullCourtGame, REC_LENGTH, type FullCourtConfig, type Whistle, type BallStatus, type BallState, type Violation } from './rules';
import { ROLE_IDS, type Role, halfCourtSpot, offenceSpot, getBackAssignments, defenceIsSet, rimProtectorSpot, roleMarks, BREAK_ENDS_Z_M, PICKUP_Z_M } from './roles';
import type { InboundSpot } from './inbound';
import { shootingFoulRule, freeThrowLineUp } from './fouls';
import { positionsFromBuilds, seatsFromBuilds, type PositionBuild } from './positions';
import { recResult, type RecResult } from './rec';
import { fiveAiMake } from './threes';
import { FIVE_PASS, fivePassSafe, fiveKickTarget, fiveLeadPoint, type MovingBody } from './passRead';
import { FIVE_OFF, FiveHalfCourt, type FiveOffView } from './halfCourt5';
import { REC, recHelp, recTakesShot, recSwingStart, recTeams, type RecPersona } from './recRun';

// ── SIM numbers (NEW; stand-ins, not feel numbers) ───────────────────────────────────────────────────────────────────────────────
export const SIM = Object.freeze({
  DT: 1 / 60,
  /** Run tops (m/s): 3v3's mates and foes run 4.2 / 3.8 (teams-sim); ten equal bodies run 4.0. */
  RUN_MPS: 4.0,
  /** The handler bringing it up, and on the break (teamOffense3v3 attackMps is 5.4). */
  ADVANCE_MPS: 4.4, BREAK_MPS: 5.4,
  /** A pass's speed (teams-sim PASS_MPS). */
  PASS_MPS: 14,
  /** Bodies do not overlap (teams-sim HARD_GAP). */
  HARD_GAP_M: 0.9,
  /** A shot's flight: a jumper's base and per-metre, a finish at the rim (s). */
  JUMPER_AIR_SEC: 0.55, JUMPER_AIR_PER_M: 0.06, RIM_AIR_SEC: 0.3,
  /** A miss touches the rim this often (the rest are air balls). */
  MISS_HITS_RIM: 0.92,
  /** The board: a miss lands this far from the rim (m, min + spread); a defender's inside position is worth this much. */
  BOARD_MIN_M: 0.8, BOARD_SPREAD_M: 2.6, BOARD_DEF_EDGE: 1.6,
  /** A possession won live is a FAST BREAK while it is this young (s) and at most this many defenders are goal-side of the ball. */
  BREAK_WINDOW_SEC: 8, BREAK_MAX_BACK: 2,
  /** On the break the finish is taken from this far (m); a pass ahead goes to a man at least this much nearer the rim (m). */
  BREAK_FINISH_M: 1.9, BREAK_AHEAD_M: 3,
  /** The on-ball poke: every 0.6–1.6 s inside this range, half of them thrown (teams-sim's bot). */
  POKE_RANGE_M: 1.6, POKE_MIN_SEC: 0.6, POKE_SPREAD_SEC: 1.0, POKE_CHANCE: 0.5,
  /** The throw-in: the receiver comes to meet it this far infield (m); it is thrown after this long at the latest (s). */
  /** The contest's jump: the nearest defender inside this range at the gather goes up this long after it (teams-sim's bot: 2.4 m, 220 ms). */
  JUMP_RANGE_M: 2.4, JUMP_AFTER_SEC: 0.22,
  INBOUND_MEET_M: 4, INBOUND_THROW_BY_SEC: 2.5,
  /** A dead ball that has not been put in play after this long is a soft lock (counted; the inbounder is placed). */
  DEAD_WATCHDOG_SEC: 12,
  /** The rim protector drops into the paint while his own man is at least this far from the rim (m). */
  DROP_WHEN_MARK_M: 4.5,

  // ── five-on-five foundations (2026-12-26). ALL NEW, all stand-ins, none felt. ──
  /** 1 = each man off the ball holds his ROLE's spot (./roles halfCourtSpot); 0 = slice 1 (the 3v3 brain's 6 m spacing ring). */
  ROLE_SPOTS_ON: 1,
  /** 1 = the ball brought up the floor (and run on the break) is a plain protected dribble to the poke; 0 = slice 1 (the sway read). */
  CARRY_PROTECTED_ON: 1,
  /** 1 = fouls are called (the numbers below); 0 = none, as slice 1. */
  FOULS_ON: 1,
  /** A shot is "met" when the nearest defender is inside this at the release (m). */
  FOUL_CONTACT_M: 1.2,
  /** A met shot is called a foul this often: at the rim (a layup or a dunk), a two-point jumper, a three. Chosen so a 20-minute
   *  game has about as many shooting fouls as a real one scaled to 20 minutes (roughly four or five a team). */
  FOUL_RIM_P: 0.2, FOUL_JUMPER_P: 0.04, FOUL_THREE_P: 0.015,
  /** A shot that was fouled goes in this share as often as it would have (the contact). */
  FOUL_MAKE_K: 0.45,
  /** A poke that does not get the ball gets the body this often (a reach-in). */
  REACH_FOUL_P: 0.015,
  /** The handler on a drive is "in" a defender inside this (m; bodies are kept 0.9 apart). core/Ref contactFoul then reads it with the
   *  game's own closing speed (core/ContactSystem FOUL_CLOSING_SPEED): a set defender is a charge, a moving one a block. The ref
   *  calls this share of them, and the same two bodies are not read again for CONTACT_COOL_SEC. */
  BODY_CONTACT_M: 1.0, CONTACT_CALL_P: 0.05, CONTACT_COOL_SEC: 1.5,
  /** A free throw goes in this often. A stand-in: at the line a person shoots on the meter (core/FreeThrows), an AI on its own roll. */
  FT_PCT: 0.75,
  /** owner 2026-12-26: 1 = an AI's THREE goes in by 5-on-5's own model (./threes: an open one about 40 % for a PRO); 0 = the shared
   *  3-a-side shot model, as before (a PRO's open three 81 %). Twos read the shared model either way. */
  FIVE_THREE_ON: 1,

  // ── rec-run slice (2026-12-29). BOTH SHIP 0: at 0 the game is the foundations game to the byte. ──
  /** 1 = passes are read by 5-on-5's own read (./passRead: a wider lane, against moving defenders); 0 = the 3-a-side read. */
  FIVE_PASS_ON: 0,
  /** The lane of that read (m): ./passRead FIVE_PASS.LANE_M, here so a probe can sweep it. */
  FIVE_PASS_LANE_M: FIVE_PASS.LANE_M,
  /** The longest a touch holds back a pass that read holds unsafe before it is thrown anyway (s): ./passRead FIVE_PASS.HOLD_MAX_SEC. */
  FIVE_PASS_HOLD_SEC: FIVE_PASS.HOLD_MAX_SEC,
  /** 1 = rec-run realism (./recRun: habits, help defence, shot selection, the walk-up); 0 = ten identical players, as before. */
  REC_RUN_ON: 0,
  /** 2026-12-29, SHIPS 0. 1 = the half-court offence for five (./halfCourt5: set up, move the ball round the perimeter, then whoever
   *  has it attacks); 0 = every touch is the 3-a-side handler brain's from the first second, as before. */
  FIVE_OFFENSE_ON: 0,
});
export type SimNumbers = { [K in keyof typeof SIM]: number };

export type ShotZone = 'rim' | 'paint' | 'mid' | 'corner3' | 'arc3';
/** A pass by what it was for: the throw-in, the outlet to the point, a pass ahead on the break, a half-court pass (the planner's). */
export type PassKind = 'inbound' | 'outlet' | 'ahead' | 'halfcourt';
/** What happened, as it happens (rec-run slice): `team` and `seat` say who. A listener cannot change the game. */
export type FiveEvent =
  | { t: 'possession'; team: Team }
  /** A field-goal attempt (a miss under a foul is not one, and is not told). `assist`: the passer's seat on a make off a catch, else −1. */
  | { t: 'shot'; team: Team; seat: number; zone: ShotZone; points: 2 | 3; made: boolean; fastBreak: boolean; fouled: boolean; assist: number }
  | { t: 'rebound'; team: Team; seat: number; offensive: boolean; offTheLine: boolean }
  /** `seat` −1: nobody had it (a throw-in never released). `by`: the defender's seat on a steal or a picked-off pass, else −1. */
  | { t: 'turnover'; team: Team; seat: number; kind: keyof FiveSimResult['turnovers']; by: number }
  | { t: 'foul'; team: Team; seat: number; on: number; rule: RuleId; foulOut: boolean }
  | { t: 'free_throw'; team: Team; seat: number; made: boolean }
  /** rec-run: a defender left his man to help on a drive; a pass was sent to a safer man by the 5-on-5 read. */
  | { t: 'help'; team: Team; seat: number }
  | { t: 'pass_redirect'; team: Team; seat: number }
  | { t: 'pass_held'; team: Team; seat: number }
  | { t: 'period_end'; period: number }
  | { t: 'final'; winner: Team | null; score: [number, number] };

export interface FiveSimOptions {
  seed: number;
  tier?: Tier;
  config?: Partial<FullCourtConfig>;
  /** Stop after this much simulated time whatever the game says (s). A game that hits it did NOT finish. */
  maxSimSec?: number;
  /** The two teams' builds, five each: who plays which position comes from them (./positions). Omitted: seat order (PG … C). The
   *  sim's bodies are equal whatever the builds (it has no ratings); only the line-up is read. */
  builds?: readonly [readonly PositionBuild[], readonly PositionBuild[]];
  /** Other SIM numbers for this run (a probe's before / after). */
  sim?: Partial<SimNumbers>;
  /** Told every FiveEvent as it happens (./boxScore). Changes nothing. */
  onEvent?: (e: FiveEvent) => void;
  /** rec-run (SIM.REC_RUN_ON): the ten players' habits, [team 0's five, team 1's five] by seat. Omitted: ./recRun recTeams(seed). */
  personas?: readonly [readonly RecPersona[], readonly RecPersona[]];
}
export interface FiveSimResult {
  seed: number;
  finished: boolean;
  winner: Team | null;
  score: [number, number];
  /** Game clock played (s; live-ball time), and simulated time with the dead balls (s). */
  clockSec: number; simSec: number; periods: number;
  possessions: number;
  pointsPerPossession: number;
  /** Possessions a minute of game clock, both teams together. */
  pace: number;
  turnovers: Record<Violation | 'steal' | 'intercepted' | 'offensive_foul', number>;
  /** The steals, by what the handler was doing: bringing it up, on the break, in his half-court move, set for a catch-and-shoot. */
  stealsIn: Record<'advance' | 'break' | 'plan' | 'cs', number>;
  /** Fouls called, by the handbook's rule, and each team's total. */
  fouls: Record<'shooting_foul' | 'and_one' | 'reach_in' | 'blocking_foul' | 'charge', number>;
  foulsTotal: number; teamFouls: [number, number];
  /** At the line: shots and makes, trips, the trips that came from the bonus (a foul not on a shot), boards off a missed last one. */
  freeThrows: { att: number; made: number; trips: number; bonusTrips: number };
  ftRebounds: { off: number; def: number };
  /** Players who reached six fouls (their seat went to an AI). */
  fouledOut: number;
  /** Each team's positions by build (the order the builds were given in), and what the game is worth to each team (./rec). */
  lineups: [Role[], Role[]];
  rewards: [RecResult | null, RecResult | null];
  shots: Record<ShotZone, { att: number; made: number }>;
  shotsTotal: number; makes: number; threesAtt: number;
  fastBreaks: number; fastBreakShare: number; fastBreakPoints: number;
  offRebounds: number; defRebounds: number;
  passes: number; screens: number; inbounds: number;
  /** The picked-off passes, by what the pass was for. */
  interceptedBy: Record<PassKind, number>;
  softLocks: number;
  /** The longest stretch with no whistle, no shot and no change of possession (s): the shot clock bounds it. */
  longestQuietSec: number;
  /** Seconds the eight-second count stood at when the ball crossed, mean (how close to the rule the break runs). */
  meanCrossSec: number;
}

const mkRng = (seed: number) => { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const d2 = (a: XZ, b: XZ): number => Math.hypot(a.x - b.x, a.z - b.z);
const RIM3 = new Vector3(RIM_LOCAL.x, RIM_HEIGHT_M, RIM_LOCAL.z);
const RIM_FLOOR = new Vector3(RIM_LOCAL.x, 0, RIM_LOCAL.z);
const FAR_BASELINE_LOCAL_Z = 2 * MID_LOCAL_Z - BASELINE_LOCAL_Z;

interface Body { team: Team; seat: number; role: Role; /** Which of his team's builds sits here. */ build: number; p: Vector3; mover: AiMover; def: DefenderBrain; off: TeammateBrain }

export function shotZone(local: XZ, style: 'dunk' | 'layup' | 'jumper'): ShotZone {
  if (style !== 'jumper') return 'rim';
  if (isThree(new Vector3(local.x, 0, local.z), RIM3)) return Math.abs(local.x) > 5.6 && local.z < RIM_LOCAL.z + 2.8 ? 'corner3' : 'arc3';
  return inLane(local) ? 'paint' : 'mid';
}

/** Play one whole game. Deterministic for a seed. */
export function simFiveOnFive(o: FiveSimOptions): FiveSimResult {
  const rng = mkRng(o.seed * 104729 + 31);
  const tier: Tier = o.tier ?? 'pro';
  const knobs = THREEV_TIER[tier];
  const DT = SIM.DT;
  const S: SimNumbers = { ...SIM, ...o.sim };
  const game = new FullCourtGame({ length: REC_LENGTH, firstBall: (rng() < 0.5 ? 0 : 1) as Team, ...o.config });
  const maxSimSec = o.maxSimSec ?? 3600;

  // the two planners (one a team: its habit lives across possessions, as the mode keeps one)
  const bodies: Body[] = [];
  const emit = (e: FiveEvent) => { if (o.onEvent) o.onEvent(e); };
  const fivePass = S.FIVE_PASS_ON >= 0.5, recOn = S.REC_RUN_ON >= 0.5, fiveOff = S.FIVE_OFFENSE_ON >= 0.5;
  const sets = [new FiveHalfCourt(), new FiveHalfCourt()];
  // THE 5-ON-5 PASS READ (./passRead): the defenders as the read wants them, each with the speed his body has now
  const bodyAt = new Map<XZ, Body>();   // a body's point is one object for the whole game: found by identity, then by place
  const moving = (ps: readonly XZ[]): MovingBody[] => ps.map((p) => {
    const b = bodyAt.get(p) ?? bodies.find((q) => q.p.x === p.x && q.p.z === p.z);
    return { x: p.x, z: p.z, vx: b ? b.mover.vel.x : 0, vz: b ? b.mover.vel.z : 0 };
  });
  /** Is the lane clear: 5-on-5's read when it is on, else the 3-a-side one (with the caller's half-width, as before). */
  const lane = (from: XZ, to: XZ, D: readonly XZ[], half?: number): boolean =>
    fivePass ? fiveSafe(from, to, D) : laneClear(from, to, D, half);
  /** The 5-on-5 read of one pass: to where the receiver will be when it arrives, against the defenders as they move. */
  const fiveSafe = (from: XZ, to: XZ, D: readonly XZ[]): boolean => {
    const [m] = moving([to]);
    return fivePassSafe(from, fiveLeadPoint(from, to, { x: m.vx, z: m.vz }, SIM.PASS_MPS), SIM.PASS_MPS, moving(D), S.FIVE_PASS_LANE_M);
  };
  const FIVE_READS: TeamReads = {
    cutOff, openness, KICK_OPEN_M, KICK_READ_FROM_K, KICK_READ_TO_K,
    laneClear: (from, to, D) => fiveSafe(from, to, D),
    kickTarget: (passer, mates, D) => fiveKickTarget(passer, moving(mates), moving(D), SIM.PASS_MPS, S.FIVE_PASS_LANE_M),
  };
  const reads: TeamReads = fivePass ? FIVE_READS : TEAM_READS;
  const plans = [new TeamOffense3v3(tier, reads, rng), new TeamOffense3v3(tier, reads, rng)];
  // REC-RUN (./recRun): who the ten are
  const personas = o.personas ?? recTeams(o.seed);
  const habit = (b: Body): RecPersona => personas[b.team][b.seat];
  let end: End = game.attackEndOf(game.offence);
  // WHO PLAYS WHERE: from the builds when they are given (./positions), else the seat order
  const five = (t: Team): readonly PositionBuild[] | null => (o.builds && o.builds[t].length >= 5 ? o.builds[t].slice(0, 5) : null);
  const seatsOf = [0, 1].map((t) => { const b = five(t as Team); return b ? seatsFromBuilds(b) : [0, 1, 2, 3, 4]; });
  for (const team of [0, 1] as Team[]) for (let seat = 0; seat < 5; seat++) {
    const role = ROLE_IDS[seat];
    // the tip: each team in its own half around the centre circle, in the current frame
    const own = team === game.offence ? MID_LOCAL_Z + 3 + seat * 0.6 : MID_LOCAL_Z - 3 - seat * 0.6;
    bodies.push({ team, seat, role, build: seatsOf[team][seat], p: new Vector3((seat - 2) * 2.2, 0, own), mover: new AiMover(SIM.RUN_MPS), def: new DefenderBrain(0, seat, rng), off: new TeammateBrain(0) });
  }
  for (const b of bodies) bodyAt.set(b.p, b);
  const teamOf = (t: Team): Body[] => bodies.filter((b) => b.team === t);

  const R: FiveSimResult = {
    seed: o.seed, finished: false, winner: null, score: [0, 0], clockSec: 0, simSec: 0, periods: 0, possessions: 0, pointsPerPossession: 0, pace: 0,
    turnovers: { shot_clock: 0, eight_seconds: 0, backcourt: 0, out_of_bounds: 0, five_seconds_inbound: 0, steal: 0, intercepted: 0, offensive_foul: 0 },
    stealsIn: { advance: 0, break: 0, plan: 0, cs: 0 },
    fouls: { shooting_foul: 0, and_one: 0, reach_in: 0, blocking_foul: 0, charge: 0 }, foulsTotal: 0, teamFouls: [0, 0],
    freeThrows: { att: 0, made: 0, trips: 0, bonusTrips: 0 }, ftRebounds: { off: 0, def: 0 }, fouledOut: 0,
    lineups: [0, 1].map((t) => { const b = five(t as Team); return b ? positionsFromBuilds(b) : [...ROLE_IDS]; }) as [Role[], Role[]],
    rewards: [null, null],
    shots: { rim: { att: 0, made: 0 }, paint: { att: 0, made: 0 }, mid: { att: 0, made: 0 }, corner3: { att: 0, made: 0 }, arc3: { att: 0, made: 0 } },
    shotsTotal: 0, makes: 0, threesAtt: 0, fastBreaks: 0, fastBreakShare: 0, fastBreakPoints: 0, offRebounds: 0, defRebounds: 0, passes: 0, screens: 0, inbounds: 0, interceptedBy: { inbound: 0, outlet: 0, ahead: 0, halfcourt: 0 },
    softLocks: 0, longestQuietSec: 0, meanCrossSec: 0,
  };
  const crossSecs: number[] = [];

  // ── the ball ──
  // (`null as …`: these are assigned inside the helpers below, which the compiler's flow analysis cannot see)
  let holder = null as Body | null;
  let flight = null as { from: Vector3; to: Vector3; to_: Body; t: number; T: number; kind: PassKind } | null;
  let shot = null as { t: number; T: number; make: boolean; rim: boolean; pts: number; by: Body; fb: boolean; zone: ShotZone; fouler: Body | null } | null;
  // ── the possession ──
  let possKey = -1, possAge = 0, defenceSet = false, marks: number[] = roleMarks(), switchT = 0, fbCounted = false, wasEstablished = false;
  let touch = null as { kind: 'advance' | 'break' | 'plan' | 'cs' | 'swing' | 'five'; t: number; /** rec-run: the man a 'swing' touch will pass to after its look. */ swingTo?: Body; tell?: 'dunk' | 'layup' | 'jumper' | null; assisted: boolean; gatherAt?: number; jumper?: Body | null; /** 5-on-5 pass read: how long this touch has held a pass back (s). */ heldSec?: number } | null;
  let screenIdx = -1, nextPoke = 0, pokeStun = 0, quiet = 0;
  // ── the dead ball ──
  let inbounder = null as Body | null, receiver = null as Body | null, deadT = 0, inboundT = 0;
  // ── the line ──
  let ftT = 0, ftNext = 0, contactCool = 0;
  // ── the box score's memory (rec-run slice; nothing below is read by the game) ──
  let lastPasser = null as Body | null, ballMan = null as Body | null, ftShooter = null as Body | null;
  // ── rec-run: who will help and who will sprint back this possession (each man's habit, rolled as the possession starts) ──
  let willHelp: boolean[] = [true, true, true, true, true], sprintsBack: boolean[] = [true, true, true, true, true], helpTold = -1, swings = 0;

  const mark = () => { quiet = 0; };
  const stateNow = (): BallState => game.state;
  const turnFrame = (to: End) => {
    if (to === end) return;
    for (const b of bodies) { b.p.x = -b.p.x; b.p.z = 2 * MID_LOCAL_Z - b.p.z; b.mover.vel.x = -b.mover.vel.x; b.mover.vel.z = -b.mover.vel.z; }
    if (flight) for (const v of [flight.from, flight.to]) { v.x = -v.x; v.z = 2 * MID_LOCAL_Z - v.z; }
    end = to;
  };
  const ballAt = (): Vector3 => {
    if (flight) return flight.from.add(flight.to.subtract(flight.from).scale(Math.min(1, flight.t / flight.T)));
    if (shot) return shot.by.p.add(RIM_FLOOR.subtract(shot.by.p).scale(Math.min(1, shot.t / shot.T)));
    return holder ? holder.p : RIM_FLOOR;
  };
  const moveTo = (b: Body, target: XZ, sprint = false) => {
    const dx = target.x - b.p.x, dz = target.z - b.p.z, l = Math.hypot(dx, dz);
    // ease in: the wish shrinks inside the last metre so he stops ON the spot
    const top = (sprint ? SIM.RUN_MPS * 1.3 : SIM.RUN_MPS) * Math.min(1, l / 1.0);
    const st = b.mover.track(DT, l > 0.05 ? { x: (dx / l) * top, z: (dz / l) * top } : { x: 0, z: 0 });
    b.p.addInPlace(st.vel.scale(DT));
  };

  /** A new possession's brains and marks (called when the rules' possession count moves). */
  const newPossession = () => {
    const A = teamOf(game.offence), D = teamOf(game.defence);
    for (const a of A) {
      const s = halfCourtSpot(a.role, 1);
      a.off = new TeammateBrain(Math.atan2(s.x - RIM_LOCAL.x, s.z - RIM_LOCAL.z), d2(s, RIM_LOCAL));
      a.off.cutLevel = CUT_LEVEL[tier];
      if (S.ROLE_SPOTS_ON) a.off.spaces = false;   // hold the ROLE's spot (see the header): the 3v3 ring is inside the arc
    }
    marks = roleMarks();
    for (const d of D) d.def = new DefenderBrain(0, marks[d.seat], rng);
    plans[game.offence].beginPossession();
    if (fiveOff) sets[game.offence].beginPossession(rng());
    possAge = 0; defenceSet = false; switchT = 0; fbCounted = false; wasEstablished = false; screenIdx = -1; pokeStun = 0;
    nextPoke = 0.5 + rng() * 0.9;
    touch = { kind: 'advance', t: 0, assisted: false };
    R.possessions++;
    lastPasser = null; helpTold = -1; swings = 0;
    if (recOn) { willHelp = D.map((d) => rng() < habit(d).helps); sprintsBack = D.map((d) => rng() < habit(d).getsBack); }
    emit({ t: 'possession', team: game.offence });
    mark();
  };
  const syncPossession = () => {
    const key = game.possessions[0] + game.possessions[1];
    if (key !== possKey) { possKey = key; turnFrame(game.attackEndOf(game.offence)); newPossession(); }
  };

  const startTouch = (fresh: boolean) => {
    const A = teamOf(game.offence), D = teamOf(game.defence).map((b) => b.p), H = holder!;
    const onBall = D.reduce((m, p) => Math.min(m, d2(p, H.p)), Infinity);
    const letsFly = !fresh && (recOn ? recShoots(H, rng()) : catchAndShoot(openness(H.p, D), d2(H.p, RIM_FLOOR), knobs, rng()));
    if (letsFly) { touch = { kind: 'cs', t: 0, assisted: true }; return; }
    // THE HALF-COURT OFFENCE FOR FIVE (./halfCourt5): while the possession is still moving the ball, he holds it and looks
    if (fiveOff && sets[game.offence].moving(game.shotClock) && d2(H.p, RIM_FLOOR) >= 4.5) {
      sets[game.offence].beginTouch(fiveView(H), rng());
      touch = { kind: 'five', t: 0, assisted: !fresh }; return;
    }
    // rec-run KEEP IT MOVING (./recRun): no shot off the catch, so often he looks and swings it on (the 'swing' touch below)
    if (recOn && !fiveOff && !fresh && swings < REC.SWING_MAX && game.shotClock > REC.SWING_MIN_CLOCK_SEC) {
      const others = A.filter((a) => a !== H);
      const to = recSwingStart({ persona: habit(H), roll: rng(), mates: others.map((a) => ({ open: openness(a.p, D), distToRim: d2(a.p, RIM_FLOOR), safe: a !== lastPasser && lane(H.p, a.p, D) })) }, REC.SWING_AGAIN_P);
      if (to >= 0) { touch = { kind: 'swing', t: 0, assisted: true, swingTo: others[to] }; return; }
    }
    plans[game.offence].beginTouch({ fresh, intent: driveIntent({ defenderSet: onBall > 1.4, aggression: 1, roll: rng }) });
    touch = { kind: 'plan', t: 0, assisted: !fresh }; screenIdx = -1;
    for (const a of A) if (a.off.job === 'screen') a.off.setJob('space');
  };

  /** What the half-court offence for five is shown (./halfCourt5): the other four in seat order, the defenders, who passed to him. */
  const fiveView = (H: Body): FiveOffView => {
    const others = teamOf(game.offence).filter((a) => a !== H), Dp = teamOf(game.defence).map((b) => b.p);
    return {
      handler: H.p, handlerId: H.seat, defenders: moving(Dp), shotClock: game.shotClock, passMps: SIM.PASS_MPS, from: lastPasser ? others.indexOf(lastPasser) : -1,
      mates: moving(others.map((a) => a.p)).map((m, i) => ({ ...m, open: openness(others[i].p, Dp), distToRim: d2(others[i].p, RIM_FLOOR), front: others[i].p.z < MID_LOCAL_Z - 1.5, id: others[i].seat })),
    };
  };
  /** The planner (the 3-a-side handler brain) takes this touch: the attack. */
  const startAttack = (H: Body, fresh: boolean, assisted: boolean) => {
    const D = teamOf(game.defence).map((b) => b.p);
    plans[game.offence].beginTouch({ fresh, intent: driveIntent({ defenderSet: Math.min(...D.map((p) => d2(p, H.p))) > 1.4, aggression: 1, roll: rng }) });
    touch = { kind: 'plan', t: 0, assisted }; screenIdx = -1;
    for (const a of teamOf(game.offence)) if (a.off.job === 'screen') a.off.setJob('space');
  };

  /** rec-run SHOT SELECTION off the catch (./recRun recTakesShot): the shot as it stands now, by what it is worth. */
  const recShoots = (H: Body, roll: number): boolean => {
    const Ds = teamOf(game.defence), range = d2(H.p, RIM_FLOOR);
    const zone = shotZone(H.p, 'jumper'), three = zone === 'corner3' || zone === 'arc3';
    const c = contestOn(Ds.map((m) => ({ dist: d2(m.p, H.p), facingCos: 1, handUp: false, jumpAge: Infinity, closeMps: closingSpeed(m.p, m.mover.vel, H.p) })));
    const make = fiveAiMake(tier, 'jumper', three, c.contest, range, S.FIVE_THREE_ON >= 0.5);
    // the half-court offence for five is patient while it is still moving the ball (./halfCourt5 FIVE_OFF.PATIENT_BAR)
    const p = habit(H), persona = fiveOff && sets[game.offence].moving(game.shotClock) ? { ...p, shotBar: p.shotBar + FIVE_OFF.PATIENT_BAR } : p;
    return recTakesShot({ make, points: three ? 3 : 2, distToRim: range, shotClock: game.shotClock, persona, roll });
  };

  const throwTo = (to: Body, kind: PassKind) => {
    const from = holder!; lastPasser = from;
    const v = to.mover.vel; let at = to.p.clone();
    for (let k = 0; k < 3; k++) { const T = d2(from.p, at) / SIM.PASS_MPS; at = new Vector3(to.p.x + v.x * T, 0, to.p.z + v.z * T); }
    flight = { from: from.p.clone(), to: at, to_: to, t: 0, T: Math.max(0.05, d2(from.p, at) / SIM.PASS_MPS), kind };
    holder = null; R.passes++; mark();
  };

  /** The gather is seen: the nearest defender inside range will go up SIM.JUMP_AFTER_SEC later (the contest's jump). */
  const noteGather = () => {
    if (!touch || touch.gatherAt !== undefined || !holder) return;
    const near = teamOf(game.defence).reduce((m, b) => (d2(b.p, holder!.p) < d2(m.p, holder!.p) ? b : m));
    touch.gatherAt = touch.t; touch.jumper = d2(near.p, holder.p) < SIM.JUMP_RANGE_M ? near : null;
  };
  const release = (style: 'dunk' | 'layup' | 'jumper', fb: boolean) => {
    const sh = holder!, D = teamOf(game.defence);
    const jumper = touch?.jumper ?? null, up = touch && touch.gatherAt !== undefined ? touch.t - touch.gatherAt - SIM.JUMP_AFTER_SEC : -1;
    const zone = shotZone(sh.p, style);
    const range = d2(sh.p, RIM_FLOOR);
    const three = zone === 'corner3' || zone === 'arc3';
    let pct: number;
    if (style === 'dunk') pct = DUNK_PCT.dunk;
    else {
      const c = contestOn(D.map((m) => ({ dist: d2(m.p, sh.p), facingCos: 1, handUp: false, jumpAge: m === jumper && up >= 0 ? up : Infinity, closeMps: closingSpeed(m.p, m.mover.vel, sh.p) })));
      // owner 2026-12-26: an AI's THREE is 5-on-5's own make model on this same contest (./threes); a two is the shared model's number
      pct = fiveAiMake(tier, style, three, c.contest, range, S.FIVE_THREE_ON >= 0.5);
    }
    // THE CONTACT ON THE SHOT (SIM): the nearest defender, close enough at the release, is sometimes called for it
    let fouler: Body | null = null;
    if (S.FOULS_ON) {
      const near = D.reduce((m, b) => (d2(b.p, sh.p) < d2(m.p, sh.p) ? b : m));
      const p = d2(near.p, sh.p) > S.FOUL_CONTACT_M ? 0 : style !== 'jumper' ? S.FOUL_RIM_P : three ? S.FOUL_THREE_P : S.FOUL_JUMPER_P;
      if (p > 0 && rng() < p) fouler = near;
    }
    const make = rng() < (fouler ? pct * S.FOUL_MAKE_K : pct);
    // a shot missed under a foul is not a field-goal attempt (the box score's rule): the line settles it
    if (!fouler || make) { R.shots[zone].att++; R.shotsTotal++; if (three) R.threesAtt++; }
    if (fb && !fbCounted) { fbCounted = true; R.fastBreaks++; }
    game.shotReleased();
    const assist = make && touch?.assisted && lastPasser && lastPasser.team === sh.team && lastPasser !== sh ? lastPasser.seat : -1;
    if (!fouler || make) emit({ t: 'shot', team: sh.team, seat: sh.seat, zone, points: three ? 3 : 2, made: make, fastBreak: fb, fouled: !!fouler, assist });
    shot = { t: 0, T: style === 'jumper' ? SIM.JUMPER_AIR_SEC + range * SIM.JUMPER_AIR_PER_M : SIM.RIM_AIR_SEC, make, rim: make || rng() < SIM.MISS_HITS_RIM, pts: three ? 3 : 2, by: sh, fb, zone, fouler };
    holder = null; touch = null; mark();
  };

  const setupDead = (spot: InboundSpot | null) => {
    holder = null; flight = null; shot = null; touch = null; deadT = 0; inboundT = 0;
    if (!spot || game.over) { inbounder = null; receiver = null; return; }
    syncPossession();
    const A = teamOf(game.offence);
    const at = toHalf(end, spot.stand);
    // the nearest man who is not the point takes it out; the point comes to meet it
    inbounder = A.filter((b) => b.seat !== 0).reduce((m, b) => (d2(b.p, at) < d2(m.p, at) ? b : m));
    receiver = A[0];
    touch = null;
  };

  /** The line: the shooter on the stripe, the lane places filled (./fouls freeThrowLineUp), the rest behind the line. Bodies are
   *  PLACED (a sim has nobody to watch them walk); the trip then takes the line routine's own beats (core/FreeThrows FT_TIMING). */
  const setupLine = (shooterSeat: number) => {
    holder = null; flight = null; shot = null; touch = null; inbounder = null; receiver = null;
    syncPossession();
    const L = freeThrowLineUp(), A = teamOf(game.offence), D = teamOf(game.defence);
    const shooter = A[shooterSeat] ?? A[0];
    const put = (b: Body, at: XZ) => { b.p.x = at.x; b.p.z = at.z; b.mover.stop(); };
    put(shooter, L.shooter); ftShooter = shooter;
    // the bigs take the lane: the offence's two biggest others, the defence's centre and power forward nearest the rim
    const offOthers = A.filter((b) => b !== shooter).sort((p, q) => q.seat - p.seat), defBig = [...D].sort((p, q) => q.seat - p.seat);
    const laneOff = L.lane.filter((s) => s.team === 'offence'), laneDef = L.lane.filter((s) => s.team === 'defence');
    const backOff = L.back.filter((s) => s.team === 'offence'), backDef = L.back.filter((s) => s.team === 'defence');
    offOthers.forEach((b, i) => put(b, (i < laneOff.length ? laneOff[i] : backOff[(i - laneOff.length) % backOff.length]).at));
    defBig.forEach((b, i) => put(b, (i < laneDef.length ? laneDef[i] : backDef[(i - laneDef.length) % backDef.length]).at));
    ftT = 0; ftNext = FT_TIMING.setupSec + FT_TIMING.routineSec + FT_TIMING.setSec;
  };

  const whistles = (ws: Whistle[]) => {
    for (const w of ws) {
      mark();
      if (w.t === 'foul') {
        R.fouls[w.rule as keyof FiveSimResult['fouls']]++; R.foulsTotal++;
        emit({ t: 'foul', team: w.by, seat: w.seat, on: w.on, rule: w.rule, foulOut: ws.some((x) => x.t === 'foul_out' && x.team === w.by && x.seat === w.seat) });
        if (w.kind === 'offensive') { R.turnovers.offensive_foul++; emit({ t: 'turnover', team: w.by, seat: w.seat, kind: 'offensive_foul', by: -1 }); }
        if (w.shots > 0) { R.freeThrows.trips++; if (w.bonus) R.freeThrows.bonusTrips++; setupLine(w.on); }
        else setupDead(game.over ? null : w.spot);
      }
      else if (w.t === 'foul_out') R.fouledOut++;
      else if (w.t === 'free_throw') { emit({ t: 'free_throw', team: w.by, seat: ftShooter ? ftShooter.seat : w.seat, made: w.made }); if (w.last && w.made) setupDead(game.over ? null : w.spot); }
      else if (w.t === 'violation') { R.turnovers[w.kind]++; emit({ t: 'turnover', team: w.by, seat: ballMan && ballMan.team === w.by ? ballMan.seat : -1, kind: w.kind, by: -1 }); setupDead(w.spot); }
      else if (w.t === 'made') { setupDead(game.over ? null : w.spot); }
      else if (w.t === 'period_end') { R.periods = w.period; emit({ t: 'period_end', period: w.period }); setupDead(game.spot); }
      else if (w.t === 'game_over') { R.finished = true; R.winner = w.winner; holder = null; flight = null; shot = null; emit({ t: 'final', winner: w.winner, score: [game.score[0], game.score[1]] }); }
    }
  };

  /** A foul by `by` on `on` (the handbook's rule): the rules count it and say what it is worth. */
  const callFoul = (by: Body, on: Body, rule: RuleId, shot?: { made: boolean; three: boolean }, points?: number) => {
    whistles(game.foul({ by: by.team, seat: by.seat, on: on.seat, rule, shot, points, at: toWorld(end, on.p) }));
  };

  /** THE BOARD: the ball comes down near the rim; the nearest man gets it, a defender's inside position counting for more. */
  const board = (offTheLine: boolean) => {
    const a = rng() * Math.PI - Math.PI / 2, r = SIM.BOARD_MIN_M + rng() * SIM.BOARD_SPREAD_M;
    const land = { x: RIM_LOCAL.x + Math.sin(a) * r, z: Math.max(BASELINE_LOCAL_Z + 0.4, RIM_LOCAL.z + Math.cos(a) * r) };
    let total = 0; const w = bodies.map((b) => { const k = 1 / Math.pow(0.6 + d2(b.p, land), 2) * (b.team === game.defence ? SIM.BOARD_DEF_EDGE : 1) * (recOn ? habit(b).boards : 1); total += k; return k; });
    let roll = rng() * total, who = bodies[0];
    for (let i = 0; i < bodies.length; i++) { roll -= w[i]; if (roll <= 0) { who = bodies[i]; break; } }
    const offensive = who.team === game.offence;
    if (offTheLine) { if (offensive) R.ftRebounds.off++; else R.ftRebounds.def++; }
    else if (offensive) R.offRebounds++; else R.defRebounds++;
    holder = who; mark(); lastPasser = null;
    emit({ t: 'rebound', team: who.team, seat: who.seat, offensive, offTheLine });
    whistles(game.rebound(who.team, toWorld(end, who.p)));
    if (game.state !== 'live') return;
    if (offensive) startTouch(false);
    else syncPossession();
  };

  const separate = (except: Body | null) => {
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i].p, b = bodies[j].p; const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
      if (d < SIM.HARD_GAP_M && d > 1e-4) { const push = (SIM.HARD_GAP_M - d) / 2; a.x += dx / d * push; a.z += dz / d * push; b.x -= dx / d * push; b.z -= dz / d * push; }
    }
    // everyone but the man with the ball (and the inbounder) is kept on the floor; the handler can step out, and that is a turnover
    for (const b of bodies) {
      if (b === except || b === inbounder) continue;
      b.p.x = Math.max(-HALF_WIDTH_M + 0.3, Math.min(HALF_WIDTH_M - 0.3, b.p.x));
      b.p.z = Math.max(BASELINE_LOCAL_Z + 0.3, Math.min(FAR_BASELINE_LOCAL_Z - 0.3, b.p.z));
    }
  };

  /** The defence this frame: getting back until it is set, then man to man with the rim protector dropped. */
  const defend = (B: Vector3, handlerSeat: number) => {
    const A = teamOf(game.offence).map((b) => b.p), Ds = teamOf(game.defence), D = Ds.map((b) => b.p);
    if (!defenceSet && (defenceIsSet(D, B, 1) && B.z < MID_LOCAL_Z + 2 || B.z < PICKUP_Z_M - 1.5)) defenceSet = true;
    if (!defenceSet) {
      const jobs = getBackAssignments(D, A, B, handlerSeat);
      Ds.forEach((d, i) => moveTo(d, jobs[i].target, recOn ? sprintsBack[i] : true));
      return;
    }
    // rec-run HELP DEFENCE (./recRun recHelp): the ball-handler has beaten his man on a drive; the nearest willing man steps over
    let helper = -1, helpSpot: XZ | null = null;
    if (recOn && handlerSeat >= 0 && holder) {
      const onBall = marks.indexOf(handlerSeat);
      const h = recHelp({ ball: B, ballVel: holder.mover.vel, defenders: D, onBall, willing: willHelp });
      if (h) { helper = h.helper; helpSpot = h.spot; if (helpTold !== helper) { helpTold = helper; emit({ t: 'help', team: game.defence, seat: Ds[helper].seat }); } }
    }
    switchT += DT;
    if (switchT >= 0.5) { switchT = 0; const m = scramSwitch(marks, D, A); if (m !== marks) { marks = m; Ds.forEach((d, i) => d.def.setMark(marks[i])); } }
    Ds.forEach((d, i) => {
      const mk = A[marks[i]];
      if (i === helper && helpSpot) { moveTo(d, helpSpot, true); return; }
      // THE RIM PROTECTOR: the centre drops into the paint while his own man is away from the rim and does not have the ball
      if (d.role === 'C' && mk && marks[i] !== handlerSeat && d2(mk, RIM_LOCAL) > SIM.DROP_WHEN_MARK_M) { moveTo(d, rimProtectorSpot(B)); return; }
      const it = d.def.decide(DT, d.p, B, RIM3, D, A);
      d.mover.observe(d.p, DT);
      const st = d.mover.stepIntent(DT, it); d.p.addInPlace(st.vel.scale(DT));
    });
  };

  /** The offence off the ball: lanes while the ball comes up, the brains' cuts and screens at the role's spot once it is over. */
  const offBall = (B: Vector3, handler: Body | null, running: boolean, meet: { who: Body; to: XZ }[] | null = null) => {
    const A = teamOf(game.offence), Ap = A.map((b) => b.p), D = teamOf(game.defence).map((b) => b.p);
    for (const a of A) {
      if (a === handler || a === inbounder) continue;
      const m5 = meet ? meet.find((m) => m.who === a) : undefined;
      if (m5) { moveTo(a, m5.to); continue; }   // the half-court offence for five: he gets open for the ball
      if (running) {
        // whoever has the ball runs the point's lane; the point (if it is not him) takes the lane the handler left
        const role = handler && handler.role !== 'PG' && a.role === 'PG' ? handler.role : a.role;
        moveTo(a, offenceSpot(role, B), true);
      } else {
        const it = a.off.decide(DT, a.p, B, RIM3, Ap, D);
        a.mover.observe(a.p, DT);
        const st = a.mover.stepIntent(DT, it); a.p.addInPlace(st.vel.scale(DT));
      }
    }
  };

  // ── the game ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
  setupDead(game.tipOff(game.cfg.firstBall));
  let t = 0;
  for (; t < maxSimSec && !game.over; t += DT) {
    quiet += DT; if (quiet > R.longestQuietSec) R.longestQuietSec = quiet;

    // ── DEAD BALL: the inbounder walks to the spot ──
    if (game.state === 'dead') {
      deadT += DT;
      const spot = game.spot!;
      const stand = toHalf(end, spot.stand);
      if (inbounder) {
        const dx = stand.x - inbounder.p.x, dz = stand.z - inbounder.p.z, l = Math.hypot(dx, dz);
        const step = Math.min(l, SIM.RUN_MPS * DT);
        if (l > 1e-6) { inbounder.p.x += dx / l * step; inbounder.p.z += dz / l * step; }
        inbounder.mover.stop();
        if (l < 0.3 || deadT > SIM.DEAD_WATCHDOG_SEC) {
          if (l >= 0.3) { R.softLocks++; inbounder.p.x = stand.x; inbounder.p.z = stand.z; }
          holder = inbounder; game.readyInbound(); inboundT = 0;
        }
      }
      const B = new Vector3(stand.x, 0, stand.z);
      offBall(B, receiver, true);
      if (receiver) moveTo(receiver, meetPoint(stand), true);
      defend(B, -1);
      separate(null);
      continue;
    }

    // ── THE THROW-IN ──
    if (game.state === 'inbound') {
      const stand = toHalf(end, game.spot!.stand);
      const B = ballAt();
      if (!flight) {
        inboundT += DT;
        const meet = meetPoint(stand);
        moveTo(receiver!, meet, true);
        const Dp = teamOf(game.defence).map((b) => b.p);
        const open = lane(holder!.p, receiver!.p, Dp);
        if ((d2(receiver!.p, meet) < 1.5 && open) || inboundT >= SIM.INBOUND_THROW_BY_SEC) { throwTo(receiver!, 'inbound'); R.inbounds++; }
        else whistles(game.tick(DT, { ball: toWorld(end, stand), status: 'held' }));
      }
      if (flight && game.state === 'inbound') {
        flight.t += DT;
        const b = ballAt();
        const thief = flight.t > 0.12 ? teamOf(game.defence).find((m) => d2(m.p, b) < SWING_PICK_M) : undefined;
        if (thief) { R.turnovers.intercepted++; R.interceptedBy[flight.kind]++; emit({ t: 'turnover', team: (1 - thief.team) as Team, seat: lastPasser ? lastPasser.seat : -1, kind: 'intercepted', by: thief.seat }); flight = null; holder = thief; game.inboundTouched(thief.team, toWorld(end, thief.p)); inbounder = null; syncPossession(); touch = { kind: 'advance', t: 0, assisted: false }; }
        else if (flight.t >= flight.T) { const to = flight.to_; flight = null; holder = to; to.p.x = b.x; to.p.z = b.z; game.inboundTouched(to.team, toWorld(end, to.p)); touch = { kind: 'advance', t: 0, assisted: false }; }
      }
      const after = stateNow();   // (the calls above move the state: read it afresh)
      if (after !== 'dead') { offBall(B, receiver, true); defend(B, -1); separate(holder); }
      if (after === 'live') inbounder = null;
      continue;
    }

    // ── THE LINE: one free throw a beat; a miss of the last one is rebounded ──
    if (game.state === 'freeThrows') {
      ftT += DT;
      if (ftT >= ftNext) {
        const made = rng() < S.FT_PCT;
        R.freeThrows.att++; if (made) R.freeThrows.made++;
        ftNext = ftT + FT_TIMING.resultSec + FT_TIMING.routineSec + FT_TIMING.setSec;
        whistles(game.freeThrow(made));
        if (stateNow() === 'live') board(true);
      }
      continue;
    }

    // ── LIVE ──
    syncPossession();
    possAge += DT; pokeStun = Math.max(0, pokeStun - DT);
    const A = teamOf(game.offence), Ds = teamOf(game.defence);
    const B = ballAt();
    let status: BallStatus = holder ? 'held' : flight ? 'pass' : shot ? 'shot' : 'loose';

    if (shot) {
      shot.t += DT;
      offBall(B, null, false); defend(B, -1); separate(null);
      if (shot.t >= shot.T) {
        const s = shot; shot = null;
        if (s.fouler) {
          // FOULED ON THE SHOT: the basket counts if it went in (the rules add it), then the line
          if (s.make) { R.makes++; R.shots[s.zone].made++; if (s.fb) R.fastBreakPoints += s.pts; }
          callFoul(s.fouler, s.by, shootingFoulRule(s.make), { made: s.make, three: s.pts === 3 }, s.pts);
          continue;
        }
        if (s.make) {
          R.makes++; R.shots[s.zone].made++; if (s.fb) R.fastBreakPoints += s.pts;
          whistles(game.made(s.pts, rng() < 0.5 ? -1 : 1));
          continue;
        }
        if (s.rim) game.rimTouch();
        board(false);
        if (stateNow() !== 'live') continue;
      }
      whistles(game.tick(DT, { ball: toWorld(end, B), status: 'shot' }));
      continue;
    }

    if (flight) {
      flight.t += DT;
      const b = ballAt();
      offBall(b, null, touch?.kind === 'advance' || touch?.kind === 'break'); defend(b, -1); separate(null);
      const thief = flight.t > 0.12 ? Ds.find((m) => d2(m.p, b) < SWING_PICK_M) : undefined;
      if (thief) { R.turnovers.intercepted++; R.interceptedBy[flight.kind]++; emit({ t: 'turnover', team: (1 - thief.team) as Team, seat: lastPasser ? lastPasser.seat : -1, kind: 'intercepted', by: thief.seat }); flight = null; holder = thief; game.turnover(thief.team); syncPossession(); continue; }
      if (flight.t >= flight.T) {
        const to = flight.to_, was = touch?.kind; flight = null;
        to.p.x = b.x; to.p.z = b.z; holder = to;
        if (was === 'advance' || was === 'break') touch = { kind: was, t: 0, assisted: true }; else startTouch(false);
      }
      whistles(game.tick(DT, { ball: toWorld(end, b), status: holder ? 'held' : 'pass' }));
      continue;
    }

    const H = holder!; ballMan = H;
    if (!touch) touch = { kind: 'advance', t: 0, assisted: false };
    touch.t += DT;
    const Dp = Ds.map((b) => b.p);
    const back = Dp.filter((p) => p.z < H.p.z - 0.5).length;
    // THE BREAK: a possession won live, still young, with the defence not back
    if ((touch.kind === 'advance') && game.liveStart && possAge < SIM.BREAK_WINDOW_SEC && back <= SIM.BREAK_MAX_BACK && H.p.z < MID_LOCAL_Z + 4) touch.kind = 'break';
    if (touch.kind === 'break' && (back > SIM.BREAK_MAX_BACK || possAge >= SIM.BREAK_WINDOW_SEC)) touch.kind = 'advance';
    let phase: 'drive' | 'gather' | 'check' = 'drive', exposure: number | undefined;

    if (touch.kind === 'advance') {
      // BRING IT UP: the point's lane; a big who has it gives it to the point when the lane is clear
      const pg = A[0];
      if (H !== pg && H.role !== 'SG' && touch.t > 0.4 && d2(pg.p, H.p) < 12 && d2(pg.p, H.p) > 2.5 && openness(pg.p, Dp) > 2 && lane(H.p, pg.p, Dp, 1.2)) { throwTo(pg, 'outlet'); offBall(B, null, true); defend(B, -1); separate(null); whistles(game.tick(DT, { ball: toWorld(end, B), status: 'pass' })); continue; }
      const tx = H.p.x * 0.5, tz = BREAK_ENDS_Z_M - 0.6;
      const dx = tx - H.p.x, dz = tz - H.p.z, l = Math.hypot(dx, dz) || 1;
      H.mover.observe(H.p, DT);
      // rec-run: after a make or a whistle it is walked up; a ball won live is still run
      const upMps = recOn && !game.liveStart ? REC.WALK_UP_MPS : SIM.ADVANCE_MPS;
      const st = H.mover.track(DT, { x: dx / l * upMps, z: dz / l * upMps }); H.p.addInPlace(st.vel.scale(DT));
      offBall(B, H, true);
      if (H.p.z <= BREAK_ENDS_Z_M) {
        // rec-run MOVE IT FIRST (./recRun recSwingStart): often the man who brought it up gives it to an open man, who plays
        const others = recOn && !fiveOff ? A.filter((a) => a !== H) : [];
        const to = recOn && !fiveOff ? recSwingStart({ persona: habit(H), roll: rng(), mates: others.map((a) => ({ open: openness(a.p, Dp), distToRim: d2(a.p, RIM_FLOOR), safe: a.p.z < MID_LOCAL_Z - 1.5 && lane(H.p, a.p, Dp) })) }) : -1;   // (never back over the centre line)
        if (to >= 0) { swings++; touch = { kind: 'plan', t: 0, assisted: false }; throwTo(others[to], 'halfcourt'); defend(B, -1); separate(null); whistles(game.tick(DT, { ball: toWorld(end, B), status: 'pass' })); continue; }
        startTouch(true);
      }
    } else if (touch.kind === 'break') {
      // RUN: straight at the rim; a man well ahead with a clear lane gets it; finish at the rim
      const ahead = A.filter((a) => a !== H && d2(a.p, RIM_FLOOR) < d2(H.p, RIM_FLOOR) - SIM.BREAK_AHEAD_M && a.p.z < MID_LOCAL_Z && openness(a.p, Dp) > 1.5 && lane(H.p, a.p, Dp))
        .sort((p, q) => d2(p.p, RIM_FLOOR) - d2(q.p, RIM_FLOOR))[0];
      if (ahead && touch.t > 0.3 && H.p.z < MID_LOCAL_Z + 2) { throwTo(ahead, 'ahead'); offBall(B, null, true); defend(B, -1); separate(null); whistles(game.tick(DT, { ball: toWorld(end, B), status: 'pass' })); continue; }
      const dx = RIM_FLOOR.x - H.p.x, dz = RIM_FLOOR.z + 0.6 - H.p.z, l = Math.hypot(dx, dz) || 1;
      H.mover.observe(H.p, DT);
      const st = H.mover.track(DT, { x: dx / l * SIM.BREAK_MPS, z: dz / l * SIM.BREAK_MPS }); H.p.addInPlace(st.vel.scale(DT));
      offBall(B, H, true);
      if (d2(H.p, RIM_FLOOR) <= SIM.BREAK_FINISH_M) { const near = Math.min(...Dp.map((p) => d2(p, H.p))); defend(B, H.seat); separate(H); release(near > 1.6 && rng() < 0.55 ? 'dunk' : 'layup', true); whistles(game.tick(DT, { ball: toWorld(end, B), status: 'shot' })); continue; }
    } else if (touch.kind === 'five') {
      // THE HALF-COURT OFFENCE FOR FIVE: he holds it (a held ball is not a dribble: the poke cannot take it), the man he is looking
      // at comes to the ball, and it is swung when the lane is safe; else whoever has it attacks
      phase = 'check';
      const others = A.filter((a) => a !== H);
      const st5 = sets[game.offence].step(DT, fiveView(H));
      H.mover.stop();
      offBall(B, H, false, st5.act === 'hold' ? st5.meet.map((m) => ({ who: others[m.idx], to: m.to })) : null);
      if (st5.act === 'pass') { const was = touch.assisted; touch = { kind: 'plan', t: 0, assisted: was }; throwTo(others[st5.to], 'halfcourt'); defend(B, -1); separate(null); whistles(game.tick(DT, { ball: toWorld(end, B), status: 'pass' })); continue; }
      if (st5.act === 'attack') startAttack(H, true, touch.assisted);
    } else if (touch.kind === 'swing') {
      // rec-run: he holds it a beat to look, then swings it on if the lane is still there; if it has closed, he plays
      phase = 'check';
      offBall(B, H, false);
      if (touch.t >= REC.SWING_BEAT_SEC) {
        const to = touch.swingTo!;
        if (lane(H.p, to.p, Dp)) { swings++; touch = { kind: 'plan', t: 0, assisted: true }; throwTo(to, 'halfcourt'); defend(B, -1); separate(null); whistles(game.tick(DT, { ball: toWorld(end, B), status: 'pass' })); continue; }
        plans[game.offence].beginTouch({ fresh: false, intent: driveIntent({ defenderSet: Math.min(...Dp.map((p) => d2(p, H.p))) > 1.4, aggression: 1, roll: rng }) });
        touch = { kind: 'plan', t: 0, assisted: true }; screenIdx = -1;
        for (const a of A) if (a.off.job === 'screen') a.off.setJob('space');
      }
    } else if (touch.kind === 'cs') {
      phase = touch.t >= 0.15 ? 'gather' : 'check';
      if (phase === 'gather') noteGather();
      offBall(B, H, false);
      if (touch.t >= 0.35 + 0.15) { defend(B, H.seat); separate(H); release('jumper', false); whistles(game.tick(DT, { ball: toWorld(end, B), status: 'shot' })); continue; }
    } else {
      const plan = plans[game.offence];
      const others = A.filter((a) => a !== H);
      const view = { handler: H.p, handlerVel: H.mover.vel, mates: others.map((a) => a.p), defenders: Dp, rim: RIM_FLOOR,
        screen: screenIdx >= 0 && others[screenIdx] ? { idx: screenIdx, phase: others[screenIdx].off.screen.phase, at: others[screenIdx].p } : null,
        mateCutting: others.map((a) => a.off.job === 'cut') };
      H.mover.observe(H.p, DT);
      const s = plan.step(DT, view);
      if (s.callScreen >= 0 && others[s.callScreen]) { screenIdx = s.callScreen; R.screens++; others[screenIdx].off.setJob('screen'); }
      // 5-ON-5 PASS READ: a pass the brain chose by a road that does not ask the read (a cutter, the roll man) goes to a safer open
      // man when there is one; with none the ball is HELD, for at most S.FIVE_PASS_HOLD_SEC a touch, and then thrown as called (the
      // hold is bounded, so the read cannot stall a possession).
      let target = s.pass >= 0 ? others[s.pass] : undefined, held = false;
      if (target && fivePass && !lane(H.p, target.p, Dp)) {
        const alt = fiveKickTarget(H.p, moving(others.map((a) => a.p)), moving(Dp), SIM.PASS_MPS, S.FIVE_PASS_LANE_M);
        if (alt >= 0 && others[alt] !== target) { target = others[alt]; emit({ t: 'pass_redirect', team: H.team, seat: H.seat }); }
        else if ((touch.heldSec ?? 0) < S.FIVE_PASS_HOLD_SEC) { if (touch.heldSec === undefined) emit({ t: 'pass_held', team: H.team, seat: H.seat }); touch.heldSec = (touch.heldSec ?? 0) + DT; held = true; }
      }
      if (target && !held) {
        plan.notePass(); const passer = H;
        throwTo(target, 'halfcourt'); passer.off.giveAndGo();
        offBall(B, null, false); defend(B, -1); separate(null); whistles(game.tick(DT, { ball: toWorld(end, B), status: 'pass' })); continue;
      }
      const st = H.mover.track(DT, s.wish); H.p.addInPlace(st.vel.scale(DT));
      phase = s.phase === 'gather' || s.phase === 'done' ? 'gather' : 'drive'; exposure = s.exposure;
      offBall(B, H, false);
      if (s.gather || phase === 'gather') noteGather();
      if (s.gather) {
        const near = Math.min(...Dp.map((p) => d2(p, H.p)));
        const open = near > 1.6 || (near > 1.1 && rng() < 0.5);
        touch.tell = plan.gatherFor === 'pullup' ? 'jumper' : open && rng() < 0.55 ? 'dunk' : open || d2(H.p, RIM_FLOOR) < 2.4 ? 'layup' : 'jumper';
      }
      if (s.release) { defend(B, H.seat); separate(H); release(plan.gatherFor === 'pullup' ? 'jumper' : (touch.tell ?? 'layup'), false); whistles(game.tick(DT, { ball: toWorld(end, B), status: 'shot' })); continue; }
    }

    defend(B, H.seat);
    separate(H);

    // THE DRIVE INTO A BODY (SIM): the handbook's own read of the collision (core/Ref contactFoul): a set defender, a charge; a
    // moving one, a block. The ref calls a share of them.
    contactCool = Math.max(0, contactCool - DT);
    if (S.FOULS_ON && contactCool === 0 && phase === 'drive' && (touch.kind === 'plan' || touch.kind === 'break')) {
      const on = Ds.reduce((m, b) => (d2(b.p, H.p) < d2(m.p, H.p) ? b : m));
      if (d2(on.p, H.p) < S.BODY_CONTACT_M) {
        const id = contactFoul(Math.hypot(H.mover.vel.x, H.mover.vel.z), Math.hypot(on.mover.vel.x, on.mover.vel.z), FOUL_CLOSING_SPEED);
        if (id) {
          contactCool = S.CONTACT_COOL_SEC;
          if (rng() < S.CONTACT_CALL_P) { if (id === 'charge') callFoul(H, on, 'charge'); else callFoul(on, H, 'blocking_foul'); continue; }
        }
      }
    }

    // THE POKE: the nearest defender inside range, on teams-sim's cadence, read by the game's own strip rule
    if (touch && pokeStun === 0 && possAge >= nextPoke) {
      const on = Ds.reduce((m, b) => (d2(b.p, H.p) < d2(m.p, H.p) ? b : m));
      const dd = d2(on.p, H.p);
      if (dd < SIM.POKE_RANGE_M) {
        nextPoke = possAge + SIM.POKE_MIN_SEC + rng() * SIM.POKE_SPREAD_SEC;
        if (rng() < SIM.POKE_CHANCE) {
          const v = H.mover.vel;
          // the carry (bringing it up, the break) is a plain protected dribble: see the header
          const carried = touch.kind === 'advance' || touch.kind === 'break';
          const rr = driveStrip({ brainExposure01: exposure ?? (S.CARRY_PROTECTED_ON && carried ? DRIVE_EXPOSURE : undefined), moveExposed01: 0, velX: v.x, velZ: v.z, toRimX: RIM_LOCAL.x - H.p.x, toRimZ: RIM_LOCAL.z - H.p.z, phase, bumpAge: Infinity, dist: dd });
          if (rr.connects) { R.turnovers.steal++; R.stealsIn[touch.kind === 'swing' || touch.kind === 'five' ? 'plan' : touch.kind]++; emit({ t: 'turnover', team: H.team, seat: H.seat, kind: 'steal', by: on.seat }); holder = on; game.turnover(on.team); mark(); syncPossession(); continue; }
          pokeStun = 0.45;
          // THE REACH-IN (SIM): a poke that did not get the ball sometimes gets the body
          if (S.FOULS_ON && rng() < S.REACH_FOUL_P) { callFoul(on, H, 'reach_in'); continue; }
        }
      }
    }

    status = 'held';
    const est = game.frontcourtEstablished;
    const before = game.backcourtSec;
    whistles(game.tick(DT, { ball: toWorld(end, H.p), status }));
    if (!est && game.frontcourtEstablished && !wasEstablished) { wasEstablished = true; crossSecs.push(before); }
  }

  // The clock played, to the millisecond: the rules add 1/60 s some 80 000 times a game, so a 1350 s game read 1349.999999999.
  // (2026-12-26: seen when seed 7 first went to overtime; "regulation plus whole overtimes" is true of the game, and now of the number.)
  R.simSec = t; R.clockSec = Math.round(game.elapsed * 1000) / 1000; R.score = [game.score[0], game.score[1]];
  R.periods = game.period;
  R.pointsPerPossession = R.possessions ? (R.score[0] + R.score[1]) / R.possessions : 0;
  R.pace = R.clockSec > 0 ? R.possessions / (R.clockSec / 60) : 0;
  R.fastBreakShare = R.possessions ? R.fastBreaks / R.possessions : 0;
  R.meanCrossSec = crossSecs.length ? crossSecs.reduce((a, b) => a + b, 0) / crossSecs.length : 0;
  R.teamFouls = [game.fouls.total[0], game.fouls.total[1]];
  // WHAT IT IS WORTH (./rec): XP and a win or a loss, nothing else
  R.rewards = [recResult(R.score, R.winner, 0), recResult(R.score, R.winner, 1)];
  return R;

  /** Where the receiver meets a throw-in: SIM.INBOUND_MEET_M infield of the inbounder, toward the middle of the floor. */
  function meetPoint(stand: XZ): XZ {
    const tx = stand.x * 0.25, tz = Math.max(BASELINE_LOCAL_Z + 3, Math.min(FAR_BASELINE_LOCAL_Z - 3, stand.z));
    const dx = tx - stand.x, dz = tz - stand.z, l = Math.hypot(dx, dz) || 1;
    return { x: stand.x + dx / l * (SIM.INBOUND_MEET_M + 0.5), z: stand.z + dz / l * (SIM.INBOUND_MEET_M + 0.5) };
  }
}
