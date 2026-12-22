// lane/rewards-b (rewards plan R6, owner 2026-12-17 rw1): a training day pays hoops upgrade points INSIDE the 10 a UTC day.
// The brief's proof: the 10/day cap holds with games + training; with no ticks the fold is the old one, step for step.
import { describe, expect, it } from 'vitest';
import {
  HOOPS_TRAIN_DAY_POINTS, MIN_GAME_MS, POINTS_DAY_CAP, POINTS_PER_GAME, POINTS_PER_WIN, accrue, countFrom, defaultHoopsBuild, utcDay, utcMidnight,
  type HoopsPoints, type HoopsRun,
} from './hoopsBuild';
import { TICKS_PER_CLAIM, TRAINING_TICK_REASON, foldable, loadHoops, saveHoops, trainTicksSince, RUNS_PER_CLAIM, type HoopsDb } from './hoopsBuild-server';
import { TRAINING_DAY_REASON } from '@/lib/training-day/server';
import { REWARDS_HOOPS_TRAIN_DAY } from '@/lib/rewards/switches';

const NOW = new Date('2026-12-20T23:00:00.000Z');
const at = (iso: string) => new Date(iso);
const run = (iso: string, won = false, durationMs = 120_000): HoopsRun => ({ finishedAt: at(iso), won, durationMs });

/** The fold exactly as it was before lane/rewards-b (copied from hoopsBuild.ts at 317e46b42): the reference. */
function oldAccrue(points: HoopsPoints, runs: readonly HoopsRun[], now: Date): { points: HoopsPoints; gained: number } {
  const from = countFrom(points, now).getTime();
  const next: HoopsPoints = { ...points, through: points.through ?? utcMidnight(now).toISOString() };
  let gained = 0;
  for (const r of [...runs].sort((a, b) => a.finishedAt.getTime() - b.finishedAt.getTime())) {
    const t = r.finishedAt.getTime();
    if (!Number.isFinite(t) || t <= from || t > now.getTime()) continue;
    next.through = r.finishedAt.toISOString();
    if ((r.durationMs ?? 0) < MIN_GAME_MS) continue;
    const day = utcDay(r.finishedAt);
    if (next.day !== day) { next.day = day; next.dayEarned = 0; }
    const pay = Math.max(0, Math.min(POINTS_PER_GAME + (r.won ? POINTS_PER_WIN : 0), POINTS_DAY_CAP - next.dayEarned));
    next.dayEarned += pay; next.earned += pay; gained += pay;
  }
  return { points: next, gained };
}

/** mulberry32, seeded: the same random histories every run. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const START = Date.parse('2026-12-01T00:00:00.000Z');
function history(seed: number, days = 20) {
  const r = rng(seed);
  const runs: HoopsRun[] = [];
  const ticks: Date[] = [];
  for (let d = 0; d < days; d++) {
    const n = Math.floor(r() * 9);
    for (let i = 0; i < n; i++) runs.push({ finishedAt: new Date(START + d * 86_400_000 + Math.floor(r() * 86_400_000)), won: r() < 0.5, durationMs: r() < 0.1 ? 5_000 : 120_000 });
    if (r() < 0.6) ticks.push(new Date(START + d * 86_400_000 + Math.floor(r() * 86_400_000)));
  }
  return { runs, ticks };
}
const start = (): HoopsPoints => ({ earned: 0, through: new Date(START - 1).toISOString(), day: null, dayEarned: 0 });
const END = new Date(START + 21 * 86_400_000);

describe('R6: the switch and the number', () => {
  it('ships 1, pays 3 points a training day', () => {
    expect(REWARDS_HOOPS_TRAIN_DAY).toBe(1);
    expect(HOOPS_TRAIN_DAY_POINTS).toBe(3);
    expect(POINTS_DAY_CAP).toBe(10);   // the cap training fills; never raised
    expect(TRAINING_TICK_REASON).toBe(TRAINING_DAY_REASON);
  });
});

describe('no ticks = the old fold, bit for bit (the switch at 0 hands in none)', () => {
  it('200 random histories fold identically', () => {
    for (let s = 1; s <= 200; s++) {
      const { runs } = history(s);
      expect(accrue(start(), runs, END)).toEqual(oldAccrue(start(), runs, END));
      expect(accrue(start(), runs, END, [])).toEqual(oldAccrue(start(), runs, END));
    }
  });
  it('a first visit and a part-way visit fold identically too', () => {
    const { runs } = history(7);
    const first = defaultHoopsBuild().points;
    expect(accrue(first, runs, END)).toEqual(oldAccrue(first, runs, END));
    const mid = new Date(START + 9.5 * 86_400_000);
    const a = accrue(start(), runs, mid);
    expect(a).toEqual(oldAccrue(start(), runs, mid));
    expect(accrue(a.points, runs, END)).toEqual(oldAccrue(a.points, runs, END));
  });
});

describe('the 10 a day cap holds with games + training (the brief proof)', () => {
  it('training alone: 3 a day, once a day however often it is folded', () => {
    const ticks = [at('2026-12-20T08:00:00Z')];
    const a = accrue(start(), [], NOW, ticks);
    expect(a.gained).toBe(3);
    expect(accrue(a.points, [], NOW, ticks).gained).toBe(0);   // a tick is counted once (the cursor)
  });
  it('a capped day of games: training adds nothing on top', () => {
    const runs = [1, 2, 3, 4].map((h) => run(`2026-12-20T0${h}:00:00Z`, true));   // 3 + 3 + 3 + 1 = 10
    const ticks = [at('2026-12-20T09:00:00Z')];
    const a = accrue(start(), runs, NOW, ticks);
    expect(a.points.dayEarned).toBe(10);
    expect(a.gained).toBe(10);
  });
  it('training first, then games: the games fill only what is left', () => {
    const ticks = [at('2026-12-20T01:00:00Z')];
    const runs = [2, 3, 4, 5].map((h) => run(`2026-12-20T0${h}:00:00Z`, true));
    const a = accrue(start(), runs, NOW, ticks);
    expect(a.gained).toBe(10);   // 3 + 3 + 3 + 1, never 15
  });
  it('a training day and a game day apart each pay in their own UTC day', () => {
    const a = accrue(start(), [run('2026-12-19T10:00:00Z', true)], NOW, [at('2026-12-20T10:00:00Z')]);
    expect(a.gained).toBe(3 + 3);
  });
  it('200 random histories: no UTC day ever pays past 10, folded at once or day by day', () => {
    for (let s = 1; s <= 200; s++) {
      const { runs, ticks } = history(s);
      const once = accrue(start(), runs, END, ticks);
      // the most any day could pay: min(10, what its games and its tick owe)
      const owed = new Map<string, number>();
      for (const r of runs) if ((r.durationMs ?? 0) >= MIN_GAME_MS) owed.set(utcDay(r.finishedAt), (owed.get(utcDay(r.finishedAt)) ?? 0) + POINTS_PER_GAME + (r.won ? POINTS_PER_WIN : 0));
      for (const t of ticks) owed.set(utcDay(t), (owed.get(utcDay(t)) ?? 0) + HOOPS_TRAIN_DAY_POINTS);
      const most = [...owed.values()].reduce((n, v) => n + Math.min(POINTS_DAY_CAP, v), 0);
      expect(once.gained).toBe(most);
      let p = start(); let total = 0;
      for (let d = 1; d <= 21; d++) { const x = accrue(p, runs, new Date(START + d * 86_400_000 - 1), ticks); p = x.points; total += x.gained; }
      expect(total).toBe(most);
      expect(p.earned).toBe(most);
    }
  });
});

describe('the server reads ticks only with the switch on, and cuts the fold where a read was cut', () => {
  it('trainTicksSince: off → no query; on → the TRAINING_DAY rows after the cursor', async () => {
    const calls: unknown[] = [];
    const db = { walletLedgerEntry: { findMany: async (a: unknown) => { calls.push(a); return [{ createdAt: at('2026-12-20T05:00:00Z') }]; } } } as unknown as HoopsDb;
    expect(await trainTicksSince(db, 'u1', at('2026-12-20T00:00:00Z'), () => false)).toEqual([]);
    expect(calls).toEqual([]);
    expect(await trainTicksSince(db, 'u1', at('2026-12-20T00:00:00Z'), () => true)).toEqual([at('2026-12-20T05:00:00Z')]);
    expect(calls).toEqual([{ where: { wallet: { playerId: 'u1' }, reasonCode: 'TRAINING_DAY', createdAt: { gt: at('2026-12-20T00:00:00Z') } }, orderBy: { createdAt: 'asc' }, take: TICKS_PER_CLAIM, select: { createdAt: true } }]);
  });
  it('a database without the ledger (an older fake) reads no ticks', async () => {
    expect(await trainTicksSince({} as HoopsDb, 'u1', NOW, () => true)).toEqual([]);
  });
  it('foldable: no ticks → the runs as read; a cut list stops the other at its last item', () => {
    const runs = Array.from({ length: RUNS_PER_CLAIM }, (_, i) => run(new Date(START + i * 60_000).toISOString()));
    expect(foldable(runs, []).runs).toBe(runs);
    const late = new Date(START + RUNS_PER_CLAIM * 60_000 + 5);
    const f = foldable(runs, [new Date(START + 30_000), late]);
    expect(f.ticks).toEqual([new Date(START + 30_000)]);
    expect(f.runs.length).toBe(RUNS_PER_CLAIM);
    const ticks = Array.from({ length: TICKS_PER_CLAIM }, (_, i) => new Date(START + i * 1000));
    const g = foldable([run(new Date(START + 10 * 1000 + 1).toISOString()), run(new Date(START + 999_999).toISOString())], ticks);
    expect(g.runs.length).toBe(1);
  });
});

describe('loadHoops and saveHoops fold the same ticks (a save never skips one)', () => {
  function fake(ticks: Date[]) {
    const state: { build: unknown; updatedAt: Date } = { build: null, updatedAt: new Date(1000) };
    let has = false;
    const db = {
      athleteBuild: {
        findUnique: async () => (has ? { build: JSON.parse(JSON.stringify(state.build)), updatedAt: state.updatedAt } : null),
        updateMany: async ({ where, data }: { where: { updatedAt: Date }; data: { build: unknown } }) => {
          if (where.updatedAt.getTime() !== state.updatedAt.getTime()) return { count: 0 };
          state.build = data.build; state.updatedAt = new Date(state.updatedAt.getTime() + 1); return { count: 1 };
        },
        create: async ({ data }: { data: { build: unknown } }) => { has = true; state.build = data.build; return {}; },
      },
      sessionRun: { findMany: async () => [] },
      walletLedgerEntry: { findMany: async ({ where }: { where: { createdAt: { gt: Date } } }) => ticks.filter((t) => t > where.createdAt.gt).map((createdAt) => ({ createdAt })) },
    } as unknown as HoopsDb;
    return { db, state };
  }
  it('a visit claims the day\'s training points (switch on as shipped)', async () => {
    const { db } = fake([at('2026-12-20T05:00:00Z')]);
    const l = await loadHoops(db, 'u1', NOW);
    expect(l.gained).toBe(3);
    expect((await loadHoops(db, 'u1', NOW)).gained).toBe(0);
  });
  it('a save claims them too, and can spend them', async () => {
    const { db } = fake([at('2026-12-20T05:00:00Z')]);
    const r = await saveHoops(db, 'u1', { position: 'wing', heightIn: 76, steps: { speed: 3, handle: 0, shooting: 0, finishing: 0, defense: 0 } }, null, NOW);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.build.points.earned).toBe(3);
  });
});
