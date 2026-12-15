// LIVE PUBLICATIONS: the store behind "publish without a deploy" (phase 8 of docs/PLAN-FINISH-10PHASE.md; NEXUS-ROADMAP §2.2).
//
// A publication is a VERSIONED row per (mode, venueId): Publish writes version n + 1 and makes it the live one; Unpublish retires
// the live one; Restore makes an earlier version live again (with no version named: the one before the live one, or, with
// nothing live, the newest — the undo of an Unpublish). At most one version of a venue is live at a time. Nothing is ever
// deleted: the history is the audit trail and the Restore list.
//
// TWO ADAPTERS, ONE INTERFACE:
//   memoryPublicationStore()   in memory: the tests and the rig (scripts/probes/finish-p8/).
//   rawPublicationStore(db)    Postgres through parameterised raw SQL against the table "StudioPublication": approved by
//                              the owner 2026-12-15, saved as prisma/pending/2026-12-15-studio-publication.sql (docs/
//                              PENDING-SQL.md §5), applied by the owner. It is NOT in prisma/schema.prisma (no client
//                              regen: the deploy trap). So this adapter never names a
//                              Prisma model (it cannot fail to compile against a missing one) and asks the database first,
//                              through the coach pendingSchema probe (the share links' pattern, share.ts): until the table
//                              exists every write route answers 503 publish_not_ready and the players' feed says "not live",
//                              so the splash keeps the reviewed JSON. Nothing 500s.
//
// Every statement is parameterised ($1, $2 …); nothing from a request is put into SQL text. Writes for one venue take a
// transaction-scoped advisory lock (cloudStore.ts's pattern), and the table's partial unique index holds "one live version"
// even if a lock were ever skipped.

import { randomBytes } from 'node:crypto';
import { pendingProbe, type RawDb } from '@/lib/coach/pendingSchema';

export const PUBLICATION_TABLE = 'StudioPublication';
export type PublicationKind = 'venue';
export type PublicationStatus = 'live' | 'retired';

export interface PublicationRow {
  id: string;
  kind: PublicationKind;
  /** The place list it joins (published.ts publishDepth). */
  mode: string;
  venueId: string;
  /** 1, 2, 3 … per (mode, venueId). */
  version: number;
  status: PublicationStatus;
  /** The PublishedVenue as the server gate passed it (published.ts). Read through readPublished again on every serve. */
  payload: unknown;
  /** The account that pressed Publish for this version (null once that account is erased). */
  publishedBy: string | null;
  createdAt: Date;
  /** When it last became live, and who made it live (Publish, or a Restore). */
  liveAt: Date | null;
  /** When it last stopped being live (Unpublish, a newer Publish, or a Restore of another version). */
  endedAt: Date | null;
  changedBy: string | null;
}

/** The Studio panel's line per venue: no payloads. */
export interface PublicationSummary {
  mode: string;
  venueId: string;
  name: string;
  liveVersion: number | null;
  latestVersion: number;
  versions: Array<{ version: number; status: PublicationStatus; createdAt: string }>;
}

export interface PublicationStore {
  /** Is the table there? Never throws. The memory store always is. */
  ready(now?: number): Promise<boolean>;
  /** Every live row, the newest live first (the first per mode is its default place). */
  live(): Promise<PublicationRow[]>;
  /** One venue's versions, newest first. */
  history(mode: string, venueId: string): Promise<PublicationRow[]>;
  /** Every venue that was ever published, newest change first, without payloads. */
  summaries(limit?: number): Promise<PublicationSummary[]>;
  /** A new version, live; the previous live version (if any) retired. */
  publish(o: { mode: string; venueId: string; payload: unknown; by: string; now: Date }): Promise<PublicationRow>;
  /** Retire the live version. Null when nothing was live. */
  unpublish(o: { mode: string; venueId: string; by: string; now: Date }): Promise<PublicationRow | null>;
  /** Make `version` live (retiring the live one). Null when there is no such version. */
  makeLive(o: { mode: string; venueId: string; version: number; by: string; now: Date }): Promise<PublicationRow | null>;
}

/** Restore's choice: the version before the live one; with nothing live, the newest. Null: nothing to restore. */
export function restoreTarget(history: readonly Pick<PublicationRow, 'version' | 'status'>[]): number | null {
  const sorted = [...history].sort((a, b) => b.version - a.version);
  const live = sorted.find((r) => r.status === 'live');
  if (!live) return sorted[0]?.version ?? null;
  return sorted.find((r) => r.version < live.version)?.version ?? null;
}

const newId = (): string => `pub_${randomBytes(12).toString('base64url')}`;
const nameOf = (payload: unknown): string => {
  const v = (payload as { venue?: { name?: unknown } } | null)?.venue?.name;
  return typeof v === 'string' ? v.slice(0, 60) : '';
};

function summarise(rows: readonly PublicationRow[], limit: number): PublicationSummary[] {
  const by = new Map<string, PublicationRow[]>();
  for (const r of rows) {
    const k = `${r.mode}|${r.venueId}`;
    const list = by.get(k) ?? [];
    list.push(r);
    by.set(k, list);
  }
  const lastChange = (l: PublicationRow[]) => Math.max(...l.map((r) => Math.max(r.createdAt.getTime(), r.liveAt?.getTime() ?? 0, r.endedAt?.getTime() ?? 0)));
  return [...by.values()]
    .sort((a, b) => lastChange(b) - lastChange(a))
    .slice(0, limit)
    .map((l) => {
      const s = [...l].sort((a, b) => b.version - a.version);
      const live = s.find((r) => r.status === 'live') ?? null;
      return {
        mode: s[0].mode, venueId: s[0].venueId, name: nameOf((live ?? s[0]).payload),
        liveVersion: live?.version ?? null, latestVersion: s[0].version,
        versions: s.slice(0, 10).map((r) => ({ version: r.version, status: r.status, createdAt: r.createdAt.toISOString() })),
      };
    });
}

// ── the memory adapter ───────────────────────────────────────────────────────────────────────────────────────────────

export function memoryPublicationStore(): PublicationStore & { rows: PublicationRow[] } {
  const rows: PublicationRow[] = [];
  const of = (mode: string, venueId: string) => rows.filter((r) => r.mode === mode && r.venueId === venueId);
  const copy = (r: PublicationRow): PublicationRow => ({ ...r });
  return {
    rows,
    async ready() { return true; },
    async live() {
      return rows.filter((r) => r.status === 'live').sort((a, b) => (b.liveAt?.getTime() ?? 0) - (a.liveAt?.getTime() ?? 0) || b.version - a.version).map(copy);
    },
    async history(mode, venueId) { return of(mode, venueId).sort((a, b) => b.version - a.version).map(copy); },
    async summaries(limit = 50) { return summarise(rows, limit); },
    async publish({ mode, venueId, payload, by, now }) {
      const mine = of(mode, venueId);
      for (const r of mine) if (r.status === 'live') { r.status = 'retired'; r.endedAt = now; r.changedBy = by; }
      const row: PublicationRow = {
        id: newId(), kind: 'venue', mode, venueId, version: Math.max(0, ...mine.map((r) => r.version)) + 1, status: 'live',
        payload: JSON.parse(JSON.stringify(payload)), publishedBy: by, createdAt: now, liveAt: now, endedAt: null, changedBy: by,
      };
      rows.push(row);
      return copy(row);
    },
    async unpublish({ mode, venueId, by, now }) {
      const live = of(mode, venueId).find((r) => r.status === 'live');
      if (!live) return null;
      live.status = 'retired'; live.endedAt = now; live.changedBy = by;
      return copy(live);
    },
    async makeLive({ mode, venueId, version, by, now }) {
      const mine = of(mode, venueId);
      const target = mine.find((r) => r.version === version);
      if (!target) return null;
      for (const r of mine) if (r.status === 'live' && r !== target) { r.status = 'retired'; r.endedAt = now; r.changedBy = by; }
      if (target.status !== 'live') { target.status = 'live'; target.liveAt = now; target.changedBy = by; }
      return copy(target);
    },
  };
}

// ── the Postgres adapter (raw SQL against StudioPublication; inert until the owner applies it) ───────────────────────

/** A route's `prisma` (cast), or a test stand-in: raw calls plus an interactive transaction. */
export interface RawTxDb extends RawDb {
  $transaction<T>(fn: (tx: RawDb) => Promise<T>, opts?: { timeout?: number; maxWait?: number }): Promise<T>;
}

export const publicationProbe = pendingProbe(
  'studio_publication',
  `SELECT 1 AS "ok" FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'StudioPublication' LIMIT 1`,
);

/** The advisory-lock key for one venue's publication writes. hashtext() folds it to the lock's integer. */
export const publicationLockKey = (mode: string, venueId: string) => `studio-publication:${mode}|${venueId}`;
const TX = { timeout: 10_000, maxWait: 5_000 } as const;
/** Every column of the table, in its order (publicationSql.test.ts holds the SQL in docs/PENDING-SQL.md to it). */
export const PUBLICATION_COLUMNS = ['id', 'kind', 'mode', 'venueId', 'version', 'status', 'payload', 'publishedBy', 'createdAt', 'liveAt', 'endedAt', 'changedBy'] as const;
const COLS = PUBLICATION_COLUMNS.map((c) => `"${c}"`).join(', ');

interface SqlRow {
  id: string; kind: string; mode: string; venueId: string; version: number | bigint; status: string; payload: unknown;
  publishedBy: string | null; createdAt: Date | string; liveAt: Date | string | null; endedAt: Date | string | null; changedBy: string | null;
}
const date = (d: Date | string | null): Date | null => (d === null || d === undefined ? null : d instanceof Date ? d : new Date(d));
function fromSql(r: SqlRow): PublicationRow {
  return {
    id: r.id, kind: 'venue', mode: r.mode, venueId: r.venueId, version: Number(r.version), status: r.status === 'live' ? 'live' : 'retired',
    payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload, publishedBy: r.publishedBy,
    createdAt: date(r.createdAt) ?? new Date(0), liveAt: date(r.liveAt), endedAt: date(r.endedAt), changedBy: r.changedBy,
  };
}

/** Run `fn`, and tell the probe when the error says the table is gone (any other error is the caller's to answer). */
async function guarded<T>(event: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    publicationProbe.fail(event, e);
    throw e;
  }
}

export function rawPublicationStore(db: RawTxDb): PublicationStore {
  const lock = (tx: RawDb, mode: string, venueId: string) =>
    tx.$queryRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))::text`, publicationLockKey(mode, venueId));
  const retireLive = (tx: RawDb, mode: string, venueId: string, by: string, now: Date, except = -1) =>
    tx.$executeRawUnsafe(
      `UPDATE "StudioPublication" SET "status" = 'retired', "endedAt" = $3, "changedBy" = $4 WHERE "mode" = $1 AND "venueId" = $2 AND "status" = 'live' AND "version" <> $5`,
      mode, venueId, now, by, except,
    );
  return {
    ready: (now) => publicationProbe.ready(db, now),

    live: () => guarded('studio_publication_live_failed', async () =>
      (await db.$queryRawUnsafe<SqlRow[]>(`SELECT ${COLS} FROM "StudioPublication" WHERE "status" = 'live' ORDER BY "liveAt" DESC, "version" DESC LIMIT 200`)).map(fromSql)),

    history: (mode, venueId) => guarded('studio_publication_history_failed', async () =>
      (await db.$queryRawUnsafe<SqlRow[]>(`SELECT ${COLS} FROM "StudioPublication" WHERE "mode" = $1 AND "venueId" = $2 ORDER BY "version" DESC LIMIT 100`, mode, venueId)).map(fromSql)),

    summaries: (limit = 50) => guarded('studio_publication_summaries_failed', async () => {
      // the payload stays in the database: only the name is read out of it
      const rows = await db.$queryRawUnsafe<Array<SqlRow & { name: string | null }>>(
        `SELECT "id", "kind", "mode", "venueId", "version", "status", NULL::jsonb AS "payload", "payload"->'venue'->>'name' AS "name", "publishedBy", "createdAt", "liveAt", "endedAt", "changedBy" FROM "StudioPublication" ORDER BY GREATEST("createdAt", COALESCE("liveAt", "createdAt"), COALESCE("endedAt", "createdAt")) DESC LIMIT 1000`,
      );
      return summarise(rows.map((r) => ({ ...fromSql(r), payload: { venue: { name: r.name ?? '' } } })), limit);
    }),

    publish: ({ mode, venueId, payload, by, now }) => guarded('studio_publication_publish_failed', () =>
      db.$transaction(async (tx) => {
        await lock(tx, mode, venueId);
        const top = await tx.$queryRawUnsafe<Array<{ v: number | bigint | null }>>(`SELECT MAX("version") AS "v" FROM "StudioPublication" WHERE "mode" = $1 AND "venueId" = $2`, mode, venueId);
        const version = Number(top?.[0]?.v ?? 0) + 1;
        await retireLive(tx, mode, venueId, by, now);
        const rows = await tx.$queryRawUnsafe<SqlRow[]>(
          `INSERT INTO "StudioPublication" ("id", "kind", "mode", "venueId", "version", "status", "payload", "publishedBy", "createdAt", "liveAt", "changedBy") VALUES ($1, 'venue', $2, $3, $4, 'live', $5::jsonb, $6, $7, $7, $6) RETURNING ${COLS}`,
          newId(), mode, venueId, version, JSON.stringify(payload), by, now,
        );
        return fromSql(rows[0]);
      }, TX)),

    unpublish: ({ mode, venueId, by, now }) => guarded('studio_publication_unpublish_failed', () =>
      db.$transaction(async (tx) => {
        await lock(tx, mode, venueId);
        const rows = await tx.$queryRawUnsafe<SqlRow[]>(
          `UPDATE "StudioPublication" SET "status" = 'retired', "endedAt" = $3, "changedBy" = $4 WHERE "mode" = $1 AND "venueId" = $2 AND "status" = 'live' RETURNING ${COLS}`,
          mode, venueId, now, by,
        );
        return rows[0] ? fromSql(rows[0]) : null;
      }, TX)),

    makeLive: ({ mode, venueId, version, by, now }) => guarded('studio_publication_restore_failed', () =>
      db.$transaction(async (tx) => {
        await lock(tx, mode, venueId);
        const there = await tx.$queryRawUnsafe<Array<{ status: string }>>(`SELECT "status" FROM "StudioPublication" WHERE "mode" = $1 AND "venueId" = $2 AND "version" = $3`, mode, venueId, version);
        if (!there.length) return null;
        await retireLive(tx, mode, venueId, by, now, version);
        const rows = await tx.$queryRawUnsafe<SqlRow[]>(
          `UPDATE "StudioPublication" SET "status" = 'live', "liveAt" = CASE WHEN "status" = 'live' THEN "liveAt" ELSE $4 END, "changedBy" = CASE WHEN "status" = 'live' THEN "changedBy" ELSE $5 END WHERE "mode" = $1 AND "venueId" = $2 AND "version" = $3 RETURNING ${COLS}`,
          mode, venueId, version, now, by,
        );
        return rows[0] ? fromSql(rows[0]) : null;
      }, TX)),
  };
}
