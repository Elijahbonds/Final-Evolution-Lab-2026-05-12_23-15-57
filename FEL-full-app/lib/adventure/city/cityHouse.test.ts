// lane/city-c4b (2026-12-16): Lanternside's phase 4, part B — Evolution Hall and its wings, the Nexus campus shell, the Broadcast
// House and the house screens (docs/WORLD-LOCATIONS-SPEC.md §4c, §4d, §4f "Promos and the studio", §6 phase 4), on C3's door and
// card machinery. The cards in step with the spec's place list; every page a real page with no price; /studio offered only behind the
// Studio's own gate; each switch's 0 = the city before; every door on its dark arch's slot and every screen on open ground reached
// on foot; the far mesh inside the C2 guard; the promos FEL's own (label 'FEL', never picked by the Live tab); the chip back.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITY_PLACES } from './cityPlaces';
import { DOORS_ALL, DOORS_OFF, CITY_DOORS, type DoorsOn } from './cityDoors';
import { cityDarkArches, unbuiltPlaces } from './cityArches';
import { cityServiceDoors, serviceDoorBoxes, serviceDoorById } from './cityServices';
import {
  HOUSE_CARDS, HOUSE_IDS, PROMO_PATHS, PROMO_SURFACE_IDS, SERVICE_FLAGS_OFF, SERVICE_IDS, allHouseCards, houseCardById, serviceBackFor,
  serviceCardById, serviceOpens, type ServiceFlags,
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
const STUDIO_ALL: ServiceFlags = { ...SERVICE_FLAGS_OFF, studio: true, studioSave: true, studioModes: true, studioPublish: true };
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

  it('/studio (held dark) is offered only behind the Studio\'s own gate; with it closed the room says it opens soon', () => {
    expect(HELD).toContain('/studio');   // the control: the list is read
    for (const c of allHouseCards()) {
      for (const o of c.opens) if (isHeld(o.href)) expect(o.flag, `${c.id} ${o.href}`).toMatch(/^studio/);
      const closed = serviceOpens(c, SERVICE_FLAGS_OFF);
      for (const o of closed) expect(isHeld(o.href), `${c.id} ${o.href}`).toBe(false);
      if (!closed.length && !c.promo) expect(c.soon, `${c.id}: never an empty card`).toBeTruthy();   // a promo surface always has its promo
    }
    expect(serviceOpens(houseCardById('nx.buildfloor')!, STUDIO_ALL).map((o) => o.href)).toEqual(['/studio']);
    expect(serviceOpens(houseCardById('nx.buildfloor')!, { ...SERVICE_FLAGS_OFF, studioSave: true })).toEqual([]);
    // the doors open to all are open with every gate closed
    for (const id of ['nx.campus', 'nx.classroom', 'nx.helpdesk', 'ev.hall', 'ev.print', 'ev.teachers', 'bc.house']) {
      expect(serviceOpens(houseCardById(id)!, SERVICE_FLAGS_OFF).length, id).toBeGreaterThan(0);
    }
    // the page reads the same gate the Studio's layout does: the flag, then the role from the database
    const page = readFileSync('app/play/city/page.tsx', 'utf8'), layout = readFileSync('app/studio/layout.tsx', 'utf8');
    expect(layout).toMatch(/studioAudienceOk\(prisma, userId\)/);
    expect(page).toMatch(/studio = await studioAudienceOk\(prisma, userId\)/);
    expect(page).toMatch(/studioSave: studio && isStudioCloudSaveEnabled\(\), studioModes: studio && isStudioModesEnabled\(\), studioPublish: studio && isNexusLivePublishEnabled\(\)/);
  });
});

describe('the switches: each 0 = the city before; on, the places leave their dark arches', () => {
  it('all three ship at their constants; off, nothing of the house is built and every arch is as before', () => {
    expect([CITY_CARDS, CITY_NEXUS, CITY_PROMOS].every((v) => v === 0 || v === 1)).toBe(true);
    const off = { ...C3, cards: false, nexus: false, promos: false };
    expect(cityServiceDoors(off)).toEqual(cityServiceDoors(C3));
    expect(cityServiceDoors(off).some((d) => HOUSE_IDS.includes(d.id))).toBe(false);
    expect(cityDarkArches(off)).toEqual(cityDarkArches(C3));
    expect(farGeometry(off).idx.length).toBe(farGeometry(C3).idx.length);
    expect(cityServiceDoors(DOORS_OFF)).toEqual([]);
  });

  it('each switch builds its own places only; C3\'s doors stay exactly where they were', () => {
    const c3 = cityServiceDoors(C3);
    for (const k of ['cards', 'nexus', 'promos'] as const) {
      const on = cityServiceDoors({ ...C3, [k]: true });
      expect(on.slice(0, c3.length), k).toEqual(c3);
      expect(on.slice(c3.length).map((d) => d.id), k).toEqual(allHouseCards().filter((c) => c.knob === k).map((c) => c.id));
    }
    // and with the services off, the house still stands alone
    expect(cityServiceDoors({ ...DOORS_ALL, cards: true }).map((d) => d.id)).toEqual(HOUSE_CARDS.filter((c) => c.knob === 'cards').map((c) => c.id));
  });

  it('a house place takes its dark arch\'s exact slot; every other arch stays where it was', () => {
    const before = cityDarkArches(C3), after = cityDarkArches(ALL);
    for (const d of cityServiceDoors(ALL).filter((x) => HOUSE_IDS.includes(x.id))) {
      const was = before.find((a) => a.id === `dark.${d.id}`);
      if (!was) continue;   // a promo fixture: no arch of its own
      expect([d.x, d.z, d.onWall, d.ring], d.id).toEqual([was.x, was.z, was.onWall, was.ring]);
      expect(cityDistrictAt(d.x, d.z)?.id, d.id).toBe(d.district);
    }
    const mine = new Set(HOUSE_IDS.map((id) => `dark.${id}`));
    expect(after).toEqual(before.filter((a) => !mine.has(a.id)));
    expect(unbuiltPlaces(ALL).length).toBe(unbuiltPlaces(C3).length - HOUSE_CARDS.filter((c) => before.some((a) => a.id === `dark.${c.id}`)).length);
    // every card that is a place had its arch (the fixtures had none)
    for (const c of HOUSE_CARDS) expect(before.some((a) => a.id === `dark.${c.id}`), c.id).toBe(!['xr.tallscreen', 'bc.showboard'].includes(c.id));
  });

  it('every promo fixture is placed (none left out), in its own district, the same with any switch', () => {
    const spots = houseFixtureSpots(ALL);
    expect(spots.map((s) => s.id).sort()).toEqual(['bc.showboard', 'xr.tallscreen', ...PROMO_SURFACE_IDS].sort());
    for (const s of spots) expect(cityDistrictAt(s.ring[0], s.ring[1])?.id, s.id).toBe(houseCardById(s.id)!.district);
    expect(houseFixtureSpots(C3)).toEqual(spots);
  });
});

describe('the far mesh: no draw added, inside the C2 guard', () => {
  it('everything is open boxes in the far mesh; a room that opens soon costs no triangle over its arch; under 4,500 over C1', () => {
    const doors = cityServiceDoors(ALL).filter((d) => HOUSE_IDS.includes(d.id));
    for (const b of serviceDoorBoxes(doors)) expect(b.open, b.id).toBe(true);
    const tri = (o: DoorsOn) => farGeometry(o).idx.length / 3;
    const off = tri(DOORS_OFF), c3 = tri(C3), all = tri(ALL);
    expect(all).toBeGreaterThan(c3);   // CONTROL: the house is in the far mesh
    expect(all - off).toBeLessThanOrEqual(4500);
    // the Nexus's closed rooms replace their arches box for box: the soon looks add nothing
    const per = (look: string) => doors.filter((d) => d.look === look).map((d) => serviceDoorBoxes([d]).length);
    expect(new Set(per('soon'))).toEqual(new Set([4]));
    expect(new Set(per('screen'))).toEqual(new Set([0]));
    expect(new Set(per('panel'))).toEqual(new Set([1]));
    expect(new Set(per('billboard'))).toEqual(new Set([2]));
  });
});

describe('standing, walking and coming back', () => {
  const world = worldWith(ALL);
  const reached = walkFrom(world);
  const house = cityServiceDoors(ALL).filter((d) => HOUSE_IDS.includes(d.id));

  it('nothing of the house is solid: the city stands the same with it on or off', () => {
    const c3 = worldWith(C3);
    for (const d of house) for (const [dx, dz] of [[0, 0], [0, -0.5], [0, -1], [0.5, 0], [-0.5, 0]]) {
      expect(standable(world, d.x + dx, d.z + dz), `${d.id}`).toBe(standable(c3, d.x + dx, d.z + dz));
    }
  });

  it('every ring and its way back are open ground, reached on foot from Venice\'s court gate; the way back is outside the ring', () => {
    for (const d of house) {
      for (const [what, p] of [['ring', d.ring], ['back', d.back]] as const) {
        expect(standable(world, p[0], p[1]), `${d.id} ${what} standable`).toBe(true);
        expect(reached(p[0], p[1]), `${d.id} ${what} reached`).toBe(true);
      }
      expect(Math.hypot(d.back[0] - d.ring[0], d.back[1] - d.ring[1]), d.id).toBeGreaterThan(CITY_RING_R + 0.5);
    }
  });

  it('no two walk-up rings overlap (8.5 m apart at least), and no ring sits on a stop\'s arrival point', () => {
    const rings: Array<[string, number, number]> = [
      ...CITY_WALKUPS.map((w) => [w.id, w.x, w.z] as [string, number, number]),
      ...CITY_DOORS.map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityDarkArches(ALL).map((a) => [a.id, a.ring[0], a.ring[1]] as [string, number, number]),
      ...cityServiceDoors(ALL).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...v1Spots().map((s) => [s.id, s.at[0], s.at[1]] as [string, number, number]),
    ];
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
      expect(Math.hypot(rings[i][1] - rings[j][1], rings[i][2] - rings[j][2]), `${rings[i][0]} / ${rings[j][0]}`).toBeGreaterThanOrEqual(8.5);
    }
    for (const d of house) for (const s of CITY_STOPS) expect(Math.hypot(s.at[0] - d.ring[0], s.at[1] - d.ring[1]), `${d.id} / ${s.id}`).toBeGreaterThanOrEqual(6);
  });

  it('a house door opens its page told it came from the city; coming back you stand beside it, facing it', async () => {
    const { cityArrival, citySpots, cityRings } = await import('@/lib/babylon/modes/CityMode');
    const spots = citySpots(ALL), rings = cityRings(ALL);
    for (const d of house) {
      expect(isCitySpot(d.id), d.id).toBe(true);
      expect(spots.find((s) => s.id === d.id)?.at, d.id).toEqual(d.ring);
      // a closed room that opens soon has no gold ring (as a dark arch has none); every other house place has its ring
      expect(rings.find((r) => r.id === d.id), d.id).toEqual(d.look === 'soon' ? undefined : { id: d.id, x: d.ring[0], z: d.ring[1] });
      expect(arrivalFrom(`?spot=${d.id}`, null)).toEqual({ kind: 'spot', spot: d.id });
      const a = cityArrival(world, `?spot=${d.id}`)!;
      expect([a.pos.x, a.pos.z], d.id).toEqual([d.back[0], d.back[1]]);
      expect(a.look, d.id).toEqual(d.face);
    }
    expect(citySpots(C3).some((s) => HOUSE_IDS.includes(s.id))).toBe(false);
    expect(serviceDoorById('ev.hall', C3)).toBeUndefined();
  });
});

describe('the house promos (§4f): FEL\'s own, never an ad, never picked by the Live tab', () => {
  const promos = cityPromos();

  it('the city list is house entries only, each a real page or a place of the city; no price, no outside link', () => {
    expect(promos.length).toBeGreaterThanOrEqual(4);
    for (const p of promos) {
      expect([p.label, p.placement], p.id).toEqual(['FEL', 'city']);
      expect(p.href.startsWith('/'), p.id).toBe(true);
      expect(existsSync(pageOf(p.href)), `${p.id} ${p.href}`).toBe(true);
      const at = p.href.startsWith('/play/city?') ? new URLSearchParams(p.href.split('?')[1]).get('at') : null;
      if (p.href.startsWith('/play/city')) expect(stopById(at ?? '')?.id, p.id).toBe(at);
      for (const w of [p.headline, p.cta]) expect(w, p.id).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC|%)|price|free|sponsor|\bads?\b/i);
      expect(p.href.startsWith('/cards'), p.id).toBe(false);
    }
    // only house slots ever reach the city, whatever else the guide holds
    expect(cityPromos([...AD_SLOTS, { id: 'x', placement: 'city', label: 'AD', weight: 9, headline: 'x', cta: 'x', href: '/' }]).map((p) => p.id)).toEqual(promos.map((p) => p.id));
  });

  it('"Build your Creator Card" opens the card editor, as the Live tab\'s does (program-guide.test.ts), not the boost shelf', () => {
    const card = promos.find((p) => p.headline === 'Build your Creator Card')!;
    expect(card.href).toBe('/profile/edit#card');
  });

  it('the Live tab is exactly as before: pickAd never picks a city slot', () => {
    const live = AD_SLOTS.filter((s) => s.placement !== 'city');
    for (let seed = 0; seed < 1000; seed += 3) expect(pickAd(AD_SLOTS, seed), `${seed}`).toEqual(pickAd(live, seed));
  });

  it('the chip\'s copy of the promo pages is the list\'s own; each surface shows one, the same for everyone, by the day', () => {
    const pages = [...new Set(promos.map((p) => p.href.split('#')[0]).filter((h) => !h.startsWith('/play/city')))].sort();
    expect([...PROMO_PATHS].sort()).toEqual(pages);
    const day = 20_000;
    expect(pickCityPromo(3, day)).toEqual(pickCityPromo(3, day));
    const seen = new Set<string>();
    for (let d = 0; d < 60; d++) seen.add(pickCityPromo(0, day + d)!.id);
    expect(seen.size).toBeGreaterThanOrEqual(4);   // the list turns over the days
    const round = new Set(PROMO_SURFACE_IDS.map((_, i) => pickCityPromo(i, day)!.id));
    expect(round.size).toBeGreaterThan(1);   // the screens round you differ
  });

  it('every promo surface has a promo to show, every day', () => {
    for (const c of allHouseCards().filter((x) => x.promo)) for (let d = 0; d < 14; d++) expect(cityPromoOpen(c.id, d * 86_400_000), c.id).not.toBeNull();
  });

  it('a surface\'s button: a page with the city\'s way back (its hash after the query), or a place the city walks you to', () => {
    for (let d = 0; d < 40; d++) {
      const o = cityPromoOpen('xr.billboards.square', d * 86_400_000)!;
      if (o.at) { expect(stopById(o.at)).toBeDefined(); continue; }
      const href = `${cityDoorHref({ id: 'xr.billboards.square' }, o.path)}${o.hash}`;
      expect(href).toMatch(/^\/[a-z/-]+\?from=city&spot=xr\.billboards\.square(#[a-z]+)?$/);
    }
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
