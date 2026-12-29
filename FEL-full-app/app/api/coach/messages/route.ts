export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { currentUserId, bad } from '@/lib/camp/server';
import { accessRole, validateMessage } from '@/lib/coach/loop';
import { threadGateRefusal } from '@/lib/coach/teenGateServer';
import { COACH_THREAD_REFUSAL } from '@/lib/coach/teenGate';
import { decorateThread, threadReadStates, type RawDb } from '@/lib/coach/messageReads';
import { clientThreadOpen, clientThreadState, coachWordsAllowed, THREAD_CONSENT_REQUIRED, THREAD_PRESETS_ONLY } from '@/lib/coach/threadConsent';
import { QUEUE_PRESETS } from '@/lib/coach/queue';

/** Every line the coach's queue offers as a one-tap reply: the only words a coach may send to a teen's thread. */
const QUEUE_PRESET_LINES: readonly string[] = Object.values(QUEUE_PRESETS).flatMap((list) => list.map((p) => p.text));

const THREAD_MESSAGE_SELECT = {
  id: true,
  programId: true,
  authorId: true,
  body: true,
  createdAt: true,
} as const;

async function programFor(programId: string, userId: string) {
  const p = await prisma.coachingProgram.findUnique({ where: { id: programId }, select: { id: true, coachId: true, clientId: true } });
  if (!p) return { error: bad('not_found', 404) };
  if (!accessRole(p, userId)) return { error: bad('forbidden', 403) };
  // SAFETY FIX (owner 2026-12-28): a client under 18 (or of unknown age) needs the guardian's accepted consent before
  // EITHER side reads or writes this thread; lib/coach/threadConsent.ts, the same reads a camp plan's 'activate' makes
  if (!(await clientThreadOpen(prisma, p.clientId))) {
    // Only the client learns why; the coach gets the neutral refusal.
    return { error: userId === p.clientId ? bad(THREAD_CONSENT_REQUIRED, 403) : NextResponse.json(COACH_THREAD_REFUSAL, { status: 403 }) };
  }
  return { program: p };
}

/**
 * GET /api/coach/messages?programId= — the coach ↔ client thread, oldest first (last 100).
 * COACH-AI Phase 8 (2026-10-07): the newest 100, shown oldest first. It read `asc` + `take: 100`, which is the FIRST
 * 100, so from the 101st message on a new message never appeared. With the read markers on (the pending SQL applied:
 * lib/coach/messageReads.ts), each message carries `readAt` and `unread`, and `reads` is true; without them neither
 * field is there and `reads` is false. Reading the thread does not mark it read: POST /api/coach/messages/read does.
 */
export async function GET(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return bad('unauthorized', 401);
  const programId = req.nextUrl.searchParams.get('programId') ?? '';
  const r = await programFor(programId, userId);
  if ('error' in r) return r.error;
  const newest = await prisma.programMessage.findMany({
    where: { programId },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: THREAD_MESSAGE_SELECT,
  });
  const messages = newest.reverse();
  const reads = await threadReadStates(prisma as unknown as RawDb, programId);
  return NextResponse.json({ messages: decorateThread(messages, userId, r.program.coachId, reads), reads: reads !== null });
}

/**
 * POST /api/coach/messages — { programId, body } — either side writes. A camp plan drafts a program before a guardian is
 * asked, so the thread asks the teen gate itself: no typed words to or from a teen until their guardian has approved.
 */
export async function POST(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return bad('unauthorized', 401);
  let body: any;
  try { body = await req.json(); } catch { return bad('invalid_json'); }
  const r = await programFor(String(body.programId ?? ''), userId);
  if ('error' in r) return r.error;
  const text = validateMessage(body.body);
  if (!text) return bad('body_required');
  const refused = await threadGateRefusal(prisma, r.program, userId);
  if (refused) return refused;
  // SAFETY FIX, second pass (2026-12-28): "presets only to a teen's thread" was the queue SCREEN's rule (lib/coach/queue.ts);
  // a coach could still type anything here. Now the coach's words into a thread whose client is not a verified adult must
  // be one of the queue's own preset lines, whole. The client's own messages are not touched by this rule.
  if (userId === r.program.coachId && userId !== r.program.clientId) {
    const state = await clientThreadState(prisma, r.program.clientId);
    if (state === 'closed') return NextResponse.json(COACH_THREAD_REFUSAL, { status: 403 });
    if (!coachWordsAllowed(state, text, QUEUE_PRESET_LINES)) return bad(THREAD_PRESETS_ONLY, 403);
  }
  const m = await prisma.programMessage.create({
    data: { programId: r.program.id, authorId: userId, body: text },
    select: THREAD_MESSAGE_SELECT,
  });
  return NextResponse.json({ message: { ...m, mine: true, fromCoach: userId === r.program.coachId } });
}
