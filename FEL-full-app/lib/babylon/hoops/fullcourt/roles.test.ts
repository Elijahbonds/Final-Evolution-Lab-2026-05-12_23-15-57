// five-on-five slice 1: five roles, their spots and lanes, getting back, the rim protector. All in the attacked end's half-court frame.
import { describe, it, expect } from 'vitest';
import {
  ROLE_IDS, ROLE_NAMES, roleOfSeat, halfCourtSpot, transitionSpot, offenceSpot, inTransition, ringSpot, getBackAssignments, goalSideOf,
  defenceIsSet, rimProtectorSpot, roleMarks, ARC_SPOT_R_M, WING_ANGLE_RAD, CORNER_X_M, WIDE_LANE_X_M, BREAK_ENDS_Z_M, PICKUP_Z_M, PROTECT_OFF_RIM_M,
} from './roles';
import { RIM_LOCAL, HALF_WIDTH_M, MID_LOCAL_Z, BASELINE_LOCAL_Z, inLane, type XZ } from './court';
import { spotAt, SPOT_ANGLES } from '../offballTeamwork';
import { THREE_CORNER_R, THREE_TOP_R, isThree } from '../../core/BasketballCore';
import { Vector3 } from '@babylonjs/core';
import { RIM_HEIGHT_M } from '../../core/courtDims';

const d = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z);
const RIM3 = new Vector3(RIM_LOCAL.x, RIM_HEIGHT_M, RIM_LOCAL.z);

describe('roles', () => {
  it('five plain ids, in seat order', () => {
    expect(ROLE_IDS).toEqual(['PG', 'SG', 'SF', 'PF', 'C']);
    expect(Object.keys(ROLE_NAMES)).toEqual([...ROLE_IDS]);
    expect([0, 1, 2, 3, 4, 5].map(roleOfSeat)).toEqual(['PG', 'SG', 'SF', 'PF', 'C', 'PG']);
    expect(roleMarks()).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('half-court spots: four out, one in', () => {
  it('the ring formula is offballTeamwork\'s (its file is not edited): top and wings are its spots at this radius', () => {
    for (let i = 0; i < SPOT_ANGLES.length; i++) expect(ringSpot(RIM_LOCAL, SPOT_ANGLES[i], 6)).toEqual(spotAt(RIM_LOCAL, i, 6));
    expect(WING_ANGLE_RAD).toBe(SPOT_ANGLES[3]);
    expect(halfCourtSpot('PG')).toEqual(spotAt(RIM_LOCAL, 2, ARC_SPOT_R_M));
    expect(halfCourtSpot('SG')).toEqual(spotAt(RIM_LOCAL, 3, ARC_SPOT_R_M));
    expect(halfCourtSpot('SF')).toEqual(spotAt(RIM_LOCAL, 1, ARC_SPOT_R_M));
  });
  it('the four perimeter spots are behind the three-point line and on the floor; the centre is in the paint', () => {
    expect(ARC_SPOT_R_M).toBeGreaterThan(THREE_TOP_R); expect(CORNER_X_M).toBeGreaterThan(THREE_CORNER_R); expect(CORNER_X_M).toBeLessThan(HALF_WIDTH_M - 0.4);
    for (const side of [-1, 1] as const) {
      for (const r of ['PG', 'SG', 'SF', 'PF'] as const) {
        const s = halfCourtSpot(r, side);
        expect(isThree(new Vector3(s.x, 0, s.z), RIM3), `${r} ${side}`).toBe(true);
        expect(Math.abs(s.x)).toBeLessThan(HALF_WIDTH_M); expect(s.z).toBeGreaterThan(BASELINE_LOCAL_Z);
      }
      expect(inLane(halfCourtSpot('C', side))).toBe(true);
    }
  });
  it('the corner and the dunker spot are on the WEAK side (away from the ball); the five are spread', () => {
    expect(halfCourtSpot('PF', 1).x).toBeLessThan(0); expect(halfCourtSpot('C', 1).x).toBeLessThan(0);
    expect(halfCourtSpot('PF', -1).x).toBeGreaterThan(0); expect(halfCourtSpot('C', -1).x).toBeGreaterThan(0);
    const spots = ROLE_IDS.map((r) => halfCourtSpot(r, 1));
    let min = Infinity;
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) min = Math.min(min, d(spots[i], spots[j]));
    expect(min).toBeGreaterThan(4);   // 3v3's three hold ~4.2 m apart (teams-sim spacingMinGapM)
  });
});

describe('the way up the floor', () => {
  it('lanes: the point in the middle with the ball, the wings wide and ahead, the centre to the rim, the other big trailing', () => {
    const z = MID_LOCAL_Z + 2;   // the ball 2 m into the backcourt
    expect(inTransition(z)).toBe(true);
    const s = Object.fromEntries(ROLE_IDS.map((r) => [r, transitionSpot(r, z)]));
    expect(s.PG).toEqual({ x: 0, z });
    expect(s.SG.x).toBe(WIDE_LANE_X_M); expect(s.SF.x).toBe(-WIDE_LANE_X_M); expect(s.SG.z).toBeLessThan(z); expect(s.SF.z).toBeLessThan(z);
    expect(s.C.z).toBeLessThan(s.SG.z); expect(Math.abs(s.C.x)).toBeLessThan(2.45);
    expect(s.PF.z).toBeGreaterThan(z);
    for (const r of ROLE_IDS) expect(Math.abs(s[r].x), r).toBeLessThan(HALF_WIDTH_M);
  });
  it('the lanes end on the floor near the rim, never behind the end line, and hand over to the half-court spots past the arc', () => {
    for (const r of ROLE_IDS) for (let z = 26; z >= BREAK_ENDS_Z_M; z -= 0.5) expect(transitionSpot(r, z).z, `${r} ${z}`).toBeGreaterThan(BASELINE_LOCAL_Z + 0.5);
    expect(offenceSpot('SG', { x: 3, z: BREAK_ENDS_Z_M + 0.1 })).toEqual(transitionSpot('SG', BREAK_ENDS_Z_M + 0.1));
    expect(offenceSpot('SG', { x: 3, z: BREAK_ENDS_Z_M })).toEqual(halfCourtSpot('SG', 1));
    expect(offenceSpot('PF', { x: -3, z: 5 })).toEqual(halfCourtSpot('PF', -1));
  });
});

describe('getting back', () => {
  // the offence breaks toward the rim at (0, -0.6); the ball is at z 14, three defenders are behind it
  const attackers: XZ[] = [{ x: 0, z: 14 }, { x: 5.6, z: 9 }, { x: -5.6, z: 10 }, { x: 2, z: 17 }, { x: -1, z: 6 }];
  const defenders: XZ[] = [{ x: 1, z: 16 }, { x: 4, z: 12 }, { x: -4, z: 18 }, { x: 2, z: 19 }, { x: 0, z: 8 }];
  const ball = attackers[0];
  it('the man nearest the rim protects it; the next stops the ball; the rest take the most dangerous men, one each', () => {
    const jobs = getBackAssignments(defenders, attackers, ball, 0);
    expect(jobs.map((j) => j.job)).toEqual(['match', 'stop_ball', 'match', 'match', 'protect']);   // defender 1 is the one in front of the ball; 0 trails it
    expect(jobs[4].mark).toBeNull(); expect(inLane(jobs[4].target)).toBe(true);
    expect(jobs[1].mark).toBe(0); expect(jobs[1].target.z).toBeLessThanOrEqual(PICKUP_Z_M);
    const taken = jobs.filter((j) => j.job === 'match').map((j) => j.mark);
    expect(new Set(taken).size).toBe(3); expect(taken).not.toContain(0);
    expect(taken).toContain(4);                 // the rim runner is picked up
    expect(jobs[0].mark).toBe(4);               // …by the nearest free defender
    for (const j of jobs) if (j.job === 'match') expect(d(j.target, RIM_LOCAL)).toBeLessThan(d(attackers[j.mark!], RIM_LOCAL));   // goal side
  });
  it('is stable: the same picture gives the same jobs, and nobody is left without one', () => {
    const a = getBackAssignments(defenders, attackers, ball, 0), b = getBackAssignments(defenders, attackers, ball, 0);
    expect(a).toEqual(b); expect(a).toHaveLength(5); expect(a.every(Boolean)).toBe(true);
    expect(getBackAssignments([], attackers, ball, 0)).toEqual([]);
    const two = getBackAssignments(defenders.slice(0, 2), attackers, ball, 0);
    expect(two.map((j) => j.job).sort()).toEqual(['protect', 'stop_ball']);
    // a pass in the air: the ball stopper goes to the ball's point with no man
    expect(getBackAssignments(defenders, attackers, { x: 2, z: 12 }, -1).find((j) => j.job === 'stop_ball')!.mark).toBeNull();
  });
  it('the defence is set when everyone (but an allowed straggler) is goal-side of the ball', () => {
    expect(defenceIsSet(defenders, ball)).toBe(false);
    expect(defenceIsSet(defenders.map((p) => ({ x: p.x, z: 6 })), ball)).toBe(true);
    expect(defenceIsSet([{ x: 0, z: 6 }, { x: 0, z: 7 }, { x: 0, z: 20 }], ball)).toBe(false);
    expect(defenceIsSet([{ x: 0, z: 6 }, { x: 0, z: 7 }, { x: 0, z: 20 }], ball, 1)).toBe(true);
  });
  it('goal side is a step toward the rim, and never past it', () => {
    const g = goalSideOf({ x: 6, z: 6 });
    expect(d(g, { x: 6, z: 6 })).toBeCloseTo(1.2, 6); expect(d(g, RIM_LOCAL)).toBeCloseTo(d({ x: 6, z: 6 }, RIM_LOCAL) - 1.2, 6);
    expect(goalSideOf({ x: 0.3, z: -0.6 })).toEqual({ x: 0, z: -0.6 });
  });
});

describe('the rim protector', () => {
  it('stands between the ball and the rim, a step and a half off it, always in the paint and in front of the end line', () => {
    const top = rimProtectorSpot({ x: 0, z: 9 });
    expect(top.x).toBeCloseTo(0, 9); expect(top.z).toBeCloseTo(RIM_LOCAL.z + PROTECT_OFF_RIM_M, 9);
    for (const ball of [{ x: 7, z: -0.2 }, { x: -7, z: -1.5 }, { x: 5, z: 6 }, { x: 0, z: 25 }, { x: 0.01, z: -0.6 }, { x: 0, z: -2 }]) {
      const s = rimProtectorSpot(ball);
      expect(inLane(s), JSON.stringify(ball)).toBe(true); expect(s.z).toBeGreaterThan(RIM_LOCAL.z);
      expect(d(s, RIM_LOCAL)).toBeLessThanOrEqual(Math.hypot(PROTECT_OFF_RIM_M, 0.2) + 1e-9);   // (held 0.2 m in front of the rim's line when the ball is level with it)
      if (Math.abs(ball.x) > 1) expect(Math.sign(s.x)).toBe(Math.sign(ball.x));   // shaded to the ball's side
    }
  });
});
