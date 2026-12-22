// lane/rewards-b (rewards plan R12): the Training Kit. The brief's proof: grants idempotent per week key; the closet half is in
// lib/rewards/lcCloset.test.ts.
import { describe, expect, it } from 'vitest';
import { TRAINING_KIT } from './earnedLooks';
import { kitLooks, nextKitRung, settleTrainingKit, trainingWeekKeys } from './trainingKit';
import { REWARDS_TRAINING_KIT } from './switches';

/** Pacific dates: `n` training days in each of the given weeks (Mondays), from Monday on. */
function daysIn(mondays: string[], n: number): string[] {
  return mondays.flatMap((m) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${m}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)));
}
const MONDAYS = ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'];
const TODAY = '2026-12-20';

describe('the kit', () => {
  it('ships 1; rungs at 1, 2, 4 and 8 training weeks; placeholder names', () => {
    expect(REWARDS_TRAINING_KIT).toBe(1);
    expect(TRAINING_KIT.map((r) => r.weeks)).toEqual([1, 2, 4, 8]);
    for (const r of TRAINING_KIT) expect(r.look.from).toBe('training');
    expect(TRAINING_KIT.map((r) => r.look.name)).toEqual(['First Step Wristband', 'Lift Off Headband', 'Hang Time Shorts', 'Above the Rim Jersey']);   // the owner's, 2026-12-22
    expect(kitLooks(0)).toEqual([]);
    expect(kitLooks(3)).toEqual(TRAINING_KIT.slice(0, 2).map((r) => r.look.itemId));
    expect(kitLooks(99)).toEqual(TRAINING_KIT.map((r) => r.look.itemId));
    expect(nextKitRung(3)).toEqual({ weeks: 4, left: 1, itemId: TRAINING_KIT[2].look.itemId });
    expect(nextKitRung(8)).toBeNull();
  });
});

describe('idempotent per week key', () => {
  it('a week counts once by its Monday: repeated days, extra days and any order add nothing', () => {
    const base = daysIn(MONDAYS.slice(0, 3), 3);
    expect(trainingWeekKeys(base)).toEqual(MONDAYS.slice(0, 3));
    expect(trainingWeekKeys([...base, ...base, ...daysIn(MONDAYS.slice(0, 3), 7)].reverse())).toEqual(MONDAYS.slice(0, 3));
  });
  it('2 days is not a week; a week straddling Sunday to Monday is two partial weeks', () => {
    expect(trainingWeekKeys(daysIn([MONDAYS[0]], 2))).toEqual([]);
    expect(trainingWeekKeys(['2026-11-07', '2026-11-08', '2026-11-09'])).toEqual([]);
  });

  function fakeDb() {
    const owned = new Set<string>();
    const calls: number[] = [];
    return {
      owned, calls,
      db: { ownedWearable: { createMany: async ({ data, skipDuplicates }: { data: { userId: string; itemId: string }[]; skipDuplicates: boolean }) => {
        expect(skipDuplicates).toBe(true);
        let count = 0;
        for (const d of data) { const k = `${d.userId}|${d.itemId}`; if (!owned.has(k)) { owned.add(k); count++; } }
        calls.push(count);
        return { count };
      } } },
    };
  }
  it('settling grants each rung once; again, or 8 at once, grants nothing more', async () => {
    const f = fakeDb();
    const days = daysIn(MONDAYS.slice(0, 4), 3);
    const r = await settleTrainingKit(f.db, 'u1', TODAY, { on: () => true, trainingDays: async () => days });
    expect(r).toEqual({ weeks: 4, looks: kitLooks(4), granted: 3 });
    const again = await Promise.all(Array.from({ length: 8 }, () => settleTrainingKit(f.db, 'u1', TODAY, { on: () => true, trainingDays: async () => [...days, ...days] })));
    expect(again.map((x) => x.granted)).toEqual(Array(8).fill(0));
    expect(f.owned.size).toBe(3);
    // the 8th week: the jersey, once
    const all = daysIn(MONDAYS, 3);
    expect((await settleTrainingKit(f.db, 'u1', TODAY, { on: () => true, trainingDays: async () => all })).granted).toBe(1);
    expect(f.owned.size).toBe(4);
  });
  it('a future-dated day never counts; off: nothing read, nothing written', async () => {
    const f = fakeDb();
    let read = 0;
    expect(await settleTrainingKit(f.db, 'u1', TODAY, { on: () => false, trainingDays: async () => { read++; return []; } })).toEqual({ weeks: 0, looks: [], granted: 0 });
    expect(read).toBe(0);
    expect((await settleTrainingKit(f.db, 'u1', '2026-10-27', { on: () => true, trainingDays: async () => daysIn([MONDAYS[0]], 3) })).weeks).toBe(0);
    expect(f.calls).toEqual([]);
  });
});
