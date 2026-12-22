import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { getOrCreateWallet } from '@/lib/wallet/wallet-service';
import { liftOn, liftPublicCoachOn } from '@/lib/rewards/switches';
import { loadLiftView } from '@/lib/rewards/rewardsBDeps';
import { settleTrainingKit } from '@/lib/rewards/trainingKit';
import { programDoneFrom } from '@/lib/training-day/deps';
import { coachOptedIn, setCoachOptIn } from '@/lib/lift/lift';
import { ptDay } from '@/lib/wallet/dailyKey';

export const dynamic = 'force-dynamic';

/**
 * /api/lift — lane/rewards-b (rewards plan R18, R25, R12; owner 2026-12-17 "lift others up", rw6). The signed-in player's OWN counts.
 *   GET   200 { lifts: { friends, squadDays, clientWeeks, total }, trainingWeeks, kit: { weeks, next }, publicCoach: { offered, on } }
 *         Counts only: no names, no days, no numbers from anyone's rows. Also settles the Training Kit (a look reached before the kit
 *         existed is handed over on the first visit; idempotent). 404 with rewards.lift at 0.
 *   POST  { publicCoach: boolean } rw6 — a coach's opt-in for the public Lifted count. 404 while rewards.liftPublicCoach is 0 (it
 *         waits on the owner's privacy sentence); 403 for anyone who is not a verified adult.
 */
async function userIdOf(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}

export async function GET() {
  if (!liftOn()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const userId = await userIdOf();
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const now = new Date();
    const deps = { programDone: programDoneFrom(prisma) };
    const view = await loadLiftView(prisma, userId, now, deps);
    await settleTrainingKit(prisma, userId, ptDay(now), { trainingDays: async () => view.days }).catch((e) => console.warn('[lift] kit not settled', e));
    const publicCoach = liftPublicCoachOn() ? { offered: true, on: await coachOptedIn(prisma, userId) } : { offered: false, on: false };
    return NextResponse.json({ lifts: view.lifts, trainingWeeks: view.trainingWeeks, kit: view.kit, publicCoach });
  } catch (e) {
    console.error('[lift] read failed', e);
    return NextResponse.json({ error: 'read_failed' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!liftPublicCoachOn()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const userId = await userIdOf();
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  let body: { publicCoach?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  if (typeof body?.publicCoach !== 'boolean') return NextResponse.json({ error: 'invalid_choice' }, { status: 400 });
  const r = await setCoachOptIn(prisma, userId, body.publicCoach, new Date(), { wallet: (db, id) => getOrCreateWallet(db, id) });
  if (!r.ok) return NextResponse.json({ error: r.reason ?? 'failed' }, { status: r.reason === 'not_adult' ? 403 : 404 });
  return NextResponse.json({ publicCoach: { offered: true, on: r.on } });
}
