import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * THE SMOKE LAYER THE API NEVER HAD.
 *
 * 152 route files, zero tests. The coach invite shipped, passed every local check, and 500'd in production for a
 * week; a contract test over the route files would not have caught that particular bug, but the reason it went
 * unnoticed is the same reason this file exists — nothing in the suite ever looked at a route at all.
 *
 * It is deliberately STATIC. Booting 152 handlers needs a database, a session and a request per route, which is a
 * fixture project of its own; reading what each route declares costs nothing and catches the class of mistake that
 * actually happens: a new endpoint that forgets its auth guard, exports no verb, or reads a session without
 * force-dynamic and gets quietly cached.
 */
const API_ROOT = 'app/api';

function routeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...routeFiles(p));
    else if (name === 'route.ts' || name === 'route.tsx') out.push(p);
  }
  return out;
}

const FILES = routeFiles(API_ROOT);
const rel = (f: string) => f.slice(API_ROOT.length + 1);

/** Anything that establishes who is calling, including the helpers that wrap it. */
const GUARD = /getServerSession|currentUserId|require[A-Z]\w*\(|assert[A-Z]\w*\(|verify[A-Z]\w*\(/;

/**
 * Routes that answer without knowing who you are, each for a stated reason. A new route may only join this list
 * with one — that is the point of the list, and the reason it is not a glob.
 */
const PUBLIC_BY_DESIGN: Record<string, string> = {
  'auth/[...nextauth]/route.ts': 'NextAuth itself — the thing that establishes a session cannot require one',
  'signup/route.ts': 'creating the account that will have the session',
  'guest/route.ts': 'issues the guest identity; there is nobody to authenticate yet',
  'health/route.ts': 'liveness probe, no data',
  'health/db/route.ts': 'database liveness probe, no rows returned',
  'stripe/webhook/route.ts': 'Stripe calls it; authenticated by signature, not session',
  'coach/schedule/feed/[token]/route.ts': 'a calendar app subscribing to an .ics URL sends no cookie, so the link is the key: a 256-bit HMAC over the user id and a per-person nonce, compared in constant time, reset or switched off by its owner, served only for a verified adult, and any bad link is a 404 (tests/coach-delivery/schedule.test.ts)',
  'books/webhook/route.ts': 'Stripe calls it for book purchases; authenticated by signature, not a user session',
  'creator/inquiry/route.ts': 'public brand inquiry intake; validated, honeypot, rate limited, stores no IP or IP hash, fails closed (503) until its table exists',
  'v1/wallet/stripe-webhook/route.ts': 'the wallet\'s own Stripe endpoint; authenticated by signature, not session',
  'marketing/subscribe/route.ts': 'public mailing-list intake; there is no account yet to authenticate',
  'telemetry/crash/route.ts': 'crash reports arrive from clients that may be broken or signed out',
  'competition/config/route.ts': 'public configuration, no player data',
  'v1/wallet/config/route.ts': 'public price/catalogue configuration',
  'v1/scene-packs/route.ts': 'public asset catalogue',
  'partner/v1/catalog/route.ts': 'partner API, authenticated by API key rather than session',
  'controller-link/rooms/route.ts': 'phone pairing, authenticated by the room code + rate limit',
  'controller-link/signal/route.ts': 'pairing signal relay, rate limited',
  'v1/card/[slug]/route.ts': 'a published creator card is public by design (the card page is too)',
  // CREATOR SOUNDTRACK (2026-10-06): the reason used to be "a published creative card is public", and the route never
  // checked that. It now reads the session and answers a pending, rejected, private or minor's card only to its owner and
  // the review staff (lib/creator/creative-card-review.test.ts pins it), so the entry stays only for the public read.
  'v1/creative-card/[id]/route.ts': 'an approved, public card by an adult creator is public in the same way a creator card is; anything else answers only its owner and review staff',
  'v1/soundtrack/route.ts': 'the soundtrack catalogue: house songs and approved, public, in-rotation tracks by adult creators, as slim CDN-cached entries the menus already play to anyone',
  // PIPELINES (2026-10-06): the community shelves and pickers in the game read this, signed in or not.
  'v1/pipelines/community/route.ts': 'approved, public cards by adult creators as slim credited entries (Dance songs and routines, scene packs, recipes, reads, MC lines) that every player is shown in the game anyway',
  'coach/invite/code/[code]/route.ts': 'a typed coach-invite code is looked up before sign-in (the /coach/join page welcomes signed-out athletes); answers only the landing path, never a name or account, rate limited per address, and unknown, expired, closed or malformed codes all answer the same 404; joining itself still requires a session and the teen gate',
  'onboarding/host/route.ts': 'a visitor who scanned a card has no session yet; returns only a published card\'s display name, signature mode and accent',
  // lane/city-c8 (2026-12-16): the city's walls are seen by every walker, signed in or not, like the card page they link to.
  'city/life/route.ts': 'the city walls (Legends Wall, Walk of Fame, the voice booths, the portal makers): read-only, stores nothing, display fields of published cards whose owner is a verified adult (canPublishCard, CARD-SAFE-1), no-store, rate limited',
  // THE AGENT YARD (2026-12-28, docs/AGENT-YARD.md): listed here rather than given a session check, because a session
  // check would be the weaker guard — this route does not exist in production at all.
  'dev/agents/route.ts': 'the owner-only agent yard\'s git survey: it answers without a session because it answers only inside `next dev` — in any other NODE_ENV the handler returns 404 before it does anything, so there is no production endpoint to authenticate. It reads branch names, commit times and merge state from the local clone; no account data, no rows, nothing written (scripts/agent-yard-tests.ts pins the 404 and the read-only command set)',
  'nexus/published/route.ts': 'finish-p8: the players\' feed of live Studio publications, the game\'s own content served to every player of a mode (no account id, no look code: the server gate strips the cast); a 404 while NEXT_PUBLIC_NEXUS_LIVE_PUBLISH is off, a 503 until its table exists (lib/nexus-studio/livePublish.ts feedHandler)',
};

// Two shapes count: a declared handler, and a re-export — NextAuth ships `export { handler as GET, handler as POST }`,
// which handles both verbs without ever writing `export function GET`.
const VERB = /export\s+(async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b|\bas\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/;

describe('every API route', () => {
  it('there are routes to check, and the walker found them', () => {
    expect(FILES.length).toBeGreaterThan(100);
  });

  it('exports at least one HTTP verb — a route file that handles nothing is dead weight on the bundle', () => {
    const silent = FILES.filter((f) => !VERB.test(readFileSync(f, 'utf8'))).map(rel);
    expect(silent).toEqual([]);
  });

  it('either guards its caller or is PUBLIC BY DESIGN with a reason', () => {
    const unguarded = FILES
      .filter((f) => !GUARD.test(readFileSync(f, 'utf8')))
      .map(rel)
      .filter((r) => !(r in PUBLIC_BY_DESIGN));
    // A new endpoint that forgets its guard lands here, named, before it reaches a deploy.
    expect(unguarded).toEqual([]);
  });

  it('every PUBLIC BY DESIGN entry still exists — the list cannot rot into a blanket exemption', () => {
    const present = new Set(FILES.map(rel));
    expect(Object.keys(PUBLIC_BY_DESIGN).filter((r) => !present.has(r))).toEqual([]);
  });

  it('every reason is a real sentence, not a shrug', () => {
    for (const [route, why] of Object.entries(PUBLIC_BY_DESIGN)) {
      expect(why.length, route).toBeGreaterThan(20);
    }
  });

  it('a route that reads a session declares force-dynamic, or Next may cache somebody else\'s answer', () => {
    const cached = FILES.filter((f) => {
      const src = readFileSync(f, 'utf8');
      return /getServerSession|currentUserId/.test(src) && !/force-dynamic|revalidate\s*=\s*0/.test(src);
    }).map(rel);
    expect(cached).toEqual([]);
  });
});
