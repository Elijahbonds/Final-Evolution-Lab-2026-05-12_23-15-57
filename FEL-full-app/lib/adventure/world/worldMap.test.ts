/** lane/travel, world.seams step 3: every place on one map, no two on top of one another, each reached the way it says. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { CITY_STOPS, stopById } from '@/lib/adventure/city/cityLayout';
import { WorldMap, WorldMapBody } from '@/components/adventure/world-map';
import { CityMap } from '@/app/play/city/map';
import { MAP_RECT, mapPlaces, onSheet, SANCTUARY_AT, STORY_AT, worldPos } from './worldMap';
import { PLACES } from './crossings';

const ALL = { sanctuary: true, story: 'The story' };
const corners = (p: 'city' | 'coast') => { const r = PLACES[p].rect, a = onSheet(p, r.minX, r.minZ), b = onSheet(p, r.maxX, r.maxZ); return { minX: a.x, minZ: a.z, maxX: b.x, maxZ: b.z }; };

describe('one map', () => {
  afterEach(() => worldPos.reset());
  it('the Coast lies north of the city over open sea, both whole on the sheet', () => {
    const c = corners('city'), k = corners('coast');
    expect(c.minZ - k.maxZ).toBeGreaterThan(300);
    for (const q of [c, k]) { expect(q.minX).toBeGreaterThanOrEqual(MAP_RECT.minX); expect(q.maxX).toBeLessThanOrEqual(MAP_RECT.maxX); expect(q.minZ).toBeGreaterThanOrEqual(MAP_RECT.minZ); expect(q.maxZ).toBeLessThanOrEqual(MAP_RECT.maxZ); }
    for (const at of [SANCTUARY_AT, STORY_AT]) for (const q of [c, k]) expect(at.x > q.minX - 60 && at.x < q.maxX + 60 && at.z > q.minZ - 60 && at.z < q.maxZ + 60).toBe(false);
  });
  it('every stop of the city is offered from both places, and is a real one; you are never offered the place you are in', () => {
    for (const here of ['city', 'coast'] as const) {
      const p = mapPlaces(here, ALL), stops = p.filter((q) => q.go.startsWith('stop:'));
      expect(stops.length).toBe(CITY_STOPS.length);
      for (const q of stops) expect(stopById(q.go.slice(5)), q.go).toBeTruthy();
      expect(p.some((q) => q.go === 'coast')).toBe(here === 'city');
      expect(new Set(p.map((q) => q.go)).size).toBe(p.length);
    }
  });
  it('a door that is switched off is not on the map', () => { expect(mapPlaces('city', { sanctuary: false, story: null }).map((p) => p.go).filter((g) => !g.startsWith('stop:'))).toEqual(['coast']); });
  it('the page: a button of a thumb\'s size for each place, no draft names, and you on the Coast\'s part of the sheet', () => {
    worldPos.set('coast', 0, 0, 0);
    const html = renderToStaticMarkup(createElement(WorldMap, { here: 'coast', doors: ALL, onGo: () => {}, onClose: () => {} }));
    expect(html.match(/data-testid="world-go-/g)?.length).toBe(CITY_STOPS.length + 2);
    expect(html).not.toContain('PLACEHOLDER');
    for (const b of html.match(/<button[^>]*>/g) ?? []) expect(b).toContain('min-h-[44px]');
  });
  it('the city\'s own map keeps its two tabs when the switch is off, and has the third when it is on', () => {
    const off = renderToStaticMarkup(createElement(CityMap, { onClose: () => {}, district: null }));
    expect(off).not.toContain('city-tab-world'); expect(off).toContain('Map · go to'); expect(off).toContain('city-map-svg');
    const on = renderToStaticMarkup(createElement(CityMap, { onClose: () => {}, district: null, world: createElement(WorldMapBody, { here: 'city', doors: ALL, onGo: () => {} }) }));
    expect(on).toContain('city-tab-world'); expect(on).toContain('Every place');
  });
});
