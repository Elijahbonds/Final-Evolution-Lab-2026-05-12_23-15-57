import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { FEATURE_DISABLED, isTrainingDaysEnabled } from '@/lib/flags';
import { loadTrainingView } from '@/lib/training-day/server';
import { programDoneFrom } from '@/lib/training-day/deps';

export const dynamic = 'force-dynamic';

/**
 * GET /api/training-days — lane/rewards-a (rewards plan R1, R10; owner 2026-12-17 rw1). The signed-in player's OWN training days:
 * yes or no per Pacific day, the kind of training, and the training weeks. Never a number from a row, never anyone else's.
 *   200 { today, trainedToday, kindsToday, days: [{ day, kinds }], weeks: { thisWeek, need, run, weeksDone } }
 *   401 signed out   404 TRAINING_DAYS_ENABLED off
 * The reader (lib/training-day/server.ts) never reads a youth's Mirror or FEL program rows.
 */
export async function GET() {
  if (!isTrainingDaysEnabled()) return NextResponse.json(FEATURE_DISABLED, { status: 404 });
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    return NextResponse.json(await loadTrainingView(prisma, userId, new Date(), { programDone: programDoneFrom(prisma) }));
  } catch (e) {
    console.error('[training-days] read failed', e);
    return NextResponse.json({ error: 'read_failed' }, { status: 500 });
  }
}
