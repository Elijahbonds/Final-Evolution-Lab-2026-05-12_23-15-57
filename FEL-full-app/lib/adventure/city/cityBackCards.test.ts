// lane/city-finish: "Back to the city" on the arts', sports' and edges' pages (cityBackCards) — their real pages show the chip, their
// games never do and keep the mark for the end screen; the services' cards are found first, unchanged; the chip stays lean.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLACE_BACK_CARDS, backCardById } from './cityBackCards';
import { ARTS_CARDS } from './cityArtsLinks';
import { SPORTS_CARDS } from './citySportsLinks';
import { EDGES_CARDS } from './cityEdgesLinks';
import { leavesServicePages, serviceBackFor, serviceCardById, spendServiceMark, type MarkLike } from './cityServiceLinks';
import { CITY_RETURN_KEY } from './cityLinks';
import { writeCityReturn } from './cityReturn';

const NOW = 1_000_000_000;
const mem = (): MarkLike & { setItem(k: string, v: string): void; m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};

describe('"Back to the city" on the arts, sports and edges pages (lane/city-finish)', () => {
  it('every arts, sports and edges card is found; a service or house card is found first, as C3 found it', () => {
    for (const c of [...ARTS_CARDS, ...SPORTS_CARDS, ...EDGES_CARDS]) expect(backCardById(c.id)?.name, c.id).toBe(serviceCardById(c.id)?.name ?? c.name);
    expect(backCardById('mk.bazaar')).toBe(serviceCardById('mk.bazaar'));
    expect(PLACE_BACK_CARDS.size).toBe(new Set([...ARTS_CARDS, ...SPORTS_CARDS, ...EDGES_CARDS].map((c) => c.id)).size);
    for (const id of [undefined, null, '', 'nope', 'dark.mk.bazaar']) expect(backCardById(id as string)).toBeUndefined();
  });

  it('a card\'s real pages show the chip; its games never do (their end screen brings you back)', () => {
    for (const c of [...ARTS_CARDS, ...SPORTS_CARDS, ...EDGES_CARDS]) {
      const b = PLACE_BACK_CARDS.get(c.id)!;
      expect(b.opens.map((o) => o.href), c.id).toEqual(c.opens.filter((o) => !o.mode).map((o) => o.href));
      expect(b.keep, c.id).toEqual(c.opens.filter((o) => !!o.mode).map((o) => o.href));
    }
    const club = PLACE_BACK_CARDS.get('com.clubhouse')!;
    expect(club.opens.map((o) => o.href)).toEqual(['/squads', '/team']);
    expect(serviceBackFor('/squads', '?from=city&spot=com.clubhouse', NOW, null, backCardById)).toEqual({ href: '/play/city?spot=com.clubhouse', spot: 'com.clubhouse', name: 'The Clubhouse' });
    // CONTROL: C3's lookup does not know it (the finding)
    expect(serviceBackFor('/squads', '?from=city&spot=com.clubhouse', NOW, null)).toBeNull();
    // a game's page: no chip, even from the query
    expect(serviceBackFor('/play/music', '?from=city&spot=sr.records', NOW, null, backCardById)).toBeNull();
    // a racing card opens games only (with the query its mode reads): no chip anywhere
    const circuit = PLACE_BACK_CARDS.get('hb.circuit')!;
    expect(circuit.opens).toEqual([]);
    expect(circuit.keep!.length).toBeGreaterThan(0);
    expect(serviceBackFor('/play/velocity-kart', '?from=city&spot=hb.circuit&circuit=harbor-run', NOW, null, backCardById)).toBeNull();
  });

  it('the mark: kept on the door\'s game page (the end screen reads it), shown on its pages, spent when you leave them', () => {
    const s = mem();
    writeCityReturn('com.clubhouse', '/squads?from=city&spot=com.clubhouse', NOW, s as never);
    expect(serviceBackFor('/squads', '', NOW + 1000, s, backCardById)?.spot).toBe('com.clubhouse');
    expect(serviceBackFor('/squads', '', NOW + 1000, s)).toBeNull();   // CONTROL: C3's lookup
    expect(leavesServicePages('/team', s, backCardById)).toBe(false);
    expect(leavesServicePages('/wallet', s, backCardById)).toBe(true);
    expect(leavesServicePages('/wallet', s)).toBe(false);   // C3's lookup leaves an arts mark alone
    spendServiceMark(s, backCardById);
    expect(s.m.has(CITY_RETURN_KEY)).toBe(false);
    // a game opened from an arts door: its page keeps the mark (and a racing grid's, with its query)
    writeCityReturn('sr.records', '/play/music?from=city&spot=sr.records', NOW, s as never);
    expect(leavesServicePages('/play/music', s, backCardById)).toBe(false);
    expect(serviceBackFor('/play/music', '', NOW, s, backCardById)).toBeNull();
    writeCityReturn('hb.circuit', '/play/velocity-kart?circuit=harbor-run&from=city&spot=hb.circuit', NOW, s as never);
    expect(leavesServicePages('/play/velocity-kart', s, backCardById)).toBe(false);
    expect(s.m.has(CITY_RETURN_KEY)).toBe(true);
  });

  it('lean: pure data with type imports below it; the chip loads it only where a mark or ?from=city is, behind city.services', () => {
    for (const f of ['cityArtsLinks', 'citySportsLinks', 'cityEdgesLinks']) {
      const src = readFileSync(`lib/adventure/city/${f}.ts`, 'utf8');
      expect([...src.matchAll(/^import (.*) from/gm)].every((m) => m[1].startsWith('type ')), f).toBe(true);
    }
    const chip = readFileSync('components/shell/city-back-chip.tsx', 'utf8');
    expect(chip).toContain(`const CITY_RETURN_KEY = '${CITY_RETURN_KEY}';`);
    expect(chip).toMatch(/if \(!marked\) return;\s*const search = window\.location\.search;\s*void import\('@\/lib\/adventure\/city\/cityBackCards'\)/);
    expect(chip).not.toMatch(/^import .*cityBackCards/m);
  });
});
