// REFERRAL-AGE-GATE-2: convertReferralOnSignup (lib/marketing/referral.ts, called from app/api/signup/route.ts) attributes a
// referral and pays the referrer REFERRAL_BONUS shards only when BOTH the referrer and the new user are verified adults.
// Anything else — a minor on either side, an unknown age, a failed age read — stores no conversion, counts no signup, pays
// nothing and sends no email. New file; no existing test is edited (every existing signup test mocks this function).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  grants: [] as Array<Record<string, unknown>>,
  emails: [] as unknown[][],
}));
vi.mock('@/lib/wallet/wallet-service', () => ({
  grantServerReward: async (_db: unknown, a: Record<string, unknown>) => { h.grants.push(a); return { granted: { shards: 25 } }; },
  // LANG-PASS B14 (owner 2026-10-20, confirmed 2026-12-17): the sign-up referral pays Lab Credits (applyLc) plus a cosmetic now
  applyLc: async (_db: unknown, a: Record<string, unknown>) => { h.grants.push(a); return { entryId: 'e1', delta: a.delta, balanceAfter: a.delta, replayed: false }; },
  resolveRule: async () => null,
}));
vi.mock('@/lib/marketing/email', () => ({ sendReferralRewardEmail: (...a: unknown[]) => { h.emails.push(a); } }));

import { convertReferralOnSignup } from '@/lib/marketing/referral';

const Y = new Date().getFullYear();
const CODE = 'ABCD2345';

type Dob = number | null | 'THROW';
function makeDb(o: { dob: Record<string, Dob>; lead?: { stage: string; referredByCode: string | null } | null; existing?: boolean }) {
  const log: string[] = [];
  const conversions: unknown[] = [];
  const cosmetics: unknown[] = [];
  const codeUpdates: unknown[] = [];
  const leadUpdates: unknown[] = [];
  const db = {
    user: {
      findUnique: async (a: { where: { id: string }; select: Record<string, boolean> }) => {
        log.push(`user.findUnique:${a.where.id}:${Object.keys(a.select).join(',')}`);
        const v = o.dob[a.where.id];
        if (v === 'THROW') throw Object.assign(new Error('db down'), { code: 'P1001' });
        if (!(a.where.id in o.dob)) return null;
        // the same table also answers the referrer's email/name read
        return { dobYear: v, email: 'ref@fel.test', name: 'Ref' };
      },
    },
    marketingLead: {
      findUnique: async () => o.lead ?? null,
      update: async (a: unknown) => { leadUpdates.push(a); return {}; },
    },
    referralCode: {
      findUnique: async (a: { where: { code?: string } }) => (a.where.code === CODE ? { id: 'rc1', userId: 'ref', code: CODE } : null),
      update: async (a: unknown) => { codeUpdates.push(a); return {}; },
    },
    referralConversion: {
      findUnique: async () => (o.existing ? { shardsAwarded: 25 } : null),
      create: async (a: unknown) => { conversions.push(a); return {}; },
    },
    walletLedgerEntry: { count: async () => 0 },
    cardOwnership: { create: async (a: unknown) => { cosmetics.push(a); return {}; } },
  };
  return { db: db as never, log, conversions, codeUpdates, leadUpdates, cosmetics };
}
const call = (db: never, over: Partial<{ referredUserId: string; refCode: string | null }> = {}) =>
  convertReferralOnSignup(db, { referredUserId: 'new', email: 'New@FEL.test', refCode: CODE, ...over });
const nothingPaid = (r: { conversions: unknown[]; codeUpdates: unknown[]; cosmetics?: unknown[] }) => {
  expect(h.grants).toEqual([]);
  expect(r.cosmetics ?? []).toEqual([]);
  expect(h.emails).toEqual([]);
  expect(r.conversions).toEqual([]);
  expect(r.codeUpdates).toEqual([]);
};

beforeEach(() => {
  h.grants = [];
  h.emails = [];
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('convertReferralOnSignup: adult referrer + adult new user (unchanged behaviour)', () => {
  // LANG-PASS B14: the reward is Lab Credits plus a cosmetic (was 25 shards from the mocked grant); everything else is as before
  it('attributes, pays the referrer Lab Credits and a cosmetic once, counts the signup and emails', async () => {
    const r = makeDb({ dob: { ref: Y - 30, new: Y - 25 } });
    expect(await call(r.db)).toEqual({ converted: true, shards: 0, lc: 50, cosmetic: 'card_avatar_neon_visor' });
    expect(h.grants).toHaveLength(1);
    expect(h.grants[0]).toMatchObject({ playerId: 'ref', idempotencyKey: 'referral:new', reasonCode: 'REFERRAL_SIGNUP_LC', delta: 50 });
    expect(r.cosmetics).toEqual([{ data: { userId: 'ref', cardKey: 'card_avatar_neon_visor' } }]);
    expect(r.conversions).toHaveLength(1);
    expect(r.codeUpdates).toHaveLength(1);
    expect(h.emails).toHaveLength(1);
  });
  it('reads only User.dobYear for the two age checks (explicit select)', async () => {
    const r = makeDb({ dob: { ref: Y - 30, new: Y - 25 } });
    await call(r.db);
    expect(r.log.filter((l) => l.endsWith(':dobYear'))).toEqual(['user.findUnique:new:dobYear', 'user.findUnique:ref:dobYear']);
  });
});

describe('convertReferralOnSignup: non-adults are not attributed and earn nobody shards', () => {
  it.each([
    ['a teen signs up with an adult referrer', { ref: Y - 30, new: Y - 15 }],
    ['an adult signs up with a teen referrer', { ref: Y - 15, new: Y - 30 }],
    ['two teens', { ref: Y - 16, new: Y - 14 }],
    ['an exact-18-gap new user (may still be 17)', { ref: Y - 30, new: Y - 18 }],
    ['an exact-18-gap referrer (may still be 17)', { ref: Y - 18, new: Y - 30 }],
    ['the new user has no birth year', { ref: Y - 30, new: null }],
    ['the referrer has no birth year', { ref: null, new: Y - 30 }],
    ['the new user row is missing', { ref: Y - 30 }],
    ['the referrer row is missing', { new: Y - 30 }],
  ] as Array<[string, Record<string, Dob>]>)('%s', async (_n, dob) => {
    const r = makeDb({ dob });
    expect(await call(r.db)).toEqual({ converted: false, shards: 0 });
    nothingPaid(r);
  });

  it('a failed age read on either side fails closed', async () => {
    for (const dob of [{ ref: Y - 30, new: 'THROW' }, { ref: 'THROW', new: Y - 30 }] as Array<Record<string, Dob>>) {
      const r = makeDb({ dob });
      expect(await call(r.db)).toEqual({ converted: false, shards: 0 });
      nothingPaid(r);
    }
  });

  it('a teen arriving through a lead-captured code (no ?ref= on the signup) is refused too', async () => {
    const r = makeDb({ dob: { ref: Y - 30, new: Y - 15 }, lead: { stage: 'subscribed', referredByCode: CODE.toLowerCase() } });
    expect(await call(r.db, { refCode: null })).toEqual({ converted: false, shards: 0 });
    nothingPaid(r);
  });

  it('the lead still moves to converted (lifecycle, not attribution), but nothing is attributed', async () => {
    const r = makeDb({ dob: { ref: Y - 30, new: Y - 15 }, lead: { stage: 'subscribed', referredByCode: CODE } });
    await call(r.db);
    expect(r.leadUpdates).toHaveLength(1);
    nothingPaid(r);
  });
});

describe('convertReferralOnSignup: the cases the gate does not change', () => {
  it('self-referral is still refused and no age is read', async () => {
    const r = makeDb({ dob: { ref: Y - 30 } });
    expect(await call(r.db, { referredUserId: 'ref' })).toEqual({ converted: false, shards: 0 });
    expect(r.log).toEqual([]);
    nothingPaid(r);
  });
  it('no code, or an unknown code: no age is read and nothing happens', async () => {
    const a = makeDb({ dob: { ref: Y - 30, new: Y - 30 } });
    expect(await call(a.db, { refCode: null })).toEqual({ converted: false, shards: 0 });
    expect(await call(a.db, { refCode: 'ZZZZ9999' })).toEqual({ converted: false, shards: 0 });
    expect(a.log).toEqual([]);
    nothingPaid(a);
  });
  it('an already-recorded conversion is answered as before and pays nothing new', async () => {
    const r = makeDb({ dob: { ref: Y - 30, new: Y - 30 }, existing: true });
    expect(await call(r.db)).toEqual({ converted: true, shards: 25 });
    nothingPaid(r);
  });
});
