// lane/city-c4b (2026-12-16): Lanternside's phase 4, part B — Evolution Hall and its wings, the Nexus campus shell, the Broadcast
// House and the house screens (docs/WORLD-LOCATIONS-SPEC.md §4c, §4d, §4f "Promos and the studio", §6 phase 4), on C3's door and
// card machinery. The cards in step with the spec's place list; every page a real page with no price; /studio (HOLD) never linked,
// its benches "open soon"; each switch's 0 = the city before; every door on its dark arch's slot and every screen on open ground reached
// on foot; the far mesh inside the C2 guard; the promos FEL's own (label 'FEL', never picked by the Live tab); the chip back.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITY_PLACES } from './cityPlaces';
import { DOORS_ALL, DOORS_OFF, CITY_DOORS, type DoorsOn } from './cityDoors';
import { cityDarkArches, unbuiltPlaces } from './cityArches';
import { cityServiceDoors, serviceDoorBoxes, serviceDoorById } from './cityServices';
import {
  HOUSE_CARDS, HOUSE_IDS, PROMO_PATHS, PROMO_SURFACE_IDS, SERVICE_FLAGS_OFF, SERVICE_IDS, allHouseCards, houseCardById, serviceBackFor,
  serviceCardById, serviceOpens,
} from './cityServiceLinks';
import { arrivalFrom, cityDoorHref, isCitySpot } from './cityReturn';
import { CITY_RING_R, CITY_STOPS, CITY_WALKUPS, cityDistrictAt, stopById } from './cityLayout';
import { CITY_CARDS, CITY_NEXUS, CITY_PROMOS } from './cityUi';
import { cityPromoOpen, houseFixtureSpots } from './cityHouse';
import { standable, wrapCityWorld, type CityWorld } from './cityWorld';
import { farGeometry } from './cityView';
import { AD_SLOTS, cityPromos, pickAd, pickCityPromo } from '@/lib/stream/program-guide';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { hubHome } from '@/lib/adventure/venice/layout';

const C3: DoorsOn = { ...DOORS_ALL, services: true };
const ALL: DoorsOn = { ...C3, cards: true, nexus: true, promos: true };
const JSON_PLACES = JSON.parse(readFileSync('docs/world-locations.json', 'utf8')) as Array<{ id: string; name: string; district: string; phase: number; opens: string[] }>;
const HELD = [...readFileSync('lib/nav/reachability.test.ts', 'utf8').matchAll(/^\s*'([^']+)': 'HOLD/gm)].map((m) => m[1]);
const isHeld = (href: string) => HELD.some((h) => href === h || href.startsWith(`${h}/`));
const pageOf = (href: string) => `app${href.split('#')[0].split('?')[0]}/page.tsx`;
const worldWith = (o: DoorsOn): CityWorld => { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); return wrapCityWorld(v, o); };

/** Every 2 m cell reached on foot from Venice's court gate (cityServices.test.ts's walk). */
function walkFrom(world: CityWorld): (x: number, z: number) => boolean {
  const STEP = 2, x0 = -160, z0 = -448, nx = 672, nz = 544;
  const ok = (i: number, j: number) => standable(world, x0 + i * STEP + 1, z0 + j * STEP + 1);
  const home = hubHome('V1');
  const start = Math.floor((home.at[0] - x0) / STEP) + Math.floor((home.at[1] - z0) / STEP) * nx;
  const seen = new Uint8Array(nx * nz), q = [start];
  seen[start] = 1;
  while (q.length) {
    const c = q.pop()!, i = c % nx, j = (c - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const n = a + b * nx;
      if (seen[n] || !ok(a, b)) continue;
      seen[n] = 1; q.push(n);
    }
  }
  return (x, z) => seen[Math.floor((x - x0) / STEP) + Math.floor((z - z0) / STEP) * nx] === 1;
}

describe('the house cards, in step with the spec (§4c, §4d, §4f, §6 phase 4)', () => {
  it('every phase-4 card, Nexus and channel place of the city\'s districts has a card with its name and district', () => {
    const mine = CITY_PLACES.filter((p) => p.phase === 4 && /^(ev|nx|bc)\./.test(p.id));
    expect(HOUSE_CARDS.filter((c) => !c.id.startsWith('xr.')).map((c) => c.id).sort()).toEqual(mine.map((p) => p.id).sort());
    for (const c of HOUSE_CARDS) {
      const p = CITY_PLACES.find((q) => q.id === c.id)!;
      expect([c.name, c.district], c.id).toEqual([p.name, p.district]);
    }
    // the promo fixtures: the Tall Screen, and the billboards and stop panels as one surface per spot
    expect(HOUSE_IDS).toContain('xr.tallscreen');
    expect(PROMO_SURFACE_IDS.filter((id) => id.startsWith('xr.billboards.')).length).toBe(4);
    expect(PROMO_SURFACE_IDS.filter((id) => id.startsWith('xr.stoppanels.')).map((id) => id.split('.')[2])).toEqual(CITY_STOPS.map((s) => s.id).filter((s) => s !== 'venice'));
    // the rest of the spec's phase 4 is city-c4a's (Soundcheck Row, Venice's stage, screen and arcade, the Commons); the Voice
    // Booth Wall, the Set and the Green Room are phase 8's
    const json4 = JSON_PLACES.filter((p) => p.phase === 4 && /^(ev|nx|bc)\.|^xr\.(tallscreen|billboards|stoppanels)$/.test(p.id)).map((p) => p.id);
    for (const id of json4) expect(HOUSE_IDS.some((h) => h === id || h.startsWith(`${id}.`)), id).toBe(true);
    // the names the owner gives stay placeholders
    for (const id of ['ev.hall', 'nx.campus', 'bc.house']) expect(houseCardById(id)!.name, id).toMatch(/\[PLACEHOLDER\]$/);
  });

  it('every button opens a real page with no id in its route; no price and no clinical word on a card', () => {
    for (const c of allHouseCards()) {
      for (const o of c.opens) {
        expect(o.href, `${c.id}: no id in a door's route`).not.toMatch(/\[/);
        expect(existsSync(pageOf(o.href)), `${c.id} ${o.href}`).toBe(true);
        expect(o.label, o.href).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC)\b|price|free/i);
      }
      for (const w of [c.line, c.note ?? '', c.soon ?? '']) expect(w, c.id).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC|%)|\bclinic\b|doctor|diagnos|sponsor/i);
    }
  });

  it('Creator Cards never share a wall with the boost cards: no house card opens /cards (the Boost Counter is C3\'s)', () => {
    for (const c of allHouseCards()) for (const o of c.opens) expect(o.href.startsWith('/cards'), `${c.id} ${o.href}`).toBe(false);
    expect(serviceCardById('mk.boost')!.opens[0].href).toBe('/cards');
  });

  it('/studio is HOLD (deliberately unlinked): no house card links it or any held route; its benches say they open soon', () => {
    expect(HELD).toContain('/studio');   // the control: the list is read
    for (const c of allHouseCards()) {
      for (const o of c.opens) expect(isHeld(o.href), `${c.id} ${o.href}`).toBe(false);
      if (!serviceOpens(c, SERVICE_FLAGS_OFF).length && !c.promo) expect(c.soon, `${c.id}: never an empty card`).toBeTruthy();   // a promo surface always has its promo
    }
    for (const id of ['nx.buildfloor', 'nx.ideawall', 'nx.library', 'nx.launchpad']) {
      expect(houseCardById(id)!.opens, id).toEqual([]);
      expect(houseCardById(id)!.soon, id).toMatch(/opens? soon/);
    }
    // the doors open to all are open with every server switch closed
    for (const id of ['nx.campus', 'nx.classroom', 'nx.helpdesk', 'ev.hall', 'ev.print', 'ev.teachers', 'bc.house']) {
      expect(serviceOpens(houseCardById(id)!, SERVICE_FLAGS_OFF).length, id).toBeGreaterThan(0);
    }
    // the city page reads no Studio gate and no account role (nothing of the Studio is offered, so nothing is read)
    expect(readFileSync('app/play/city/page.tsx', 'utf8')).not.toMatch(/studio/i);
  });

  it('"Back to the city" on a page a house door or screen opened, and nowhere else', () => {
    expect(serviceBackFor('/profile/edit', '?from=city&spot=ev.print', 0, null)?.href).toBe('/play/city?spot=ev.print');
    expect(serviceBackFor('/education', '?from=city&spot=nx.classroom', 0, null)?.spot).toBe('nx.classroom');
    expect(serviceBackFor('/learn', '?from=city&spot=xr.stoppanels.market', 0, null)?.spot).toBe('xr.stoppanels.market');
    expect(serviceBackFor('/wallet', '?from=city&spot=ev.print', 0, null)).toBeNull();
    expect(serviceBackFor('/studio', '?from=city&spot=ev.print', 0, null)).toBeNull();
    expect(SERVICE_IDS.some((id) => HOUSE_IDS.includes(id))).toBe(false);
  });
});
