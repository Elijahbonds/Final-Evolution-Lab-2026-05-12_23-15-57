import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CLEAN_BONUS_XP, DAILY_REP_CAP, DAILY_XP_CAP_TRAINING, MAX_SET_REPS, MIN_SEEN, SEASON_XP_PER_REP, TRAINING_EARN_ON,
  XP_PER_REP, repPays, trainingEarn, type EarnInput, type EarnRep,
} from './trainingEarn';
import { MAX_SET_REPS as READER_MAX_SET_REPS } from '@/lib/coach/formReview/reader';
import { CONFIDENCE_FLOOR } from '@/lib/pose/confidenceFloor';
import { DAILY_XP_CAP } from '@/lib/economy-caps';

const good: EarnRep = { read: true, seen: 0.9, faults: [] };
const reps = (n: number, r: EarnRep = good): EarnRep[] => Array.from({ length: n }, () => ({ ...r }));
const fresh = { reps: 0, xp: 0, seasonXp: 0 };
const adult = (over: Partial<EarnInput> = {}): EarnInput => ({ reps: reps(10), band: 'adult', today: fresh, on: 1, ...over });

describe('training earns: the switch', () => {
  it('ships at 0, and at 0 nothing is earned', () => {
    expect(TRAINING_EARN_ON).toBe(0);
    expect(trainingEarn({ reps: reps(10), band: 'adult', today: fresh })).toEqual({ xp: 0, seasonXp: 0, paidReps: 0, unreadReps: 0, cappedReps: 0, why: 'off' });
    expect(trainingEarn(adult({ on: 0 })).why).toBe('off');
  });
  it('is imported by nothing but its own test', () => {
    const skip = new Set(['node_modules', '.next', '.git', 'public', 'docs']);
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
      if (skip.has(name)) return [];
      const p = join(dir, name);
      if (statSync(p).isDirectory()) return walk(p);
      return /\.(ts|tsx|mts|js|mjs)$/.test(name) ? [p] : [];
    });
    const users = ['app', 'components', 'lib', 'scripts', 'tests'].flatMap(walk)
      .filter((f) => /trainingEarn['"]/.test(readFileSync(f, 'utf8')))
      .map((f) => f.replace(/\\/g, '/'));
    expect(users).toEqual(['lib/rewards/trainingEarn.test.ts']);
  }, 60_000);
});

describe('training earns: only a rep the camera read and saw clearly', () => {
  it('a read, clearly seen rep pays the table', () => {
    expect(trainingEarn(adult())).toEqual({ xp: 10 * XP_PER_REP, seasonXp: 10 * SEASON_XP_PER_REP, paidReps: 10, unreadReps: 0, cappedReps: 0, why: 'paid' });
  });
  it('a rep that was counted but not read pays nothing', () => {
    const r = trainingEarn(adult({ reps: reps(10, { read: false, seen: 0.95 }) }));
    expect(r).toMatchObject({ xp: 0, seasonXp: 0, paidReps: 0, unreadReps: 10, why: 'nothing_read' });
  });
  it('a rep the camera did not see clearly pays nothing, and neither does one with no number', () => {
    for (const seen of [0, 0.2, MIN_SEEN - 0.001, null, NaN, -1, 1.01, Infinity, '0.9' as never, undefined as never]) {
      expect(repPays({ read: true, seen }), String(seen)).toBe(false);
      expect(trainingEarn(adult({ reps: reps(5, { read: true, seen }) })).xp, String(seen)).toBe(0);
    }
    expect(repPays({ read: true, seen: MIN_SEEN })).toBe(true);
    expect(repPays({ read: true, seen: 1 })).toBe(true);
    expect(repPays({ read: 'true' as never, seen: 0.9 })).toBe(false);
    expect(repPays(null)).toBe(false);
  });
  it('a mixed set pays only its good reps', () => {
    const set = [...reps(4), ...reps(3, { read: false, seen: 0.9 }), ...reps(2, { read: true, seen: 0.3 })];
    expect(trainingEarn(adult({ reps: set }))).toMatchObject({ paidReps: 4, unreadReps: 5, xp: 4 * XP_PER_REP, why: 'paid' });
  });
  it('the line for "seen clearly" is the confidence floor\'s, and a set is the reader\'s set', () => {
    expect(MIN_SEEN).toBe(CONFIDENCE_FLOOR);
    expect(MAX_SET_REPS).toBe(READER_MAX_SET_REPS);
  });
  it('an empty or broken list of reps pays nothing', () => {
    expect(trainingEarn(adult({ reps: [] })).why).toBe('nothing_read');
    expect(trainingEarn(adult({ reps: null as never })).xp).toBe(0);
    expect(trainingEarn(adult({ reps: [null, undefined, {}] as never })).xp).toBe(0);
  });
});

describe('training earns: form does not change pay unless the owner says so', () => {
  it('by default a rep with faults pays what a clean rep pays', () => {
    expect(CLEAN_BONUS_XP).toBe(0);
    const clean = trainingEarn(adult({ reps: reps(8) }));
    const faulty = trainingEarn(adult({ reps: reps(8, { read: true, seen: 0.9, faults: ['knee_valgus', 'heels_up'] }) }));
    expect(faulty).toEqual(clean);
  });
  it('with a clean bonus set, only a rep read with no fault gets it', () => {
    const table = { cleanBonusXp: 2 };
    expect(trainingEarn(adult({ reps: reps(3), table })).xp).toBe(3 * (XP_PER_REP + 2));
    expect(trainingEarn(adult({ reps: reps(3, { read: true, seen: 0.9, faults: ['x'] }), table })).xp).toBe(3 * XP_PER_REP);
    expect(trainingEarn(adult({ reps: reps(3, { read: true, seen: 0.9 }), table })).xp).toBe(3 * XP_PER_REP);   // faults not given: no bonus
  });
});

describe('training earns: caps', () => {
  it('a set pays at most its first 60 reps', () => {
    const r = trainingEarn(adult({ reps: reps(75), table: { dailyRepCap: 1000, dailyXpCap: 1000 } }));
    expect(r).toMatchObject({ paidReps: 60, cappedReps: 15, xp: 60 * XP_PER_REP });
  });
  it('the day stops at the rep cap', () => {
    const r = trainingEarn(adult({ reps: reps(20), today: { reps: DAILY_REP_CAP - 5, xp: 0, seasonXp: 0 } }));
    expect(r).toMatchObject({ paidReps: 5, cappedReps: 15, why: 'paid' });
    expect(trainingEarn(adult({ today: { reps: DAILY_REP_CAP, xp: 0, seasonXp: 0 } }))).toMatchObject({ xp: 0, paidReps: 0, cappedReps: 10, why: 'daily_cap' });
  });
  it('the day stops at the XP cap, for account XP and season XP each', () => {
    const r = trainingEarn(adult({ reps: reps(20), today: { reps: 0, xp: DAILY_XP_CAP_TRAINING - 3, seasonXp: DAILY_XP_CAP_TRAINING - 7 }, table: { dailyRepCap: 1000 } }));
    expect(r.xp).toBe(3);
    expect(r.seasonXp).toBe(7);
    expect(trainingEarn(adult({ today: { reps: 0, xp: DAILY_XP_CAP_TRAINING, seasonXp: DAILY_XP_CAP_TRAINING } })).why).toBe('daily_cap');
  });
  it('however many sets are claimed in a day, the total never passes the caps', () => {
    let today = { reps: 0, xp: 0, seasonXp: 0 };
    for (let set = 0; set < 50; set++) {
      const r = trainingEarn(adult({ reps: reps(60), today, table: { cleanBonusXp: 5 } }));
      today = { reps: today.reps + r.paidReps, xp: today.xp + r.xp, seasonXp: today.seasonXp + r.seasonXp };
    }
    expect(today.reps).toBeLessThanOrEqual(DAILY_REP_CAP);
    expect(today.xp).toBe(DAILY_XP_CAP_TRAINING);
    expect(today.seasonXp).toBeLessThanOrEqual(DAILY_XP_CAP_TRAINING);
  });
  it('a count of what was already paid that cannot be trusted pays nothing', () => {
    for (const bad of [NaN, -1, 0.5, Infinity, '0' as never, null as never]) {
      expect(trainingEarn(adult({ today: { reps: bad, xp: 0, seasonXp: 0 } })).xp, `reps ${bad}`).toBe(0);
      expect(trainingEarn(adult({ today: { reps: 0, xp: bad, seasonXp: 0 } })).xp, `xp ${bad}`).toBe(0);
      expect(trainingEarn(adult({ today: { reps: 0, xp: 0, seasonXp: bad } })).xp, `season ${bad}`).toBe(0);
    }
    expect(trainingEarn(adult({ today: undefined as never })).xp).toBe(0);
  });
  it('a broken table pays nothing rather than something large', () => {
    for (const bad of [NaN, -5, Infinity, '9' as never]) {
      const r = trainingEarn(adult({ table: { xpPerRep: bad, seasonXpPerRep: bad } }));
      expect(r.xp, String(bad)).toBe(0);
      expect(r.seasonXp, String(bad)).toBe(0);
    }
    expect(trainingEarn(adult({ table: { dailyXpCap: NaN } })).xp).toBe(0);
    expect(trainingEarn(adult({ table: { dailyRepCap: -1 } })).xp).toBe(0);
  });
  it('a day of training reps is small beside a day of play', () => {
    // The day's training cap against the account's own daily XP cap: under one per cent.
    expect(DAILY_XP_CAP_TRAINING / DAILY_XP_CAP).toBeLessThan(0.01);
  });
});

describe('training earns: age', () => {
  it('an under-18 or unknown age earns nothing by default', () => {
    expect(trainingEarn(adult({ band: 'teen' }))).toMatchObject({ xp: 0, seasonXp: 0, why: 'age' });
    expect(trainingEarn(adult({ band: 'unknown' }))).toMatchObject({ xp: 0, seasonXp: 0, why: 'age' });
    expect(trainingEarn(adult({ band: 'child' as never })).why).toBe('age');
  });
  it('if the owner lets teens earn, a teen earns exactly what an adult does, and unknown still earns nothing', () => {
    expect(trainingEarn(adult({ band: 'teen', teenPays: true }))).toEqual(trainingEarn(adult()));
    expect(trainingEarn(adult({ band: 'unknown', teenPays: true })).why).toBe('age');
  });
});

describe('training earns: no pressure, and nothing that wins a game', () => {
  it('pays account XP and season XP and nothing else', () => {
    expect(Object.keys(trainingEarn(adult())).sort()).toEqual(['cappedReps', 'paidReps', 'seasonXp', 'unreadReps', 'why', 'xp']);
  });
  it('never returns a negative or fractional amount', () => {
    for (const n of [0, 1, 7, 60, 200]) {
      for (const today of [fresh, { reps: 99, xp: 99, seasonXp: 99 }, { reps: 500, xp: 500, seasonXp: 500 }]) {
        const r = trainingEarn(adult({ reps: reps(n), today, table: { cleanBonusXp: 3 } }));
        for (const v of [r.xp, r.seasonXp, r.paidReps, r.unreadReps, r.cappedReps]) {
          expect(Number.isInteger(v) && v >= 0).toBe(true);
        }
      }
    }
  });
  it('has no streak, multiplier, decay or loss in it, and no way to reach money or a ladder', () => {
    const src = readFileSync('lib/rewards/trainingEarn.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/streak|multiplier|decay|penalt|lose|lost|comeback/i);
    expect(src).not.toMatch(/\blc\b|labCredit|shard|ladder|rating|elo|wallet|hoops|prisma|fetch\(/i);
    expect(src).not.toMatch(/^import /m);
    expect(src).not.toMatch(/Date\.now|new Date/);
  });
  it('the same set earns the same whenever it is done: yesterday is not an input', () => {
    expect(trainingEarn(adult())).toEqual(trainingEarn(adult()));
    // There is no streak or last-trained field; one forced in changes nothing.
    const withExtra = trainingEarn({ ...adult(), streakDays: 30, lastTrainedAt: new Date(0) } as EarnInput);
    expect(withExtra).toEqual(trainingEarn(adult()));
  });
});
