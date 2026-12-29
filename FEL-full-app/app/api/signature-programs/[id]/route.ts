import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { isSignatureId } from '@/lib/signature/content';
import { completeSession, defaultDeps, programPage, signatureViewer, startProgram, stopProgram } from '@/lib/signature/server';
import { prisma } from '@/lib/db';
import { recordTrainingDay } from '@/lib/training-day/server';
import { recordDeps } from '@/lib/training-day/deps';

export const dynamic = 'force-dynamic';

async function viewerOf() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { id?: string; role?: string } | undefined;
  if (!user?.id) return null;
  const base = defaultDeps();
  // lane/rewards-b (rewards plan R6, R7, R12): a paid program session is a training day too — its tick moves the hoops points, the
  // "Train today" goal and the Training Kit. No XP of its own (the program pays its SESSION_XP; lib/training-day/server.ts
  // programToday). Best-effort: it never changes the session's answer. Here, in the route, so lib/signature/server.ts (which a
  // client component imports a type from) does not pull the training-day graph into the client scan.
  const deps = {
    ...base,
    reward: async (userId: string, now: Date) => {
      const r = await base.reward(userId, now);
      await recordTrainingDay(prisma, userId, 'program', now, recordDeps(prisma)).catch((e) => console.warn('[signature] training day not recorded', e));
      return r;
    },
  };
  return { deps, viewer: await signatureViewer(user.id, user.role, deps) };
}

/** GET /api/signature-programs/:id — SIGNATURE-PROGRAMS (2026-10-25): the program page's view (404 when this viewer may not see it). */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isSignatureId(params.id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const v = await viewerOf();
    if (!v) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const view = await programPage(v.viewer, params.id, v.deps);
    return view ? NextResponse.json(view) : NextResponse.json({ error: 'not_found' }, { status: 404 });
  } catch (e) {
    console.error('signature program GET error', e);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

/**
 * POST /api/signature-programs/:id  { action: 'start' } | { action: 'done', sessionId: 'w3:B' } | { action: 'stop' }
 * An adult's progress is kept on the server; under youth rules the answer is { keep: 'device' } and nothing is written.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isSignatureId(params.id)) return NextResponse.json({ error: 'not_found' }, { status: 404 });
    const v = await viewerOf();
    if (!v) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    let body: { action?: unknown; sessionId?: unknown };
    try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
    const r = body?.action === 'start' ? await startProgram(v.viewer, params.id, v.deps)
      : body?.action === 'stop' ? await stopProgram(v.viewer, params.id, v.deps)
        : body?.action === 'done' ? await completeSession(v.viewer, params.id, body.sessionId, v.deps)
          : { status: 400, body: { error: 'bad_request' } };
    return NextResponse.json(r.body, { status: r.status });
  } catch (e) {
    console.error('signature program POST error', e);
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
