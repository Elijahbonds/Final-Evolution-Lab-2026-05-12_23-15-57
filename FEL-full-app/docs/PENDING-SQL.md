# Pending SQL in one command

**Owner call, 2026-11-10 (delegated): "apply the pending tables so those features turn on."** An agent may not write to
production (CLAUDE.md), and this session has no route to it. So this is everything short of the write: a tool that makes the
write one command, proven on throwaway databases. The command in §1 is the owner's.

## 1. The two commands

Run in the deploy tree's `FEL-full-app/`, with the production direct URL loaded the way `OWNER-RUNBOOK.md` §3 loads it
(the variable is `PROD_DIRECT_URL`; the tool never prints it and never takes it from the command line).

```sh
npx tsx scripts/pending-sql/cli.ts plan     # read-only: what production lacks, and the order
npx tsx scripts/pending-sql/cli.ts apply    # the same plan, then applies each APPLY line   [IRREVERSIBLE]
```

To turn on only the five features that are waiting today:

```sh
npx tsx scripts/pending-sql/cli.ts apply --only 2026-10-26-studio-share.sql,2026-11-02-group-booking.sql,2026-11-03-hoops-cam.sql,2026-11-03-program-ask.sql,2026-11-03-teacher.sql
```

**You should see** one `applied  <file>` line per file, then `done: N file(s) applied.` A second `plan` then says
`0 to apply`.

No deploy is needed after it: each feature probes for its table (`lib/coach/pendingSchema.ts`) and lights up on its own.
assumption: a running instance may keep a "not there" answer until it restarts; a new revision or the next cold start
clears it.

## 2. What it does

`plan` reads the database's catalog (tables, columns, enum types, indexes, constraints) and compares it with what each
file in `prisma/pending/` creates. Per file:

| Line | Meaning |
|---|---|
| `APPLY` | The database has none of the file's objects (or the file is re-runnable and lacks some). It will be applied, after every file it depends on. |
| `skip … already applied` | The database has every object the file creates. |
| `skip … manual` | The file changes rows (today: the two `guest-token-hash` files). It is listed and never applied by this tool; it keeps its own session. |
| `STOP` | The file is partly applied and not re-runnable, or needs a table nothing provides. Nothing is done with it; the line says what the database has and lacks. |

`apply` runs each `APPLY` file through `prisma db execute`, one at a time, in dependency order. After each file it reads
the catalog again and stops unless the file is now fully there.

It only ever runs a file from `prisma/pending/` exactly as reviewed. It never drops, renames or retypes anything, and a
file that contains such a statement is `manual`.

## 3. What was measured (Postgres 16.15, local throwaway, 2026-11-10)

| Scenario | Result |
|---|---|
| A database made by `prisma db push` of today's schema (has the 15 schema-backed files' objects, none of the raw-SQL ones) | plan: 21 to apply, 17 skipped. apply: 21 applied. Second plan: 0 to apply. |
| An "old production": the same, with the 15 schema-backed files rolled back by their own rollback statements | plan: 36 to apply, 2 skipped (manual). apply: 36 applied, in dependency order (instructor → booking → call signal). Second plan: 0 to apply. `prisma migrate diff` against `schema.prisma`: no `CREATE` or `ADD` line left. |
| One table of a re-runnable file dropped (teacher) | `APPLY … re-runnable; lacks table TeachCourse, …`; applied. |
| One index of a plain file dropped (party report) | `STOP … partly applied and not re-runnable: has …; lacks index …`; exit 1; nothing written for it. |
| A file that cannot apply (a blocking table of the same name) | `FAILED`, the database's own error with the URL redacted, and nothing from the file kept. |
| A two-statement file whose second statement fails, through `prisma db execute` | the first statement is not kept: the file is one transaction. (The runbook's §5.3 assumed a failed file "may have applied its first statements"; on Postgres it does not.) |

Not measured: production itself, Supabase's roles (`anon`, `authenticated` exist there and not on the throwaway; the two
hardened files guard for both cases), and a database with rows in the tables.

## 4. Limits

- The catalog check is by name. A table that exists with different columns reads as "applied". `OWNER-RUNBOOK.md` §5.4
  (the read-only schema diff) is still the check for the schema-backed files.
- The raw-SQL tables are not in `schema.prisma`, so that diff prints `DROP TABLE` for them afterwards. That is expected
  (`DB-GUARD.md` "Never apply the DROP").
- Tests: `scripts/pending-sql-tests.ts` (17 checks, offline, in the ci-suite).

---

## 5. `StudioPublication` (finish-p8, 2026-12-15). APPROVED, AWAITING APPLY

**Status: approved-awaiting-apply.** owner 2026-12-15 (chat): StudioPublication table approved; the owner applies the reviewed
SQL in PENDING-SQL himself, then sets the flag (`docs/OWNER-DECISIONS.md`, same date). Live Studio publishing (phase 8 of
`docs/PLAN-FINISH-10PHASE.md`, "publish without a deploy") needs this one new table.

- On approval the block in §5.2 was saved, verbatim, as **`prisma/pending/2026-12-15-studio-publication.sql`** (a test holds the
  file and this block statement for statement equal), and its line was added to `lib/data-rights/registry.ts` (§5.3).
- It is **not applied anywhere**. The owner applies it with the two commands in §1, `--only` this file: `docs/OWNER-RUNBOOK.md`
  §15.3. Note that a plain `apply` (no `--only`) now includes it too; that is approved, and it is inert until the switch is on.
- It stays **raw SQL**, like `StudioShareLink`: no model in `prisma/schema.prisma`, no client regeneration (CLAUDE.md, the deploy
  trap). db-guard never applies a raw-SQL file (`docs/DB-GUARD.md` §8), and once production has the table, db-guard's diff
  carries `DROP TABLE "StudioPublication"` and stops by design, as it does for the other raw-SQL tables. Modelling it later is a
  separate lane that ends in a Linux client regen, so that one is the owner's call too.

### 5.1 Why a new table, and not an existing one (checked 2026-12-15 on `50cf8074`)

No table in `prisma/schema.prisma` or `prisma/pending/` holds a versioned, owner-written, every-player-read document without
side effects on another feature:

| Candidate | Why it does not fit |
|---|---|
| `MetricRollup` (`day` unique, `payload` JSON) | The admin metrics page reads `findMany({ orderBy: { day: 'desc' }, take: 30 })` (`app/api/admin/metrics/route.ts`): a `studio:…` key sorts above every `2026-…` day and would push real days off the dashboard. The nightly rollup upserts by day. |
| `StudioProjectSave` (`doc` JSON) | Each row belongs to one account and is erased and exported with it (`lib/data-rights/registry.ts`): an erased owner would unpublish every venue. Its own SQL is not applied in production either (it waits on `PROD_DIRECT_URL`), so it removes no step. |
| `CellProject` / `ProjectFile` | CELL's builds, listed in CELL's own UI, cascaded with the account. |
| `ShareLink`, `StudioShareLink` | Capability links (a token per row, revoke nulls the payload). `StudioShareLink` is pending too. |
| `AnalyticsEvent` (`props` JSON) | An append-only event log under the retention job; dashboards count names. |
| `MarketplaceListing`, `CreativeCard`, `RewardRule`, `CellSettings`, `AdventureSave` | Money, player cards, economy rules, per-user settings, a per-user save. |

So the code is built against the proposed table behind an interface (`lib/nexus-studio/publicationStore.ts`
`PublicationStore`): an in-memory adapter (tests and the rig) and a raw-SQL adapter (`rawPublicationStore`) that names no
Prisma model, probes for the table (`lib/coach/pendingSchema.ts`, the share links' pattern) and answers 503
`publish_not_ready` until it exists. It stays a **raw-SQL table** like `StudioShareLink` and `PartyReport`: no
`schema.prisma` model and no client regeneration, so the `public/_prisma/client` trap does not arise.

### 5.2 The SQL (reviewed; additive only)

Proven on a local throwaway Postgres 16 with the adapter's own statements (`lib/nexus-studio/publicationStore.integration.test.ts`
and `scripts/probes/finish-p8/`). Not run anywhere else.

```sql
-- STUDIO-PUBLICATION (lane/finish-p8, 2026-12-15; owner Q1 A 2026-10-20: "committed JSON first, then live publish").
-- ADDITIVE ONLY: one new table, three indexes, two check constraints and two foreign keys. No existing table or column changes.
-- WHAT IS STORED: one row per published VERSION of a Studio venue for one mode's place list. payload is the publication exactly
-- as the server gate passed it (lib/nexus-studio/livePublish.ts gatePublish): sanitised, no cast and no look code.
-- WHO READS IT: every player of the mode (the live rows, through GET /api/nexus/published); founder and admin in /studio.
-- WHO WRITES IT: founder and admin only, the role read from the database on every write.
-- ACCOUNT ERASE: publishedBy and changedBy are set to NULL (the venue stays: it is the game's content, not the account's).
-- ROLLBACK (every live venue leaves the splash within 30 s; the reviewed JSON files still show): DROP TABLE "StudioPublication";

-- CreateTable
CREATE TABLE "StudioPublication" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'venue',
    "mode" TEXT NOT NULL,
    "venueId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'live',
    "payload" JSONB NOT NULL,
    "publishedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "liveAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "changedBy" TEXT,

    CONSTRAINT "StudioPublication_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StudioPublication_status_check" CHECK ("status" IN ('live', 'retired')),
    CONSTRAINT "StudioPublication_kind_check" CHECK ("kind" IN ('venue'))
);

-- CreateIndex
CREATE UNIQUE INDEX "StudioPublication_mode_venueId_version_key" ON "StudioPublication"("mode", "venueId", "version");

-- CreateIndex: at most one live version of a venue, whatever a writer does
CREATE UNIQUE INDEX "StudioPublication_one_live_key" ON "StudioPublication"("mode", "venueId") WHERE "status" = 'live';

-- CreateIndex
CREATE INDEX "StudioPublication_status_liveAt_idx" ON "StudioPublication"("status", "liveAt");

-- AddForeignKey
ALTER TABLE "StudioPublication" ADD CONSTRAINT "StudioPublication_publishedBy_fkey" FOREIGN KEY ("publishedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudioPublication" ADD CONSTRAINT "StudioPublication_changedBy_fkey" FOREIGN KEY ("changedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```

### 5.3 What the owner decides

1. **Approve the table** (yes / change it / no). Recommended: yes, as written. With no, live publish stays off and
   publishing stays the reviewed JSON file in a PR. **Done: approved, owner 2026-12-15 (chat).**
2. On yes, in one PR on a lane branch (an agent can do this part once told "approved"). **Done in `lane/finish-p8`:**
   - save the block above as `prisma/pending/2026-12-15-studio-publication.sql`;
   - add its line to `lib/data-rights/registry.ts` (the registry test then requires it):
     `StudioPublication: { subjects: [{ col: 'publishedBy', export: OTHERS, erase: 'nullify', why: "The owner's or an admin's act of publishing a venue for every player; the venue stays, the account is no longer named." }, { col: 'changedBy', export: OTHERS, erase: 'nullify', why: 'Who last unpublished or restored a venue; the venue stays, the account is no longer named.' }] },`
3. Apply it to production (yours: `docs/OWNER-RUNBOOK.md`, "Owner steps for live Studio").
4. Retention: versions are never deleted (the history is the Restore list and the audit). Recommended: keep them all (a version
   is a few kB; the owner publishes by hand). Say if you want a cap.
