export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { currentUserId, bad } from '@/lib/camp/server';
import { validateMessage } from '@/lib/coach/loop';
import { threadGateRefusal } from '@/lib/coach/teenGateServer';
import { COACH_THREAD_REFUSAL } from '@/lib/coach/teenGate';
import { clientThreadState, coachWordsAllowed, THREAD_CONSENT_REQUIRED, THREAD_PRESETS_ONLY } from '@/lib/coach/threadConsent';
import { QUEUE_PRESETS } from '@/lib/coach/queue';

const QUEUE_PRESET_LINES: readonly string[] = Object.values(QUEUE_PRESETS).flatMap((list) => list.map((p) => p.text));

/** POST /api/coach/review — { exerciseLogId, comment } — the coach's comment on one logged exercise (lane 1 C3). */
export async function POST(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return bad('unauthorized', 401);
  let body: any;
  try { body = await req.json(); } catch { return bad('invalid_json'); }
  const log = await prisma.exerciseLog.findUnique({ where: { id: String(body.exerciseLogId ?? '') }, include: { clientSession: { include: { program: { select: { coachId: true, clientId: true } } } } } });
  if (!log) return bad('not_found', 404);
  if (log.clientSession.program.coachId !== userId) return bad('forbidden', 403);
  const comment = validateMessage(body.comment);
  if (!comment) return bad('comment_required');
  const refused = await threadGateRefusal(prisma, log.clientSession.program, userId);
  if (refused) return refused;
  // A review comment reaches the client through Today, so it follows the same rule as a coach's thread messages.
  const program = log.clientSession.program;
  const state = await clientThreadState(prisma, program.clientId);
  if (state === 'closed') {
    return userId === program.clientId ? bad(THREAD_CONSENT_REQUIRED, 403) : NextResponse.json(COACH_THREAD_REFUSAL, { status: 403 });
  }
  if (!coachWordsAllowed(state, comment, QUEUE_PRESET_LINES)) return bad(THREAD_PRESETS_ONLY, 403);
  const updated = await prisma.exerciseLog.update({ where: { id: log.id }, data: { coachComment: comment, coachCommentAt: new Date() } });
  return NextResponse.json({ log: updated });
}
