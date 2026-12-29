import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { canPublishCard } from '@/lib/creator/card-service';
import { prqCoachSignalsOn } from '@/lib/prq-real/knob';   // 1: the Walk of Fame orders by games won, not by the old PRQ
import { rateLimit, clientKeyFromHeaders } from '@/lib/rate-limit';
import { readCityLifeCards, readDailyCard, type DailyCardDeps, type DailyChallengeRow, type LifeCardRow, type LifeCardsDeps } from '@/lib/adventure/city/cityLife-server';
import { challengeVersionLive } from '@/lib/social/challenge-sign';   // lane/city-finish: the daily card's link must be playable
import { CHALLENGE_TTL_MS, isChallengeExpired } from '@/lib/social/challenge-terms';
import { NO_LIFE_CARDS } from '@/lib/adventure/city/cityLifeLinks';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/**
 * GET /api/city/life — the Creator Cards the city's walls show (lane/city-c8, phase 8 of docs/WORLD-LOCATIONS-SPEC.md: the Legends
 * Wall, the Walk of Fame, the Voice Booth Wall, the Radio Tower's booth, the made-game portals' makers). READ-ONLY: it stores
 * nothing (no view count, no row, no log of who asked). CARD-SAFE-1: only published cards whose owner is a verified adult
 * (canPublishCard, the public card's own check, from User.dobYear on the server). Display fields only: slug, name, accent,
 * signature mode, top score, PRQ — no account id, no email, no stats beyond what the public card page shows. No cache: a card
 * unpublished or an owner found under 18 leaves the walls on the next ask (CardMinorCyber (c)'s rule for public card surfaces).
 * The city asks it once per visit, only while `city.lifeNpcs` is on.
 */

const SELECT = { ownerId: true, slug: true, displayName: true, accent: true, mode: true, topScore: true, prq: true, published: true } as const;

function deps(): LifeCardsDeps {
  return {
    byModes: (modes, take) => prisma.creatorCard.findMany({ where: { published: true, mode: { in: [...modes] } }, orderBy: [{ topScore: 'desc' }, { updatedAt: 'desc' }], take, select: SELECT }) as Promise<LifeCardRow[]>,
    byPrq: (take) => prisma.creatorCard.findMany({ where: { published: true }, orderBy: [prqCoachSignalsOn() ? { wins: 'desc' } : { prq: 'desc' }, { updatedAt: 'desc' }], take, select: SELECT }) as Promise<LifeCardRow[]>,
    bySlugs: (slugs) => prisma.creatorCard.findMany({ where: { published: true, slug: { in: [...slugs] } }, take: slugs.length, select: SELECT }) as Promise<LifeCardRow[]>,
    mayShow: (ownerId) => canPublishCard(prisma, ownerId),
  };
}

/** lane/city-finish (§4c item 7): the Callboard's daily card — the makers' own live challenge links (read only, bounded, the last
 *  48 hours), their published cards, and CARD-SAFE-1's check. No write: the pick is seeded by the date (readDailyCard). */
function dailyDeps(): DailyCardDeps {
  return {
    recentChallenges: (take) => prisma.challengeLink.findMany({
      where: { ownerUserId: { not: null }, createdAt: { gte: new Date(Date.now() - CHALLENGE_TTL_MS) } },
      orderBy: { createdAt: 'desc' }, take, select: { code: true, ownerUserId: true, modeKey: true, payload: true },
    }) as Promise<DailyChallengeRow[]>,
    cardsOf: (ownerIds) => prisma.creatorCard.findMany({ where: { published: true, ownerId: { in: [...ownerIds] } }, take: ownerIds.length, select: SELECT }) as Promise<LifeCardRow[]>,
    mayShow: (ownerId) => canPublishCard(prisma, ownerId),
    live: (payload) => challengeVersionLive(payload) && !isChallengeExpired(payload as { t?: unknown }),
  };
}

export async function GET(req: Request) {
  const noStore = { 'Cache-Control': 'no-store' };
  const rl = rateLimit(`city-life:${clientKeyFromHeaders(req.headers)}`, 30, 60_000);
  if (!rl.ok) return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers: { ...noStore, 'Retry-After': String(rl.retryAfterSec) } });
  try {
    const [cards, daily] = await Promise.all([readCityLifeCards(deps()), readDailyCard(dailyDeps(), new Date())]);
    return NextResponse.json(daily ? { ...cards, daily } : cards, { headers: noStore });
  } catch {
    // the city must work whether or not this read does: the walls stand empty and say so
    return NextResponse.json(NO_LIFE_CARDS, { headers: noStore });
  }
}
