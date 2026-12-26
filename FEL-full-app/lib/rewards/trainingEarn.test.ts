import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MAX_SET_REPS, MIN_SEEN, SEASON_XP_PER_SESSION, SESSIONS_PER_DAY, SET_DONE_SHARE, TRAINING_EARN_ON, XP_PER_SESSION,
  repCounts, repsNeeded, sessionCompleted, setDone, trainingEarn, type EarnInput, type EarnRep, type EarnSet,
} from './trainingEarn';
import { MAX_SET_REPS as READER_MAX_SET_REPS } from '@/lib/coach/formReview/reader';
import { CONFIDENCE_FLOOR } from '@/lib/pose/confidenceFloor';
import { DAILY_XP_CAP } from '@/lib/economy-caps';
import { TRAINING_DAY_XP } from '@/lib/training-day/core';

const good: EarnRep = { read: true, seen: 0.9 };
const unread: EarnRep = { read: false, seen: 0.9 };
const dim: EarnRep = { read: true, seen: 0.3 };
const reps = (n: number, r: EarnRep = good): EarnRep[] => Array.from({ length: n }, () => ({ ...r }));
const set = (planned: number, counted: number, extra: EarnRep[] = []): EarnSet => ({ planned, reps: [...reps(counted), ...extra] });
/** A plan of three sets of 10, all read in full. */
const fullPlan = (): EarnSet[] => [set(10, 10), set(10, 10), set(10, 10)];
const adult = (over: Partial<EarnInput> = {}): EarnInput => ({ sets: fullPlan(), band: 'adult', paidToday: 0, on: 1, ...over });
const PAID = { xp: XP_PER_SESSION, seasonXp: SEASON_XP_PER_SESSION, completed: true, setsDone: 3, setsPlanned: 3, why: 'paid' };

describe('training earns: the switch', () => {
  it('ships at 0, and at 0 nothing is earned', () => {
    expect(TRAINING_EARN_ON).toBe(0);
    expect(trainingEarn({ sets: fullPlan(), band: 'adult', paidToday: 0 })).toEqual({ xp: 0, seasonXp: 0, completed: false, setsDone: 0, setsPlanned: 0, why: 'off' });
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

describe('training earns: a rep counts only when the camera read it and saw clearly', () => {
  it('read and clearly seen counts; anything else does not', () => {
    expect(repCounts(good)).toBe(true);
    expect(repCounts(unread)).toBe(false);
    expect(repCounts(dim)).toBe(false);
    expect(repCounts({ read: true, seen: MIN_SEEN })).toBe(true);
    for (const seen of [0, MIN_SEEN - 0.001, null, NaN, -1, 1.01, Infinity, '0.9' as never, undefined as never]) {
      expect(repCounts({ read: true, seen }), String(seen)).toBe(false);
    }
    expect(repCounts({ read: 'true' as never, seen: 0.9 })).toBe(false);
    expect(repCounts(null)).toBe(false);
  });
  it('the line for "seen clearly" is the confidence floor\'s, and a set is the reader\'s set', () => {
    expect(MIN_SEEN).toBe(CONFIDENCE_FLOOR);
    expect(MAX_SET_REPS).toBe(READER_MAX_SET_REPS);
  });
});

describe('training earns: when a set is done', () => {
  it('needs the share of the planned reps, rounded up', () => {
    expect(SET_DONE_SHARE).toBe(0.8);
    expect([1, 2, 3, 4, 5, 8, 10, 12, 15, 20, 60].map((p) => repsNeeded(p))).toEqual([1, 2, 3, 4, 4, 7, 8, 10, 12, 16, 48]);
  });
  it('8 of 10 counted is done; 7 of 10 is not', () => {
    expect(setDone(set(10, 8))).toBe(true);
    expect(setDone(set(10, 7))).toBe(false);
    expect(setDone(set(10, 10))).toBe(true);
    expect(setDone(set(10, 14))).toBe(true);          // extra reps do no harm
  });
  it('reps the camera did not read or did not see clearly do not make a set done', () => {
    expect(setDone(set(10, 7, reps(3, unread)))).toBe(false);
    expect(setDone(set(10, 7, reps(3, dim)))).toBe(false);
    expect(setDone({ planned: 10, reps: reps(10, unread) })).toBe(false);
    expect(setDone(set(10, 7, [...reps(2, dim), good]))).toBe(true);
  });
  it('a rep\'s faults are not an input: the type has no place for them, and extra fields change nothing', () => {
    const withFaults = { planned: 10, reps: reps(8).map((r) => ({ ...r, faults: ['knee_valgus'], score: 20 })) };
    expect(setDone(withFaults)).toBe(true);
  });
  it('only a set\'s first 60 reps are looked at', () => {
    expect(setDone({ planned: 60, reps: [...reps(60, unread), ...reps(60)] })).toBe(false);
    expect(setDone({ planned: 60, reps: reps(48) })).toBe(true);
  });
  it('a plan that is not a whole number of 1 to 60 reps can never be done', () => {
    for (const planned of [0, -1, 2.5, 61, NaN, Infinity, '10' as never, null as never, undefined as never]) {
      expect(repsNeeded(planned), String(planned)).toBe(0);
      expect(setDone({ planned, reps: reps(60) }), String(planned)).toBe(false);
    }
    expect(setDone(null)).toBe(false);
    expect(setDone({ planned: 10, reps: null as never })).toBe(false);
  });
  it('a share that is not above 0 and at most 1 makes nothing done', () => {
    for (const share of [0, -0.5, 1.01, NaN, Infinity]) expect(setDone(set(10, 10), share), String(share)).toBe(false);
    expect(setDone(set(10, 10), 1)).toBe(true);
    expect(setDone(set(10, 9), 1)).toBe(false);
  });
});

describe('training earns: when a session is completed', () => {
  it('every graded set done', () => {
    expect(sessionCompleted(fullPlan())).toEqual({ completed: true, setsDone: 3, setsPlanned: 3 });
    expect(sessionCompleted([set(10, 8), set(5, 4), set(12, 10)])).toEqual({ completed: true, setsDone: 3, setsPlanned: 3 });
  });
  it('one set short and the session is not completed', () => {
    expect(sessionCompleted([set(10, 10), set(10, 7), set(10, 10)])).toEqual({ completed: false, setsDone: 2, setsPlanned: 3 });
    expect(sessionCompleted([set(10, 10), set(10, 10), { planned: 10, reps: [] }]).completed).toBe(false);
  });
  it('a session with no graded set is not completed', () => {
    expect(sessionCompleted([])).toEqual({ completed: false, setsDone: 0, setsPlanned: 0 });
    expect(sessionCompleted(null).completed).toBe(false);
    expect(sessionCompleted(undefined).completed).toBe(false);
  });
  it('a broken set in the plan blocks completion rather than being skipped', () => {
    expect(sessionCompleted([set(10, 10), null as never]).completed).toBe(false);
    expect(sessionCompleted([set(10, 10), { planned: 0, reps: reps(10) }]).completed).toBe(false);
  });
});

describe('training earns: what an adult is paid', () => {
  it('a completed session pays the table once', () => {
    expect(trainingEarn(adult())).toEqual(PAID);
  });
  it('a session that is not completed pays nothing: there is no part pay', () => {
    const r = trainingEarn(adult({ sets: [set(10, 10), set(10, 10), set(10, 7)] }));
    expect(r).toEqual({ xp: 0, seasonXp: 0, completed: false, setsDone: 2, setsPlanned: 3, why: 'not_completed' });
  });
  it('a session of reps the camera could not read pays nothing', () => {
    const sets = [{ planned: 10, reps: reps(10, unread) }, { planned: 10, reps: reps(10, dim) }];
    expect(trainingEarn(adult({ sets }))).toMatchObject({ xp: 0, seasonXp: 0, why: 'not_completed' });
  });
  it('no graded work pays nothing', () => {
    expect(trainingEarn(adult({ sets: [] }))).toMatchObject({ xp: 0, why: 'no_graded_work' });
    expect(trainingEarn(adult({ sets: null as never }))).toMatchObject({ xp: 0, why: 'no_graded_work' });
  });
  it('form does not change pay', () => {
    const faulty = fullPlan().map((s) => ({ ...s, reps: s.reps.map((r) => ({ ...r, faults: ['a', 'b'] })) }));
    expect(trainingEarn(adult({ sets: faulty }))).toEqual(trainingEarn(adult()));
  });
});

describe('training earns: the daily cap', () => {
  it('one paid session a day by default', () => {
    expect(SESSIONS_PER_DAY).toBe(1);
    expect(trainingEarn(adult({ paidToday: 0 })).why).toBe('paid');
    expect(trainingEarn(adult({ paidToday: 1 }))).toEqual({ ...PAID, xp: 0, seasonXp: 0, why: 'daily_cap' });
    expect(trainingEarn(adult({ paidToday: 7 })).xp).toBe(0);
  });
  it('however many sessions are claimed in a day, the total never passes the cap', () => {
    for (const sessionsPerDay of [1, 2, 3]) {
      let paidToday = 0, xp = 0;
      for (let k = 0; k < 40; k++) {
        const r = trainingEarn(adult({ paidToday, table: { sessionsPerDay } }));
        if (r.why === 'paid') paidToday += 1;
        xp += r.xp;
      }
      expect(paidToday).toBe(sessionsPerDay);
      expect(xp).toBe(sessionsPerDay * XP_PER_SESSION);
    }
  });
  it('a count of what was already paid that cannot be trusted pays nothing', () => {
    for (const bad of [NaN, -1, 0.5, Infinity, '0' as never, null as never, undefined as never]) {
      expect(trainingEarn(adult({ paidToday: bad })), String(bad)).toMatchObject({ xp: 0, seasonXp: 0, why: 'daily_cap' });
    }
  });
  it('a broken table pays nothing rather than something large', () => {
    for (const bad of [NaN, -5, Infinity, '9' as never]) {
      const r = trainingEarn(adult({ table: { xpPerSession: bad, seasonXpPerSession: bad } }));
      expect(r.xp + r.seasonXp, String(bad)).toBe(0);
      expect(trainingEarn(adult({ table: { sessionsPerDay: bad } })).xp, `cap ${bad}`).toBe(0);
      expect(trainingEarn(adult({ table: { setDoneShare: bad } })).xp, `share ${bad}`).toBe(0);
    }
  });
  it('a day\'s most is small beside a day of play, and in scale with the training day', () => {
    expect((XP_PER_SESSION * SESSIONS_PER_DAY) / DAILY_XP_CAP).toBeLessThan(0.01);
    expect(XP_PER_SESSION).toBeGreaterThanOrEqual(TRAINING_DAY_XP);
  });
});

describe('training earns: teens earn by the training day only', () => {
  it('a teen gets nothing from this rule, whatever the session', () => {
    expect(trainingEarn(adult({ band: 'teen' }))).toEqual({ xp: 0, seasonXp: 0, completed: false, setsDone: 0, setsPlanned: 0, why: 'teen_training_day' });
  });
  it('a teen\'s sets are not even counted', () => {
    const r = trainingEarn(adult({ band: 'teen' }));
    expect(r.setsPlanned).toBe(0);
    expect(r.setsDone).toBe(0);
  });
  it('there is no option that makes a teen earn here', () => {
    const forced = { ...adult({ band: 'teen' }), teenPays: true, table: { teenPays: true } } as unknown as EarnInput;
    expect(trainingEarn(forced).why).toBe('teen_training_day');
    const src = readFileSync('lib/rewards/trainingEarn.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/teenPays/);
  });
  it('an unknown age gets nothing', () => {
    expect(trainingEarn(adult({ band: 'unknown' })).why).toBe('age');
    expect(trainingEarn(adult({ band: 'child' as never })).why).toBe('age');
    expect(trainingEarn(adult({ band: undefined as never })).xp).toBe(0);
  });
  it('this file does not touch the training-day rule', () => {
    const src = readFileSync('lib/rewards/trainingEarn.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/^import /m);
  });
});

describe('training earns: no pressure, and nothing that wins a game', () => {
  it('pays account XP and season XP and nothing else', () => {
    expect(Object.keys(trainingEarn(adult())).sort()).toEqual(['completed', 'seasonXp', 'setsDone', 'setsPlanned', 'why', 'xp']);
  });
  it('never returns a negative or fractional amount', () => {
    for (const table of [{}, { xpPerSession: 12.7 }, { xpPerSession: 0 }, { seasonXpPerSession: 99.9 }]) {
      const r = trainingEarn(adult({ table }));
      for (const v of [r.xp, r.seasonXp, r.setsDone, r.setsPlanned]) expect(Number.isInteger(v) && v >= 0).toBe(true);
    }
  });
  it('has no streak, multiplier, decay or loss in it, and no way to reach money or a ladder', () => {
    const src = readFileSync('lib/rewards/trainingEarn.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/streak|multiplier|decay|penalt|lose|lost|comeback/i);
    expect(src).not.toMatch(/\blc\b|labCredit|shard|ladder|rating|elo|wallet|hoops|prisma|fetch\(/i);
    expect(src).not.toMatch(/Date\.now|new Date/);
  });
  it('the same session earns the same whenever it is done: yesterday is not an input', () => {
    const withExtra = trainingEarn({ ...adult(), streakDays: 30, lastTrainedAt: new Date(0) } as EarnInput);
    expect(withExtra).toEqual(trainingEarn(adult()));
  });
});
