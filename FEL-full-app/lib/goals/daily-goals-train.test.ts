// lane/rewards-b (rewards plan R7, owner 2026-12-17 rw1): the "Train today" goal. The brief's proof: the rotation keeps at least one
// play goal; and (the pay half) the goal pays once a UTC day, inside the day's three goals.
import { describe, expect, it } from 'vitest';
import {
  DAILY_GOAL_COUNT, GOAL_POOL, PLAY_KINDS, TRAIN_GOAL, TRAIN_DAYS_MAX, TRAIN_DAYS_MIN, completedBy, goalRemaining, goalStates, goalsFor,
  isTrainDay, readGoalStates, trainDaysOfWeek, utcDayKey, type GoalRun,
} from './daily-goals';
import { dailyGoals, trainGoalKey, type GoalsDb } from './daily-goals-db';
import { claimTrainGoal, trainGoalToday, TRAIN_GOAL_REASON } from '@/lib/rewards/trainGoal';
import { REWARDS_GOAL_TRAIN } from '@/lib/rewards/switches';
import { QUEST_SEASON_XP } from '@/lib/season/season-pass-core';

const DAY = 86_400_000;
const days = Array.from({ length: 7 * 60 }, (_, i) => utcDayKey(Date.UTC(2026, 11, 7) + i * DAY));   // 60 weeks from a Monday

describe('the rotation (switch on)', () => {
  it('ships on', () => { expect(REWARDS_GOAL_TRAIN).toBe(1); });

  it('2 or 3 train days in every Monday-to-Sunday week, the same for everyone', () => {
    for (let w = 0; w < 60; w++) {
      const week = days.slice(w * 7, w * 7 + 7);
      const n = week.filter(isTrainDay).length;
      expect(n, week[0]).toBeGreaterThanOrEqual(TRAIN_DAYS_MIN);
      expect(n, week[0]).toBeLessThanOrEqual(TRAIN_DAYS_MAX);
      for (const d of week) expect(trainDaysOfWeek(d)).toEqual(trainDaysOfWeek(week[0]));
    }
  });

  it('on a train day: three goals, three kinds, Train today among them, and still a play goal and a win goal', () => {
    let seen = 0;
    for (const d of days) {
      const g = goalsFor(d, GOAL_POOL, true);
      expect(g).toHaveLength(DAILY_GOAL_COUNT);
      expect(new Set(g.map((x) => x.kind)).size).toBe(3);
      const kinds = g.map((x) => x.kind);
      expect(kinds.some((k) => PLAY_KINDS.has(k)), d).toBe(true);                      // at least one play goal (the brief)
      expect(kinds.some((k) => !PLAY_KINDS.has(k) && k !== 'train'), d).toBe(true);    // and a win goal
      expect(kinds.filter((k) => k === 'train').length).toBe(isTrainDay(d) ? 1 : 0);
      if (isTrainDay(d)) {
        seen++;
        // the two goals kept are the day's own, in their order
        const off = goalsFor(d);
        expect(g.slice(0, 2).every((x) => off.includes(x))).toBe(true);
        expect(g[2]).toBe(TRAIN_GOAL);
      }
    }
    expect(seen).toBeGreaterThan(100);
  });

  it('any other day, and every day with the switch off, the goals are exactly the old draw', () => {
    for (const d of days) {
      expect(goalsFor(d, GOAL_POOL, false)).toEqual(goalsFor(d));
      if (!isTrainDay(d)) expect(goalsFor(d, GOAL_POOL, true)).toEqual(goalsFor(d));
    }
  });
});

describe('progress: only training moves it, never a run', () => {
  const d = days.find(isTrainDay)!;
  const runs: GoalRun[] = Array.from({ length: 8 }, (_, i) => ({ id: `r${i}`, mode: i % 2 ? 'hoops1v1' : 'dunk', won: true }));
  it('not trained: 0 of 1; trained: done', () => {
    const a = goalStates(d, runs, true, false).find((g) => g.kind === 'train')!;
    expect([a.progress, a.done]).toEqual([0, false]);
    const b = goalStates(d, runs, true, true).find((g) => g.kind === 'train')!;
    expect([b.progress, b.done]).toEqual([1, true]);
  });
  it('a run never completes (so never pays through questsDone) the train goal', () => {
    for (const trained of [false, true]) expect(completedBy(d, runs, 'r7', true, trained)).not.toContain(TRAIN_GOAL.id);
  });
  it('the copy and the client read', () => {
    expect(goalRemaining({ kind: 'train', target: 1, progress: 0, done: false })).toBe('1 more training session');
    expect(readGoalStates([{ ...TRAIN_GOAL, progress: 1 }])).toEqual([{ ...TRAIN_GOAL, progress: 1, done: true }]);
  });
});

describe('dailyGoals reads the goal\'s record only on a train day', () => {
  const trainDay = days.find(isTrainDay)!;
  const plainDay = days.find((x) => !isTrainDay(x))!;
  function db(done: Set<string>) {
    const reads: string[] = [];
    const g: GoalsDb = {
      gameSession: { findMany: async () => [] },
      walletLedgerEntry: { findUnique: async ({ where }) => { reads.push(where.idempotencyKey); return done.has(where.idempotencyKey) ? { id: 'x' } : null; } },
    };
    return { g, reads };
  }
  it('a train day: one read, by the day\'s key; done when the row is there', async () => {
    const now = new Date(`${trainDay}T12:00:00Z`);
    const a = db(new Set([trainGoalKey('u1', trainDay)]));
    const r = await dailyGoals(a.g, 'u1', now);
    expect(a.reads).toEqual([`goal_train:${trainDay}:u1`]);
    expect(r.goals.find((x) => x.kind === 'train')?.done).toBe(true);
  });
  it('another day: no read', async () => {
    const a = db(new Set());
    await dailyGoals(a.g, 'u1', new Date(`${plainDay}T12:00:00Z`));
    expect(a.reads).toEqual([]);
  });
});

describe('claimTrainGoal pays once a UTC day, 100 season XP, nothing else', () => {
  const trainDay = days.find(isTrainDay)!;
  const plainDay = days.find((x) => !isTrainDay(x))!;
  function fake() {
    const rows = new Map<string, { reasonCode: string; delta: bigint; metadata: unknown }>();
    let season = 0;
    const db = {
      walletLedgerEntry: { findUnique: async ({ where }: { where: { idempotencyKey: string } }) => (rows.has(where.idempotencyKey) ? { id: where.idempotencyKey } : null) },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
        const staged: Array<[string, { reasonCode: string; delta: bigint; metadata: unknown }]> = [];
        let s = 0;
        const tx = {
          walletLedgerEntry: {
            create: async ({ data }: { data: { idempotencyKey: string; reasonCode: string; delta: bigint; metadata: unknown } }) => {
              if (rows.has(data.idempotencyKey) || staged.some(([k]) => k === data.idempotencyKey)) throw Object.assign(new Error('unique'), { code: 'P2002' });
              staged.push([data.idempotencyKey, data]);
            },
          },
          season: (xp: number) => { s += xp; },
        };
        const out = await fn(tx);
        for (const [k, v] of staged) { if (rows.has(k)) throw Object.assign(new Error('unique'), { code: 'P2002' }); rows.set(k, v); }
        season += s;
        return out;
      },
    };
    const deps = { wallet: async () => ({ id: 'w1', lc: 0 }), seasonXp: async (tx: unknown, _u: string, xp: number) => { (tx as { season: (n: number) => void }).season(xp); return { events: [] }; } };
    return { db, deps, rows, season: () => season };
  }
  it('off: nothing read or written', async () => {
    const f = fake();
    expect(await claimTrainGoal(f.db, 'u1', new Date(`${trainDay}T12:00:00Z`), { ...f.deps, on: () => false })).toMatchObject({ paid: false, reason: 'off' });
    expect(f.rows.size).toBe(0);
  });
  it('not a train day: nothing', async () => {
    const f = fake();
    expect(trainGoalToday(plainDay)).toBe(false);
    expect(await claimTrainGoal(f.db, 'u1', new Date(`${plainDay}T12:00:00Z`), f.deps)).toMatchObject({ paid: false, reason: 'not_today' });
    expect(f.rows.size).toBe(0);
  });
  it('a train day: paid once, however many training writes that day (8 at once)', async () => {
    const f = fake();
    const now = new Date(`${trainDay}T12:00:00Z`);
    const r = await Promise.all(Array.from({ length: 8 }, () => claimTrainGoal(f.db, 'u1', now, f.deps)));
    expect(r.filter((x) => x.paid)).toHaveLength(1);
    expect(f.season()).toBe(QUEST_SEASON_XP);
    expect([...f.rows.values()]).toEqual([{ ...[...f.rows.values()][0], reasonCode: TRAIN_GOAL_REASON, delta: 0n }]);
    expect(await claimTrainGoal(f.db, 'u1', new Date(`${trainDay}T23:59:00Z`), f.deps)).toMatchObject({ paid: false, reason: 'already' });
  });
});
