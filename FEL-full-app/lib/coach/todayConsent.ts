// todayConsent — the client's Today asks what the thread asks. SAFETY FIX, second pass (2026-12-28, local;
// docs/SAFETY-FIX-COACH-THREAD-PARTY-TEXT.md "still open").
//
// THE GAP. GET /api/coach/me/today sends the program's name (the goal text the coach wrote), the coach's name, the block
// and session labels, the coach's cues and the coach's comments on logged exercises. The first pass closed the coach's
// reply on top of Today (lib/coach/coachReply.ts) but not the payload under it, so a client under 18 (or of unknown age)
// with no accepted guardian consent was still sent all of those words.
//
// THE RULE is the thread's, not a new one (lib/coach/threadConsent.ts clientThreadOpen). When it says closed, Today answers
// as it does for an account with no program: nothing of the coach's. The two lines that are the athlete's OWN safety state
// (hardStopped, redFlagCopy) are kept. Nothing is deleted: the same request returns the full Today once a consent exists.
import type { TodayPayload } from './todayServer';
import { clientThreadOpen } from './threadConsent';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a Prisma client or a test store
type TodayConsentDb = any;

/** Today with every word of the coach's taken out: the "no active program" shape, the athlete's own safety lines kept. */
export function closedToday(payload: TodayPayload): TodayPayload {
  return { program: null, today: null, open: null, recentComments: [], hardStopped: payload.hardStopped, redFlagCopy: payload.redFlagCopy } as TodayPayload;
}

/** The payload to send, and whether it was closed. A payload with no program carries none of a coach's words: no read. */
export async function todayBehindConsent(db: TodayConsentDb, userId: string, payload: TodayPayload, now: Date = new Date()): Promise<{ payload: TodayPayload; closed: boolean }> {
  if (!payload.program) return { payload, closed: false };
  if (await clientThreadOpen(db, userId, now)) return { payload, closed: false };
  // a plan the athlete built for themself (they are its coach) is their own words, not an adult's: it is not closed.
  // A read that fails leaves it closed.
  try {
    const p = await db.coachingProgram.findUnique({ where: { id: payload.program.id }, select: { coachId: true } });
    if (p && p.coachId === userId) return { payload, closed: false };
  } catch { /* closed */ }
  return { payload: closedToday(payload), closed: true };
}
