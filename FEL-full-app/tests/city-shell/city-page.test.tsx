// lane/city-shell (2026-12-08): the city page's own pieces, rendered — the coming-soon card (city.shellOn 0), the map's stops and
// the quick menu (every listed mode one tap to its own page), and that no menu links to the unlisted route yet.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CityComingSoon } from '@/app/play/city/loader';
import { CityMap, labelAt, quickModes } from '@/app/play/city/map';
import { CITY_DISTRICTS, CITY_STOPS } from '@/lib/adventure/city/cityLayout';

describe('/play/city', () => {
  it('city.shellOn 0: the route says the city is coming and offers Venice', () => {
    const html = renderToStaticMarkup(createElement(CityComingSoon));
    expect(html).toContain('Lanternside is coming soon');
    expect(html).toContain('href="/play/venice"');
  });

  it('the map lists every stop as a fast-travel button and names every walkable district', () => {
    const html = renderToStaticMarkup(createElement(CityMap, { onClose: () => {}, district: 'crossroads' }));
    for (const s of CITY_STOPS) expect(html, s.id).toContain(`data-testid="city-go-${s.id}"`);
    for (const d of CITY_DISTRICTS.filter((q) => q.walkable)) expect(html, d.id).toContain(d.name);
    expect(html).toContain('you are in Crossroads Court');
    const [x, z] = labelAt(CITY_DISTRICTS.find((d) => d.id === 'crossroads')!);
    expect([x, z]).toEqual([608, 0]);
  });

  it('the quick menu opens every listed mode straight on its own page (the city is never a step in front of a game)', () => {
    const rows = quickModes().flatMap((f) => f.modes);
    expect(rows.length).toBeGreaterThan(15);
    expect(rows.map((m) => m.href)).toContain('/play/onevone');
    for (const m of rows) expect(m.href, m.key).toMatch(/^\/[a-z]/);   // the shelf's own address for each mode (MODE_INFO)
  });

  // lane/city-c2: the Play chip (city.playChip, measured inside the phone row) links through CITY_ROUTE, never a literal; no other link
  it('no page, component or nav file outside the city writes the /play/city address itself', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f) && !/\.test\./.test(f)) files.push(p); } };
    for (const root of ['app', 'components', 'lib/nav']) walk(root);
    const linkers = files.filter((f) => !f.startsWith(join('app', 'play', 'city')) && /['"`]\/play\/city/.test(readFileSync(f, 'utf8')));
    expect(linkers).toEqual([]);
  });
});
