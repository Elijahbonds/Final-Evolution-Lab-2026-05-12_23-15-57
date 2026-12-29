export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { bad, currentUserId } from '@/lib/camp/server';
import { coachTestSignals, type TestSignalsDb } from '@/lib/coach/testSignalsServer';
import { prqCoachSignalsOn } from '@/lib/prq-real/knob';

/**
 * GET what the coach's athletes' tests and planned sessions did, for the attention board (lib/coach/testSignalsServer.ts holds the rules). Apart from
 * /api/coach/attention so that board answers exactly as before. While prq.coachSignals is 0 nothing is read and the list is empty.
 */
export async function GET() {
  const userId = await currentUserId();
  if (!userId) return bad('unauthorized', 401);
  if (!prqCoachSignalsOn()) return NextResponse.json({ rows: [], more: 0 });
  try {
    return NextResponse.json(await coachTestSignals(prisma as unknown as TestSignalsDb, userId));
  } catch (e) {
    console.error('[coach/test-signals] read failed:', (e as Error)?.name ?? 'error');
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
