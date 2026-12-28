import { NextResponse } from 'next/server';
import { readWallet } from '@/lib/wallet/wallet-service';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getOrCreateProfile } from '@/lib/profile-service';
import { prqScore, prqGrade } from '@/lib/prq';
import { ROSTER } from '@/lib/game-data';
import { prisma } from '@/lib/db';
import { computeTraceablePrq } from '@/lib/prq-entries';
import { prqDisplay } from '@/lib/prq-display';
import { prqRealOn } from '@/lib/prq-real/knob';
import { bodyWho } from '@/lib/prq-real/who';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id;
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const profile = await getOrCreateProfile(userId);
    const score = prqScore(profile as any);
    const role = (session?.user as any)?.role ?? 'user';
    const wallet = await readWallet(prisma, userId);   // pass 5 phase 1: the wallet is the balance readers use
    // WHAT THE HEADER NEEDS TO SHOW THE RIGHT DOORS (2026-09-19). The coach product and the athlete's training
    // screen were reachable only by typing the URL, because nothing in the app knew whether you were a coach or
    // whether anybody was coaching you. Two booleans, read where the session already is.
    // QA P0-01: `prq`/`grade` above are the SEEDED profile attributes the modes' difficulty reads; a badge prints only
    // `prqDisplay`, which comes from measurements (null score and "PRQ —" when nothing is measured).
    const [facilitator, coachedBy, coachesAnyone, traceable, body] = await Promise.all([
      prisma.facilitatorProfile.findUnique({ where: { userId }, select: { certificationStatus: true } }).catch(() => null),
      prisma.coachClient.findFirst({ where: { clientId: userId, endedAt: null }, select: { id: true } }).catch(() => null),
      prisma.coachClient.findFirst({ where: { coachId: userId, endedAt: null }, select: { id: true } }).catch(() => null),
      computeTraceablePrq(prisma, userId).catch(() => null),
      // PRQ-REAL (prq.realOn 1): whose body rating the badges may print (lib/prq-real/mark.ts). An adult's own; null for everyone else
      prqRealOn() ? bodyWho(userId) : null,
    ]);
    const display = prqDisplay(traceable);
    const isCoach = facilitator?.certificationStatus === 'certified' || !!coachesAnyone;
    const hasCoach = !!coachedBy;
    return NextResponse.json({
      profile, wallet: { coins: wallet.coins, shards: wallet.shards, lc: wallet.lc },
      prq: score, grade: prqGrade(score), role, isCoach, hasCoach,
      prqDisplay: display, prqMeasured: display.measured, prqTotal: display.total,
      ...(prqRealOn() ? { body: body?.who === 'adult' ? body : null } : {}),
    });
  } catch (e) {
    console.error('profile error', e);
    return NextResponse.json({ error: 'Failed to load profile' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as any)?.id;
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const avatarKey = String(body?.avatarKey ?? '');
    if (!ROSTER.some((r) => r.key === avatarKey)) {
      return NextResponse.json({ error: 'Invalid athlete selection' }, { status: 400 });
    }

    await getOrCreateProfile(userId);
    const profile = await prisma.playerProfile.update({ where: { userId }, data: { avatarKey } });
    const score = prqScore(profile as any);
    return NextResponse.json({ profile, prq: score, grade: prqGrade(score) });
  } catch (e) {
    console.error('profile patch error', e);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
