export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { applyLc } from '@/lib/wallet/wallet-service';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { ladderPayoutsAllowed, ladderPrizesShown, LADDER_PAYOUTS_PAUSED } from '@/lib/ladder-payouts';

// Prize distribution: 1st 50%, 2nd 30%, 3rd 20%  // TUNE(elijah)
const PRIZE_SPLITS = [0.5, 0.3, 0.2];

/**
 * POST /api/ladder/results
 * Finalizes the most recent un-finalized ladder season.
 * Awards LC prizes to top 3 via the ledger.
 * Admin-only (no cron calls it; none exists).
 *
 * LADDER-FINALIZE-BLOCK-1 (owner 2026-11-09): REFUSED (409 ladder_payouts_paused) until ladder entries are tied to real
 * runs (lib/ladder-payouts.ts, off by default). Nothing is read, finalized or paid; entries stay open.
 */
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Only admin can finalize
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { role: true } });
  if (user?.role !== 'admin') return NextResponse.json({ error: 'Admin only' }, { status: 403 });

  // Hard block: no finalize and no Lab Credit prize while an entry can be a number nobody ran (lib/ladder-payouts.ts).
  if (!ladderPayoutsAllowed()) return NextResponse.json(LADDER_PAYOUTS_PAUSED.body, { status: LADDER_PAYOUTS_PAUSED.status });

  // Find the most recent un-finalized season
  const season = await prisma.ladderSeason.findFirst({
    where: { finalized: false },
    orderBy: { weekStart: 'desc' },
    include: {
      entries: {
        orderBy: { bestScore: 'desc' },
        take: 3,
      },
    },
  });

  if (!season) return NextResponse.json({ error: 'No open season to finalize' }, { status: 404 });
  if (season.entries.length === 0) {
    await prisma.ladderSeason.update({ where: { id: season.id }, data: { finalized: true } });
    return NextResponse.json({ message: 'Season finalized with no entries' });
  }

  const prizePool = season.prizePool;
  const winners: { rank: number; userId: string; prize: number }[] = [];

  await prisma.$transaction(async (tx: any) => {
    for (let i = 0; i < Math.min(season.entries.length, PRIZE_SPLITS.length); i++) {
      const entry = season.entries[i];
      const prize = Math.round(prizePool * PRIZE_SPLITS[i]);
      if (prize <= 0) continue;

      const idempotencyKey = `ladder-prize:${season.id}:${entry.userId}:${i}`;

      // LC lives in the wallet (2026-09-04): one mover — balance, wallet ledger, profile mirror, house book.
      await applyLc(tx, { playerId: entry.userId, delta: prize, reasonCode: 'LADDER_PRIZE', source: 'gameplay', idempotencyKey, metadata: { seasonId: season.id, rank: i + 1, mode: season.mode } });

      winners.push({ rank: i + 1, userId: entry.userId, prize });
    }

    await tx.ladderSeason.update({ where: { id: season.id }, data: { finalized: true } });
  });

  return NextResponse.json({
    message: 'Season finalized',
    seasonId: season.id,
    winners,
  });
}

/**
 * GET /api/ladder/results — past finalized seasons
 *
 * LADDER-FINALIZE-BLOCK-1 (L2): every winner is shown as 'Player' with a server-side isMe flag for the caller's own row.
 * No user id, name or email of any winner (teens included) leaves the server; the user row is not even read.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const me = session.user.id;

  const seasons = await prisma.ladderSeason.findMany({
    where: { finalized: true },
    orderBy: { weekStart: 'desc' },
    take: 10,
    include: {
      entries: {
        orderBy: { bestScore: 'desc' },
        take: 3,
      },
    },
  });

  // LADDER-FINALIZE-BLOCK-1: while prizes are paused no pool or prize amount is sent (lib/ladder-payouts.ts)
  const shown = ladderPrizesShown();
  return NextResponse.json({
    ...(shown ? {} : { prizesPaused: true }),
    seasons: seasons.map((s: any) => ({
      id: s.id,
      weekStart: s.weekStart,
      mode: s.mode,
      ...(shown ? { prizePool: s.prizePool } : {}),
      winners: s.entries.map((e: any, i: number) => ({
        rank: i + 1,
        name: 'Player',
        isMe: e.userId === me,
        bestScore: e.bestScore,
        ...(shown ? { prize: Math.round(s.prizePool * (PRIZE_SPLITS[i] || 0)) } : {}),
      })),
    })),
  });
}
