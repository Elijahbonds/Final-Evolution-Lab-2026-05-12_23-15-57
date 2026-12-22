// lane/rewards-c (R30 and the client half of R4 / R5): a teen's phone-only FEL program sessions count toward the partner ON THE PHONE
// and are never sent; one tick a day however many sessions; nothing at all when the route does not answer (the owner's env off);
// the story's charge is once a Pacific day and nothing with its switch at 0.
import { describe, expect, it, vi } from 'vitest';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';
import { DEVICE_KEY, type StorageLike } from '@/lib/signature/deviceProgress';
import { growFromTraining } from '@/lib/sanctuary/trainDay';
import { TRAIN_CHARGE_FLAG } from '@/lib/babylon/adventure/stats/trainDay';
import { chargeStoryTrainDay, deviceProgramDays, mergeTrainingDays, parseTrainingView, trainingInput } from './trainDayClient';

function phone(done: Record<string, string>): StorageLike & { writes: number } {
  const map = new Map<string, string>([[DEVICE_KEY, JSON.stringify({ 'vertical-jump': { startedAt: '2026-12-01T00:00:00Z', done } })]]);
  const s = { writes: 0, getItem: (k: string) => map.get(k) ?? null, setItem: () => { s.writes++; }, removeItem: () => { s.writes++; } };
  return s;
}

const TODAY = '2026-12-22';
const view = (days: Array<{ day: string; kinds: string[] }>) => ({ today: TODAY, trainedToday: false, kindsToday: [], days, weeks: { thisWeek: 0, need: 3, run: 0, weeksDone: 0 } });
const fetchOk = (j: unknown) => vi.fn(async () => ({ ok: true, json: async () => j }));

describe('R30: a teen phone-only FEL program counts on the phone', () => {
  it('the phone days: one per Pacific day, however many sessions, as a program (strength) day', () => {
    // three sessions on Dec 21 (Pacific), one on Dec 22 at 07:00 UTC = Dec 21 23:00 in California, one on Dec 22
    const s = phone({ 'w1:A': '2026-12-21T17:00:00Z', 'w1:B': '2026-12-21T19:00:00Z', 'w1:C': '2026-12-22T07:00:00Z', 'w2:A': '2026-12-22T20:00:00Z' });
    expect(deviceProgramDays(s)).toEqual([{ day: '2026-12-21', kinds: ['strength'] }, { day: '2026-12-22', kinds: ['strength'] }]);
    expect(deviceProgramDays(null)).toEqual([]);
    expect(deviceProgramDays({ getItem: () => 'not json', setItem() {}, removeItem() {} })).toEqual([]);
  });

  it('merged with the server days: one entry a day, the kinds together', () => {
    expect(mergeTrainingDays([{ day: TODAY, kinds: ['jump'] }], [{ day: TODAY, kinds: ['strength'] }, { day: '2026-12-20', kinds: ['strength'] }]))
      .toEqual([{ day: '2026-12-20', kinds: ['strength'] }, { day: TODAY, kinds: ['jump', 'strength'] }]);
  });

  it('a GET with no body: the phone days go nowhere, and the phone store is never written', async () => {
    const f = fetchOk(view([]));
    const s = phone({ 'w1:A': '2026-12-22T20:00:00Z' });
    const inp = await trainingInput({ fetch: f, storage: s });
    expect(inp).toEqual({ today: TODAY, days: [{ day: TODAY, kinds: ['strength'] }] });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/training-days');
    expect(init.method ?? 'GET').toBe('GET');
    expect(init.body).toBeUndefined();
    expect(s.writes).toBe(0);
  });

  it('the teen partner grows from the phone day (server rows: none)', async () => {
    const inp = (await trainingInput({ fetch: fetchOk(view([])), storage: phone({ 'w1:A': '2026-12-22T20:00:00Z' }) }))!;
    const save = emptyAdventureSave(0);
    save.partner = createCreaturePartner({ id: 'partner', speciesId: 'cinderpup' })!;
    const r = growFromTraining(save, inp, Date.UTC(2026, 11, 22, 21), { train: true, bond: true })!;
    expect(r.days).toBe(1);
    expect(r.xp).toBeCloseTo(4, 6);
  });

  it('no route answer (TRAINING_DAYS_ENABLED off, signed out, offline): null, the phone days too', async () => {
    const s = phone({ 'w1:A': '2026-12-22T20:00:00Z' });
    expect(await trainingInput({ fetch: vi.fn(async () => ({ ok: false, json: async () => ({ error: 'feature_disabled' }) })), storage: s })).toBeNull();
    expect(await trainingInput({ fetch: vi.fn(async () => { throw new Error('offline'); }), storage: s })).toBeNull();
    expect(await trainingInput({ fetch: fetchOk({ nope: 1 }), storage: s })).toBeNull();
  });

  it('the route answer is read as yes per day and the kinds only; junk is dropped', () => {
    expect(parseTrainingView(view([{ day: TODAY, kinds: ['jump', 'lift-500kg'] }, { day: 'x', kinds: [] }])))
      .toEqual({ today: TODAY, days: [{ day: TODAY, kinds: ['jump'] }] });
  });
});

describe('R5 client: the story charge', () => {
  const input = async () => ({ today: TODAY, days: [{ day: TODAY, kinds: ['jump' as const] }] });
  it('once a Pacific day: the grant is booked and the day written into the flags', async () => {
    const flags: Record<string, boolean | number | string> = {};
    const grant = vi.fn();
    expect(await chargeStoryTrainDay(flags, grant, { on: () => true, input })).not.toBeNull();
    expect(grant).toHaveBeenCalledTimes(1);
    expect(flags[TRAIN_CHARGE_FLAG]).toBe(TODAY);
    expect(await chargeStoryTrainDay(flags, grant, { on: () => true, input })).toBeNull();
    expect(grant).toHaveBeenCalledTimes(1);
  });
  it('switch at 0: no read, no grant, no flag', async () => {
    const flags: Record<string, boolean | number | string> = {};
    const read = vi.fn(input), grant = vi.fn();
    expect(await chargeStoryTrainDay(flags, grant, { on: () => false, input: read })).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(grant).not.toHaveBeenCalled();
    expect(flags).toEqual({});
  });
});
