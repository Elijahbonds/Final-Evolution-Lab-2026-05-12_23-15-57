/**
 * LANTERNSIDE, PHASE 8 — the Creator Cards the city's walls may show (lane/city-c8; WORLD-LOCATIONS-SPEC §4c "Hard rules for cards
 * in the world"; CARD-SAFE-1). READ-ONLY: no table, no write, no view count (the public card page bumps its own views; a wall
 * passing by does not). Behind GET /api/city/life, which the city asks only while `city.lifeNpcs` is on.
 *
 * CARD-SAFE-1, the same check as the public card (lib/creator/card-service.ts getPublicCard): a card shows only when it is
 * `published` AND its owner may have a public card (canPublishCard: a verified adult by User.dobYear from the database; under 18
 * or an unknown age never). The age is never read from the card, a session, a cookie or the request.
 *
 *   legends  the king of each Legends Wall court: the published card with the best top score in that court's game (CreatorCard
 *            `topScore` is the card's snapshot of the owner's best real session, recomputed by the server, never sent by a client);
 *   fame     the Walk of Fame's plates: published cards by PRQ (also server-computed);
 *   named    the signed voices' cards and the curated portals' makers (cityLifeLinks.namedSlugs), each cleared the same way.
 *
 * The database calls are handed in (`LifeCardsDeps`) so the rule is tested without one (cityLife-server.test.ts).
 */

import { FAME_PLATES, LEGEND_MODES, NO_LIFE_CARDS, namedSlugs, type CityLifeCards, type DailyCityCard, type PublicCityCard } from './cityLifeLinks';

/** The card row's display fields, as the walls read them. */
export interface LifeCardRow { ownerId: string; slug: string; displayName: string; accent: string; mode: string; topScore: number; prq: number; published: boolean }

export interface LifeCardsDeps {
  /** Published cards, best first: by top score in these modes; by PRQ; or these slugs. Each call is bounded by `take`. */
  byModes(modes: readonly string[], take: number): Promise<LifeCardRow[]>;
  byPrq(take: number): Promise<LifeCardRow[]>;
  bySlugs(slugs: readonly string[]): Promise<LifeCardRow[]>;
  /** CARD-SAFE-1: may this owner have a public card (card-service canPublishCard)? */
  mayShow(ownerId: string): Promise<boolean>;
}

/** How many candidates each query reads before the age check (the walls are small; a bounded read). [TUNE] */
export const CANDIDATES = { legends: 10, fame: 24 } as const;   // legends: per court's game

const toCard = (r: LifeCardRow): PublicCityCard => ({ slug: r.slug, displayName: r.displayName, accent: r.accent, mode: r.mode, topScore: r.topScore, prq: r.prq });

/** The walls' cards. A failed read is the empty walls (never an error the city would show). */
export async function readCityLifeCards(deps: LifeCardsDeps, slugs: readonly string[] = namedSlugs()): Promise<CityLifeCards> {
  const seen = new Map<string, Promise<boolean>>();
  // the check runs once per owner per request; anything not published never reaches it
  const ok = (r: LifeCardRow): Promise<boolean> => {
    if (r.published !== true) return Promise.resolve(false);
    let p = seen.get(r.ownerId);
    if (!p) { p = deps.mayShow(r.ownerId).catch(() => false); seen.set(r.ownerId, p); }
    return p;
  };
  try {
    const legends: Record<string, PublicCityCard> = {};
    // one bounded read per court's game (one read for all four would let the game with the biggest numbers crowd the others out)
    for (const m of LEGEND_MODES) {
      for (const r of await deps.byModes([m], CANDIDATES.legends)) {
        if (r.mode !== m || !(r.topScore > 0)) continue;
        if (await ok(r)) { legends[m] = toCard(r); break; }
      }
    }
    const fame: PublicCityCard[] = [];
    for (const r of await deps.byPrq(CANDIDATES.fame)) {
      if (fame.length >= FAME_PLATES) break;
      if (fame.some((c) => c.slug === r.slug)) continue;
      if (await ok(r)) fame.push(toCard(r));
    }
    const named: Record<string, PublicCityCard> = {};
    if (slugs.length) for (const r of await deps.bySlugs(slugs)) if (slugs.includes(r.slug) && (await ok(r))) named[r.slug] = toCard(r);
    return { legends, fame, named };
  } catch {
    return NO_LIFE_CARDS;
  }
}

// ── lane/city-finish (§4c item 7): the daily card challenge on the Callboard ──────────────────────────────────────────────────────
// One featured card a day to beat, through its maker's own "Beat my card" link (a ChallengeLink they minted: guest-playable at
// /c/<code>, its 48 hours and receipts its own). READ-ONLY, like the walls: no table, no write, no count. The pool is the cards
// CARD-SAFE-1 clears (published, a verified adult by the database) whose maker has a live challenge link; the pick is seeded by the
// UTC date (the same card all day for everyone while the pool holds), so nothing is random and nothing is personal. No pool: nothing.

/** A challenge link's fields the pick reads (never its score, tag or counts: the challenge page shows its own). */
export interface DailyChallengeRow { code: string; ownerUserId: string | null; modeKey: string; payload: unknown }
export interface DailyCardDeps {
  /** The most recent challenge links minted by an account (bounded by `take`; the 48-hour window, newest first). */
  recentChallenges(take: number): Promise<DailyChallengeRow[]>;
  /** The published cards of these owners. */
  cardsOf(ownerIds: readonly string[]): Promise<LifeCardRow[]>;
  /** CARD-SAFE-1: may this owner have a public card (card-service canPublishCard)? */
  mayShow(ownerId: string): Promise<boolean>;
  /** Is this link still playable (challenge-sign challengeVersionLive and challenge-terms not isChallengeExpired)? */
  live(payload: unknown): boolean;
}
/** How many recent challenge links the pick reads (a bounded read). [TUNE] */
export const DAILY_CANDIDATES = 60;
/** A challenge code as the pages route it (base64url). */
export const isChallengeCode = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(s);
/** The day the pick is seeded by: the UTC date, YYYY-MM-DD. */
export const dailyKey = (now: Date): string => now.toISOString().slice(0, 10);
/** Pure: the seed of a day key (FNV-1a, 32 bits). */
export function dailySeed(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** The day's featured card and its maker's challenge, or null (no cleared card with a live link; a failed read is null too). */
export async function readDailyCard(deps: DailyCardDeps, now: Date): Promise<DailyCityCard | null> {
  try {
    const links = (await deps.recentChallenges(DAILY_CANDIDATES)).filter((r) => !!r.ownerUserId && isChallengeCode(r.code) && deps.live(r.payload));
    const byOwner = new Map<string, DailyChallengeRow[]>();
    for (const r of links) { const l = byOwner.get(r.ownerUserId!); if (l) l.push(r); else byOwner.set(r.ownerUserId!, [r]); }
    if (!byOwner.size) return null;
    const cards = (await deps.cardsOf([...byOwner.keys()])).filter((c) => c.published === true && byOwner.has(c.ownerId));
    const pool: LifeCardRow[] = [];
    for (const c of [...cards].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))) {
      if (pool.some((p) => p.ownerId === c.ownerId)) continue;
      if (await deps.mayShow(c.ownerId).catch(() => false)) pool.push(c);
    }
    if (!pool.length) return null;
    const card = pool[dailySeed(dailyKey(now)) % pool.length];
    const theirs = byOwner.get(card.ownerId)!;
    const link = theirs.find((r) => r.modeKey === card.mode) ?? theirs[0];   // its own mode first, else the maker's newest
    return { ...toCard(card), code: link.code, day: dailyKey(now) };
  } catch {
    return null;
  }
}
