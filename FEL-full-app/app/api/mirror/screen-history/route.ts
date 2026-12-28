export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { canSaveScanNumbers, refuseScanSave } from '@/lib/privacy/scanSaveGate';
import { screenHistoryMetrics, storedRun } from '@/lib/privacy/numberScan';

/**
 * POST /api/mirror/screen-history — re-screen scores and flags, numbers only.
 * Same opt-in as jump numbers. Idempotent on runId. Under 18 and unknown are refused.
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  const parsed = screenHistoryMetrics(body as Record<string, unknown>);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error, saved: false }, { status: 400 });

  if (!(await canSaveScanNumbers(prisma, userId))) return refuseScanSave();

  const prior = await storedRun(prisma, userId, 'rescreen', parsed.metrics.runId);
  if (prior === 'unavailable') return NextResponse.json({ error: 'unavailable', saved: false }, { status: 503 });
  if (prior === 'stored') return NextResponse.json({ saved: true, alreadyStored: true });

  await prisma.workoutScan.create({
    data: { userId, kind: 'rescreen', metrics: parsed.metrics as unknown as object },
  });
  return NextResponse.json({ saved: true, alreadyStored: false });
}

/** How many saved re-screens the reveal reads: this run (already saved by the POST above) and the two before it. */
const HISTORY_READ = 3;

/**
 * GET /api/mirror/screen-history — quality pass 6 (#45): the caller's OWN newest saved re-screens (bands, flags and the jump:
 * exactly what the POST stored), for the last-vs-today reveal. The same gate as the save: a verified adult who opted in.
 * Signed out 401; under 18, unknown age or not opted in, the save's own refusal, before the table is read. Read only.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await canSaveScanNumbers(prisma, userId))) return refuseScanSave();
  try {
    const rows = await prisma.workoutScan.findMany({
      where: { userId, kind: 'rescreen' }, orderBy: { createdAt: 'desc' }, take: HISTORY_READ, select: { metrics: true, createdAt: true },
    });
    return NextResponse.json({ runs: rows.map((r) => ({ at: r.createdAt.toISOString(), metrics: r.metrics })) });
  } catch {
    return NextResponse.json({ error: 'unavailable', runs: [] }, { status: 503 });
  }
}
