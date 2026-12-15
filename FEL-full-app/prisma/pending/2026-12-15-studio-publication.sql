-- STUDIO-PUBLICATION (lane/finish-p8, 2026-12-15; owner Q1 A 2026-10-20: "committed JSON first, then live publish").
-- APPROVED: owner 2026-12-15 (chat), relayed by the coordinator: "StudioPublication table approved; the owner applies the reviewed
-- SQL in PENDING-SQL himself, then sets the flag." This file is docs/PENDING-SQL.md §5.2 verbatim (a test holds the two equal).
-- The owner applies it with scripts/pending-sql/cli.ts (plan, then apply --only this file): docs/OWNER-RUNBOOK.md §15.3.
-- Raw SQL, like StudioShareLink: no model in prisma/schema.prisma and no client regen (CLAUDE.md, the deploy trap).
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
