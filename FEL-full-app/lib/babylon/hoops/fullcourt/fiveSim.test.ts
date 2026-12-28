// five-on-five slice 1: ten AI play whole games on the full-court rules, headless. The proof the rules, the roles and the existing
// brains work together: every game ENDS, nothing soft-locks, and the box score is a basketball game's.
import { describe, it, expect } from 'vitest';
import { simFiveOnFive, shotZone, SIM } from './fiveSim';
import { DEFAULT_TARGET, SHOT_CLOCK_SEC } from './rules';
import { INBOUND_SEC } from './inbound';

const SHORT = { length: { kind: 'clock' as const, periods: 4 as const, periodSec: 45, overtimeSec: 30 } };   // a 3-minute game

describe('a seeded 5v5 game, headless', () => {
  const r = simFiveOnFive({ seed: 7, config: SHORT });
  it('runs to the final horn with a winner, and never soft-locks', () => {
    expect(r.finished).toBe(true); expect(r.winner === 0 || r.winner === 1).toBe(true);
    expect(r.softLocks).toBe(0);
    expect(r.clockSec).toBeGreaterThanOrEqual(180 - 1); expect(r.periods).toBeGreaterThanOrEqual(4);
    expect(r.score[0]).not.toBe(r.score[1]);
    // no stretch of play without a shot, a whistle or a change of possession outlasts the shot clock (plus a throw-in's five seconds)
    expect(r.longestQuietSec).toBeLessThanOrEqual(SHOT_CLOCK_SEC + INBOUND_SEC + SIM.DEAD_WATCHDOG_SEC);
    expect(r.simSec).toBeLessThan(180 * 4);
  });
  it('the box score is sane: both teams score, possessions alternate at a basketball pace, shots come from more than one zone', () => {
    expect(r.score[0]).toBeGreaterThan(0); expect(r.score[1]).toBeGreaterThan(0);
    expect(r.possessions).toBeGreaterThan(10); expect(r.possessions).toBeLessThan(60);
    expect(r.pace).toBeGreaterThan(3); expect(r.pace).toBeLessThan(14);                       // possessions a minute, both teams
    expect(r.pointsPerPossession).toBeGreaterThan(0.4); expect(r.pointsPerPossession).toBeLessThan(1.6);
    expect(r.shotsTotal).toBeGreaterThan(8); expect(r.makes).toBeGreaterThan(2); expect(r.makes).toBeLessThan(r.shotsTotal);
    expect(Object.values(r.shots).filter((z) => z.att > 0).length).toBeGreaterThanOrEqual(2);
    expect(r.offRebounds + r.defRebounds).toBe(r.shotsTotal - r.makes);                        // every miss is somebody's board
    expect(r.inbounds).toBeGreaterThanOrEqual(r.makes);                                        // every make is thrown in
    const points = Object.values(r.shots).reduce((s, z) => s + z.made, 0);
    expect(points).toBe(r.makes);
    expect(r.fastBreaks).toBeLessThanOrEqual(r.possessions); expect(r.fastBreakShare).toBeGreaterThanOrEqual(0);
    for (const n of Object.values(r.turnovers)) expect(n).toBeGreaterThanOrEqual(0);
  });
  it('is deterministic for a seed, and a different seed is a different game', () => {
    expect(simFiveOnFive({ seed: 7, config: SHORT })).toEqual(r);
    const other = simFiveOnFive({ seed: 8, config: SHORT });
    expect(other.finished).toBe(true); expect(other.softLocks).toBe(0);
    expect([other.score, other.possessions, other.passes]).not.toEqual([r.score, r.possessions, r.passes]);
  });
});

describe('the other game length', () => {
  it('a target game ends at the target, by two, with no game clock', () => {
    const r = simFiveOnFive({ seed: 11, config: { length: { ...DEFAULT_TARGET, target: 11, cap: 15 } } });
    expect(r.finished).toBe(true); expect(r.softLocks).toBe(0);
    const [a, b] = r.score, top = Math.max(a, b);
    expect(top).toBeGreaterThanOrEqual(11); expect(top >= 15 || Math.abs(a - b) >= 2).toBe(true); expect(top).toBeLessThanOrEqual(17);
    expect(r.winner).toBe(a > b ? 0 : 1);
  });
  it('a game that cannot finish in the time given says so (it is not reported as finished)', () => {
    const r = simFiveOnFive({ seed: 3, maxSimSec: 20 });
    expect(r.finished).toBe(false); expect(r.winner).toBeNull(); expect(r.simSec).toBeLessThanOrEqual(20 + 1);
  });
});

describe('shot zones', () => {
  it('names the five zones the table prints', () => {
    expect(shotZone({ x: 0, z: 0.3 }, 'layup')).toBe('rim'); expect(shotZone({ x: 0, z: 0.3 }, 'dunk')).toBe('rim');
    expect(shotZone({ x: 1, z: 2 }, 'jumper')).toBe('paint'); expect(shotZone({ x: 4, z: 3 }, 'jumper')).toBe('mid');
    expect(shotZone({ x: 6.95, z: -0.2 }, 'jumper')).toBe('corner3'); expect(shotZone({ x: 0, z: 7.5 }, 'jumper')).toBe('arc3');
  });
});
