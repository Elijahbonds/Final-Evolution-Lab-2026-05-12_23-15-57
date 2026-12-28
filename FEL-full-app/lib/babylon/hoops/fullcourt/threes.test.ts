// 5-on-5, the AI's three (owner, decision card 2026-12-26): "an open three by a pro-level AI goes in about 40 %".
import { describe, it, expect } from 'vitest';
import { fiveThreeMake, fiveThreeOpenPct, fiveAiMake, sharedContestFalloff, FIVE_THREE_PRO_OPEN, FIVE_THREE_ROOKIE_OPEN, FIVE_THREE_ELITE_OPEN } from './threes';
import { simFiveOnFive, SIM } from './fiveSim';
import { expectedMake } from '../../core/SharedShot';
import { aiTimingSigmaSec, skillShotOn } from '../rulebook';
import type { Tier } from '../../core/Difficulty';

const mkRng = (seed: number) => { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const TIERS: Tier[] = ['rookie', 'pro', 'elite'];
const THREE_M = 7.7;
const shared = (tier: Tier, style: 'layup' | 'jumper', contest: number, distM: number) => expectedMake(style, contest, distM, aiTimingSigmaSec(tier as never), skillShotOn());

describe('5-on-5: an AI\'s open three', () => {
  it('the owner\'s number: PRO 40 %; rookie lower, elite a little higher', () => {
    expect(FIVE_THREE_PRO_OPEN).toBe(0.4);
    expect(FIVE_THREE_ROOKIE_OPEN).toBeLessThan(FIVE_THREE_PRO_OPEN);
    expect(FIVE_THREE_ELITE_OPEN).toBeGreaterThan(FIVE_THREE_PRO_OPEN);
    expect(FIVE_THREE_ELITE_OPEN - FIVE_THREE_PRO_OPEN).toBeLessThanOrEqual(0.1);          // "a little"
    expect(TIERS.map(fiveThreeOpenPct)).toEqual([0.3, 0.4, 0.45]);
  });
  it.each([['rookie', 0.3], ['pro', 0.4], ['elite', 0.45]] as [Tier, number][])('%s: 20 000 seeded open threes go in %f of the time, within 1.5 points', (tier, want) => {
    for (const seed of [7, 11, 13]) {
      const rng = mkRng(seed);
      let made = 0; const N = 20000;
      for (let i = 0; i < N; i++) if (rng() < fiveThreeMake(tier, 0, THREE_M)) made++;
      expect(Math.abs(made / N - want)).toBeLessThan(0.015);
    }
  });
  it('an open three is the target from anywhere behind the line (the corner, the top, a deep one)', () => {
    for (const d of [6.75, 7.24, 7.7, 9]) expect(fiveThreeMake('pro', 0, d)).toBe(0.4);
  });
  it('it is far below what the shared 3-a-side model gives the same shot (which is why 5-on-5 has its own)', () => {
    expect(shared('pro', 'jumper', 0, THREE_M)).toBeGreaterThan(0.75);
    expect(shared('rookie', 'jumper', 0, THREE_M)).toBeGreaterThan(0.45);
    expect(shared('elite', 'jumper', 0, THREE_M)).toBeGreaterThan(0.9);
  });
});

describe('5-on-5: a contested three falls off by the shared model\'s own shape', () => {
  it('the make is the open target times the share of its open make the shared model keeps', () => {
    for (const tier of TIERS) for (const c of [0.2, 0.5, 0.8, 1]) {
      const keep = shared(tier, 'jumper', c, THREE_M) / shared(tier, 'jumper', 0, THREE_M);
      expect(sharedContestFalloff(tier, c, THREE_M)).toBeCloseTo(keep, 12);
      expect(fiveThreeMake(tier, c, THREE_M)).toBeCloseTo(fiveThreeOpenPct(tier) * keep, 12);
    }
  });
  it('more contest is never a better shot, and a smothered three is well under the open one', () => {
    for (const tier of TIERS) {
      let last = Infinity;
      for (let c = 0; c <= 1.0001; c += 0.1) { const p = fiveThreeMake(tier, c, THREE_M); expect(p).toBeLessThanOrEqual(last + 1e-12); last = p; }
      expect(fiveThreeMake(tier, 1, THREE_M)).toBeLessThan(0.6 * fiveThreeOpenPct(tier));
      expect(fiveThreeMake(tier, 1, THREE_M)).toBeGreaterThan(0);
    }
  });
  it('a contest that is not a number is read as open; one outside 0–1 is clamped', () => {
    expect(fiveThreeMake('pro', NaN, THREE_M)).toBe(0.4);
    expect(fiveThreeMake('pro', -1, THREE_M)).toBe(0.4);
    expect(fiveThreeMake('pro', 3, THREE_M)).toBe(fiveThreeMake('pro', 1, THREE_M));
  });
});

describe('5-on-5: a two is unchanged', () => {
  it('a two-point jumper and a layup read the shared model, to the bit, at every tier, range and contest', () => {
    for (const tier of TIERS) for (const c of [0, 0.3, 0.7, 1]) {
      for (const d of [3, 5, 6.5]) expect(fiveAiMake(tier, 'jumper', false, c, d)).toBe(shared(tier, 'jumper', c, d));
      expect(fiveAiMake(tier, 'layup', false, c, 1.5)).toBe(shared(tier, 'layup', c, 1.5));
    }
  });
  it('20 000 seeded open mid-range jumpers go in as often with the three model on as with it off (the same draws)', () => {
    for (const tier of TIERS) {
      const a = mkRng(5), b = mkRng(5); let on = 0, off = 0;
      const pOn = fiveAiMake(tier, 'jumper', false, 0, 5, true), pOff = fiveAiMake(tier, 'jumper', false, 0, 5, false);   // (no draw in the read: once is every time)
      for (let i = 0; i < 20000; i++) { if (a() < pOn) on++; if (b() < pOff) off++; }
      expect(on).toBe(off);
      expect(Math.abs(on / 20000 - shared(tier, 'jumper', 0, 5))).toBeLessThan(0.015);
    }
  });
  it('with the model off a three is the shared model\'s number too (the probe\'s "before")', () => {
    expect(fiveAiMake('pro', 'jumper', true, 0.4, THREE_M, false)).toBe(shared('pro', 'jumper', 0.4, THREE_M));
    expect(fiveAiMake('pro', 'jumper', true, 0, THREE_M, true)).toBe(0.4);
  });
});

describe('5-on-5: the headless game uses it', () => {
  const LEN = { length: { kind: 'clock' as const, periods: 4 as const, periodSec: 120, overtimeSec: 60 } };
  it('ships on; over three 8-minute games AI threes go in under 45 % (they went in over half on the shared model)', () => {
    expect(SIM.FIVE_THREE_ON).toBe(1);
    let made = 0, att = 0, madeOff = 0, attOff = 0;
    for (const seed of [7, 11, 13]) {
      const r = simFiveOnFive({ seed, config: LEN }), q = simFiveOnFive({ seed, config: LEN, sim: { FIVE_THREE_ON: 0 } });
      made += r.shots.corner3.made + r.shots.arc3.made; att += r.threesAtt;
      madeOff += q.shots.corner3.made + q.shots.arc3.made; attOff += q.threesAtt;
      expect(r.finished).toBe(true); expect(r.softLocks).toBe(0);
    }
    expect(att).toBeGreaterThan(20);
    expect(made / att).toBeLessThan(0.45);
    expect(madeOff / attOff).toBeGreaterThan(made / att);
  });
});
