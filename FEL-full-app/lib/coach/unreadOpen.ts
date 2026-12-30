// unreadOpen — an unread count never names a thread that may not be read. SAFETY FIX, second pass (2026-12-28, local).
//
// THE GAP. GET /api/coach/messages/unread counts unread messages by program across every thread the caller is in. After
// the first pass a thread whose client is under 18 (or of unknown age) with no accepted guardian consent is closed to both
// sides, but its unread messages were still counted: a badge that says "2 new" over a thread that answers 403, and a
// number that tells an unconsented teen an adult has written to them.
//
// THE RULE: a program's count is kept only when its thread is open (lib/coach/threadConsent.ts). One read for the
// programs counted, then one state read per distinct client. A read that fails drops the count (fails closed): an unknown
// is never shown as a number.
import type { UnreadCounts } from './messageReads';
import { openClientIds } from './threadConsent';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a Prisma client or a test store
type UnreadDb = any;

export async function openUnreadCounts(db: UnreadDb, counts: UnreadCounts, now: Date = new Date()): Promise<UnreadCounts> {
  if (!counts.available) return counts;
  const ids = Object.keys(counts.byProgram);
  if (!ids.length) return counts;
  try {
    // one read a program (a caller is in a handful of threads): the plainest read there is, so every stand-in answers it
    const programs: { id: string; clientId: string }[] = [];
    for (const id of ids) {
      const p = await db.coachingProgram.findUnique({ where: { id }, select: { id: true, clientId: true } });
      if (p) programs.push({ id, clientId: p.clientId });
    }
    const open = await openClientIds(db, programs.map((p) => p.clientId), now);
    const byProgram: Record<string, number> = {};
    let total = 0;
    for (const p of programs) {
      const n = counts.byProgram[p.id];
      if (open.has(p.clientId) && n > 0) { byProgram[p.id] = n; total += n; }
    }
    return { available: true, total, byProgram };
  } catch (e) {
    console.error('[coach/unread] could not read which threads are open; no count is shown', e instanceof Error ? e.message : 'unknown');
    return { available: false };
  }
}
