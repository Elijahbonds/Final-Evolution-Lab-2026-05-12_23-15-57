// STORY CLOUD SAVE: the Prisma store behind app/api/adventure/save (cloudRoute.ts). The table is AdventureSave
// (prisma/schema.prisma; prisma/pending/2026-10-07-adventure-save.sql). Every query is scoped by the session's userId, the
// row's key.
//
// THE WRITE RULE is a compare-and-set on updatedAt, the row's revision, in one statement each:
//   - an update names the revision it was based on (`updateMany where userId and updatedAt = base`): when another device
//     wrote in between, the row's updatedAt has moved, nothing matches, and the write changes nothing. Postgres re-checks
//     that WHERE against the newest row version after waiting on a concurrent writer's row lock, so two writes on the same
//     base cannot both win;
//   - a create (base null) is an INSERT: when a row already exists, the primary key refuses it (Prisma P2002), and that is
//     the same conflict.
// The new revision is strictly later than the old one (now, or the old one + 1 ms), so a revision never repeats.
//
// A missing table (the SQL not applied yet) throws here; the route answers 503 save_unavailable (cloudRoute.ts guarded).

import type { Prisma, PrismaClient } from '@/lib/generated/prisma';
import type { AdventureCloudStore, AdventurePut, StoredAdventureSave } from './cloudRoute';

export type AdventureStoreDb = Pick<PrismaClient, 'adventureSave'>;

const ROW = { version: true, doc: true, updatedAt: true } as const;

const isUniqueViolation = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === 'P2002';

export function prismaAdventureStore(db: AdventureStoreDb): AdventureCloudStore {
  const get = (userId: string): Promise<StoredAdventureSave | null> =>
    db.adventureSave.findUnique({ where: { userId }, select: ROW });

  return {
    get,

    async put(userId, row, base, now): Promise<AdventurePut> {
      const doc = row.doc as unknown as Prisma.InputJsonValue;
      if (base === null) {
        try {
          const made = await db.adventureSave.create({ data: { userId, version: row.version, doc, updatedAt: now }, select: { updatedAt: true } });
          return { ok: true, updatedAt: made.updatedAt };
        } catch (e) {
          if (!isUniqueViolation(e)) throw e;
          return { ok: false, current: await get(userId) };
        }
      }
      const next = new Date(Math.max(now.getTime(), base.getTime() + 1));
      const n = await db.adventureSave.updateMany({ where: { userId, updatedAt: base }, data: { version: row.version, doc, updatedAt: next } });
      if (n.count === 1) return { ok: true, updatedAt: next };
      return { ok: false, current: await get(userId) };
    },
  };
}
