// five-on-five foundations (2026-12-26): the headless game on the owner's clock (four 5-minute quarters) with fouls and the line,
// the role spots in use, the carry protected, positions from builds, and the result's worth. The slice-1 file beside this one
// (fiveSim.test.ts) is unchanged and still passes.
import { describe, it, expect } from 'vitest';
import { simFiveOnFive, SIM, type FiveSimResult } from './fiveSim';
import { REC_LENGTH } from './rules';
import { ROLE_IDS } from './roles';
import { positionsFromBuilds } from './positions';
import { startingRatings } from '../ratings';

const EIGHT_MIN = { length: { kind: 'clock' as const, periods: 4 as const, periodSec: 120, overtimeSec: 60 } };
const SLICE_1 = { ROLE_SPOTS_ON: 0, CARRY_PROTECTED_ON: 0, FOULS_ON: 0 };
const points = (r: FiveSimResult) => 2 * (r.shots.rim.made + r.shots.paint.made + r.shots.mid.made) + 3 * (r.shots.corner3.made + r.shots.arc3.made) + r.freeThrows.made;
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

describe('a whole game on the owner\'s clock: four 5-minute quarters, with fouls', () => {
  const r = simFiveOnFive({ seed: 7 });
  it('the default game is REC_LENGTH: twenty minutes of clock, a winner, no soft lock', () => {
    expect(REC_LENGTH).toMatchObject({ periods: 4, periodSec: 300 });
    expect(r.finished).toBe(true); expect(r.softLocks).toBe(0); expect(r.periods).toBeGreaterThanOrEqual(4);
    expect(r.clockSec).toBeGreaterThanOrEqual(1200 - 1); expect((r.clockSec - 1200) % 150).toBeLessThan(1);   // regulation, plus whole overtimes
    expect(r.score[0]).not.toBe(r.score[1]);
  });
  it('fouls are called and counted: by rule, by team, and the two add up', () => {
    expect(r.foulsTotal).toBeGreaterThan(5); expect(r.foulsTotal).toBeLessThan(60);
    expect(sum(r.fouls)).toBe(r.foulsTotal); expect(r.teamFouls[0] + r.teamFouls[1]).toBe(r.foulsTotal);
    expect(r.fouls.shooting_foul + r.fouls.and_one).toBeGreaterThan(0);
    expect(r.turnovers.offensive_foul).toBe(r.fouls.charge);
    expect(r.fouledOut).toBeLessThanOrEqual(Math.floor(r.foulsTotal / 6));
  });
  it('the line: every shooting foul and every bonus foul is a trip; shots are 1 to 3 a trip; makes are points', () => {
    const F = r.freeThrows;
    expect(F.trips).toBe(r.fouls.shooting_foul + r.fouls.and_one + F.bonusTrips);
    expect(F.att).toBeGreaterThanOrEqual(F.trips); expect(F.att).toBeLessThanOrEqual(3 * F.trips);
    expect(F.made).toBeGreaterThan(0); expect(F.made).toBeLessThanOrEqual(F.att);
    expect(F.bonusTrips).toBeLessThanOrEqual(r.fouls.reach_in + r.fouls.blocking_foul);
    expect(r.ftRebounds.off + r.ftRebounds.def).toBeLessThanOrEqual(F.trips);               // at most one live miss a trip
  });
  it('THE SCORE ADDS UP: twos, threes and free throws are every point on the board', () => {
    expect(points(r)).toBe(r.score[0] + r.score[1]);
    expect(r.offRebounds + r.defRebounds).toBe(r.shotsTotal - r.makes);                     // a shot missed under a foul is not an attempt
  });
  it('is deterministic', () => { expect(simFiveOnFive({ seed: 7 })).toEqual(r); });
});

describe('what changed since slice 1, each behind its SIM switch (the "before" is the switch at 0)', () => {
  const before = [7, 11].map((seed) => simFiveOnFive({ seed, config: EIGHT_MIN, sim: SLICE_1 }));
  const after = [7, 11].map((seed) => simFiveOnFive({ seed, config: EIGHT_MIN }));
  const tot = (rs: FiveSimResult[], f: (r: FiveSimResult) => number) => rs.reduce((s, r) => s + f(r), 0);
  it('the switches ship on', () => { expect([SIM.ROLE_SPOTS_ON, SIM.CARRY_PROTECTED_ON, SIM.FOULS_ON]).toEqual([1, 1, 1]); });
  it('THREES: on the 3v3 spacing ring nobody stands behind the line; at the role spots a good share of shots are threes', () => {
    expect(tot(before, (r) => r.threesAtt) / tot(before, (r) => r.shotsTotal)).toBeLessThan(0.05);
    expect(tot(after, (r) => r.threesAtt) / tot(after, (r) => r.shotsTotal)).toBeGreaterThan(0.12);
    const only = simFiveOnFive({ seed: 7, config: EIGHT_MIN, sim: { ...SLICE_1, ROLE_SPOTS_ON: 1 } });   // that one switch alone does it
    expect(only.threesAtt / only.shotsTotal).toBeGreaterThan(0.12);
  });
  it('STEALS: bringing the ball up is not a crossover — no steal off the carry; the half-court poke is as it was', () => {
    expect(tot(before, (r) => r.stealsIn.advance + r.stealsIn.break)).toBeGreaterThan(3);
    expect(tot(after, (r) => r.stealsIn.advance + r.stealsIn.break)).toBe(0);
    expect(tot(after, (r) => r.stealsIn.plan)).toBeGreaterThan(0);
    for (const r of [...before, ...after]) expect(r.stealsIn.advance + r.stealsIn.break + r.stealsIn.plan + r.stealsIn.cs).toBe(r.turnovers.steal);
  });
  it('FOULS off is slice 1\'s game: no whistle for a foul, nobody at the line', () => {
    for (const r of before) { expect(r.foulsTotal).toBe(0); expect(r.freeThrows).toEqual({ att: 0, made: 0, trips: 0, bonusTrips: 0 }); expect(r.fouledOut).toBe(0); expect(points(r)).toBe(r.score[0] + r.score[1]); }
    for (const r of after) { expect(r.foulsTotal).toBeGreaterThan(0); expect(r.finished).toBe(true); expect(r.softLocks).toBe(0); expect(points(r)).toBe(r.score[0] + r.score[1]); }
  });
});

describe('who plays where comes from the builds', () => {
  it('no builds: the seat order. Builds: each team\'s positions are positionsFromBuilds\', and the game still plays', () => {
    const plain = simFiveOnFive({ seed: 3, maxSimSec: 5 });
    expect(plain.lineups).toEqual([[...ROLE_IDS], [...ROLE_IDS]]);
    const a = [80, 71, 76, 73, 78].map((h, i) => ({ heightIn: h, ratings: startingRatings(i % 2 ? 'guard' : 'big', h) }));
    const b = Array.from({ length: 5 }, () => ({ heightIn: 80, ratings: startingRatings('big', 80) }));
    const r = simFiveOnFive({ seed: 3, config: EIGHT_MIN, builds: [a, b] });
    expect(r.lineups).toEqual([positionsFromBuilds(a), positionsFromBuilds(b)]);
    expect(r.lineups[0]).toEqual(['C', 'PG', 'SF', 'SG', 'PF']); expect(r.lineups[1]).toEqual(['PG', 'SG', 'SF', 'PF', 'C']);   // five centres: one of each
    expect(r.finished).toBe(true); expect(r.softLocks).toBe(0);
  });
});
