// SHOTS FIT THE MOMENT (lane/game-shots, owner 2026-12-07: "The game picks the right shot for the situation: floaters, fadeaways,
// step-backs, layups by approach angle, dunks by run-up. How closely you're guarded really changes the odds. Moves chain into each
// other smoothly instead of snapping between clips.")
//
// Three parts, each behind its own feel knob (group "Hoops · shots"); every knob's 0 is the game before, exactly.
//
//   1. THE PICK (`hoops.shotSelectOn`, 1v1; `hoops.shotSelect3v3`, 3v3). classifyShot already reads distance, speed and the contest; what
//      it never read is WHERE the defender is, which way the stick points, the angle the drive comes from, or how long the run-up was.
//      selectShot() takes today's pick and changes it only where the situation names a different shot:
//        · RUNNER — driving in, still pushing at the rim, 3.4–4.6 m out with a body ahead of you: a one-foot floater off the stride
//          instead of stopping for a pull-up (today it planted and rose). Let go of the stick (or pull it back) and it is the pull-up.
//        · FADEAWAY — set up (≤ 1.6 m/s) with him ON you (≤ 1.35 m, in front) and the stick pulled off the rim: the face-up fade,
//          drifting away from him. A man 1.35–2.4 m off with the same stick is still today's step-back (that is the space to step into).
//        · PULL-UP / STEP-BACK — named, and priced by how hard they are (a pull-up at a sprint, across your body; the step-back's hop).
//        · LAYUPS BY APPROACH ANGLE — straight down the middle at speed with nobody in front: the finger roll; along the baseline:
//          the baseline layup on the outside hand (the reverse stays the drive that carries UNDER the rim); off the wing with him in your
//          path ahead: the euro, selling toward him and finishing away. The hand is the one AWAY from him.
//        · FLOATERS — on the hand away from him (they were always right-handed).
//        · DUNKS BY RUN-UP — a long straight run at speed: the one-foot tomahawk; a short gather: the two-hand flush; the rest as before.
//   2. THE ODDS (`hoops.shotOddsOn`). Inside the existing verdict model only — the green decides (hoops.skillShotOn), RimDecides draws
//      the ring. Three changes to the green's WIDTH, none to its centre, its timing or its open width:
//        · on a JUMP SHOT a man BEHIND or BESIDE you contests less than one between you and the rim (`hoops.contestBehindK`: his
//          distance, hand and closeout terms × 0.4 straight behind, × 0.7 beside; his jump as before). A finish keeps his full contest
//          (a trailing man still reaches for a layup: ai-defender's chase-down). The contest stops being a distance alone;
//        · a contested jump shot's green narrows a little more (`hoops.contestBiteJump`, × (1 − 0.3 × contest)), every shooter alike;
//        · a harder shot of a style has a narrower green — the pick's own price (pctMod) against the style's plain price (a baseline
//          fade 0.78 against a fade's 0.84 = × 0.93; a runner 0.92 against a floater's 1.0; a step-back 0.92 against a jumper's 0.95).
//          Before this the skill model ignored pctMod entirely, so a baseline fade and a straight fade were the same shot to time.
//   3. THE CHAIN (`hoops.shotEntryMatch`): anim/entryMatch.ts.
//
// Pure: no scene, no clock, no draw. The modes pass plain numbers in.
import { feel } from '../../feel-panel/feel';
import type { ShotContext, ShotStyle } from '../core/BasketballCore';

// ── the knobs (every one NEW; 0 = the game before) ─────────────────────────────────────────────────────────────────────────────────
/** 1 = the 1v1 hero's shot is picked from the situation (selectShot); 0 = classifyShot's pick as before. Knob `hoops.shotSelectOn`. */
export const SHOT_SELECT_ON = 1;
/** The same for the 3v3 hero. Knob `hoops.shotSelect3v3`. lane/hoops-powers (g-3v3shots, owner card v31 "turn on in 3v3 too, measure
 *  first"): 0 → 1 — measured on the 3v3 headless sim, the hero's points a possession unchanged at every tier (ROOKIE 1.011, PRO 0.963,
 *  ELITE 0.925, both ways) and the rivals untouched (the pick is the hero's); only the shot mix moves (PRO jumpers 21.7 % → pull-ups
 *  20.3 % across / square). The odds (`SHOT_ODDS_3V3`) stay 0: on, they took the rivals out of the fun band at every tier. */
export const SHOT_SELECT_3V3 = 1;
/** 1 = the odds read where the man is, a contested jump shot bites, a harder shot has a narrower green; 0 = as before. Knob `hoops.shotOddsOn`. */
export const SHOT_ODDS_ON = 1;
/** …the same in 3v3 (its own knob: a 3v3 gameplay change). Knob `hoops.shotOdds3v3`. */
export const SHOT_ODDS_3V3 = 0;
/** A man straight behind you puts this share of his distance and hand terms on your shot (beside: halfway to 1). Knob `hoops.contestBehindK`. */
export const CONTEST_BEHIND_K = 0.4;
/** A jump shot's green × (1 − this × contest), on top of the meter's own contest narrowing. Knob `hoops.contestBiteJump`. */
export const CONTEST_BITE_JUMP = 0.3;
/** The runner's far edge (m from the rim, planar). Its near edge is the floater's (classifyShot FLOATER_RANGE 3.4). Knob `hoops.runnerMaxM`. */
export const RUNNER_MAX_M = 4.6;

export const shotSelectOn = (mode: '1v1' | '3v3' = '1v1'): boolean =>
  (mode === '3v3' ? feel('hoops.shotSelect3v3', SHOT_SELECT_3V3) : feel('hoops.shotSelectOn', SHOT_SELECT_ON)) >= 0.5;
export const shotOddsOn = (mode: '1v1' | '3v3' = '1v1'): boolean =>
  (mode === '3v3' ? feel('hoops.shotOdds3v3', SHOT_ODDS_3V3) : feel('hoops.shotOddsOn', SHOT_ODDS_ON)) >= 0.5;

// ── the read (new numbers, each a plain basketball line) ──────────────────────────────────────────────────────────────────────────
/** The floater's band starts here (classifyShot FLOATER_RANGE; repeated so this module needs no BasketballCore value). */
export const RUNNER_MIN_M = 3.4;
/** A runner is taken ON the move: at least this fast at the rim (m/s) … */
export const RUNNER_MIN_IN_MPS = 2.6;
/** … with this much of the speed going at the rim … */
export const RUNNER_IN_SHARE = 0.7;
/** … the stick still pushed at the rim this much (let go = the pull-up) … */
export const RUNNER_STICK_AT_RIM = 0.5;
/** … and a body ahead of you inside this (m), in front (cos ≥ FRONT_COS). */
export const RUNNER_BODY_M = 2.8;
export const FRONT_COS = 0.5;
/** The face-up fade: him this close (m), in front, … */
export const FADE_ON_ME_M = 1.35;
/** … you this slow (m/s), … */
export const FADE_SET_MPS = 1.6;
/** … the stick this far off the rim, … */
export const FADE_STICK_BACK = 0.4;
/** … from this band (m). */
export const FADE_MIN_M = 2.4, FADE_MAX_M = 6.5;
/** Straight on: the spot within this many degrees of the line out from the rim. */
export const MIDDLE_DEG = 28;
/** Along the baseline: the spot at least this many degrees off it. */
export const BASELINE_DEG = 62;
/** The finger roll down the middle wants this pace (m/s) and no more contest than this. */
export const ROLL_MIDDLE_MPS = 2.6, ROLL_MIDDLE_CONTEST = 0.3;
/** The euro off the wing: him ahead in your path, inside this (m) and at least this far (no room to step past a man on your chest). */
export const EURO_BODY_MAX_M = 2.4, EURO_BODY_MIN_M = 1.0;
export const EURO_MIN_MPS = 2.6;
/** How a pull-up's price falls with pace (× (1 − k × speed / 6.4)) and with drift across the body (× (1 − k × lateral share)). */
export const PULLUP_PACE_K = 0.06, PULLUP_DRIFT_K = 0.05;
/** A pull-up off the left-hand dribble gathers ACROSS the body into the shooting hand (the jumper is right-handed): × (1 − this). */
export const PULLUP_OFF_HAND_K = 0.02;
/** The step-back jumper's and the runner's price (classifyShot's step-back label already carried 0.92). */
export const STEPBACK_PCT = 0.92, RUNNER_PCT = 0.92;
/** Dunks by run-up: a run this long (m, at ≥ RUN_UP_MPS) is a long run-up; under SHORT it is a gather. */
export const RUN_UP_LONG_M = 3.0, RUN_UP_SHORT_M = 1.2, RUN_UP_MPS = 3.0;

/** Each style's plain price (BasketballCore classifyShot / SharedShot STYLE_PCT_MOD; repeated here to keep this module free of values
 *  from BasketballCore, which imports the rulebook). A pick's pctMod against this is its difficulty inside the style. */
export const STYLE_PLAIN_PCT: Readonly<Record<ShotStyle, number>> = {
  jumper: 0.95, fadeaway: 0.84, floater: 1.0, layup: 1.18, hook: 1.06, reverse: 1.1, mikan: 1.26, upAndUnder: 1.0,
  fingerRoll: 1.22, scoop: 1.1, spinLayup: 1.02, hangLayup: 1.04,
};

export type Side = 'left' | 'right';
export interface P2 { x: number; z: number }

/** What the shooter's situation is at the squeeze, in plain numbers (the mode reads them off its bodies). */
export interface ShotSituation {
  shooter: P2;
  rimFloor: P2;
  /** Unit planar vector from the rim OUT to the top of the key (the backboard's normal). */
  courtOut: P2;
  /** The shooter's planar velocity (m/s). */
  vel: P2;
  /** The guarding man (null: none, or he cannot play — stunned, on the floor). */
  defender: P2 | null;
  /** The meter's contest at the squeeze (the mode's own read). */
  contest: number;
  /** The move stick as a world-planar wish (the dribble's mx, −my). */
  stick: P2;
  /** The hand the ball is in (the carry's). */
  ballHand: Side;
}

/** The numbers the pick reads, derived once. */
export interface SituationRead {
  distM: number;
  /** The shooter's spot off the straight-on line, degrees (0 = top of the key, 90 = the baseline). */
  spotDeg: number;
  speed: number;
  /** Speed AT the rim (m/s; negative = giving ground). */
  inMps: number;
  /** Share of the speed going across the line to the rim (0..1). */
  lateral01: number;
  /** The stick pushed at the rim (0..1) / pulled off it (0..1). */
  stickAtRim: number;
  stickBack: number;
  /** The man: planar distance, cos of where he is against the line to the rim (1 = between you and it, −1 = behind you), the side of
   *  your line he is on, and his distance from the rim. */
  def: { dist: number; frontCos: number; side: Side; toRim: number } | null;
  /** The side of the floor you are on, facing the rim (your outside hand). */
  floorSide: Side;
}

const len = (x: number, z: number): number => Math.hypot(x, z);

/** The read. The athlete's right, facing a direction (fx, fz), is (fz, −fx) (BasketballCore.driftOf's convention). */
export function readSituation(s: ShotSituation): SituationRead {
  let tx = s.rimFloor.x - s.shooter.x, tz = s.rimFloor.z - s.shooter.z;
  const distM = len(tx, tz);
  if (distM > 1e-4) { tx /= distM; tz /= distM; } else { tx = -s.courtOut.x; tz = -s.courtOut.z; }
  const ox = s.shooter.x - s.rimFloor.x, oz = s.shooter.z - s.rimFloor.z, ol = len(ox, oz);
  const spotCos = ol > 1e-4 ? (ox * s.courtOut.x + oz * s.courtOut.z) / ol : 1;
  const spotDeg = (Math.acos(Math.max(-1, Math.min(1, spotCos))) * 180) / Math.PI;
  const speed = len(s.vel.x, s.vel.z);
  const inMps = s.vel.x * tx + s.vel.z * tz;
  const lateral01 = speed > 0.1 ? Math.min(1, Math.abs(s.vel.x * tz - s.vel.z * tx) / speed) : 0;
  const sm = len(s.stick.x, s.stick.z);
  const along = sm > 0.2 ? (s.stick.x * tx + s.stick.z * tz) / sm : 0;
  const stickAtRim = sm > 0.2 ? Math.max(0, along) * Math.min(1, sm) : 0;
  const stickBack = sm > 0.3 ? Math.max(0, -along) : 0;
  // the right of the line to the rim (facing it)
  const rx = tz, rz = -tx;
  let def: SituationRead['def'] = null;
  if (s.defender) {
    const dx = s.defender.x - s.shooter.x, dz = s.defender.z - s.shooter.z, dl = len(dx, dz);
    def = {
      dist: dl,
      frontCos: dl > 1e-4 ? (dx * tx + dz * tz) / dl : 1,
      side: dx * rx + dz * rz >= 0 ? 'right' : 'left',
      toRim: len(s.defender.x - s.rimFloor.x, s.defender.z - s.rimFloor.z),
    };
  }
  // the floor side: facing the rim from the top of the key, the court's right is (−out.z, out.x)… for a facing f = −out: (fz, −fx) = (−out.z, out.x)
  const floorSide: Side = ox * -s.courtOut.z + oz * s.courtOut.x >= 0 ? 'right' : 'left';
  return { distM, spotDeg, speed, inMps, lateral01, stickAtRim, stickBack, def, floorSide };
}

/** What the pick says: the shot (the mode's ShotContext), what it is called in this module, and — where it matters — the hand, or the
 *  euro's sell. `pick: 'today'` = classifyShot's own answer, untouched. */
export type ShotPick = 'today' | 'runner' | 'floater' | 'fadeaway' | 'stepback' | 'pullup' | 'fingerRoll' | 'baselineLayup' | 'euro' | 'layupAway';
export interface ShotChoice {
  shot: ShotContext;
  pick: ShotPick;
  /** The finishing hand, when the pick names one (startFinish's sideIn). */
  hand?: Side;
  /** The euro's sell (planEuro's `sell`: the side he is on — the cross goes away). */
  euroSell?: Side;
  why: string;
}

const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');
const inFront = (r: SituationRead, maxM: number): boolean => !!r.def && r.def.dist <= maxM && r.def.frontCos >= FRONT_COS;

/**
 * The pick. `today` is classifyShot's answer at this squeeze; `gather` is what the jumper's gather will be (HoopsMoves.planGather's
 * kind: 'stepback' / 'pullup' / 'set', or null for a finish or footwork). Only a situation that names a different shot changes it.
 */
export function selectShot(s: ShotSituation, today: ShotContext, gather: 'stepback' | 'pullup' | 'set' | null = null, r: SituationRead = readSituation(s)): ShotChoice {
  const keep = (why: string): ShotChoice => ({ shot: today, pick: 'today', why });
  const runnerMax = feel('hoops.runnerMaxM', RUNNER_MAX_M);
  // ── the jump shots ──
  if (today.style === 'jumper') {
    // THE RUNNER: still attacking (the stick at the rim, pace at the rim), a body ahead, inside the runner's band
    if (r.distM >= RUNNER_MIN_M && r.distM <= runnerMax && r.inMps >= RUNNER_MIN_IN_MPS && r.inMps >= RUNNER_IN_SHARE * r.speed
        && r.stickAtRim >= RUNNER_STICK_AT_RIM && inFront(r, RUNNER_BODY_M)) {
      return { shot: { style: 'floater', label: 'RUNNER', pctMod: RUNNER_PCT, drift: 'none' }, pick: 'runner', hand: r.def ? other(r.def.side) : s.ballHand, why: `driving in ${r.inMps.toFixed(1)} m/s, a body ${r.def?.dist.toFixed(2)} m ahead` };
    }
    // THE FACE-UP FADE: him on your chest, you set, the stick pulled off the rim
    if (r.distM >= FADE_MIN_M && r.distM <= FADE_MAX_M && r.speed <= FADE_SET_MPS && r.stickBack >= FADE_STICK_BACK && inFront(r, FADE_ON_ME_M)) {
      return { shot: { style: 'fadeaway', label: 'FADEAWAY', pctMod: STYLE_PLAIN_PCT.fadeaway, drift: 'none' }, pick: 'fadeaway', why: `him on me ${r.def?.dist.toFixed(2)} m, the stick off the rim ${r.stickBack.toFixed(2)}` };
    }
    if (gather === 'stepback' || today.label === 'STEP-BACK') {
      return { shot: { ...today, label: 'STEP-BACK', pctMod: Math.min(today.pctMod, STEPBACK_PCT) }, pick: 'stepback', why: 'the step-back hop' };
    }
    if (gather === 'pullup') {
      const pace = Math.min(1, r.speed / 6.4);
      const pct = STYLE_PLAIN_PCT.jumper * (1 - PULLUP_PACE_K * pace) * (1 - PULLUP_DRIFT_K * r.lateral01) * (s.ballHand === 'left' ? 1 - PULLUP_OFF_HAND_K : 1);
      return { shot: { ...today, label: r.lateral01 >= 0.6 ? 'PULL-UP — ACROSS' : 'PULL-UP', pctMod: Math.min(today.pctMod, pct) }, pick: 'pullup', why: `pull-up at ${r.speed.toFixed(1)} m/s, across ${r.lateral01.toFixed(2)}` };
    }
    return keep('a set jumper');
  }
  // ── the floater: the hand away from him ──
  if (today.style === 'floater') {
    return { shot: today, pick: 'floater', hand: r.def && r.def.dist <= 3 ? other(r.def.side) : s.ballHand, why: 'the floater on the hand away from him (else the ball hand)' };
  }
  // ── the layups by approach angle ──
  if (today.style === 'layup' || today.style === 'fingerRoll') {
    // off the wing with him ahead in the path: the euro (sell toward him, cross away). Not at the rim (a protected rim is the floater's).
    if (r.spotDeg > MIDDLE_DEG && r.spotDeg < BASELINE_DEG && r.speed >= EURO_MIN_MPS && r.inMps >= RUNNER_IN_SHARE * r.speed
        && r.def && r.def.frontCos >= 0.75 && r.def.dist >= EURO_BODY_MIN_M && r.def.dist <= EURO_BODY_MAX_M && r.distM >= 1.6) {
      return { shot: { style: 'layup', label: 'EURO STEP', pctMod: STYLE_PLAIN_PCT.layup, drift: 'none' }, pick: 'euro', euroSell: r.def.side, hand: other(r.def.side), why: `off the wing (${r.spotDeg.toFixed(0)}°), him ${r.def.dist.toFixed(2)} m ahead` };
    }
    // down the middle at pace, nobody in front: the finger roll
    if (r.spotDeg <= MIDDLE_DEG && r.speed >= ROLL_MIDDLE_MPS && r.inMps >= RUNNER_IN_SHARE * r.speed && s.contest <= ROLL_MIDDLE_CONTEST && !inFront(r, 2.2)) {
      return { shot: { style: 'fingerRoll', label: 'FINGER ROLL', pctMod: STYLE_PLAIN_PCT.fingerRoll, drift: 'none' }, pick: 'fingerRoll', hand: r.floorSide, why: `down the middle (${r.spotDeg.toFixed(0)}°) at ${r.speed.toFixed(1)} m/s, open` };
    }
    // along the baseline: the outside hand (the baseline side), away from him if he is on it
    if (r.spotDeg >= BASELINE_DEG) {
      const hand = r.def && r.def.dist <= 1.6 && r.def.side === r.floorSide ? other(r.floorSide) : r.floorSide;
      return { shot: { style: 'layup', label: 'BASELINE LAYUP', pctMod: today.style === 'layup' ? today.pctMod : STYLE_PLAIN_PCT.layup, drift: 'none' }, pick: 'baselineLayup', hand, why: `along the baseline (${r.spotDeg.toFixed(0)}°)` };
    }
    // him close: the hand away from him
    if (r.def && r.def.dist <= 1.6) return { shot: today, pick: 'layupAway', hand: other(r.def.side), why: `him ${r.def.dist.toFixed(2)} m on my ${r.def.side}` };
    return keep('a layup as today');
  }
  return keep(`${today.style} as today`);
}

// ── the odds ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** How much of a man's distance and hand terms reach the shot from where he stands: 1 in front (between you and the rim), CONTEST_BEHIND_K
 *  straight behind, linear in the cos between. 1 with the odds off or no read. */
export function contestSideK(frontCos: number | undefined, mode: '1v1' | '3v3' = '1v1'): number {
  if (frontCos === undefined || !Number.isFinite(frontCos) || !shotOddsOn(mode)) return 1;
  const k = Math.max(0, Math.min(1, feel('hoops.contestBehindK', CONTEST_BEHIND_K)));
  return k + (1 - k) * (Math.max(-1, Math.min(1, frontCos)) + 1) / 2;
}
/** The cos between where the man stands and the line to the rim (1 = between you and it). */
export function frontCosOf(shooter: P2, rimFloor: P2, defender: P2): number {
  const tx = rimFloor.x - shooter.x, tz = rimFloor.z - shooter.z, tl = len(tx, tz);
  const dx = defender.x - shooter.x, dz = defender.z - shooter.z, dl = len(dx, dz);
  return tl > 1e-4 && dl > 1e-4 ? (dx * tx + dz * tz) / (tl * dl) : 1;
}
/** A jump shot's extra narrowing under a contest (≤ 1; 1 with the odds off, for a finish, or with no contest). */
export function contestBiteFactor(isJump: boolean, contest: number, mode: '1v1' | '3v3' = '1v1'): number {
  if (!isJump || !shotOddsOn(mode)) return 1;
  return Math.max(0.5, 1 - Math.max(0, feel('hoops.contestBiteJump', CONTEST_BITE_JUMP)) * Math.max(0, Math.min(1, contest)));
}
/** The green's factor for a harder shot of its style: the pick's price against the style's plain price (≤ 1; never widens). */
export function shotTypeGreen(shot: Pick<ShotContext, 'style' | 'pctMod'> | null | undefined, mode: '1v1' | '3v3' = '1v1'): number {
  if (!shot || !shotOddsOn(mode)) return 1;
  const plain = STYLE_PLAIN_PCT[shot.style];
  if (!(plain > 0) || !Number.isFinite(shot.pctMod)) return 1;
  return Math.max(0.5, Math.min(1, shot.pctMod / plain));
}

// ── dunks by run-up ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The run-up: metres covered at RUN_UP_MPS or more since the body last slowed under it (the mode feeds it every frame). */
export class RunUp {
  metres = 0;
  update(speed: number, dt: number): void {
    if (speed >= RUN_UP_MPS) this.metres += speed * dt;
    else if (speed < RUN_UP_MPS * 0.66) this.metres = 0;
  }
  reset(): void { this.metres = 0; }
}
/** Which dunk family the run-up asks for: 'two' (a short gather: two feet, two hands), 'long' (a long straight run: one foot, one hand),
 *  or null (no say: the picker's own read). Only for a clean, straight dunk (no poster, no crowd, not along the baseline). */
export function runUpFamily(runUpM: number, lateral01: number): 'two' | 'long' | null {
  if (lateral01 >= 0.45) return null;
  if (runUpM < RUN_UP_SHORT_M) return 'two';
  if (runUpM >= RUN_UP_LONG_M) return 'long';
  return null;
}
