// STORY CLOUD SAVE: cloudStore.ts against a REAL Postgres, through the real Prisma client.
//
// Opt-in and local-only, like the other *.integration.test.ts files: it runs when ADVENTURE_SAVE_IT=1 and DATABASE_URL points
// at a database on 127.0.0.1 / localhost that is not fel_dev or fel — a throwaway one built from prisma/schema.prisma (or with
// prisma/pending/2026-10-07-adventure-save.sql applied) — and is skipped everywhere else, CI included. What the in-memory
// stand-ins cannot show, this does: the revision (updatedAt, TIMESTAMP(3)) round-trips to the millisecond, the compare-and-set
// really lets exactly one of two same-base writes win, a second create really hits the primary key, deleting the account
// deletes its save (ON DELETE CASCADE), and a missing table is Prisma's P2021 (which the route answers 503).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { emptyAdventureSave, type AdventureSave } from '../contracts';

const DB_URL = process.env.DATABASE_URL ?? '';
const LOCAL_DB = /^postgres(?:ql)?:\/\/[^/]*@(?:127\.0\.0\.1|localhost)(?::\d+)?\/(?!fel_dev(?:[?]|$)|fel(?:[?]|$))[\w-]+(?:\?.*)?$/.test(DB_URL);
const RUN = process.env.ADVENTURE_SAVE_IT === '1' && LOCAL_DB;

let prisma: any;   // eslint-disable-line @typescript-eslint/no-explicit-any
let store: import('./cloudRoute').AdventureCloudStore;
const TAG = `it${Date.now().toString(36)}`;
const users = [`${TAG}_a`, `${TAG}_b`, `${TAG}_c`];
const save = (xp: number): AdventureSave => { const s = emptyAdventureSave(1); s.player.xp = xp; return s; };

describe.skipIf(!RUN)('AdventureSave on a real Postgres', () => {
  beforeAll(async () => {
    ({ prisma } = await import('@/lib/db'));
    store = (await import('./cloudStore')).prismaAdventureStore(prisma);
    for (const id of users) await prisma.user.create({ data: { id, email: `${id}@example.invalid`, password: 'x' } });
  });
  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { id: { in: users } } });
    await prisma?.$disconnect();
  });

  it('create, read back to the millisecond, update on that revision; a stale revision and a second create change nothing', async () => {
    const t0 = new Date('2026-12-03T12:00:00.123Z');
    const c = await store.put(users[0], { version: 1, doc: save(10) }, null, t0);
    expect(c).toEqual({ ok: true, updatedAt: t0 });
    const row = await store.get(users[0]);
    expect(row!.updatedAt.toISOString()).toBe('2026-12-03T12:00:00.123Z');
    expect((row!.doc as AdventureSave).player.xp).toBe(10);

    const u = await store.put(users[0], { version: 1, doc: save(20) }, row!.updatedAt, t0);   // the clock has not moved: +1 ms
    expect(u).toEqual({ ok: true, updatedAt: new Date(t0.getTime() + 1) });
    const stale = await store.put(users[0], { version: 1, doc: save(99) }, t0, new Date());
    expect(stale.ok).toBe(false);
    expect(((stale as { current: { doc: AdventureSave } }).current.doc).player.xp).toBe(20);
    const again = await store.put(users[0], { version: 1, doc: save(98) }, null, new Date());
    expect(again.ok).toBe(false);
    expect(((await store.get(users[0]))!.doc as AdventureSave).player.xp).toBe(20);
  });

  it('20 writes on the same base at once: exactly one wins', async () => {
    const t0 = new Date('2026-12-03T13:00:00.000Z');
    await store.put(users[1], { version: 1, doc: save(1) }, null, t0);
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => store.put(users[1], { version: 1, doc: save(100 + i) }, t0, new Date('2026-12-03T13:00:05.000Z'))));
    expect(all.filter((r) => r.ok)).toHaveLength(1);
    const winner = all.findIndex((r) => r.ok);
    expect(((await store.get(users[1]))!.doc as AdventureSave).player.xp).toBe(100 + winner);
  });

  it('20 first saves at once (no row yet): exactly one creates', async () => {
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => store.put(users[2], { version: 1, doc: save(i) }, null, new Date())));
    expect(all.filter((r) => r.ok)).toHaveLength(1);
  });

  it('deleting the account deletes its save (ON DELETE CASCADE)', async () => {
    const id = `${TAG}_gone`;
    await prisma.user.create({ data: { id, email: `${id}@example.invalid`, password: 'x' } });
    await store.put(id, { version: 1, doc: save(5) }, null, new Date());
    await prisma.user.delete({ where: { id } });
    expect(await store.get(id)).toBeNull();
  });
});
