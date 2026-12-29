// 5-on-5, the half-court offence for five (2026-12-29): set up, move the ball round the perimeter, then whoever has it attacks.
// The pure rules. The whole game with it on is halfCourt5.soak.test.ts.
import { describe, it, expect } from 'vitest';
import { FIVE_OFF, FiveHalfCourt, fiveMeetPoint, fiveSwingChoices, fiveSwingSafe, type FiveMate, type FiveOffView } from './halfCourt5';
import { FIVE_PASS } from './passRead';
import { SIM } from './fiveSim';
import { BASELINE_LOCAL_Z, HALF_WIDTH_M, MID_LOCAL_Z, RIM_LOCAL } from './court';
import { halfCourtSpot, ROLE_IDS } from './roles';
import { SHOT_CLOCK_SEC } from './rules';
import { REC } from './recRun';

const rimD = (p: { x: number; z: number }) => Math.hypot(p.x - RIM_LOCAL.x, p.z - RIM_LOCAL.z);
const mate = (id: number, p: { x: number; z: number }, open = 3): FiveMate => ({ x: p.x, z: p.z, vx: 0, vz: 0, open, distToRim: rimD(p), front: true, id });
// the point guard at the top with the ball; the other four at their role spots (seat 1 … 4), nobody guarding anybody closely
const SPOT = ROLE_IDS.map((r) => halfCourtSpot(r, 1));
const view = (over: Partial<FiveOffView> = {}): FiveOffView => ({
  handler: SPOT[0], handlerId: 0, mates: [1, 2, 3, 4].map((s) => mate(s, SPOT[s])), defenders: [], from: -1, shotClock: 18, passMps: SIM.PASS_MPS, ...over,
});
const run = (o: FiveHalfCourt, v: FiveOffView, sec: number) => { let last = o.step(1 / 60, v); for (let t = 1 / 60; t < sec && last.act === 'hold'; t += 1 / 60) last = o.step(1 / 60, v); return last; };

describe('the switch and the numbers', () => {
  it('ships 0', () => { expect(SIM.FIVE_OFFENSE_ON).toBe(0); });
  it('a possession fits the shot clock: the set, the swings wanted and the attack\'s ten seconds', () => {
    expect(FIVE_OFF.ATTACK_BY_SEC).toBeGreaterThanOrEqual(8); expect(FIVE_OFF.ATTACK_BY_SEC).toBeLessThan(SHOT_CLOCK_SEC / 2);
    expect(FIVE_OFF.SET_SEC).toBeGreaterThan(FIVE_OFF.HOLD_MIN_SEC); expect(FIVE_OFF.HOLD_MAX_SEC).toBeGreaterThan(FIVE_OFF.HOLD_MIN_SEC);
    expect(FIVE_OFF.SWINGS_MIN).toBeGreaterThanOrEqual(2); expect(FIVE_OFF.SWINGS_SPREAD).toBeGreaterThanOrEqual(1);
    expect(FIVE_OFF.SWING_LANE_M).toBeGreaterThan(FIVE_PASS.LANE_M);                       // a swing is optional: it asks for more room
    expect(FIVE_OFF.PATIENT_BAR).toBeGreaterThan(0); expect(REC.SHOT_MIN_EV + FIVE_OFF.PATIENT_BAR).toBeLessThan(1.5);
  });
});

describe('who it can go to', () => {
  it('the men on the perimeter, not the big under the rim; nearest first', () => {
    const c = fiveSwingChoices(view());
    expect(c).not.toContain(3);                                                            // mates[3] is the centre at the dunker spot
    expect(c).toHaveLength(3); expect(c.slice(0, 2).sort()).toEqual([0, 1]);                // the two wings before the corner
  });
  it('never straight back to the man it came from, unless he is the only one', () => {
    expect(fiveSwingChoices(view({ from: 0 }))).not.toContain(0);
    const onlyOne = view({ from: 0, mates: [mate(1, SPOT[1]), mate(2, SPOT[2], 0.3), mate(3, SPOT[3], 0.3), mate(4, SPOT[4])] });
    expect(fiveSwingChoices(onlyOne)).toEqual([0]);
  });
  it('a smothered man and a man still behind the centre line are not choices', () => {
    const v = view({ mates: [mate(1, SPOT[1], FIVE_OFF.MIN_OPEN_M - 0.1), { ...mate(2, SPOT[2]), front: false }, mate(3, SPOT[3]), mate(4, SPOT[4])] });
    expect(fiveSwingChoices(v)).toEqual([2]);
  });
  it('THE BALL GOES ROUND: a man who has not had it this possession comes before one who has', () => {
    const c = fiveSwingChoices(view(), new Set([1, 2]));                                    // both wings have had it
    expect(c[0]).toBe(2);                                                                   // the corner (seat 3) first
  });
});

describe('getting open', () => {
  const handler = SPOT[0], wing = SPOT[1];
  it('he steps off his defender and a little toward the ball, MEET_STEP_M at most', () => {
    const def = { x: wing.x - 0.6, z: wing.z - 1.0 };                                       // his man, rim side
    const to = fiveMeetPoint(handler, wing, [def]);
    expect(Math.hypot(to.x - wing.x, to.z - wing.z)).toBeLessThanOrEqual(FIVE_OFF.MEET_STEP_M + 1e-9);
    expect(Math.hypot(to.x - def.x, to.z - def.z)).toBeGreaterThan(Math.hypot(wing.x - def.x, wing.z - def.z) + 1);
  });
  it('asked again and again he does not keep backing away: never further than MEET_STEP_M from where the touch found him', () => {
    let p = { ...wing };
    for (let i = 0; i < 600; i++) { const d = { x: p.x - 0.6, z: p.z - 1.0 }; const to = fiveMeetPoint(handler, p, [d], wing); const l = Math.hypot(to.x - p.x, to.z - p.z) || 1; const step = Math.min(l, 4 / 60); p = { x: p.x + (to.x - p.x) / l * step, z: p.z + (to.z - p.z) / l * step }; }
    expect(Math.hypot(p.x - wing.x, p.z - wing.z)).toBeLessThanOrEqual(FIVE_OFF.MEET_STEP_M + 0.01);
    expect(p.z).toBeLessThan(MID_LOCAL_Z - 2);                                              // nowhere near the centre line
  });
  it('never off the floor, never past OUT_MAX_M from the rim, never on top of the passer', () => {
    const corner = { x: HALF_WIDTH_M - 0.4, z: BASELINE_LOCAL_Z + 0.5 };
    const to = fiveMeetPoint(handler, corner, [{ x: corner.x - 1, z: corner.z + 0.2 }]);
    expect(Math.abs(to.x)).toBeLessThanOrEqual(HALF_WIDTH_M - FIVE_OFF.LINE_MARGIN_M + 1e-9); expect(to.z).toBeGreaterThanOrEqual(BASELINE_LOCAL_Z + FIVE_OFF.LINE_MARGIN_M - 1e-9);
    const deep = { x: 0, z: RIM_LOCAL.z + 9 };
    expect(rimD(fiveMeetPoint({ x: 4, z: RIM_LOCAL.z + 6 }, deep, [{ x: 0, z: RIM_LOCAL.z + 8 }]))).toBeLessThanOrEqual(FIVE_OFF.OUT_MAX_M + 1e-9);
    const close = { x: handler.x + 2, z: handler.z };
    const near = fiveMeetPoint(handler, close, []);
    expect(Math.hypot(near.x - handler.x, near.z - handler.z)).toBeGreaterThanOrEqual(2 - 1e-9);   // he does not walk into him
  });
  it('a swing that would be caught on the line is not safe; one with a defender in the lane is not safe', () => {
    const v = view();
    expect(fiveSwingSafe(v, mate(1, SPOT[1]))).toBe(true);
    expect(fiveSwingSafe(v, mate(9, { x: HALF_WIDTH_M - 0.2, z: SPOT[1].z }))).toBe(false);
    const mid = { x: (SPOT[0].x + SPOT[1].x) / 2, z: (SPOT[0].z + SPOT[1].z) / 2 + 0.6, vx: 0, vz: 0 };
    expect(fiveSwingSafe(view({ defenders: [mid] }), mate(1, SPOT[1]))).toBe(false);
  });
});

describe('a possession', () => {
  it('SET: the first man holds it for SET_SEC while the others get open, then swings it', () => {
    const o = new FiveHalfCourt(); o.beginPossession(0); const v = view(); o.beginTouch(v, 0);
    const early = o.step(FIVE_OFF.SET_SEC / 2, v);
    expect(early.act).toBe('hold'); if (early.act === 'hold') expect(early.meet.length).toBe(3);
    const then = run(o, v, FIVE_OFF.SET_SEC + 0.2);
    expect(then.act).toBe('pass'); expect(o.swings).toBe(1);
  });
  it('MOVE IT: a later man holds only HOLD_MIN_SEC; the swings wanted are SWINGS_MIN … SWINGS_MIN + SPREAD − 1 by the roll', () => {
    const wants = [0, 0.34, 0.67, 0.999].map((r) => { const o = new FiveHalfCourt(); o.beginPossession(r); return o.wanted; });
    expect(Math.min(...wants)).toBe(FIVE_OFF.SWINGS_MIN); expect(Math.max(...wants)).toBe(FIVE_OFF.SWINGS_MIN + FIVE_OFF.SWINGS_SPREAD - 1);
    const o = new FiveHalfCourt(); o.beginPossession(0); const v = view(); o.beginTouch(v, 0); run(o, v, 5);
    o.beginTouch(view({ from: 0 }), 0);
    expect(o.step(FIVE_OFF.HOLD_MIN_SEC - 0.1, view({ from: 0 })).act).toBe('hold');
    expect(o.step(0.2, view({ from: 0 })).act).toBe('pass');
  });
  it('ATTACK: when the swings are done, whoever has it attacks, and the possession stops moving the ball', () => {
    const o = new FiveHalfCourt(); o.beginPossession(0); const v = view();
    for (let i = 0; i < o.wanted; i++) { o.beginTouch(v, 0); expect(run(o, v, 6).act).toBe('pass'); }
    expect(o.moving(18)).toBe(false);
    o.beginTouch(v, 0); expect(o.step(1 / 60, v).act).toBe('attack');
  });
  it('ATTACK: with the shot clock at ATTACK_BY_SEC, and when nobody gets open before HOLD_MAX_SEC (it cannot stall)', () => {
    const late = new FiveHalfCourt(); late.beginPossession(0); const lv = view({ shotClock: FIVE_OFF.ATTACK_BY_SEC });
    late.beginTouch(lv, 0); expect(late.step(1 / 60, lv).act).toBe('attack');
    // every lane shut: a defender on every line
    const shut = view({ defenders: [1, 2, 3].map((s) => ({ x: (SPOT[0].x + SPOT[s].x) / 2, z: (SPOT[0].z + SPOT[s].z) / 2, vx: 0, vz: 0 })) });
    const o = new FiveHalfCourt(); o.beginPossession(0); o.beginTouch(shut, 0);
    const end = run(o, shut, FIVE_OFF.SET_SEC + FIVE_OFF.HOLD_MAX_SEC + 1);
    expect(end.act).toBe('attack'); expect(o.swings).toBe(0); expect(o.moving(18)).toBe(false);
  });
  it('nobody to pass to at all (everyone smothered): he attacks at once', () => {
    const v = view({ mates: [1, 2, 3, 4].map((s) => mate(s, SPOT[s], 0.2)) });
    const o = new FiveHalfCourt(); o.beginPossession(0); o.beginTouch(v, 0);
    expect(o.step(1 / 60, v).act).toBe('attack');
  });
  it('a new possession starts again from the set', () => {
    const o = new FiveHalfCourt(); o.beginPossession(0); const v = view(); o.beginTouch(v, 0); run(o, v, 5);
    o.beginPossession(0.5); expect(o.swings).toBe(0); expect(o.moving(20)).toBe(true);
    o.beginTouch(v, 0); expect(o.step(FIVE_OFF.HOLD_MIN_SEC + 0.1, v).act).toBe('hold');     // the set again, not the short look
  });
});
