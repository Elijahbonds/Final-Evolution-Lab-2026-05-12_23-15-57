// REFERRAL-AGE-GATE-2: the adult check that referral attribution and the referral code mint share (lib/marketing/referralAdult.ts).
// New file. Strict verified-adult rule, age read from User.dobYear in the database with an explicit select, fails closed.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { areBothReferralAdults, isReferralAdult } from '@/lib/marketing/referralAdult';

const Y = new Date().getFullYear();

function fakeDb(dob: Record<string, number | null | 'THROW'>) {
  const calls: Array<{ where: unknown; select: unknown }> = [];
  const db = {
    user: {
      findUnique: async (a: { where: { id: string }; select: unknown }) => {
        calls.push({ where: a.where, select: a.select });
        const v = dob[a.where.id];
        if (v === 'THROW') throw Object.assign(new Error('db down'), { code: 'P1001' });
        return a.where.id in dob ? { dobYear: v } : null;
      },
    },
  };
  return { db: db as never, calls };
}

afterEach(() => vi.restoreAllMocks());

describe('isReferralAdult', () => {
  it('a verified adult passes', async () => {
    expect(await isReferralAdult(fakeDb({ a: Y - 30 }).db, 'a')).toBe(true);
    expect(await isReferralAdult(fakeDb({ a: Y - 19 }).db, 'a')).toBe(true);
  });
  it.each([
    ['a teen', Y - 15],
    ['a 17-year-old by year', Y - 17],
    ['an exact 18-year gap (may still be 17)', Y - 18],
    ['an unknown age', null],
    ['a future birth year', Y + 1],
    ['a placeholder year', 1850],
  ])('%s is not an adult', async (_n, dob) => {
    expect(await isReferralAdult(fakeDb({ a: dob }).db, 'a')).toBe(false);
  });
  it('a missing user row, an empty id and a failed read all fail closed (and the read failure is not thrown)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await isReferralAdult(fakeDb({}).db, 'ghost')).toBe(false);
    expect(await isReferralAdult(fakeDb({ a: Y - 30 }).db, '')).toBe(false);
    expect(await isReferralAdult(fakeDb({ a: 'THROW' }).db, 'a')).toBe(false);
  });
  it('reads only User.dobYear from the database, by id', async () => {
    const { db, calls } = fakeDb({ a: Y - 30 });
    await isReferralAdult(db, 'a');
    expect(calls).toEqual([{ where: { id: 'a' }, select: { dobYear: true } }]);
  });
});

describe('areBothReferralAdults', () => {
  it('needs both sides', async () => {
    const dob = { adult1: Y - 30, adult2: Y - 25, teen: Y - 15, nodob: null };
    expect(await areBothReferralAdults(fakeDb(dob).db, 'adult1', 'adult2')).toBe(true);
    expect(await areBothReferralAdults(fakeDb(dob).db, 'teen', 'adult2')).toBe(false);
    expect(await areBothReferralAdults(fakeDb(dob).db, 'adult1', 'teen')).toBe(false);
    expect(await areBothReferralAdults(fakeDb(dob).db, 'nodob', 'adult2')).toBe(false);
    expect(await areBothReferralAdults(fakeDb(dob).db, 'adult1', 'nodob')).toBe(false);
    expect(await areBothReferralAdults(fakeDb(dob).db, 'teen', 'teen')).toBe(false);
    expect(await areBothReferralAdults(fakeDb(dob).db, '', 'adult2')).toBe(false);
    expect(await areBothReferralAdults(fakeDb(dob).db, 'adult1', '')).toBe(false);
  });
  it('a refused new user stops before the referrer is read', async () => {
    const { db, calls } = fakeDb({ adult1: Y - 30, teen: Y - 15 });
    expect(await areBothReferralAdults(db, 'adult1', 'teen')).toBe(false);
    expect(calls.map((c) => (c.where as { id: string }).id)).toEqual(['teen']);
  });
});
