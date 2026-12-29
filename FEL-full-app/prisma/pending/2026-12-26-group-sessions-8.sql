-- GROUP-SESSIONS-8 (2026-12-26): online group video sessions (up to 8 athletes), per-spot holds/checkout, and room state/signaling.
-- ADDITIVE ONLY: 1 column on GroupClass (sessionMode), 3 nullable columns on GroupPass (holdExpiresAt, stripeCheckoutId, saleId),
-- and 3 new tables (GroupRoomState for lobby/room state, GroupRoomPeer with removedAt for coach removal, GroupRoomSignal).
-- RE-RUNNABLE: IF NOT EXISTS on every column/table/index; one-line DO blocks check pg_constraint / pg_policies before adding.
-- ROW-LEVEL SECURITY: enabled with guarded REVOKE ALL + restrictive deny policy for anon/authenticated on the 3 new tables
-- AND the 7 existing Nov 2 group tables. App server connects as table owner; never applied by build/CI (owner direct DB tap only).
--
-- APPLY (owner only): npx prisma db execute --url "$PROD_DIRECT_URL" --file prisma/pending/2026-12-26-group-sessions-8.sql
-- ROLLBACK: DROP TABLE IF EXISTS "GroupRoomSignal"; DROP TABLE IF EXISTS "GroupRoomPeer"; DROP TABLE IF EXISTS "GroupRoomState";

-- GroupClass: online vs in-person session mode + online maxSeats <= 8 cap
ALTER TABLE "GroupClass" ADD COLUMN IF NOT EXISTS "sessionMode" TEXT NOT NULL DEFAULT 'in_person';
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupClass_sessionMode_check' AND conrelid = '"GroupClass"'::regclass) THEN ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_sessionMode_check" CHECK ("sessionMode" IN ('in_person', 'online')); END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GroupClass_maxSeats_online_check' AND conrelid = '"GroupClass"'::regclass) THEN ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_maxSeats_online_check" CHECK ("sessionMode" <> 'online' OR "maxSeats" <= 8); END IF; END $$;

-- GroupPass: hold expiry + Stripe Checkout / Connect sale linkage
ALTER TABLE "GroupPass" ADD COLUMN IF NOT EXISTS "holdExpiresAt" TIMESTAMP(3);
ALTER TABLE "GroupPass" ADD COLUMN IF NOT EXISTS "stripeCheckoutId" TEXT;
ALTER TABLE "GroupPass" ADD COLUMN IF NOT EXISTS "saleId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "GroupPass_stripeCheckoutId_key" ON "GroupPass"("stripeCheckoutId");

-- GroupRoomState: authoritative server-side lobby/room state and coach spotlight
CREATE TABLE IF NOT EXISTS "GroupRoomState" (
  "slotKey" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'scheduled',
  "openedAt" TIMESTAMP(3),
  "startedAt" TIMESTAMP(3),
  "endedAt" TIMESTAMP(3),
  "spotlightPeerId" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GroupRoomState_pkey" PRIMARY KEY ("slotKey"),
  CONSTRAINT "GroupRoomState_state_check" CHECK ("state" IN ('scheduled', 'lobby', 'live', 'ended'))
);

-- GroupRoomPeer: one active peer row per user per occurrence; removedAt persists coach removal (C-1)
CREATE TABLE IF NOT EXISTS "GroupRoomPeer" (
  "peerId" TEXT NOT NULL,
  "slotKey" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "ready" BOOLEAN NOT NULL DEFAULT false,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leftAt" TIMESTAMP(3),
  "removedAt" TIMESTAMP(3),
  CONSTRAINT "GroupRoomPeer_pkey" PRIMARY KEY ("peerId")
);
CREATE UNIQUE INDEX IF NOT EXISTS "GroupRoomPeer_slotKey_userId_key" ON "GroupRoomPeer"("slotKey", "userId");

-- GroupRoomSignal: short-lived WebRTC handshake rows (10-minute expiry, swept on read)
CREATE TABLE IF NOT EXISTS "GroupRoomSignal" (
  "id" SERIAL NOT NULL,
  "slotKey" TEXT NOT NULL,
  "fromPeerId" TEXT NOT NULL,
  "toPeerId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "payload" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GroupRoomSignal_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "GroupRoomSignal_slotKey_toPeerId_id_idx" ON "GroupRoomSignal"("slotKey", "toPeerId", "id");
CREATE INDEX IF NOT EXISTS "GroupRoomSignal_expiresAt_idx" ON "GroupRoomSignal"("expiresAt");
CREATE INDEX IF NOT EXISTS "GroupRoomSignal_slotKey_fromPeerId_createdAt_idx" ON "GroupRoomSignal"("slotKey", "fromPeerId", "createdAt");

-- RowLevelSecurity + guarded REVOKE ALL + restrictive deny_api on new tables (C-11)
ALTER TABLE "GroupRoomState" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "GroupRoomState" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'GroupRoomState' AND policyname = 'GroupRoomState_deny_api') THEN CREATE POLICY "GroupRoomState_deny_api" ON "GroupRoomState" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;

ALTER TABLE "GroupRoomPeer" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "GroupRoomPeer" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'GroupRoomPeer' AND policyname = 'GroupRoomPeer_deny_api') THEN CREATE POLICY "GroupRoomPeer_deny_api" ON "GroupRoomPeer" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;

ALTER TABLE "GroupRoomSignal" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "GroupRoomSignal" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'GroupRoomSignal' AND policyname = 'GroupRoomSignal_deny_api') THEN CREATE POLICY "GroupRoomSignal_deny_api" ON "GroupRoomSignal" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;

-- RowLevelSecurity + guarded REVOKE ALL + restrictive deny_api on existing Nov 2 group tables (C-11)
ALTER TABLE "GroupClass" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "GroupClass" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'GroupClass' AND policyname = 'GroupClass_deny_api') THEN CREATE POLICY "GroupClass_deny_api" ON "GroupClass" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;

ALTER TABLE "GroupPass" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "GroupPass" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'GroupPass' AND policyname = 'GroupPass_deny_api') THEN CREATE POLICY "GroupPass_deny_api" ON "GroupPass" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;

ALTER TABLE "GroupSeat" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "GroupSeat" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'GroupSeat' AND policyname = 'GroupSeat_deny_api') THEN CREATE POLICY "GroupSeat_deny_api" ON "GroupSeat" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;

ALTER TABLE "GroupWaitlist" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "GroupWaitlist" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'GroupWaitlist' AND policyname = 'GroupWaitlist_deny_api') THEN CREATE POLICY "GroupWaitlist_deny_api" ON "GroupWaitlist" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;

ALTER TABLE "GroupGym" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "GroupGym" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'GroupGym' AND policyname = 'GroupGym_deny_api') THEN CREATE POLICY "GroupGym_deny_api" ON "GroupGym" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;

ALTER TABLE "GroupTrainer" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "GroupTrainer" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'GroupTrainer' AND policyname = 'GroupTrainer_deny_api') THEN CREATE POLICY "GroupTrainer_deny_api" ON "GroupTrainer" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;

ALTER TABLE "InPersonSession" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "InPersonSession" FROM anon, authenticated; IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = 'InPersonSession' AND policyname = 'InPersonSession_deny_api') THEN CREATE POLICY "InPersonSession_deny_api" ON "InPersonSession" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false); END IF; END IF; END $$;
