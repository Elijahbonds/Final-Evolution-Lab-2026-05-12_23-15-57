// finish-p8: the raw-SQL adapter against a REAL Postgres holding the PROPOSED table (docs/PENDING-SQL.md §5.2), through the
// generated Prisma client's raw calls, as the routes run it. Opt-in and local-only, like the other *.integration.test.ts files:
// it runs only when STUDIO_PUBLICATION_IT=1 and DATABASE_URL names a local database whose name contains "throwaway". It creates
// a stand-in "User" table (id only) when there is none, applies the proposed SQL, and drops nothing it did not create.
//   STUDIO_PUBLICATION_IT=1 DATABASE_URL='postgresql://postgres@localhost/fel_p8_throwaway?host=/tmp/finish-p8-pg/sock' npx vitest run lib/nexus-studio/publicationStore.integration.test.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stripSqlComments } from '@/tests/helpers/schemaScan';
import { publicationProbe, rawPublicationStore, restoreTarget, type RawTxDb } from './publicationStore';

const DB_URL = process.env.DATABASE_URL ?? '';
const LOCAL_THROWAWAY = /^postgres(?:ql)?:\/\/[^/]*@(?:127\.0\.0\.1|localhost)(?::\d+)?\/\w*throwaway\w*(?:\?.*)?$/.test(DB_URL);
const RUN = process.env.STUDIO_PUBLICATION_IT === '1' && LOCAL_THROWAWAY;

const ROOT = join(__dirname, '..', '..');
const DOC = readFileSync(join(ROOT, 'docs/PENDING-SQL.md'), 'utf8');
const SQL = /```sql\n([\s\S]*?)```/.exec(DOC.slice(DOC.indexOf('## 5. Proposed: `StudioPublication`')))?.[1] ?? '';

describe.skipIf(!RUN)('the publication store on a real Postgres with the proposed table', () => {
  let db: RawTxDb & { $disconnect(): Promise<void> };
  beforeAll(async () => {
    const { PrismaClient } = await import('@/lib/generated/prisma');
    db = new PrismaClient({ datasources: { db: { url: DB_URL } } }) as unknown as typeof db;
    await db.$executeRawUnsafe(`DROP TABLE IF EXISTS "StudioPublication"`);
    await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "User" ("id" TEXT PRIMARY KEY)`);
    await db.$executeRawUnsafe(`INSERT INTO "User" ("id") VALUES ('u_owner'), ('u_admin2') ON CONFLICT DO NOTHING`);
    publicationProbe.reset();
  });
  afterAll(async () => { await db?.$disconnect(); });

  it('before the table: the probe says not ready and nothing throws', async () => {
    expect(await rawPublicationStore(db).ready()).toBe(false);
  });

  it('the proposed SQL applies as written, then publish / unpublish / restore hold one live version', async () => {
    for (const st of stripSqlComments(SQL).split(';').map((x) => x.trim()).filter(Boolean)) await db.$executeRawUnsafe(st);
    publicationProbe.reset();
    const s = rawPublicationStore(db);
    expect(await s.ready()).toBe(true);
    const at = (m: number) => new Date(Date.parse('2026-12-15T12:00:00Z') + m * 1000);
    const payload = (name: string) => ({ kind: 'nexus-studio-published', version: 1, mode: 'tiebreak', venue: { venueId: "v'1", name } });
    const one = await s.publish({ mode: 'tiebreak', venueId: "v'1", payload: payload('One'), by: 'u_owner', now: at(0) });
    expect(one).toMatchObject({ version: 1, status: 'live', publishedBy: 'u_owner' });
    expect(one.payload).toEqual(payload('One'));
    const two = await s.publish({ mode: 'tiebreak', venueId: "v'1", payload: payload('Two'), by: 'u_admin2', now: at(1) });
    expect(two.version).toBe(2);
    expect((await s.live()).map((r) => [r.version, (r.payload as { venue: { name: string } }).venue.name])).toEqual([[2, 'Two']]);
    const hist = await s.history('tiebreak', "v'1");
    expect(hist.map((r) => [r.version, r.status])).toEqual([[2, 'live'], [1, 'retired']]);
    expect(restoreTarget(hist)).toBe(1);
    const back = await s.makeLive({ mode: 'tiebreak', venueId: "v'1", version: 1, by: 'u_owner', now: at(2) });
    expect(back).toMatchObject({ version: 1, status: 'live', changedBy: 'u_owner' });
    expect((await s.live()).map((r) => r.version)).toEqual([1]);
    expect(await s.makeLive({ mode: 'tiebreak', venueId: "v'1", version: 9, by: 'u_owner', now: at(3) })).toBeNull();
    const off = await s.unpublish({ mode: 'tiebreak', venueId: "v'1", by: 'u_owner', now: at(4) });
    expect(off).toMatchObject({ version: 1, status: 'retired' });
    expect(off?.endedAt?.toISOString()).toBe(at(4).toISOString());
    expect(await s.live()).toEqual([]);
    expect(await s.unpublish({ mode: 'tiebreak', venueId: "v'1", by: 'u_owner', now: at(5) })).toBeNull();
    const sums = await s.summaries();
    expect(sums).toEqual([{ mode: 'tiebreak', venueId: "v'1", name: 'Two', liveVersion: null, latestVersion: 2, versions: [
      { version: 2, status: 'retired', createdAt: at(1).toISOString() }, { version: 1, status: 'retired', createdAt: at(0).toISOString() }] }]);
  });

  it('the database itself refuses a second live version and an unknown status', async () => {
    await db.$executeRawUnsafe(`INSERT INTO "StudioPublication" ("id","mode","venueId","version","status","payload") VALUES ('x1','m','v',1,'live','{}')`);
    await expect(db.$executeRawUnsafe(`INSERT INTO "StudioPublication" ("id","mode","venueId","version","status","payload") VALUES ('x2','m','v',2,'live','{}')`)).rejects.toThrow();
    await expect(db.$executeRawUnsafe(`INSERT INTO "StudioPublication" ("id","mode","venueId","version","status","payload") VALUES ('x3','m','v',3,'gone','{}')`)).rejects.toThrow();
  });

  it('two publishes of one venue at the same moment get versions n+1 and n+2, one live (the advisory lock)', async () => {
    const s = rawPublicationStore(db);
    const p = (name: string) => s.publish({ mode: 'tennis', venueId: 'race', payload: { venue: { name } }, by: 'u_owner', now: new Date() });
    const [a, b] = await Promise.all([p('A'), p('B')]);
    expect([a.version, b.version].sort()).toEqual([1, 2]);
    expect((await s.history('tennis', 'race')).filter((r) => r.status === 'live')).toHaveLength(1);
  });

  it('erasing the publisher keeps the venue and forgets the account (ON DELETE SET NULL)', async () => {
    await db.$executeRawUnsafe(`DELETE FROM "User" WHERE "id" = 'u_admin2'`);
    const rows = await rawPublicationStore(db).history('tiebreak', "v'1");
    expect(rows.find((r) => r.version === 2)?.publishedBy).toBeNull();
    expect(rows).toHaveLength(2);
  });
});
