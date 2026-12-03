// STORY CLOUD SAVE (owner 2026-12-03): the route's logic, on an in-memory store that keeps the Prisma store's revision rule
// (cloudStore.ts: compare and set on updatedAt; a create when a row exists is the same conflict). Who may save, the switch,
// the caps, the version gate and the revision.
import { describe, expect, it, vi } from 'vitest';
import { ADVENTURE_SAVE_MAX_BYTES, ADVENTURE_SAVE_VERSION, emptyAdventureSave, type AdventureSave } from '../contracts';
import {
  ADVENTURE_CLOUD_BODY_MAX, getAdventureCloudSave, parseRev, putAdventureCloudSave, revOf,
  type AdventureCloudDeps, type AdventureCloudStore, type StoredAdventureSave,
} from './cloudRoute';

const NOW = new Date('2026-12-03T12:00:00.000Z');
const Y = NOW.getUTCFullYear();
const ADULT = Y - 30;

type Mem = AdventureCloudStore & { rows: Map<string, StoredAdventureSave>; calls: string[]; fail: boolean };
function memStore(): Mem {
  const s: Mem = {
    rows: new Map(), calls: [], fail: false,
    async get(userId) {
      s.calls.push('get'); if (s.fail) throw Object.assign(new Error('relation "AdventureSave" does not exist'), { code: 'P2021' });
      const r = s.rows.get(userId); return r ? { ...r, doc: JSON.parse(JSON.stringify(r.doc)) } : null;
    },
    async put(userId, row, base, now) {
      s.calls.push('put'); if (s.fail) throw Object.assign(new Error('relation "AdventureSave" does not exist'), { code: 'P2021' });
      const cur = s.rows.get(userId) ?? null;
      if (base === null ? cur !== null : cur?.updatedAt.getTime() !== base.getTime()) return { ok: false, current: cur };
      const updatedAt = new Date(Math.max(now.getTime(), (cur?.updatedAt.getTime() ?? 0) + 1));
      s.rows.set(userId, { version: row.version, doc: JSON.parse(JSON.stringify(row.doc)), updatedAt });
      return { ok: true, updatedAt };
    },
  };
  return s;
}

function rig(o: Partial<AdventureCloudDeps> & { dob?: number | null } = {}) {
  const store = (o.store as Mem | undefined) ?? memStore();
  const dobYear = vi.fn(async () => (o.dob === undefined ? ADULT : o.dob));
  const rateLimit = vi.fn((_k: string, _l: number, _w: number) => ({ ok: true, retryAfterSec: 0 }));
  const log = vi.fn();
  const deps: AdventureCloudDeps = {
    store, userId: 'user_1', enabled: true, dobYear, rateLimit, accountTag: (id) => `tag${id.length}`, now: NOW, log, ...o,
  };
  return { deps, store, dobYear, rateLimit, log };
}

/** A save with real progress: a partner, Chapter 1 at a step, a boss, some XP. */
function played(xp = 120): AdventureSave {
  const s = emptyAdventureSave(1_700_000_000_000);
  s.player.xp = xp;
  s.partner = { id: 'partner', kind: 'creature', name: 'Ember', element: 'fire', attrs: {} as never, bond: 3, moves: [], creature: { speciesId: 'cinderpup', stage: 0, rideableAtStage: 9, flyableAtStage: 9 } };
  s.story.chapterId = 'ch01';
  s.story.clearedBosses = ['boss.camp'];
  s.story.flags = { 'met.guide': true };
  return s;
}
const body = (save: unknown, baseRev: unknown = null) => JSON.stringify({ baseRev, save });

describe('the switch (ADVENTURE_CLOUD_SAVE_ENABLED, default off)', () => {
  it('off: GET and PUT are a 404, and nothing else is touched (no session, limiter, age read or table)', async () => {
    for (const userId of [null, 'user_1']) {
      const r = rig({ enabled: false, userId });
      expect(await getAdventureCloudSave(r.deps)).toMatchObject({ status: 404, body: { error: 'not_found' } });
      expect(await putAdventureCloudSave(r.deps, body(played()))).toMatchObject({ status: 404, body: { error: 'not_found' } });
      expect(r.rateLimit).not.toHaveBeenCalled();
      expect(r.dobYear).not.toHaveBeenCalled();
      expect(r.store.calls).toEqual([]);
    }
  });
});

describe('who gets a cloud save', () => {
  it('signed out: 401 from both verbs, nothing read', async () => {
    const r = rig({ userId: null });
    expect((await getAdventureCloudSave(r.deps)).status).toBe(401);
    expect((await putAdventureCloudSave(r.deps, body(played()))).status).toBe(401);
    expect(r.dobYear).not.toHaveBeenCalled();
    expect(r.store.calls).toEqual([]);
  });

  it('a minor, no birth year, and a year gap of exactly 18 (may still be 17): a neutral 403 device_only, and the table is neither read nor written', async () => {
    for (const dob of [Y - 10, Y - 13, Y - 16, Y - 17, Y - 18, null]) {
      const r = rig({ dob });
      const g = await getAdventureCloudSave(r.deps);
      const p = await putAdventureCloudSave(r.deps, body(played()));
      expect([g.status, g.body, p.status, p.body], `dobYear ${dob}`).toEqual([403, { error: 'device_only' }, 403, { error: 'device_only' }]);
      expect(r.store.calls, `dobYear ${dob}`).toEqual([]);
    }
  });

  it('an age read that throws is not an adult either', async () => {
    const r = rig();
    r.dobYear.mockRejectedValueOnce(new Error('db down'));
    expect((await putAdventureCloudSave(r.deps, body(played()))).status).toBe(403);
    expect(r.store.calls).toEqual([]);
  });

  it('a verified adult (a gap of 19) saves and loads; the copy comes back sanitised, with its revision and the account tag', async () => {
    const r = rig({ dob: Y - 19 });
    expect(await getAdventureCloudSave(r.deps)).toMatchObject({ status: 200, body: { save: null, rev: null, account: 'tag6' } });
    const put = await putAdventureCloudSave(r.deps, body(played()));
    expect(put).toMatchObject({ status: 200, body: { account: 'tag6', rev: NOW.toISOString() }, headers: { 'Cache-Control': 'no-store' } });
    const got = await getAdventureCloudSave(r.deps);
    expect(got.status).toBe(200);
    const b = got.body as { save: AdventureSave; rev: string };
    expect(b.rev).toBe(NOW.toISOString());
    expect(b.save).toMatchObject({ version: ADVENTURE_SAVE_VERSION, player: { xp: 120 }, story: { chapterId: 'ch01', clearedBosses: ['boss.camp'] } });
    expect(b.save.partner).toMatchObject({ kind: 'creature', creature: { speciesId: 'cinderpup' } });
    // the stored row: version column and the sanitised document
    expect(r.store.rows.get('user_1')).toMatchObject({ version: ADVENTURE_SAVE_VERSION, doc: { version: ADVENTURE_SAVE_VERSION } });
  });

  it('what is stored is the sanitised document: junk fields dropped, the level re-derived from XP, a forged flyer stage reset', async () => {
    const r = rig();
    const raw = played(0) as unknown as Record<string, unknown>;
    raw.hack = 'x'.repeat(100);
    (raw.player as Record<string, unknown>).level = 99;
    (raw.partner as { creature: { flyableAtStage: number } }).creature.flyableAtStage = 0;
    expect((await putAdventureCloudSave(r.deps, body(raw))).status).toBe(200);
    const doc = r.store.rows.get('user_1')!.doc as Record<string, unknown> & AdventureSave;
    expect(doc.hack).toBeUndefined();
    expect(doc.player.level).toBe(1);
    expect(doc.partner!.creature!.flyableAtStage).not.toBe(0);
  });
});

describe('the payload', () => {
  it('a body over the cap is 413 before it is parsed; a save over the save cap is 413 too', async () => {
    const r = rig();
    expect(await putAdventureCloudSave(r.deps, 'x'.repeat(ADVENTURE_CLOUD_BODY_MAX + 1))).toMatchObject({ status: 413, body: { error: 'save_too_large' } });
    // a save just over its own 48 KB cap, inside the body's envelope allowance
    const big = played();
    let text = body(big);
    for (let i = 0; JSON.stringify(big).length <= ADVENTURE_SAVE_MAX_BYTES; i++) { big.story.flags[`f${i}`] = 'y'.repeat(200); text = body(big); }
    expect(text.length).toBeGreaterThan(ADVENTURE_SAVE_MAX_BYTES);
    expect(text.length).toBeLessThanOrEqual(ADVENTURE_CLOUD_BODY_MAX);
    expect(await putAdventureCloudSave(r.deps, text)).toMatchObject({ status: 413, body: { error: 'save_too_large' } });
    expect(r.store.calls).toEqual([]);
  });

  it('a version this build does not know (newer, zero, missing, not a number) is 400 bad_version', async () => {
    const r = rig();
    for (const version of [ADVENTURE_SAVE_VERSION + 1, 0, undefined, '1']) {
      const s = { ...played(), version } as unknown;
      expect(await putAdventureCloudSave(r.deps, body(s)), `version ${String(version)}`).toMatchObject({ status: 400, body: { error: 'bad_version' } });
    }
    expect(r.store.calls).toEqual([]);
  });

  it('not JSON, not a save, a bad base revision: 400, nothing written', async () => {
    const r = rig();
    expect(await putAdventureCloudSave(r.deps, '{nope')).toMatchObject({ status: 400, body: { error: 'bad_json' } });
    expect(await putAdventureCloudSave(r.deps, body({ version: ADVENTURE_SAVE_VERSION, updatedAt: 1 }))).toMatchObject({ status: 400, body: { error: 'invalid_save' } });
    expect(await putAdventureCloudSave(r.deps, body('a string'))).toMatchObject({ status: 400 });
    for (const baseRev of [undefined, 5, 'yesterday', '2026-12-03T12:00:00Z', '2026-02-30T12:00:00.000Z']) {
      expect(await putAdventureCloudSave(r.deps, JSON.stringify({ baseRev, save: played() })), `baseRev ${String(baseRev)}`).toMatchObject({ status: 400, body: { error: 'bad_base_rev' } });
    }
    expect(r.store.calls).toEqual([]);
  });
});

describe('the revision (conflicts)', () => {
  it('a write on the current revision wins and moves it strictly forward, even when the clock has not', async () => {
    const r = rig();
    const a = (await putAdventureCloudSave(r.deps, body(played(10)))).body as { rev: string };
    const b = await putAdventureCloudSave(r.deps, body(played(20), a.rev));
    expect(b.status).toBe(200);
    const rev2 = (b.body as { rev: string }).rev;
    expect(new Date(rev2).getTime()).toBe(new Date(a.rev).getTime() + 1);
    expect(parseRev(rev2)).toEqual(new Date(rev2));
  });

  it('a stale base (another device wrote since) or a create over an existing row is 409 with the account\'s copy, and changes nothing', async () => {
    const r = rig();
    const first = (await putAdventureCloudSave(r.deps, body(played(10)))).body as { rev: string };
    await putAdventureCloudSave(r.deps, body(played(30), first.rev));
    const before = JSON.stringify(r.store.rows.get('user_1'));
    for (const base of [first.rev, null]) {
      const c = await putAdventureCloudSave(r.deps, body(played(99), base));
      expect(c.status).toBe(409);
      expect(c.body).toMatchObject({ error: 'conflict', account: 'tag6', current: { rev: revOf(new Date(NOW.getTime() + 1)), save: { player: { xp: 30 } } } });
    }
    expect(JSON.stringify(r.store.rows.get('user_1'))).toBe(before);
  });

  it('a stored row this build cannot read (a newer version, after a rollback) comes back as save null with its revision and the reason', async () => {
    const store = memStore();
    store.rows.set('user_1', { version: 2, doc: { ...played(), version: 2 }, updatedAt: NOW });
    const r = rig({ store });
    expect(await getAdventureCloudSave(r.deps)).toMatchObject({ status: 200, body: { save: null, rev: NOW.toISOString(), unreadable: 'version' } });
  });
});

describe('rate limit and failures', () => {
  it('429 with Retry-After before the age is read; reads and writes have their own buckets, keyed by account', async () => {
    const r = rig();
    r.rateLimit.mockImplementation((k) => ({ ok: !k.includes(':write:'), retryAfterSec: 7 }));
    expect(await putAdventureCloudSave(r.deps, body(played()))).toMatchObject({ status: 429, body: { error: 'rate_limited' }, headers: { 'Retry-After': '7' } });
    expect(r.dobYear).not.toHaveBeenCalled();
    expect((await getAdventureCloudSave(r.deps)).status).toBe(200);
    const keys = r.rateLimit.mock.calls.map((c) => c[0]);
    expect(keys).toContain('adventure-save:write:minute:user_1');
    expect(keys).toContain('adventure-save:read:minute:user_1');
  });

  it('the table missing (the SQL not applied) or the database down: 503 save_unavailable, logged without the user id', async () => {
    const store = memStore();
    const r = rig({ store });
    store.fail = true;
    expect(await getAdventureCloudSave(r.deps)).toMatchObject({ status: 503, body: { error: 'save_unavailable' } });
    expect(await putAdventureCloudSave(r.deps, body(played()))).toMatchObject({ status: 503, body: { error: 'save_unavailable' } });
    expect(r.log.mock.calls.map((c) => c[0])).toEqual(['adventure_save_get_failed', 'adventure_save_put_failed']);
    expect(JSON.stringify(r.log.mock.calls.map((c) => c[0]))).not.toContain('user_1');
  });
});
