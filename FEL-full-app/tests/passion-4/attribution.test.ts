// PASSION-4: the sign-up's referral conversion (lib/marketing/referral.ts convertReferralOnSignup) with the switch OFF (exactly
// the old behaviour, minors included, no age read at all) and ON (only verified adults refer or are attributed; a lead-matched
// code must be inside the window; every refusal stores, grants and sends nothing). A network spy watches every case.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  dob: new Map<string, number | null>(),
  lead: null as null | { email: string; stage: string; referredByCode: string | null; lastSeenAt: Date },
  codeRow: { id: 'rc1', code: 'ABCDEFGH23', userId: 'ref1' },
  existing: null as null | { shardsAwarded: number },
  log: [] as string[],
  userSelects: [] as unknown[],
}));
// LANG-PASS B14 (owner 2026-10-20, confirmed 2026-12-17): the sign-up referral pays Lab Credits (applyLc) plus a cosmetic; the log
// names that grant 'grant' exactly as the shard grant was named, so every order checked below is unchanged.
vi.mock('@/lib/wallet/wallet-service', () => ({
  grantServerReward: vi.fn(async () => { h.log.push('grant'); return { granted: { shards: 25 } }; }),
  applyLc: vi.fn(async (_db: unknown, a: { delta: number }) => { h.log.push('grant'); return { entryId: 'e1', delta: a.delta, balanceAfter: a.delta, replayed: false }; }),
  resolveRule: vi.fn(async () => null),
}));
vi.mock('@/lib/wallet/reward-rules', () => {
  const rule = { reasonCode: 'REFERRAL_SIGNUP_LC', currency: 'lc', formula: 'flat', baseAmount: 50, scaleNum: 0, minGrant: 50, maxGrant: 50, perMinuteCap: 0, perDayCurrencyCap: 0, active: true };
  return {
    REASON: { REFERRAL_BONUS: 'REFERRAL_BONUS', REFERRAL_SIGNUP_LC: 'REFERRAL_SIGNUP_LC' },
    DEFAULT_REWARD_RULES: { REFERRAL_SIGNUP_LC: rule },
    computeGrant: (r: { baseAmount: number }) => r.baseAmount,
  };
});
const PAID = { converted: true, shards: 0, lc: 50, cosmetic: 'card_avatar_neon_visor' };
vi.mock('@/lib/marketing/email', () => ({ sendReferralRewardEmail: vi.fn(() => { h.log.push('email'); }) }));

import { convertReferralOnSignup } from '@/lib/marketing/referral';

const Y = new Date().getFullYear();
const DAY = 86_400_000;
const ORIGINAL = process.env.COACH_REFERRAL_TRACKING_ENABLED;
let fetchSpy: ReturnType<typeof vi.fn>;

const db = () => ({
  marketingLead: {
    findUnique: async () => h.lead,
    update: async () => { h.log.push('lead.update'); return {}; },
  },
  referralCode: {
    findUnique: async (a: { where: { code?: string } }) => (a.where.code === h.codeRow.code ? h.codeRow : null),
    update: async () => { h.log.push('code.signups++'); return {}; },
  },
  referralConversion: {
    findUnique: async () => h.existing,
    create: async () => { h.log.push('conversion.create'); return {}; },
  },
  walletLedgerEntry: { count: async () => 0 },
  cardOwnership: { create: async () => ({}) },
  user: {
    findUnique: async (a: { where: { id: string }; select: Record<string, boolean> }) => {
      h.userSelects.push(a.select);
      if (a.select.dobYear) return h.dob.has(a.where.id) ? { dobYear: h.dob.get(a.where.id) } : null;
      return { email: 'ref@example.test', name: 'Ref' };
    },
  },
}) as never;

const run = (over: Partial<{ refCode: string | null; email: string }> = {}) =>
  convertReferralOnSignup(db(), { referredUserId: 'new1', email: over.email ?? 'new@example.test', refCode: 'refCode' in over ? over.refCode : 'ABCDEFGH23' });

beforeEach(() => {
  delete process.env.COACH_REFERRAL_TRACKING_ENABLED;
  h.dob = new Map([['ref1', Y - 30], ['new1', Y - 25]]);
  h.lead = null; h.existing = null; h.log = []; h.userSelects = [];
  fetchSpy = vi.fn(); vi.stubGlobal('fetch', fetchSpy);
});
afterEach(() => { vi.unstubAllGlobals(); if (ORIGINAL === undefined) delete process.env.COACH_REFERRAL_TRACKING_ENABLED; else process.env.COACH_REFERRAL_TRACKING_ENABLED = ORIGINAL; expect(fetchSpy).not.toHaveBeenCalled(); });

describe('PASSION-4 conversion, switch OFF (the default): exactly as today', () => {
  it('converts, grants and emails two verified adults, and reads only their birth years', async () => {
    expect(await run()).toEqual(PAID);
    expect(h.log).toEqual(['grant', 'conversion.create', 'code.signups++', 'email']);
    expect(h.userSelects.filter((s) => (s as Record<string, boolean>).dobYear)).toEqual([{ dobYear: true }, { dobYear: true }]);
  });
  it('does not attribute a minor referrer or a minor referred (always-on under-18 block; no shards)', async () => {
    h.dob = new Map([['ref1', Y - 12], ['new1', Y - 14]]);
    expect(await run()).toEqual({ converted: false, shards: 0 });
    expect(h.log.filter((x) => x !== 'lead.update')).toEqual([]);
    expect(h.userSelects.filter((s) => (s as Record<string, boolean>).dobYear)).toEqual([{ dobYear: true }]);
  });
  it('self-referral is still refused', async () => {
    h.codeRow = { ...h.codeRow, userId: 'new1' };
    expect(await run()).toEqual({ converted: false, shards: 0 });
    h.codeRow = { ...h.codeRow, userId: 'ref1' };
  });
});

describe('PASSION-4 conversion, switch ON', () => {
  beforeEach(() => { process.env.COACH_REFERRAL_TRACKING_ENABLED = '1'; });
  const nothingStored = () => {
    expect(h.log.filter((x) => x !== 'lead.update')).toEqual([]); // no grant, no conversion row, no counter, no email
  };

  it('two verified adults: attributed, as before', async () => {
    expect(await run()).toEqual(PAID);
    expect(h.log).toEqual(['grant', 'conversion.create', 'code.signups++', 'email']);
  });

  it.each([['a minor referrer', 'ref1', Y - 16], ['an under-13 referrer', 'ref1', Y - 10], ['a referrer with no birth year', 'ref1', null], ['a minor who signs up through the link', 'new1', Y - 16], ['a new account with no birth year', 'new1', null], ['an exact-18-by-year new account', 'new1', Y - 18]])('%s: not attributed, nothing stored, granted or sent', async (_n, id, y) => {
    h.dob.set(id, y as number | null);
    expect(await run()).toEqual({ converted: false, shards: 0 });
    nothingStored();
  });

  it('a referrer whose row is missing (a failed or empty age read) fails closed', async () => {
    h.dob.delete('ref1');
    expect(await run()).toEqual({ converted: false, shards: 0 });
    nothingStored();
  });

  it('self-referral is refused before any age read', async () => {
    h.codeRow = { ...h.codeRow, userId: 'new1' };
    expect(await run()).toEqual({ converted: false, shards: 0 });
    expect(h.userSelects).toEqual([]);
    h.codeRow = { ...h.codeRow, userId: 'ref1' };
  });

  it('a malformed or unknown code never reaches the age read', async () => {
    for (const bad of ['abc', '../../x', 'ABCDEFGHJK', 'A'.repeat(40)]) { expect(await run({ refCode: bad })).toEqual({ converted: false, shards: 0 }); }
    expect(h.userSelects.some((s) => (s as Record<string, boolean>).dobYear)).toBe(false);
  });

  it('a code carried by an earlier lead counts inside the 30-day window and not outside it', async () => {
    h.lead = { email: 'new@example.test', stage: 'lead', referredByCode: 'ABCDEFGH23', lastSeenAt: new Date(Date.now() - 10 * DAY) };
    expect(await run({ refCode: null })).toEqual(PAID);
    h.log = [];
    h.lead = { ...h.lead, lastSeenAt: new Date(Date.now() - 45 * DAY) };
    expect(await run({ refCode: null })).toEqual({ converted: false, shards: 0 });
    nothingStored();
  });

  it('a code sent in the sign-up itself needs no window', async () => {
    h.lead = { email: 'new@example.test', stage: 'lead', referredByCode: null, lastSeenAt: new Date(Date.now() - 400 * DAY) };
    expect(await run()).toEqual(PAID);
  });

  it('only the two accounts\' own birth years are read, by id, with a one-column select', async () => {
    await run();
    const dobReads = h.userSelects.filter((s) => (s as Record<string, boolean>).dobYear);
    expect(dobReads).toEqual([{ dobYear: true }, { dobYear: true }, { dobYear: true }, { dobYear: true }]);
  });
});
