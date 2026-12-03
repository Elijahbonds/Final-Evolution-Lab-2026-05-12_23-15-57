// ONE SHOT REPORT (FEL gameplay audit 2026-12-02, PASS-1; Code refactor: "One `shotReport()` in hoops/ built from the shared shot
// code. Every mode calls it.")
//
// Before: the contest on a shot was worked out inline at seven release sites in two mode files, each mixing its own pieces of
// seven contest helpers (BasketballCore contestLevel / handUpContest / proximityContest01 / distanceContest01, HoopsDefense
// groundContest, hoops/contest contestFrom / contestOn). 1v1 used five of them and 3v3 a different five.
//
// Now: every one of those seven sites asks shotReport() for the contest. This pass MOVES the math, it does not change it: each
// site keeps its own legacy recipe (named below, copied verbatim from the mode file) and the one-model read (hoops/contest)
// behind the same `hoops.oneContestOn` knob as before, so every number a site produced at 1c77a9be it still produces
// (shotReport.parity.test.ts proves it, site by site, both knob positions). Making the seven agree is a later, flagged pass.
//
// Pure: no scene, no dice. The only knob read is the one the sites already read (oneContestOn), and only where they read it.
import type { Vector3 } from '@babylonjs/core';
import { contestLevel, handUpContest, proximityContest01, HAND_UP_SEC, HAND_UP_CONTEST } from '../core/BasketballCore';
import { groundContest, contestTier, type ContestTier } from '../core/HoopsDefense';
import { oneContestOn, contestFrom, contestOn, type ContestBody, type ContestParts } from './contest';

/** The seven release sites that read a contest (file:line at 1c77a9be in NOTES). */
export type ShotSite =
  | 'oneMyJumper'        // 1v1: my jumper / finish at the release (releaseJumper)
  | 'oneRivalRelease'    // 1v1: the rival's release, me defending
  | 'oneRivalDunk'       // 1v1: the rival's drive dunk, me defending
  | 'threeMyJumper'      // 3v3: my jumper / finish at the release
  | 'threeMateShot'      // 3v3: my teammate's shot (teammateShoots)
  | 'threeRivalRelease'  // 3v3: the rival's release, my team defending
  | 'threeRivalDunk';    // 3v3: the rival's drive dunk (driverDunk)

/** A grounded hand-up as HoopsDefense.groundContest reads it. */
export interface GroundRead { dist: number; facingCos: number; handUp: boolean }

export type ShotReportInput =
  /** Shooter and defender positions (3-D, for contestLevel); `defender` already null when he is stunned, as the site passed it. */
  | { site: 'oneMyJumper'; shooter: Vector3; defender: Vector3 | null; out: boolean; body: ContestBody }
  | { site: 'oneRivalRelease'; body: ContestBody; ground: GroundRead; gather: boolean }
  | { site: 'oneRivalDunk' | 'threeRivalDunk'; shooter: Vector3; defender: Vector3; ground: GroundRead; jumpAge: number }
  | { site: 'threeMyJumper'; shooter: Vector3; near: { pos: Vector3; jumpAge: number } | null; ground: GroundRead; bodies: readonly ContestBody[] }
  | { site: 'threeMateShot'; nearestDist: number; bodies: readonly ContestBody[] }
  | { site: 'threeRivalRelease'; nearestDist: number; ground: GroundRead; bodies: readonly ContestBody[] };

export interface ShotReport {
  site: ShotSite;
  /** The contest the site uses (0..1), before any per-shot modifier the site applies after (hook shield, rated finish). */
  contest: number;
  /** The site's own legacy formula (what `hoops.oneContestOn` 0 uses). Equal to `contest` where the site has no one-model path. */
  oldContest: number;
  /** The one-model parts when the one model decided it (null otherwise, or when the site zeroed the shot: a stunned/floored defender). */
  parts: ContestParts | null;
  /** The grounded hand-up term the site computes (0 when the site has none). */
  ground: number;
  /** A hand was shown: the one model's hand term, else the grounded hand-up. */
  handShown: boolean;
  /** The banner tier of `contest` (HoopsDefense.contestTier) — a read, nothing is charged from it here. */
  tier: { tier: ContestTier; label: string; pct: number };
}

const groundOf = (g: GroundRead): number => groundContest(g.dist, g.facingCos, g.handUp);

/**
 * The one entry point. `oneModel` defaults to the `hoops.oneContestOn` knob exactly as the sites read it; tests pass it to
 * check both positions. Dunk sites never read the knob (they never had a one-model path).
 */
export function shotReport(input: ShotReportInput, oneModel?: boolean): ShotReport {
  const one = (): boolean => oneModel ?? oneContestOn();
  let contest: number, oldContest: number, parts: ContestParts | null = null, ground = 0, handShown: boolean;
  switch (input.site) {
    case 'oneMyJumper': {
      // was: ground = stun || floored ? 0 : groundContest(foeDist, foeFacing, foeHandUp);
      //      shotContest = min(1, handUpContest(contestLevel(me, stun ? null : foe), foeBlockJumpAge) + ground);
      //      if (oneContestOn()) shotContest = stun || floored ? 0 : contestFrom({...}).contest;
      const b = input.body;
      ground = input.out ? 0 : groundContest(b.dist, b.facingCos, b.handUp);
      oldContest = Math.min(1, handUpContest(contestLevel(input.shooter, input.defender), b.jumpAge) + ground);
      contest = oldContest;
      if (one()) { if (input.out) contest = 0; else { parts = contestFrom(b); contest = parts.contest; } }
      handShown = parts ? parts.hand > 0 : ground > 0;
      break;
    }
    case 'oneRivalRelease': {
      // was: base = proximityContest01(distDef); jump = myJumpAge <= HAND_UP_SEC ? min(1, base + HAND_UP_CONTEST) : base;
      //      gather = phase 'gather' && myJumpAge <= HAND_UP_SEC ? 0.12 : 0; old = min(1, jump + ground + gather)
      const b = input.body;
      ground = groundOf(input.ground);
      const base = proximityContest01(b.dist);
      const jumpC = b.jumpAge <= HAND_UP_SEC ? Math.min(1, base + HAND_UP_CONTEST) : base;
      const gatherBoost = input.gather && b.jumpAge <= HAND_UP_SEC ? 0.12 : 0;
      oldContest = Math.min(1, jumpC + ground + gatherBoost);
      parts = one() ? contestFrom(b) : null;
      contest = parts ? parts.contest : oldContest;
      handShown = parts ? parts.hand > 0 : ground > 0;
      break;
    }
    case 'oneRivalDunk':
    case 'threeRivalDunk': {
      // was: min(1, contestLevel(shooter, me) * 0.5 + ground + (myJumpAge <= HAND_UP_SEC ? 0.3 : 0)) — no one-model path
      ground = groundOf(input.ground);
      oldContest = Math.min(1, contestLevel(input.shooter, input.defender) * 0.5 + ground + (input.jumpAge <= HAND_UP_SEC ? 0.3 : 0));
      contest = oldContest;
      handShown = ground > 0;
      break;
    }
    case 'threeMyJumper': {
      // was: min(1, handUpContest(contestLevel(me, near ? near : null), near ? near.jumpAge : Infinity) + groundContest(...));
      //      if (oneContestOn()) shotContest = contestOn(live foes).contest;
      ground = groundOf(input.ground);
      oldContest = Math.min(1, handUpContest(contestLevel(input.shooter, input.near ? input.near.pos : null), input.near ? input.near.jumpAge : Infinity) + ground);
      contest = oldContest;
      if (one()) { parts = contestOn(input.bodies); contest = parts.contest; }
      handShown = parts ? parts.hand > 0 : ground > 0;
      break;
    }
    case 'threeMateShot': {
      // was: old = proximityContest01(min dist of every foe); oneContestOn() ? contestOn(live foes).contest : old
      oldContest = proximityContest01(input.nearestDist);
      parts = one() ? contestOn(input.bodies) : null;
      contest = parts ? parts.contest : oldContest;
      handShown = parts ? parts.hand > 0 : false;
      break;
    }
    case 'threeRivalRelease': {
      // was: old = min(1, proximityContest01(nearestD) + ground); oneContestOn() ? contestOn(live team).contest : old
      ground = groundOf(input.ground);
      oldContest = Math.min(1, proximityContest01(input.nearestDist) + ground);
      parts = one() ? contestOn(input.bodies) : null;
      contest = parts ? parts.contest : oldContest;
      handShown = parts ? parts.hand > 0 : ground > 0;
      break;
    }
  }
  return { site: input.site, contest, oldContest, parts, ground, handShown, tier: contestTier(contest) };
}
