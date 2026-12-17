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

import { FAME_PLATES, LEGEND_MODES, NO_LIFE_CARDS, namedSlugs, type CityLifeCards, type PublicCityCard } from './cityLifeLinks';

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
