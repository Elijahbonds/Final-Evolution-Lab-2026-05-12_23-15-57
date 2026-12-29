// 5-on-5, the pass read (rec-run slice, 2026-12-29): a wider lane, read to where the receiver will be and against moving defenders.
import { describe, it, expect } from 'vitest';
import { FIVE_PASS, fivePassGap, fivePassSafe, fiveLeadPoint, fiveKickTarget, type MovingBody } from './passRead';
import { KICK_LANE_M, SWING_PICK_M, KICK_OPEN_M, laneClear } from '../../modes/threevthreeRules';
import { SIM } from './fiveSim';

const still = (x: number, z: number): MovingBody => ({ x, z, vx: 0, vz: 0 });
const A = { x: 0, z: 8 }, B = { x: 6, z: 8 };   // a six-metre pass across the top

describe('the lane', () => {
  it('is wider than the 3-a-side lane and than the sim\'s pick-off radius', () => {
    expect(FIVE_PASS.LANE_M).toBeGreaterThan(KICK_LANE_M); expect(FIVE_PASS.LANE_M).toBeGreaterThan(SWING_PICK_M);
    expect(FIVE_PASS.HOLD_MAX_SEC).toBeGreaterThan(0); expect(FIVE_PASS.HOLD_MAX_SEC).toBeLessThan(2);   // a bounded hold: it cannot stall
  });
  it('nobody near: safe, and the gap is the nearest defender\'s distance from the flight', () => {
    expect(fivePassGap(A, B, 14, [])).toBe(Infinity);
    expect(fivePassSafe(A, B, 14, [still(3, 12)])).toBe(true);
    expect(fivePassGap(A, B, 14, [still(3, 12)])).toBeCloseTo(4, 1);
  });
  it('a man standing between the 3-a-side lane and the 5-on-5 lane: 3-a-side throws it, 5-on-5 does not', () => {
    const d = still(3, 8 + 0.9);
    expect(laneClear(A, B, [d])).toBe(true);
    expect(fivePassSafe(A, B, 14, [d])).toBe(false);
  });
  it('a man 1.6 m off the line but RUNNING at it is in the lane by the time the ball is there; standing, he is not', () => {
    expect(fivePassSafe(A, B, 14, [still(4.5, 9.6)])).toBe(true);
    expect(fivePassSafe(A, B, 14, [{ x: 4.5, z: 9.6, vx: 0, vz: -4 }])).toBe(false);
  });
  it('a man running AWAY is still read where he stands (he may stop)', () => {
    expect(fivePassSafe(A, B, 14, [{ x: 3, z: 8.5, vx: 0, vz: 4 }])).toBe(false);
  });
  it('a zero-length pass is no pass: nothing to read', () => { expect(fivePassGap(A, A, 14, [still(0, 8)])).toBe(Infinity); });
});

describe('the lead', () => {
  it('a standing receiver is thrown to where he stands; a running one to where he will be', () => {
    expect(fiveLeadPoint(A, B, { x: 0, z: 0 }, 14)).toEqual(B);
    const lead = fiveLeadPoint(A, B, { x: 0, z: -4 }, 14);
    expect(lead.x).toBe(6); expect(lead.z).toBeLessThan(8 - 1.5); expect(lead.z).toBeGreaterThan(8 - 2.2);   // about 0.45 s of flight at 4 m/s
  });
  it('the read is of the LEAD: a cutter running into a defender is not safe though the spot he stands on is', () => {
    const cutterVel = { x: 0, z: -4 }, d = still(6, 6.2);
    expect(fivePassSafe(A, B, 14, [d])).toBe(true);
    expect(fivePassSafe(A, fiveLeadPoint(A, B, cutterVel, 14), 14, [d])).toBe(false);
  });
});

describe('the swing\'s target', () => {
  const passer = { x: 0, z: 8 };
  it('the most open team-mate with a safe lane; nobody open, or every lane shut: −1', () => {
    const mates = [still(-6, 6), still(6, 6)];
    const open = [still(-6, 6 - KICK_OPEN_M - 0.4), still(6, 6 - KICK_OPEN_M - 1.5), still(0, 6.5)];
    expect(fiveKickTarget(passer, mates, open, 14)).toBe(1);
    const tight = [still(-6, 5), still(6, 5), still(0, 6.5)];
    expect(fiveKickTarget(passer, mates, tight, 14)).toBe(-1);
    const inLane = [...open.slice(0, 2), still(3, 7.2)];                       // a man on the line to the more open one
    expect(fiveKickTarget(passer, mates, inLane, 14)).toBe(0);
  });
});

describe('the switch', () => {
  it('ships 0, and its numbers in the sim are the read\'s own', () => {
    expect(SIM.FIVE_PASS_ON).toBe(0);
    expect(SIM.FIVE_PASS_LANE_M).toBe(FIVE_PASS.LANE_M); expect(SIM.FIVE_PASS_HOLD_SEC).toBe(FIVE_PASS.HOLD_MAX_SEC);
  });
});
