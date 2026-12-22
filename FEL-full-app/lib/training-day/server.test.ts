// lane/rewards-a (L1): the reader never asks for a youth's adult-only rows; the day's call counts one streak day and pays one XP
// tick however many sources call; with both switches off it reads and writes nothing. (The real-Postgres proof of the same
// claims is scripts/probes/rewards-a/training-day-pg.ts.)
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sw = vi.hoisted(() => ({ streak: true, xp: true, hoops: true }));
vi.mock('@/lib/rewards/switches', async (orig) => ({ ...(await orig<typeof import('@/lib/rewards/switches')>()), trainStreakOn: () => sw.streak, trainDayXpOn: () => sw.xp, hoopsTrainDayOn: () => sw.hoops }));   // lane/rewards-b: the hoops switch also files the tick

import { readTrainingStamps, recordTrainingDay, claimTrainingStreak, TRAINING_DAY_REASON, type RecordDeps } from './server';
import { TRAINING_DAY_XP, trainingDayKey } from './core';

const NOW = new Date('2026-12-16T20:00:00Z');   // 12:00 PT
const YEAR = NOW.getFullYear();

function fakeDb(o: { dobYear: number | null; mirror?: Date[]; coach?: Date[]; ledger?: Array<{ reasonCode: string; createdAt: Date; metadata?: unknown }> }) {
  const calls: string[] = [];
  const ledger = new Map<string, Record<string, unknown>>();
  const profile = { userId: 'u', streakDays: 2, lastStreakAt: new Date(NOW.getTime() - 30 * 3600_000), lastActiveAt: new Date(NOW.getTime() - 30 * 3600_000), xp: 0 };
  const db = {
    calls, ledger, profile,
    user: { findUnique: async () => { calls.push('user'); return { dobYear: o.dobYear }; } },
    walletLedgerEntry: {
      findMany: async (a: { where: { reasonCode: unknown } }) => {
        calls.push(`ledger:${JSON.stringify(a.where.reasonCode)}`);
        return a.where.reasonCode === TRAINING_DAY_REASON ? [] : (o.ledger ?? []);
      },
      findUnique: async (a: { where: { idempotencyKey: string } }) => ledger.get(a.where.idempotencyKey) ?? null,
      create: async (a: { data: Record<string, unknown> }) => {
        const k = String(a.data.idempotencyKey);
        if (ledger.has(k)) throw Object.assign(new Error('unique'), { code: 'P2002' });
        ledger.set(k, a.data); return a.data;
      },
    },
    clientSession: { findMany: async () => { calls.push('clientSession'); return (o.coach ?? []).map((completedAt) => ({ completedAt })); } },
    mirrorSession: { findMany: async () => { calls.push('mirrorSession'); return (o.mirror ?? []).map((createdAt) => ({ createdAt })); } },
    playerProfile: {
      updateMany: async (a: { where: { lastStreakAt: Date }; data: { streakDays: number; lastStreakAt: Date } }) => {
        if (profile.lastStreakAt.getTime() !== a.where.lastStreakAt.getTime()) return { count: 0 };
        Object.assign(profile, a.data); return { count: 1 };
      },
      update: async (a: { data: { xp: { increment: number } } }) => { profile.xp += a.data.xp.increment; return profile; },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
  };
  return db;
}

const deps = (db: ReturnType<typeof fakeDb>, extra: Partial<RecordDeps> = {}): RecordDeps => ({
  readProfile: async () => ({ ...db.profile }),
  wallet: async () => ({ id: 'w', lc: 500n }),
  earnedXpToday: async () => 0,
  lock: async () => {},
  ...extra,
});

beforeEach(() => { sw.streak = true; sw.xp = true; sw.hoops = true; });

describe('the reader (R1): teen rows are never read', () => {
  it('a teen: no Mirror query and no program read; the drill and coach sessions count', async () => {
    const db = fakeDb({ dobYear: YEAR - 15, mirror: [NOW], coach: [NOW] });
    const programDone = vi.fn(async () => [NOW]);
    const { stamps, youth } = await readTrainingStamps(db, 'u', new Date(NOW.getTime() - 86400_000), NOW, { programDone });
    expect(youth).toBe(true);
    expect(db.calls).not.toContain('mirrorSession');
    expect(programDone).not.toHaveBeenCalled();
    expect(stamps.map((s) => s.source)).toEqual(['coach']);
  });
  it('an unknown age is read as a youth', async () => {
    const db = fakeDb({ dobYear: null, mirror: [NOW] });
    expect((await readTrainingStamps(db, 'u', new Date(0), NOW)).youth).toBe(true);
    expect(db.calls).not.toContain('mirrorSession');
  });
  it('an adult: every source', async () => {
    const db = fakeDb({ dobYear: 1990, mirror: [NOW], coach: [NOW], ledger: [{ reasonCode: 'DAILY_DRILL_COMPLETE', createdAt: NOW, metadata: { focus: 'jump' } }] });
    const { stamps } = await readTrainingStamps(db, 'u', new Date(0), NOW, { programDone: async () => [NOW] });
    expect(stamps.map((s) => s.source).sort()).toEqual(['coach', 'drill', 'mirror', 'program']);
    expect(stamps.find((s) => s.source === 'drill')?.focus).toBe('jump');
  });
});

describe('the day\'s call (R2, R3)', () => {
  it('eight calls: one streak day, one tick, TRAINING_DAY_XP once', async () => {
    const db = fakeDb({ dobYear: 1990 });
    const rs = await Promise.all(Array.from({ length: 8 }, (_, i) => recordTrainingDay(db, 'u', i % 2 ? 'coach' : 'mirror', NOW, deps(db))));
    expect(rs.filter((r) => r.streakCounted)).toHaveLength(1);
    expect(rs.filter((r) => r.ticked)).toHaveLength(1);
    expect(db.profile.streakDays).toBe(3);
    expect(db.profile.xp).toBe(TRAINING_DAY_XP);
    expect(db.ledger.get(trainingDayKey('u', '2026-12-16'))).toMatchObject({ delta: 0n, reasonCode: TRAINING_DAY_REASON });
  });
  it('the drill never claims the streak here (its own claim did)', async () => {
    const db = fakeDb({ dobYear: 1990 });
    const r = await recordTrainingDay(db, 'u', 'drill', NOW, deps(db));
    expect(r.streakCounted).toBe(false);
    expect(db.profile.streakDays).toBe(2);
    expect(r.xp).toBe(TRAINING_DAY_XP);
  });
  it('a day with a FEL program session: the tick, no training-day XP (no double pay)', async () => {
    const db = fakeDb({ dobYear: 1990 });
    const r = await recordTrainingDay(db, 'u', 'coach', NOW, deps(db, { programDone: async () => [new Date(NOW.getTime() - 3600_000)] }));
    expect(r).toMatchObject({ ticked: true, xp: 0 });
    expect(db.profile.xp).toBe(0);
  });
  it('inside the daily XP cap: at 49,990 earned, 10 XP', async () => {
    const db = fakeDb({ dobYear: 1990 });
    expect((await recordTrainingDay(db, 'u', 'mirror', NOW, deps(db, { earnedXpToday: async () => 49_990 }))).xp).toBe(10);
  });
  it('both switches off: nothing read, nothing written', async () => {
    sw.streak = false; sw.xp = false; sw.hoops = false;   // lane/rewards-b: and the hoops switch, the third that files the tick
    const db = fakeDb({ dobYear: 1990 });
    const readProfile = vi.fn();
    const r = await recordTrainingDay(db, 'u', 'coach', NOW, { ...deps(db), readProfile });
    expect(r).toEqual({ streakCounted: false, xp: 0, ticked: false });
    expect(readProfile).not.toHaveBeenCalled();
    expect(db.ledger.size).toBe(0);
    expect(db.profile.streakDays).toBe(2);
  });
  it('lane/rewards-b: with rewards.trainDayXp off and rewards.hoopsTrainDay on, the tick is filed (the hoops builder reads it) and pays no XP', async () => {
    sw.streak = false; sw.xp = false; sw.hoops = true;
    const db = fakeDb({ dobYear: 1990 });
    const r = await recordTrainingDay(db, 'u', 'coach', NOW, deps(db));
    expect(r).toEqual({ streakCounted: false, xp: 0, ticked: true });
    expect(db.profile.xp).toBe(0);
    expect(db.ledger.size).toBe(1);
  });
  it('lane/rewards-b: afterTraining runs once after the call, and its failure never fails the training write', async () => {
    const db = fakeDb({ dobYear: 1990 });
    const after = vi.fn(async () => { throw new Error('boom'); });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = await recordTrainingDay(db, 'u', 'coach', NOW, deps(db, { afterTraining: after }));
    expect(r.ticked).toBe(true);
    expect(after).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
  it('a streak day not yet due (inside 24 h) counts nothing', async () => {
    const db = fakeDb({ dobYear: 1990 });
    const seen = { streakDays: 2, lastStreakAt: new Date(NOW.getTime() - 3600_000), lastActiveAt: new Date(NOW.getTime() - 3600_000) };
    expect(await claimTrainingStreak(db, 'u', seen, NOW)).toBe(false);
  });
});
