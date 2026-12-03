// STORY CLOUD SAVE (owner 2026-12-03): the device's half. Which save wins on load (the newer one when only one side changed;
// the furthest progress on a real conflict), that a device save is never lost (set aside before it is replaced), that offline
// and device-only change nothing, and the in-play uploader (one at a time, the latest waiting, a conflict settled by progress).
import { describe, expect, it, vi } from 'vitest';
import { emptyAdventureSave, type AdventureSave } from '../contracts';
import { chapterDoneFlag } from '../story/flags';
import { ADVENTURE_SAVE_KEY, loadAdventureSave, type SaveStorage } from './deviceStore';
import {
  ADVENTURE_CLOUD_KEY, ADVENTURE_SAVE_REPLACED_KEY, cloudUploader, compareProgress, isFreshSave, planSync, readSyncRecord,
  saveFingerprint, syncOnLoad, writeSyncRecord, type AdventureCloudApi, type ApiAnswer,
} from './cloudSync';

const memStore = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  const s: SaveStorage & { m: Map<string, string> } = { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } };
  return s;
};

/** A save at a given point of Chapter 1: a partner, the chapter in progress at `beat`, `xp`. */
function at(o: { beat?: string | null; xp?: number; done?: boolean; t?: number; bosses?: string[] } = {}): AdventureSave {
  const s = emptyAdventureSave(o.t ?? 1_000);
  s.partner = { id: 'partner', kind: 'creature', name: 'Ember', element: 'fire', attrs: {} as never, bond: 0, moves: [], creature: { speciesId: 'cinderpup', stage: 0, rideableAtStage: 9, flyableAtStage: 9 } };
  s.player.xp = o.xp ?? 0;
  s.story.chapterId = 'ch01';
  s.story.beatId = o.beat ?? null;
  s.story.clearedBosses = o.bosses ?? [];
  if (o.done) s.story.flags[chapterDoneFlag('ch01')] = true;
  return loadAdventureSave({ now: s.updatedAt, storage: memStore({ [ADVENTURE_SAVE_KEY]: JSON.stringify(s) }) }).save;   // sanitised, as stored
}

const REV1 = '2026-12-01T10:00:00.000Z', REV2 = '2026-12-02T10:00:00.000Z';

describe('progress: which save is further', () => {
  it('chapters finished first, then the step reached, then bosses, then XP', async () => {
    const { CHAPTER_FILES } = await import('../story/data');
    const beats = CHAPTER_FILES[Object.keys(CHAPTER_FILES)[0]].beats.map((b) => b.id);
    expect(beats.length).toBeGreaterThan(3);
    const early = at({ beat: beats[1], xp: 500 }), late = at({ beat: beats[3], xp: 10 });
    expect(compareProgress(late, early)).toBeGreaterThan(0);        // a later step beats more XP
    expect(compareProgress(at({ done: true }), late)).toBeGreaterThan(0);   // a finished chapter beats any step in it
    expect(compareProgress(at({ beat: beats[1], bosses: ['b1'] }), at({ beat: beats[1], xp: 999 }))).toBeGreaterThan(0);
    expect(compareProgress(at({ xp: 20 }), at({ xp: 10 }))).toBeGreaterThan(0);
    expect(compareProgress(at({ xp: 10, t: 1 }), at({ xp: 10, t: 9 }))).toBe(0);   // the write time is not progress
  });

  it('a fresh save is recognised whatever its write time; the fingerprint ignores the write time only', () => {
    expect(isFreshSave(emptyAdventureSave(1))).toBe(true);
    expect(isFreshSave(emptyAdventureSave(9e12))).toBe(true);
    expect(isFreshSave(at())).toBe(false);
    expect(saveFingerprint(at({ xp: 5, t: 1 }))).toBe(saveFingerprint(at({ xp: 5, t: 2 })));
    expect(saveFingerprint(at({ xp: 5 }))).not.toBe(saveFingerprint(at({ xp: 6 })));
  });
});

describe('planSync: on load, pick the newer save; on a real conflict, the furthest progress', () => {
  const a = at({ xp: 10 }), b = at({ xp: 40 });
  const rec = (s: AdventureSave, rev = REV1) => ({ rev, fingerprint: saveFingerprint(s) });

  it('nothing anywhere: none. Only the device has one: push (as a create). Only the account: pull', () => {
    expect(planSync(null, null, { save: null, rev: null })).toEqual({ kind: 'none' });
    expect(planSync(a, null, { save: null, rev: null })).toEqual({ kind: 'push', baseRev: null, conflict: false });
    expect(planSync(null, null, { save: b, rev: REV1 })).toEqual({ kind: 'pull', conflict: false });
  });

  it('the same content: agree (only the record is written)', () => {
    expect(planSync(at({ xp: 10, t: 5 }), null, { save: at({ xp: 10, t: 9 }), rev: REV1 })).toEqual({ kind: 'agree' });
  });

  it('only the device changed since they agreed: push on the account\'s revision; only the account changed: pull', () => {
    expect(planSync(b, rec(a), { save: a, rev: REV1 })).toEqual({ kind: 'push', baseRev: REV1, conflict: false });
    expect(planSync(a, rec(a), { save: b, rev: REV2 })).toEqual({ kind: 'pull', conflict: false });
    // the newer one wins even when it has LESS progress (a deliberate restart on one device is not a conflict)
    expect(planSync(a, rec(b), { save: b, rev: REV1 })).toEqual({ kind: 'push', baseRev: REV1, conflict: false });
  });

  it('both changed: the furthest progress wins, whichever side; an exact tie goes to the later save', () => {
    const base = at({ xp: 1 });
    expect(planSync(b, rec(base), { save: a, rev: REV2 })).toEqual({ kind: 'push', baseRev: REV2, conflict: true });
    expect(planSync(a, rec(base), { save: b, rev: REV2 })).toEqual({ kind: 'pull', conflict: true });
    const tieDevice = at({ xp: 7, t: 50 });
    const tieAccount = { ...at({ xp: 7, t: 40 }), settings: { mirror: true, invertFlightY: false } };
    expect(planSync(tieDevice, rec(base), { save: tieAccount, rev: REV2 })).toMatchObject({ kind: 'push', conflict: true });
    expect(planSync({ ...tieDevice, updatedAt: 30 }, rec(base), { save: tieAccount, rev: REV2 })).toMatchObject({ kind: 'pull', conflict: true });
  });

  it('never agreed with this account and they differ: a conflict, settled by progress', () => {
    expect(planSync(b, null, { save: a, rev: REV1 })).toEqual({ kind: 'push', baseRev: REV1, conflict: true });
    expect(planSync(a, null, { save: b, rev: REV1 })).toEqual({ kind: 'pull', conflict: true });
  });

  it('the account holds a save this build cannot read: hold (neither side is touched)', () => {
    expect(planSync(a, null, { save: null, rev: REV1, unreadable: 'version' })).toEqual({ kind: 'hold' });
  });
});

/** A fake API: GET answers `get`; PUT applies the server's revision rule to `row` and records the bodies. */
function fakeApi(o: { row?: { save: AdventureSave; rev: string } | null; get?: ApiAnswer; down?: boolean } = {}) {
  let row = o.row ?? null;
  let n = 0;
  const puts: { baseRev: string | null; save: AdventureSave }[] = [];
  const api: AdventureCloudApi & { puts: typeof puts; row: () => typeof row; set: (r: typeof row) => void } = {
    puts, row: () => row, set: (r) => { row = r; },
    get: vi.fn(async () => (o.down ? { status: 0, body: null } : o.get ?? { status: 200, body: { account: 'acct1', save: row?.save ?? null, rev: row?.rev ?? null } })),
    put: vi.fn(async (b: { baseRev: string | null; save: AdventureSave }) => {
      if (o.down) return { status: 0, body: null };
      puts.push(b);
      if ((row?.rev ?? null) !== b.baseRev) return { status: 409, body: { error: 'conflict', account: 'acct1', current: { save: row?.save ?? null, rev: row?.rev ?? null } } };
      row = { save: JSON.parse(JSON.stringify(b.save)), rev: `2026-12-03T00:00:00.${String(++n).padStart(3, '0')}Z` };
      return { status: 200, body: { account: 'acct1', rev: row.rev } };
    }),
  };
  return api;
}
const deviceSave = (s: SaveStorage) => JSON.parse(s.getItem(ADVENTURE_SAVE_KEY)!) as AdventureSave;

describe('syncOnLoad', () => {
  it('a first device with progress and an empty account: pushed, recorded, "account"', async () => {
    const storage = memStore({ [ADVENTURE_SAVE_KEY]: JSON.stringify(at({ xp: 10 })) });
    const api = fakeApi();
    expect(await syncOnLoad({ api, now: 2_000, storage })).toEqual({ where: 'account', did: 'push', account: 'acct1' });
    expect(api.row()!.save.player.xp).toBe(10);
    expect(readSyncRecord(storage, 'acct1')).toEqual({ rev: api.row()!.rev, fingerprint: saveFingerprint(at({ xp: 10 })) });
  });

  it('a new device (nothing on it): the account\'s save is written to the device', async () => {
    const storage = memStore();
    const api = fakeApi({ row: { save: at({ xp: 40 }), rev: REV1 } });
    expect(await syncOnLoad({ api, now: 2_000, storage })).toMatchObject({ where: 'account', did: 'pull' });
    expect(deviceSave(storage).player.xp).toBe(40);
    expect(storage.getItem(ADVENTURE_SAVE_REPLACED_KEY)).toBeNull();   // nothing to set aside
    expect(api.put).not.toHaveBeenCalled();
  });

  it('a conflict the account wins: the device save is SET ASIDE, never lost, then replaced', async () => {
    const mine = at({ xp: 10 });
    const storage = memStore({ [ADVENTURE_SAVE_KEY]: JSON.stringify(mine) });
    const api = fakeApi({ row: { save: at({ xp: 40, done: true }), rev: REV1 } });
    expect(await syncOnLoad({ api, now: 2_000, storage })).toMatchObject({ where: 'account', did: 'pull' });
    expect(deviceSave(storage).story.flags[chapterDoneFlag('ch01')]).toBe(true);
    expect(JSON.parse(storage.getItem(ADVENTURE_SAVE_REPLACED_KEY)!)).toEqual(mine);
  });

  it('a conflict the device wins: its save goes up on the account\'s revision, and the account\'s copy is not touched on the device', async () => {
    const mine = at({ xp: 10, done: true });
    const storage = memStore({ [ADVENTURE_SAVE_KEY]: JSON.stringify(mine) });
    const api = fakeApi({ row: { save: at({ xp: 40 }), rev: REV1 } });
    expect(await syncOnLoad({ api, now: 2_000, storage })).toMatchObject({ where: 'account', did: 'push' });
    expect(api.puts[0].baseRev).toBe(REV1);
    expect(api.row()!.save.story.flags[chapterDoneFlag('ch01')]).toBe(true);
    expect(deviceSave(storage)).toEqual(mine);
  });

  it('the same save on both: nothing is sent, the agreement is recorded', async () => {
    const storage = memStore({ [ADVENTURE_SAVE_KEY]: JSON.stringify(at({ xp: 10, t: 1 })) });
    const api = fakeApi({ row: { save: at({ xp: 10, t: 2 }), rev: REV1 } });
    expect(await syncOnLoad({ api, now: 2_000, storage })).toMatchObject({ where: 'account', did: 'agree' });
    expect(api.put).not.toHaveBeenCalled();
    expect(readSyncRecord(storage, 'acct1')?.rev).toBe(REV1);
  });

  it('offline, device_only (a teen\'s 403), the switch off (404) or the table missing (503): the device save is untouched', async () => {
    for (const [api, did] of [
      [fakeApi({ down: true }), 'offline'], [fakeApi({ get: { status: 403, body: { error: 'device_only' } } }), 'device_only'],
      [fakeApi({ get: { status: 404, body: null } }), 'unavailable'], [fakeApi({ get: { status: 503, body: null } }), 'unavailable'],
    ] as const) {
      const text = JSON.stringify(at({ xp: 10 }));
      const storage = memStore({ [ADVENTURE_SAVE_KEY]: text });
      expect(await syncOnLoad({ api, now: 2_000, storage })).toEqual({ where: 'device', did, account: null });
      expect(storage.getItem(ADVENTURE_SAVE_KEY)).toBe(text);
      expect([...storage.m.keys()]).toEqual([ADVENTURE_SAVE_KEY]);
      expect(api.put).not.toHaveBeenCalled();
    }
  });

  it('the account holds a newer build\'s save: hold, both untouched', async () => {
    const text = JSON.stringify(at({ xp: 10 }));
    const storage = memStore({ [ADVENTURE_SAVE_KEY]: text });
    const api = fakeApi({ get: { status: 200, body: { account: 'acct1', save: null, rev: REV1, unreadable: 'version' } } });
    expect(await syncOnLoad({ api, now: 2_000, storage })).toMatchObject({ where: 'device', did: 'hold' });
    expect(storage.getItem(ADVENTURE_SAVE_KEY)).toBe(text);
    expect(api.put).not.toHaveBeenCalled();
  });

  it('a push that loses a race (409) keeps the device copy and says "device"', async () => {
    const mine = at({ xp: 10 });
    const storage = memStore({ [ADVENTURE_SAVE_KEY]: JSON.stringify(mine) });
    const api = fakeApi();
    api.put = vi.fn(async () => ({ status: 409, body: { error: 'conflict', account: 'acct1', current: { save: at({ xp: 1 }), rev: REV2 } } }));
    expect(await syncOnLoad({ api, now: 2_000, storage })).toMatchObject({ where: 'device', did: 'push' });
    expect(deviceSave(storage)).toEqual(mine);
    expect(readSyncRecord(storage, 'acct1')).toBeNull();
  });

  it('the records are per account: a second account on a shared browser does not reuse the first one\'s', () => {
    const storage = memStore();
    writeSyncRecord(storage, 'acct1', { rev: REV1, fingerprint: 'f1' });
    writeSyncRecord(storage, 'acct2', { rev: REV2, fingerprint: 'f2' });
    expect(readSyncRecord(storage, 'acct1')).toEqual({ rev: REV1, fingerprint: 'f1' });
    expect(readSyncRecord(storage, 'acct3')).toBeNull();
    storage.setItem(ADVENTURE_CLOUD_KEY, '{broken');
    expect(readSyncRecord(storage, 'acct1')).toBeNull();
  });
});

describe('cloudUploader (in play)', () => {
  it('pushes on the recorded revision, records the new one, and skips a save with nothing new', async () => {
    const storage = memStore();
    const api = fakeApi({ row: { save: at({ xp: 5 }), rev: REV1 } });
    writeSyncRecord(storage, 'acct1', { rev: REV1, fingerprint: saveFingerprint(at({ xp: 5 })) });
    const where: string[] = [];
    const push = cloudUploader({ api, account: 'acct1', storage, onStatus: (w) => where.push(w) });
    await push(at({ xp: 6 }));
    expect(api.puts.map((p) => p.baseRev)).toEqual([REV1]);
    await push(at({ xp: 6, t: 99 }));   // the same progress, a later write time: not sent
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(where).toEqual(['account', 'account']);
  });

  it('one push at a time; the latest save waits and goes next (the ones in between are skipped)', async () => {
    const storage = memStore();
    const api = fakeApi();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const realPut = api.put;
    api.put = vi.fn(async (b) => { await gate; return realPut(b); });
    const push = cloudUploader({ api, account: 'acct1', storage });
    const first = push(at({ xp: 1 }));
    void push(at({ xp: 2 }));
    void push(at({ xp: 3 }));
    release();
    await first;
    await vi.waitFor(() => expect(api.put).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(api.row()!.save.player.xp).toBe(3));
  });

  it('a 409 where this device is further: pushed again on the account\'s revision', async () => {
    const storage = memStore();
    const api = fakeApi({ row: { save: at({ xp: 5 }), rev: REV2 } });
    writeSyncRecord(storage, 'acct1', { rev: REV1, fingerprint: 'old' });
    const push = cloudUploader({ api, account: 'acct1', storage });
    await push(at({ xp: 50 }));
    expect(api.puts.map((p) => p.baseRev)).toEqual([REV1, REV2]);
    expect(api.row()!.save.player.xp).toBe(50);
  });

  it('a 409 where another device got further: stops pushing for the session, the device copy stands', async () => {
    const storage = memStore();
    const api = fakeApi({ row: { save: at({ xp: 5, done: true }), rev: REV2 } });
    const where: string[] = [];
    const push = cloudUploader({ api, account: 'acct1', storage, onStatus: (w) => where.push(w) });
    await push(at({ xp: 50 }));
    await push(at({ xp: 60 }));
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.row()!.save.player.xp).toBe(5);
    expect(where).toEqual(['device', 'device']);
  });

  it('offline: nothing recorded, "device"; the next save tries again', async () => {
    const storage = memStore();
    const api = fakeApi({ down: true });
    const where: string[] = [];
    const push = cloudUploader({ api, account: 'acct1', storage, onStatus: (w) => where.push(w) });
    await push(at({ xp: 1 }));
    await push(at({ xp: 2 }));
    expect(api.put).toHaveBeenCalledTimes(2);
    expect(readSyncRecord(storage, 'acct1')).toBeNull();
    expect(where).toEqual(['device', 'device']);
  });
});
