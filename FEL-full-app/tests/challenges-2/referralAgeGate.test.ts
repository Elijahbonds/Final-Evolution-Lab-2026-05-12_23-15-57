// REFERRAL-AGE-GATE-1 (Cyber PASSION-4 review, B1): the challenge-referral path (lib/social/challenge-referral.ts) writes
// referral rows and pays 100 Lab Credits to BOTH players only when both are verified adults, and fails closed otherwise.
// New file; the existing tests/challenges-2/referral.test.ts is untouched and still runs the adult-to-adult path end to end.
// Same stand-ins as that file: the in-memory Prisma slice (tests/helpers/challengeDb.ts), the real wallet mover (applyLc).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { challengeDb, type ChallengeDb } from '@/tests/helpers/challengeDb';

const h = vi.hoisted(() => ({
  db: null as unknown as ChallengeDb,
  session: null as null | { user: { id: string } },
  events: [] as Array<Record<string, unknown>>,
}));

vi.mock('@/lib/db', () => ({ prisma: new Proxy({}, { get: (_t, p) => (p === 'then' ? undefined : (h.db as any)[p as string]) }) }));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/analytics-server', () => ({
  recordServerEvent: async (e: Record<string, unknown>) => { h.events.push(e); },
  recordServerEvents: async () => 0,
}));
vi.mock('@/lib/ledger', () => ({ postLc: async () => ({ creditLedgerId: 'cl', transactionId: 'tx' }) }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => ({ ok: true, retryAfterSec: 0 }), clientKeyFromHeaders: () => '203.0.113.9' }));

import { POST as referralPOST } from '@/app/api/challenge/referral/route';
import { CHALLENGE_TTL_FROM_MS } from '@/lib/social/challenge-terms';
import {
  WEEK_ONE_MS, attributeChallengeReferral, checkReferrals, grantWeekOne, isVerifiedAdultAccount, weekOneKey, type ReferralDb,
} from '@/lib/social/challenge-referral';
import { REASON } from '@/lib/wallet/reward-rules';

const NOW = CHALLENGE_TTL_FROM_MS + 10 * 864e5;
const DAY = 864e5;
const YEAR = new Date(NOW).getFullYear();
const ADULT = YEAR - 30;
const MINOR = YEAR - 15;
const EXACT_18_GAP = YEAR - 18; // may still be 17: not a verified adult under the repo's strict rule
const db = () => h.db as unknown as ReferralDb;
const lc = (userId: string) => Number(h.db.tables.wallet?.find((w) => w.playerId === userId)?.lc ?? 0);
const week1Rows = () => (h.db.tables.walletLedgerEntry ?? []).filter((r) => r.reasonCode === REASON.REFERRAL_WEEK_ONE);

/** alice owns challenge ALICE1; fern played it as a guest BEFORE her account existed, then signed up (fern.createdAt = NOW). */
function seed(o: { alice: unknown; fern: unknown }) {
  const user = (id: string, dobYear: unknown, createdAt: Date) => {
    const row: Record<string, unknown> = { id, email: `${id}@fel.test`, name: id, createdAt, password: 'x', role: 'player' };
    if (dobYear !== 'MISSING') row.dobYear = dobYear;
    return row;
  };
  (h.db.tables.user ??= []).push(user('alice', o.alice, new Date(NOW - 400 * DAY)), user('fern', o.fern, new Date(NOW)));
  (h.db.tables.challengeLink ??= []).push({ id: 'l1', code: 'ALICE1', ownerUserId: 'alice', signups: 0, createdAt: new Date(NOW - 2 * DAY) });
  (h.db.tables.guestSession ??= []).push({
    id: 'g1', token: 'x1', migratedUserId: 'fern', createdAt: new Date(NOW - DAY),
    data: { challenges: [{ code: 'ALICE1', modeKey: 'threePoint', score: 5, target: 4, at: NOW - 1000 }] },
  });
}
/** fern finished a real week one: three active days. Then the week is over. */
function finishWeekOne() {
  for (const d of [0, 2, 5]) (h.db.tables.gameSession ??= []).push({ id: `gs_${d}`, userId: 'fern', mode: 'threePoint', score: 10, createdAt: new Date(NOW + d * DAY + 3_600_000) });
  vi.setSystemTime(NOW + WEEK_ONE_MS);
}
/** Nothing was created and nobody was paid. */
function expectNothingWritten(opts: { keepRows?: boolean } = {}) {
  if (!opts.keepRows) {
    expect(h.db.tables.referralCode ?? []).toEqual([]);
    expect(h.db.tables.referralConversion ?? []).toEqual([]);
    expect(h.db.log.filter((l: string) => l === 'referralCode.create' || l === 'referralConversion.create')).toEqual([]);
    expect(h.db.tables.challengeLink.find((l) => l.code === 'ALICE1')!.signups).toBe(0);
  }
  expect(week1Rows()).toEqual([]);
  expect(lc('alice')).toBe(0);
  expect(lc('fern')).toBe(0);
  expect(h.events.filter((e) => e.name === 'challenge_referral_attributed' || e.name === 'referral_week_one_paid')).toEqual([]);
}
/** The same db with User.dobYear reads for one account failing the way a database outage would. Other reads still work. */
function dbFailingAgeFor(who: string): ReferralDb {
  const real = db();
  return {
    ...real,
    user: {
      ...real.user,
      findUnique: async (a: any) => {
        if (a?.select?.dobYear && a?.where?.id === who) throw Object.assign(new Error('connection lost'), { code: 'P1001' });
        return real.user.findUnique(a);
      },
    },
  } as ReferralDb;
}

beforeEach(() => {
  h.db = challengeDb();
  h.session = null; h.events = [];
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('adult to adult still works (control)', () => {
  it('a challenge referral between two verified adults is attributed and pays 100 Lab Credits each, once', async () => {
    seed({ alice: ADULT, fern: ADULT });
    expect((await grantWeekOne(db(), 'fern')).status).toBe('not_yet');
    expect(h.db.tables.referralConversion).toEqual([expect.objectContaining({ referrerId: 'alice', referredUserId: 'fern', shardsAwarded: 0 })]);
    expect(h.db.tables.referralCode).toEqual([expect.objectContaining({ userId: 'alice' })]);
    expect(h.db.tables.challengeLink.find((l) => l.code === 'ALICE1')!.signups).toBe(1);
    finishWeekOne();
    expect(await grantWeekOne(db(), 'fern')).toEqual({ status: 'granted', amount: 100, referrerId: 'alice' });
    expect([lc('alice'), lc('fern')]).toEqual([100, 100]);
    expect((await grantWeekOne(db(), 'fern')).status).toBe('already');
    expect([lc('alice'), lc('fern')]).toEqual([100, 100]);
  });

  it('the referrer\'s own check (checkReferrals) attributes and pays an adult friend too', async () => {
    seed({ alice: ADULT, fern: ADULT });
    finishWeekOne();
    const out = await checkReferrals(db(), 'alice');
    expect(out.asReferrer).toEqual([{ status: 'granted', amount: 100, referrerId: 'alice' }]);
    expect([lc('alice'), lc('fern')]).toEqual([100, 100]);
  });

  it('self-referral is still refused: your own challenge is no referral, for an adult', async () => {
    seed({ alice: ADULT, fern: ADULT });
    h.db.tables.challengeLink[0].ownerUserId = 'fern'; // fern played her own challenge as a guest
    finishWeekOne();
    expect(await attributeChallengeReferral(db(), 'fern')).toBeNull();
    expect(await grantWeekOne(db(), 'fern')).toEqual({ status: 'no_referral' });
    expectNothingWritten();
  });
});

describe('a minor referrer: no code, no conversion row, no credits', () => {
  it('attribution and the week-one grant refuse; nothing is written', async () => {
    seed({ alice: MINOR, fern: ADULT });
    expect(await attributeChallengeReferral(db(), 'fern')).toBeNull();
    finishWeekOne();
    expect(await grantWeekOne(db(), 'fern')).toEqual({ status: 'no_referral' });
    expectNothingWritten();
  });

  it('neither player\'s own check pays or writes: the minor\'s, and the adult friend\'s', async () => {
    seed({ alice: MINOR, fern: ADULT });
    finishWeekOne();
    const asAlice = await checkReferrals(db(), 'alice');
    const asFern = await checkReferrals(db(), 'fern');
    expect(asAlice.asReferrer).toEqual([]);
    expect(asAlice.asFriend).toEqual({ status: 'no_referral' });
    expect(asFern.asFriend).toEqual({ status: 'no_referral' });
    expectNothingWritten();
  });

  it('the earliest inviter is THE referrer: a minor first inviter is not replaced by a later adult one', async () => {
    seed({ alice: MINOR, fern: ADULT });
    (h.db.tables.user ??= []).push({ id: 'bob', email: 'bob@fel.test', name: 'Bob', dobYear: ADULT, createdAt: new Date(NOW - 400 * DAY), password: 'x', role: 'player' });
    h.db.tables.challengeLink.push({ id: 'l2', code: 'BOB1', ownerUserId: 'bob', signups: 0, createdAt: new Date(NOW - 2 * DAY) });
    h.db.tables.guestSession[0].data.challenges.push({ code: 'BOB1', modeKey: 'threePoint', score: 5, target: 4, at: NOW - 500 });
    expect(await attributeChallengeReferral(db(), 'fern')).toBeNull();
    expect(h.db.tables.referralConversion ?? []).toEqual([]);
    expect(h.db.tables.referralCode ?? []).toEqual([]);
  });
});

describe('a minor referred account: no code for the referrer, no conversion row, no credits', () => {
  it('attribution and the week-one grant refuse; the adult referrer gets no code either', async () => {
    seed({ alice: ADULT, fern: MINOR });
    expect(await attributeChallengeReferral(db(), 'fern')).toBeNull();
    finishWeekOne();
    expect(await grantWeekOne(db(), 'fern')).toEqual({ status: 'no_referral' });
    expect((await checkReferrals(db(), 'alice')).asReferrer).toEqual([]);
    expect((await checkReferrals(db(), 'fern')).asFriend).toEqual({ status: 'no_referral' });
    expectNothingWritten();
  });

  it('a minor with an EXISTING ?ref= conversion row (made before this gate) is never paid, and the row is left as it was', async () => {
    seed({ alice: ADULT, fern: MINOR });
    const old = { id: 'rc0', codeId: 'code_alice', referrerId: 'alice', referredUserId: 'fern', shardsAwarded: 10, createdAt: new Date(NOW) };
    h.db.tables.referralConversion = [{ ...old }];
    finishWeekOne();
    expect(await grantWeekOne(db(), 'fern')).toEqual({ status: 'no_referral' });
    expect((await checkReferrals(db(), 'alice')).asReferrer).toEqual([{ status: 'no_referral' }]);
    expect(h.db.tables.referralConversion).toEqual([old]); // no data touched
    expectNothingWritten({ keepRows: true });
  });

  it('a minor referrer with an EXISTING conversion row is never paid either, and the adult friend gets nothing from it', async () => {
    seed({ alice: MINOR, fern: ADULT });
    const old = { id: 'rc0', codeId: 'code_alice', referrerId: 'alice', referredUserId: 'fern', shardsAwarded: 10, createdAt: new Date(NOW) };
    h.db.tables.referralConversion = [{ ...old }];
    finishWeekOne();
    expect(await grantWeekOne(db(), 'fern')).toEqual({ status: 'no_referral' });
    expect(h.db.tables.referralConversion).toEqual([old]);
    expectNothingWritten({ keepRows: true });
  });
});

describe('unknown, missing or unprovable birth year is not an adult (fail closed)', () => {
  const cases: Array<[string, unknown]> = [
    ['null', null],
    ['missing', 'MISSING'],
    ['zero', 0],
    ['a string year', String(ADULT)],
    ['a fractional year', ADULT + 0.5],
    ['a year before 1900', 1850],
    ['a year in the future', YEAR + 1],
    ['a year gap of exactly 18 (may be 17)', EXACT_18_GAP],
    ['this year', YEAR],
  ];
  for (const [label, bad] of cases) {
    it(`referrer with ${label}: nothing written, nobody paid`, async () => {
      seed({ alice: bad, fern: ADULT });
      finishWeekOne();
      expect(await grantWeekOne(db(), 'fern')).toEqual({ status: 'no_referral' });
      expectNothingWritten();
    });
    it(`referred account with ${label}: nothing written, nobody paid`, async () => {
      seed({ alice: ADULT, fern: bad });
      finishWeekOne();
      expect(await grantWeekOne(db(), 'fern')).toEqual({ status: 'no_referral' });
      expectNothingWritten();
    });
  }

  it('a missing user row is not an adult', async () => {
    expect(await isVerifiedAdultAccount(db(), 'nobody')).toBe(false);
    expect(await isVerifiedAdultAccount(db(), '')).toBe(false);
  });
});

describe('a failing age read fails closed', () => {
  for (const who of ['alice', 'fern']) {
    it(`the ${who === 'alice' ? 'referrer' : 'referred'}'s age read throws: no rows, no credits; and it recovers when the read does`, async () => {
      seed({ alice: ADULT, fern: ADULT });
      finishWeekOne();
      const broken = dbFailingAgeFor(who);
      expect(await attributeChallengeReferral(broken, 'fern')).toBeNull();
      expect(await grantWeekOne(broken, 'fern')).toEqual({ status: 'no_referral' });
      expect((await checkReferrals(broken, 'alice')).asReferrer).toEqual([]);
      expect((await checkReferrals(broken, 'fern')).asFriend).toEqual({ status: 'no_referral' });
      expectNothingWritten();
      // nothing was settled for good: the next honest read pays, once
      expect(await grantWeekOne(db(), 'fern')).toMatchObject({ status: 'granted', amount: 100 });
      expect([lc('alice'), lc('fern')]).toEqual([100, 100]);
    });
  }

  it('a failing read on an EXISTING conversion pays nothing', async () => {
    seed({ alice: ADULT, fern: ADULT });
    h.db.tables.referralConversion = [{ id: 'rc0', codeId: 'code_alice', referrerId: 'alice', referredUserId: 'fern', shardsAwarded: 10, createdAt: new Date(NOW) }];
    finishWeekOne();
    expect(await grantWeekOne(dbFailingAgeFor('alice'), 'fern')).toEqual({ status: 'no_referral' });
    expect(await grantWeekOne(dbFailingAgeFor('fern'), 'fern')).toEqual({ status: 'no_referral' });
    expectNothingWritten({ keepRows: true });
  });

  it('a reader that throws something unexpected answers false (the helper never rejects)', async () => {
    const throwing = { ...db(), user: { findUnique: async () => { throw new TypeError('boom'); } } } as unknown as ReferralDb;
    await expect(isVerifiedAdultAccount(throwing, 'alice')).resolves.toBe(false);
  });

  it('the log line for a failed read carries no user id, birth year or message', async () => {
    seed({ alice: ADULT, fern: ADULT });
    await isVerifiedAdultAccount(dbFailingAgeFor('alice'), 'alice');
    const lines = (console.warn as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => c.join(' '));
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) {
      expect(l).toContain('[privacy] challenge_referral_gate');
      expect(l).not.toContain('alice');
      expect(l).not.toContain(String(ADULT));
      expect(l).not.toContain('connection lost');
    }
  });
});

describe('the route', () => {
  it('a signed-in minor gets no_referral and nothing is written or paid; the answer names no other account', async () => {
    seed({ alice: ADULT, fern: MINOR });
    finishWeekOne();
    h.session = { user: { id: 'fern' } };
    const body = await (await referralPOST()).json();
    expect(body).toEqual({ asFriend: { status: 'no_referral' }, asReferrer: [] });
    expectNothingWritten();
  });

  it('an adult referrer whose only friend is a minor sees nothing owed', async () => {
    seed({ alice: ADULT, fern: MINOR });
    finishWeekOne();
    h.session = { user: { id: 'alice' } };
    const body = await (await referralPOST()).json();
    expect(body).toEqual({ asFriend: { status: 'no_referral' }, asReferrer: [] });
    expectNothingWritten();
  });

  it('adult to adult through the route still pays', async () => {
    seed({ alice: ADULT, fern: ADULT });
    finishWeekOne();
    h.session = { user: { id: 'alice' } };
    expect(await (await referralPOST()).json()).toEqual({ asFriend: { status: 'no_referral' }, asReferrer: [{ status: 'granted', amount: 100 }] });
    expect(week1Rows().map((r) => r.idempotencyKey).sort()).toEqual([weekOneKey('fern', 'friend'), weekOneKey('fern', 'referrer')]);
  });
});
