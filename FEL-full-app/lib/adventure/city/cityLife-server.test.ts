// lane/city-c8 (2026-12-16): CARD-SAFE-1 on the city's walls (WORLD-LOCATIONS-SPEC §4c). Only a published card whose owner may have a
// public card (canPublishCard: a verified adult) shows; a minor's, an unknown age's and an unpublished card never do; the read
// stores nothing; a failed read is the empty walls. And GET /api/city/life is that read and nothing more.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CANDIDATES, readCityLifeCards, type LifeCardRow, type LifeCardsDeps } from './cityLife-server';
import { FAME_PLATES, LEGEND_MODES, NO_LIFE_CARDS } from './cityLifeLinks';

const row = (slug: string, ownerId: string, o: Partial<LifeCardRow> = {}): LifeCardRow =>
  ({ ownerId, slug, displayName: slug.toUpperCase(), accent: '#112233', mode: 'dunk', topScore: 50, prq: 100, published: true, ...o });

/** The owners: an adult, a minor, one whose age is unknown, and one whose check throws. */
const ADULTS = new Set(['adult', 'adult2', 'adult3']);
function fake(rows: LifeCardRow[]): LifeCardsDeps & { asked: string[]; modesAsked: string[][] } {
  const asked: string[] = [], modesAsked: string[][] = [];
  return {
    asked, modesAsked,
    byModes: async (modes, take) => { modesAsked.push([...modes]); return rows.filter((r) => modes.includes(r.mode)).sort((a, b) => b.topScore - a.topScore).slice(0, take); },
    byPrq: async (take) => [...rows].sort((a, b) => b.prq - a.prq).slice(0, take),
    bySlugs: async (slugs) => rows.filter((r) => slugs.includes(r.slug)),
    mayShow: async (ownerId) => { asked.push(ownerId); if (ownerId === 'throws') throw new Error('db down'); return ADULTS.has(ownerId); },
  };
}

describe('CARD-SAFE-1: only published cards of verified adults', () => {
  it('a minor\'s, an unknown age\'s, a failed check\'s and an unpublished card never reach a wall; the adult\'s next best does', async () => {
    const rows = [
      row('kid-dunker', 'minor', { topScore: 99, prq: 999 }),
      row('who-knows', 'unknown', { topScore: 98, prq: 998 }),
      row('check-fails', 'throws', { topScore: 97, prq: 997 }),
      row('hidden-card', 'adult3', { topScore: 96, prq: 996, published: false }),
      row('grown-up', 'adult', { topScore: 80, prq: 500 }),
      row('arc-adult', 'adult2', { mode: 'threepoint', topScore: 40, prq: 400 }),
    ];
    const r = await readCityLifeCards(fake(rows), ['kid-dunker', 'grown-up', 'hidden-card']);
    expect(r.legends.dunk?.slug).toBe('grown-up');
    expect(r.legends.threepoint?.slug).toBe('arc-adult');
    expect(r.legends.onevone).toBeUndefined();
    expect(r.fame.map((c) => c.slug)).toEqual(['grown-up', 'arc-adult']);
    expect(Object.keys(r.named)).toEqual(['grown-up']);
    const all = JSON.stringify(r);
    for (const bad of ['kid-dunker', 'who-knows', 'check-fails', 'hidden-card', 'minor', 'ownerId']) expect(all, bad).not.toContain(bad);
  });

  it('the check runs once per owner per read; an unpublished card is never even checked', async () => {
    const d = fake([row('a', 'adult', { topScore: 90 }), row('b', 'adult', { mode: 'threepoint' }), row('c', 'adult3', { published: false })]);
    await readCityLifeCards(d, ['a', 'b', 'c']);
    expect(d.asked).toEqual(['adult']);
  });

  it('each court\'s game is read on its own (one game\'s big numbers never crowd out another\'s king), each read bounded', async () => {
    const rows = [...Array.from({ length: 30 }, (_, i) => row(`dunker-${i}`, 'adult', { topScore: 200 - i })), row('ones-king', 'adult2', { mode: 'onevone', topScore: 11 })];
    const d = fake(rows);
    const r = await readCityLifeCards(d, []);
    expect(r.legends.onevone?.slug).toBe('ones-king');
    expect(d.modesAsked).toEqual(LEGEND_MODES.map((m) => [m]));
    expect(CANDIDATES.legends).toBeLessThanOrEqual(20);
    expect(r.fame.length).toBe(FAME_PLATES);
    expect(new Set(r.fame.map((c) => c.slug)).size).toBe(r.fame.length);
  });

  it('a zero top score is no king; a failed read is the empty walls, never an error', async () => {
    expect((await readCityLifeCards(fake([row('zero', 'adult', { topScore: 0 })]), [])).legends.dunk).toBeUndefined();
    const broken: LifeCardsDeps = { ...fake([]), byPrq: async () => { throw new Error('db down'); } };
    expect(await readCityLifeCards(broken, [])).toEqual(NO_LIFE_CARDS);
  });

  it('the route is a read: no write, no view count, no cache; display fields only; rate limited; the walls\' check is the card page\'s own', () => {
    const src = readFileSync('app/api/city/life/route.ts', 'utf8');
    const code = src.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(code).not.toMatch(/\.(create|update|upsert|delete|createMany|updateMany|deleteMany|executeRaw|queryRaw)\b|views|getPublicCard/);
    expect(code).toMatch(/export async function GET/);
    expect(code).not.toMatch(/export async function (POST|PUT|PATCH|DELETE)/);
    expect(code).toMatch(/canPublishCard\(prisma, ownerId\)/);
    expect(code).toMatch(/rateLimit\(/);
    expect(code).toMatch(/'Cache-Control': 'no-store'/);
    expect(code).toMatch(/published: true/);
    const select = /const SELECT = \{([^}]*)\}/.exec(code)![1];
    expect(select).not.toMatch(/email|dob|birth|userId|stats|bio|avatar/i);
    // the server never takes an age from the request: no body, no header, no query read but the rate limit's client key
    expect(code).not.toMatch(/searchParams|req\.json|cookies\(/);
  });
});
