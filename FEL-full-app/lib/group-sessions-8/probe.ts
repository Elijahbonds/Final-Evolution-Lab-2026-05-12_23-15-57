// lib/group-sessions-8/probe.ts — Pending-schema probe for the 2026-12-26 group-sessions-8 SQL migration.
// Until Elijah applies prisma/pending/2026-12-26-group-sessions-8.sql, switch-on online paths answer 503 not_ready.

import { pendingProbe, type RawDb } from '@/lib/coach/pendingSchema';

const probe = pendingProbe(
  'group_sessions_8',
  `SELECT 1 AS "ok" FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = 'GroupRoomState' LIMIT 1`,
);

export function groupSessions8Ready(db: RawDb, now: number = Date.now()): Promise<boolean> {
  return probe.ready(db, now);
}

export function groupSessions8Failed(event: string, e: unknown, now: number = Date.now()): void {
  probe.fail(event, e, now);
}

export function resetGroupSessions8Probe(): void {
  probe.reset();
}
