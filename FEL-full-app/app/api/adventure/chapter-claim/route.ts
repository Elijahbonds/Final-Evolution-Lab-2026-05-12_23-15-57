import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { FEATURE_DISABLED, isAdventureChapterPayEnabled } from '@/lib/flags';
import { chapterPayOn } from '@/lib/rewards/switches';
import { claimChapterPay, markChapterStart } from '@/lib/rewards/chapterPay';
import { chapterPayDeps } from '@/lib/rewards/chapterPayDeps';

export const dynamic = 'force-dynamic';

/**
 * POST /api/adventure/chapter-claim — lane/rewards-a (L7; rewards plan R21; owner 2026-12-17 rw2). The story chapter pay pipe.
 *   { chapterId, step: 'start' }  stamps the chapter's start on the server (its first beat). Idempotent.
 *   { chapterId, step: 'claim' }  pays a finished chapter ONCE per account: 2,000 XP (inside the day's XP cap), 300 season
 *                                 XP, 100 Lab Credits and the chapter's earned-only look. A second claim pays nothing.
 *   200 { paid: true, xp, seasonXp, lc, look } | 200 { paid: false, reason }   (reason: already, too_fast, not_started,
 *       previous_chapter, unknown_chapter)
 *   400 bad body   401 signed out   404 ADVENTURE_CHAPTER_PAY_ENABLED off, or the knob rewards.chapterPay at 0
 * The client sends only the chapter id; every time is the server's (lib/rewards/chapterPay.ts).
 */
export async function POST(req: Request) {
  if (!isAdventureChapterPayEnabled() || !chapterPayOn()) return NextResponse.json(FEATURE_DISABLED, { status: 404 });
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { chapterId?: unknown; step?: unknown } | null;
  const chapterId = typeof body?.chapterId === 'string' ? body.chapterId.slice(0, 32) : '';
  const step = body?.step;
  if (!chapterId || (step !== 'start' && step !== 'claim')) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  try {
    const deps = chapterPayDeps();
    if (step === 'start') return NextResponse.json(await markChapterStart(prisma, userId, chapterId, new Date(), deps));
    return NextResponse.json(await claimChapterPay(prisma, userId, chapterId, new Date(), deps));
  } catch (e) {
    console.error('[chapter-claim] failed', e);
    return NextResponse.json({ error: 'claim_failed' }, { status: 500 });
  }
}
