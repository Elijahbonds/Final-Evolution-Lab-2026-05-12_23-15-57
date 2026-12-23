// lane/rewards-b (rewards plan R18, R19, R25; owner 2026-12-17 "lift others up", rw6). The brief's proof: counts only; adults-only
// for referral lifts; teens' lifts never in a public read.
import { describe, expect, it } from 'vitest';
import { NO_LIFTS, clientWeekCount, publicCoachLifts, readOwnLifts, setCoachOptIn, squadLiftDays, liftPublicKey } from './lift';
import { chaptersDone, shipTiers, tierOf, writeShipSlot, SHIP_FLAGS } from './ship';
import { liftedLines } from '@/components/lift/lifted-board';
import { COACH_LIFTED_PRIVACY_COPY } from '@/components/lift/coach-lifted-optin';
import { REWARDS_LIFT, REWARDS_LIFT_PUBLIC_COACH, REWARDS_SHIP_SLOT } from '@/lib/rewards/switches';

const NOW = new Date('2026-12-20T20:00:00Z');
const YEAR = NOW.getFullYear();
const ADULT = 1985, TEEN = YEAR - 15;

/** A stand-in database that records every read by table. */
function fakeDb(o: { users: Record<string, number | null>; sessions?: { clientId: string; completedAt: Date; coachId: string }[]; referrals?: { referrerId: string; referredUserId: string }[]; weekOne?: string[]; optIn?: Record<string, boolean> }) {
  const reads: string[] = [];
  const ledger = new Map<string, { metadata: unknown }>(Object.entries(o.optIn ?? {}).map(([k, v]) => [liftPublicKey(k), { metadata: { on: v } }]));
  const db = {
    user: {
      findUnique: async ({ where }: { where: { id: string } }) => { reads.push(`user:${where.id}`); return where.id in o.users ? { dobYear: o.users[where.id] } : null; },
      findMany: async ({ where }: { where: { id: { in: string[] } } }) => { reads.push(`users:${where.id.in.join(',')}`); return where.id.in.map((id) => ({ id, dobYear: o.users[id] ?? null })); },
    },
    referralConversion: { findMany: async ({ where }: { where: { referrerId: string } }) => { reads.push(`referral:${where.referrerId}`); return (o.referrals ?? []).filter((r) => r.referrerId === where.referrerId); } },
    walletLedgerEntry: {
      count: async ({ where }: { where: { idempotencyKey: { in: string[] } } }) => { reads.push('weekone'); return where.idempotencyKey.in.filter((k) => (o.weekOne ?? []).includes(k)).length; },
      findUnique: async ({ where }: { where: { idempotencyKey: string } }) => ledger.get(where.idempotencyKey) ?? null,
      update: async ({ where, data }: { where: { idempotencyKey: string }; data: { metadata: unknown } }) => { ledger.set(where.idempotencyKey, { metadata: data.metadata }); },
      create: async ({ data }: { data: { idempotencyKey: string; metadata: unknown } }) => { ledger.set(data.idempotencyKey, { metadata: data.metadata }); },
    },
    clientSession: { findMany: async ({ where }: { where: { program: { coachId: string } } }) => { reads.push(`sessions:${where.program.coachId}`); return (o.sessions ?? []).filter((s) => s.coachId === where.program.coachId); } },
  };
  return { db, reads };
}
/** Three sessions on three Pacific days of the week of Monday 2026-12-14. */
const week = (clientId: string, coachId = 'coach') => [15, 16, 17].map((d) => ({ clientId, coachId, completedAt: new Date(`2026-12-${d}T18:00:00Z`) }));

describe('the switches', () => {
  it('the board and the coach opt-in (rw6) ship 1, the ship slot 0; the privacy sentence is the owner\'s, word for word', () => {
    expect([REWARDS_LIFT, REWARDS_LIFT_PUBLIC_COACH, REWARDS_SHIP_SLOT]).toEqual([1, 1, 0]);
    expect(COACH_LIFTED_PRIVACY_COPY).toBe('Your public card will show one number: the training weeks your adult clients have finished. It never shows names or who they are, clients under 18 are never counted, and you can turn it off any time.');
  });
  it('off: nothing read', async () => {
    const f = fakeDb({ users: { a: ADULT } });
    expect(await readOwnLifts(f.db, 'a', NOW, { on: () => false })).toEqual(NO_LIFTS);
    expect(f.reads).toEqual([]);
  });
});

describe('adults only for referral lifts', () => {
  const referrals = [{ referrerId: 'a', referredUserId: 'f1' }, { referrerId: 'a', referredUserId: 'f2' }, { referrerId: 't', referredUserId: 'f3' }];
  const weekOne = ['referral-week1:f1:referrer', 'referral-week1:f2:referrer', 'referral-week1:f3:referrer'];
  it('a verified adult: friends who finished week one count', async () => {
    const f = fakeDb({ users: { a: ADULT }, referrals, weekOne });
    expect((await readOwnLifts(f.db, 'a', NOW, { on: () => true })).friends).toBe(2);
  });
  it('a teen or an unknown age: 0, and their referral rows are never read', async () => {
    for (const [id, dob] of [['t', TEEN], ['u', null]] as const) {
      const f = fakeDb({ users: { [id]: dob }, referrals, weekOne });
      expect((await readOwnLifts(f.db, id, NOW, { on: () => true })).friends).toBe(0);
      expect(f.reads.filter((r) => r.startsWith('referral') || r === 'weekone')).toEqual([]);
    }
  });
});

describe('teens\' lifts never in a public read', () => {
  const sessions = [...week('adultClient'), ...week('teenClient'), ...week('unknownClient')];
  const users = { coach: ADULT, adultClient: ADULT, teenClient: TEEN, unknownClient: null as number | null, teenCoach: TEEN };
  it('the coach\'s own board counts every client week (a count only)', async () => {
    const f = fakeDb({ users, sessions });
    expect(await readOwnLifts(f.db, 'coach', NOW, { on: () => true })).toEqual({ friends: 0, squadDays: 0, clientWeeks: 3, total: 3 });
  });
  it('public: verified-adult clients only; nothing at all without the opt-in, for a teen coach, or with the switch at 0', async () => {
    const f = fakeDb({ users, sessions, optIn: { coach: true } });
    expect(await publicCoachLifts(f.db, 'coach', NOW, { on: () => true })).toBe(1);
    expect(await publicCoachLifts(f.db, 'coach', NOW, { on: () => false })).toBeNull();   // the switch at 0
    expect(await publicCoachLifts(f.db, 'coach', NOW)).toBe(1);   // as shipped, opted in
    expect(await publicCoachLifts(fakeDb({ users, sessions }).db, 'coach', NOW, { on: () => true })).toBeNull();   // not opted in
    const t = fakeDb({ users, sessions: week('adultClient', 'teenCoach'), optIn: { teenCoach: true } });
    expect(await publicCoachLifts(t.db, 'teenCoach', NOW, { on: () => true })).toBeNull();
    expect(t.reads.filter((r) => r.startsWith('sessions'))).toEqual([]);
  });
  it('the opt-in: refused at 0 and for a teen; an adult can turn it on and off', async () => {
    const f = fakeDb({ users });
    const wallet = async () => ({ id: 'w', lc: 0 });
    expect(await setCoachOptIn(f.db, 'coach', true, NOW, { wallet, on: () => false })).toMatchObject({ ok: false, reason: 'off' });
    expect(await setCoachOptIn(f.db, 'teenCoach', true, NOW, { wallet, on: () => true })).toMatchObject({ ok: false, reason: 'not_adult' });
    expect(await setCoachOptIn(f.db, 'coach', true, NOW, { wallet, on: () => true })).toEqual({ ok: true, on: true });
    expect(await setCoachOptIn(f.db, 'coach', false, NOW, { wallet, on: () => true })).toEqual({ ok: true, on: false });
  });
});

describe('counts only, each counted once', () => {
  it('client weeks: 3 Pacific days in a Monday-to-Sunday week; a 4th day or a second session a day adds nothing', () => {
    const rows = [...week('c'), { clientId: 'c', completedAt: new Date('2026-12-15T19:00:00Z') }, { clientId: 'c', completedAt: new Date('2026-12-18T18:00:00Z') }];
    expect(clientWeekCount(rows)).toBe(1);
    expect(clientWeekCount(week('c').slice(0, 2))).toBe(0);
    expect(clientWeekCount([...week('c'), ...week('d')], new Set(['d']))).toBe(1);
  });
  it('squad days: one a day however many squads held; two members at least; only members there by the day\'s end', () => {
    const end = (d: string) => Date.parse(`${d}T08:00:00Z`) + 86_400_000;
    const days = ['2026-12-20', '2026-12-19', '2026-12-18'];
    const s1 = { createdAt: 0, members: [{ userId: 'me', joinedAt: 0 }, { userId: 'b', joinedAt: 0 }] };
    const s2 = { createdAt: 0, members: [{ userId: 'me', joinedAt: 0 }, { userId: 'c', joinedAt: Date.parse('2026-12-20T12:00:00Z') }] };
    const drill = { me: days, b: ['2026-12-19', '2026-12-18'], c: ['2026-12-20'] };
    expect(squadLiftDays([s1, s2], drill, days, end).sort()).toEqual(['2026-12-18', '2026-12-19', '2026-12-20']);
    expect(squadLiftDays([s1, s1], drill, days, end).length).toBe(2);
    expect(squadLiftDays([{ createdAt: 0, members: [{ userId: 'me', joinedAt: 0 }] }], drill, days, end)).toEqual([]);
  });
  it('the board says counts, never a name', () => {
    const t = liftedLines({ lifts: { friends: 1, squadDays: 0, clientWeeks: 2, total: 3 }, trainingWeeks: 3, kit: { weeks: 3, next: { weeks: 4, left: 1 } }, publicCoach: { offered: false, on: false } });
    expect(t).toEqual({ head: 'Lifted: 3', parts: ['1 friend through their first week', '2 client training weeks'], kit: 'Training Kit: 1 more training week to the next piece' });
  });
});

describe('the ship slot (R25)', () => {
  it('tiers at hull 3/5/6 chapters, engine 4/12/24 training weeks, wings 1/5/15 lifts', () => {
    expect(shipTiers({ chapters: 2, trainingWeeks: 3, lifts: 0 })).toEqual({ hull: 0, engine: 0, wings: 0 });
    expect(shipTiers({ chapters: 5, trainingWeeks: 12, lifts: 15 })).toEqual({ hull: 2, engine: 2, wings: 3 });
    expect(tierOf(NaN, [1])).toBe(0);
  });
  it('writes three number flags, never lowers one, and reads the chapters from the save', () => {
    const flags: Record<string, boolean | number | string> = { 'chapter.ch01.done': true, 'chapter.ch02.done': false, other: 1 };
    expect(chaptersDone(flags)).toBe(1);
    expect(writeShipSlot(flags, { hull: 0, engine: 2, wings: 1 })).toBe(true);
    expect([flags[SHIP_FLAGS.hull], flags[SHIP_FLAGS.engine], flags[SHIP_FLAGS.wings]]).toEqual([0, 2, 1]);
    expect(writeShipSlot(flags, { hull: 0, engine: 1, wings: 0 })).toBe(false);
    expect(flags[SHIP_FLAGS.engine]).toBe(2);
  });
});
