// lane/city-c3 (2026-12-15): Lanternside's phase C3 — the real services (docs/WORLD-LOCATIONS-SPEC.md §6 phase 3; owner 2026-12-07
// pick 4 "Real services"; card 2026-12-08). The cards in step with the spec's place list, every door on its dark arch's slot (nothing
// else moves), every page it opens a real page with no price in the city, every ring and way back stood on and walked to, the switch's
// 0 = C2's city, and the "Back to the city" chip only on a page a service door opened.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITY_PLACES } from './cityPlaces';
import { DOORS_ALL, DOORS_OFF, type DoorsOn } from './cityDoors';
import { cityDarkArches, unbuiltPlaces } from './cityArches';
import { BACK_OUT, cityServiceDoors, serviceDoorBoxes, serviceDoorById } from './cityServices';
import {
  SERVICE_CARDS, SERVICE_FLAGS_OFF, SERVICE_IDS, leavesServicePages, onServicePage, serviceBackFor, serviceCardById, serviceOpens,
  spendServiceMark, type MarkLike,
} from './cityServiceLinks';
import { CITY_RETURN_KEY, CITY_ROUTE, FROM_CITY } from './cityLinks';
import { CITY_RETURN_TTL_MS, arrivalFrom, cityDoorHref, cityHrefFor, isCitySpot, writeCityReturn } from './cityReturn';
import { CITY_RING_R, CITY_WALKUPS, cityDistrictAt } from './cityLayout';
import { CITY_DOORS } from './cityDoors';
import { CITY_CARDS, CITY_NEXUS, CITY_PROMOS, CITY_SERVICES, cityDoorsOn } from './cityUi';
import { CITY_EDGES, CITY_EDGES_HIGHPINE } from './cityUi';   // lane/city-c6
import { CITY_LIFE_NPCS } from './cityUi';   // lane/city-c8
import { standable, wrapCityWorld, type CityWorld } from './cityWorld';
import { farGeometry } from './cityView';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { hubHome } from '@/lib/adventure/venice/layout';

const JSON_PLACES = JSON.parse(readFileSync('docs/world-locations.json', 'utf8')) as Array<{ id: string; name: string; district: string; phase: number; opens: string[]; unlock: string }>;
const ON: DoorsOn = { ...DOORS_ALL, services: true };
const worldWith = (o: DoorsOn): CityWorld => { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); return wrapCityWorld(v, o); };
const mem = (): MarkLike & { setItem(k: string, v: string): void; m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};

/** Every 2 m cell reached on foot from Venice's court gate (city.test.ts's walk). */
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

describe('the cards, in step with the spec (§3, §6 phase 3)', () => {
  it('every phase-3 place of the city\'s districts has a card, with its name and district (Venice\'s Juice Shack is Venice\'s own)', () => {
    const phase3 = CITY_PLACES.filter((p) => p.phase === 3);
    expect(SERVICE_CARDS.map((c) => c.id)).toEqual(phase3.map((p) => p.id));
    for (const c of SERVICE_CARDS) {
      const p = phase3.find((q) => q.id === c.id)!;
      expect([c.name, c.district], c.id).toEqual([p.name, p.district]);
    }
    expect(SERVICE_CARDS.length).toBe(19);
    // the spec's phase-3 list is these nineteen and the Juice Shack, which stands in Venice (Venice's code draws its places)
    expect(JSON_PLACES.filter((p) => p.phase === 3).map((p) => p.id).filter((id) => !SERVICE_IDS.includes(id))).toEqual(['ven.juice']);
  });

  it('every button opens a route the spec card lists, on a real page of the app; the first is the card\'s first', () => {
    for (const c of SERVICE_CARDS) {
      const card = JSON_PLACES.find((p) => p.id === c.id)!;
      expect(c.opens.length, c.id).toBeGreaterThan(0);
      expect(c.opens[0].href, c.id).toBe(card.opens[0]);
      for (const o of c.opens) {
        expect(card.opens, `${c.id} ${o.href}`).toContain(o.href);
        expect(o.href, `${c.id}: no id in a door's route`).not.toMatch(/\[/);
        expect(existsSync(`app${o.href}/page.tsx`), `${o.href} is a page`).toBe(true);
        expect(o.label, o.href).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC)\b|price|free/i);   // the city never shows a price
      }
      for (const w of [c.line, c.note ?? '']) expect(w, c.id).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC|%)|\bclinic\b|doctor|diagnos/i);
    }
  });

  // the routes lib/nav/reachability.test.ts holds dark ('HOLD': /teach/motion, the owner's sign-off preview, and the like)
  const HELD = [...readFileSync('lib/nav/reachability.test.ts', 'utf8').matchAll(/^\s*'([^']+)': 'HOLD/gm)].map((m) => m[1]);

  it('no door opens a page held dark (nothing in the app may link to it)', () => {
    expect(HELD).toContain('/teach/motion');   // the control: the list is read
    for (const c of SERVICE_CARDS) for (const o of c.opens) expect(HELD.some((h) => o.href === h || o.href.startsWith(h + '/')), `${c.id} ${o.href}`).toBe(false);
  });

  it('every route the spec card lists without an id is offered, but a receipt, the coach directory (reached from their pages) and a held page', () => {
    const skipped = new Set(['/press/receipt', '/coaches', ...HELD]);
    for (const c of SERVICE_CARDS) {
      const card = JSON_PLACES.find((p) => p.id === c.id)!;
      for (const r of card.opens.filter((h) => !h.includes('[') && !skipped.has(h))) expect(c.opens.map((o) => o.href), `${c.id} ${r}`).toContain(r);
    }
  });

  it('a page that 404s while its server switch is off is offered only while it is on', () => {
    const ink = serviceCardById('xr.inkstand')!, office = serviceCardById('dl.coachoffice')!;
    expect(serviceOpens(ink, SERVICE_FLAGS_OFF).map((o) => o.href)).not.toContain('/live/schedule');
    expect(serviceOpens(ink, { ...SERVICE_FLAGS_OFF, liveSchedule: true }).map((o) => o.href)).toContain('/live/schedule');
    expect(serviceOpens(office, SERVICE_FLAGS_OFF).map((o) => o.href)).not.toContain('/coach/dashboard');
    expect(serviceOpens(office, { ...SERVICE_FLAGS_OFF, coachStore: true })[0].href).toBe('/coach/dashboard');
    for (const c of SERVICE_CARDS) expect(serviceOpens(c, SERVICE_FLAGS_OFF).length, c.id).toBeGreaterThan(0);   // never an empty card
    // the two flagged pages really are the ones that 404 while off (lib/flags.ts)
    expect(readFileSync('app/live/schedule/page.tsx', 'utf8')).toMatch(/if \(!isLiveStreamScheduleEnabled\(\)\) notFound\(\);/);
    expect(readFileSync('app/coach/dashboard/page.tsx', 'utf8')).toMatch(/if \(!isCoachStoreEnabled\(\)\) notFound\(\);/);
    expect(readFileSync('app/play/city/page.tsx', 'utf8')).toMatch(/liveSchedule: isLiveStreamScheduleEnabled\(\), coachStore: isCoachStoreEnabled\(\)/);
  });

  it('the rules the places keep are said on their cards: the Mirror is estimated engagement, the coach office is for coaches', () => {
    expect(serviceCardById('dl.recovery')!.note).toMatch(/estimated engagement/);
    expect(serviceCardById('dl.coachoffice')!.note).toMatch(/For coaches/);
    expect(serviceCardById('mk.fuel')!.line).toMatch(/never a boost/);   // no food buffs (owner card 2026-12-08, pick 7)
    expect(serviceCardById('mk.boost')!.line).toMatch(/not Creator Cards/);
  });
});

describe('the doors stand on their dark arches\' slots', () => {
  it('city.services ships 1; the live reader carries it; 0 (or absent) = no service door, every arch as in C2', () => {
    expect(CITY_SERVICES).toBe(1);
    // lane/city-c4b: the house's switches, as shipped (lane/city-c6: and the edges'). lane/city-flip: the shipped switches EXACTLY, the
    // arts, the sports and Highpine's edges now among them (the Nexus stays 0) (measured inside the city phone row; FEEL-PANEL.md "city-flip")
    expect([CITY_CARDS, CITY_NEXUS, CITY_PROMOS, CITY_EDGES, CITY_EDGES_HIGHPINE, CITY_LIFE_NPCS]).toEqual([1, 1, 1, 1, 1, 1]);   // lane/city-c8: and the life   // lane/city-finish: the Nexus ships 1 (FEEL-PANEL.md "city-finish")
    expect(cityDoorsOn()).toEqual({ ...ON, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, life: true, stormside: true, home: true });   // lane/city-finish: Stormside ships 1 (the owner's card c-storm); lane/world-on: your home too (the owner, 2026-12-29); the street of templates waits at 0 (2026-12-30, a phone's cost)
    expect(cityServiceDoors(DOORS_ALL)).toEqual([]);
    expect(cityServiceDoors({ ...DOORS_ALL, services: false })).toEqual([]);
    expect(cityServiceDoors(DOORS_OFF)).toEqual([]);
    expect(cityDarkArches({ ...DOORS_ALL, services: false })).toEqual(cityDarkArches(DOORS_ALL));
    expect(farGeometry({ ...DOORS_ALL, services: false }).idx.length).toBe(farGeometry(DOORS_ALL).idx.length);
  });

  it('each service takes its arch\'s exact slot; every other arch stays where it was', () => {
    const c2 = cityDarkArches(DOORS_ALL), c3 = cityDarkArches(ON), doors = cityServiceDoors(ON);
    expect(doors.map((d) => d.id)).toEqual(SERVICE_IDS);
    for (const d of doors) {
      const was = c2.find((a) => a.id === `dark.${d.id}`)!;
      expect([d.x, d.z, d.onWall, d.ring], d.id).toEqual([was.x, was.z, was.onWall, was.ring]);
      expect(cityDistrictAt(d.x, d.z)?.id, d.id).toBe(d.district);
    }
    expect(c3).toEqual(c2.filter((a) => !SERVICE_IDS.includes(a.id.replace(/^dark\./, ''))));
    expect(unbuiltPlaces(ON).length).toBe(unbuiltPlaces(DOORS_ALL).length - SERVICE_IDS.length);
    // the arches' slots do not depend on whether they are drawn: the services stand with city.darkArches off too
    expect(cityServiceDoors({ ...ON, dark: false })).toEqual(doors);
    expect(cityDarkArches({ ...ON, dark: false }).filter((a) => a.kind === 'place')).toEqual([]);
  });

  it('a façade is a few boxes, all open (never solid), in the far mesh: within the C2 guard\'s 4,500 triangles', () => {
    const boxes = serviceDoorBoxes(cityServiceDoors(ON));
    for (const b of boxes) expect(b.open, b.id).toBe(true);
    const per = (look: 'door' | 'stand') => boxes.filter((b) => SERVICE_CARDS.some((c) => c.look === look && b.id.startsWith(`svc.${c.id}.`))).length / SERVICE_CARDS.filter((c) => c.look === look).length;
    expect([per('door'), per('stand')]).toEqual([6, 5]);
    const off = farGeometry(DOORS_OFF).idx.length / 3, c2 = farGeometry(DOORS_ALL).idx.length / 3, c3 = farGeometry(ON).idx.length / 3;
    expect(c3).toBeGreaterThan(c2);   // CONTROL: the façades are in the far mesh
    expect(c3 - off).toBeLessThanOrEqual(4500);
  });
});

describe('standing, walking and coming back', () => {
  const world = worldWith(ON);
  const reached = walkFrom(world);

  it('the façades are not solid: the city stands the same with the services on or off', () => {
    const c2 = worldWith(DOORS_ALL);
    for (const d of cityServiceDoors(ON)) for (const dz of [-0.5, -1, -2]) {
      expect(standable(world, d.x, d.z + dz), `${d.id} ${dz}`).toBe(standable(c2, d.x, d.z + dz));
    }
  });

  it('every ring and its way back are open ground, reached on foot from Venice\'s court gate; the way back is outside the ring', () => {
    for (const d of cityServiceDoors(ON)) {
      for (const [what, p] of [['ring', d.ring], ['back', d.back]] as const) {
        expect(standable(world, p[0], p[1]), `${d.id} ${what} standable`).toBe(true);
        expect(reached(p[0], p[1]), `${d.id} ${what} reached`).toBe(true);
      }
      expect(Math.hypot(d.back[0] - d.ring[0], d.back[1] - d.ring[1]), d.id).toBeGreaterThan(CITY_RING_R + 0.5);
      expect(BACK_OUT.some(([dx, dz]) => d.back[0] === d.x + dx && d.back[1] === d.z - dz), d.id).toBe(true);   // a clear spot was found, never the fallback
    }
  });

  it('no two walk-up rings overlap (each is 4 m; 8.5 m apart at least), the services\' included', () => {
    const rings: Array<[string, number, number]> = [
      ...CITY_WALKUPS.map((w) => [w.id, w.x, w.z] as [string, number, number]),
      ...CITY_DOORS.map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityDarkArches(ON).map((a) => [a.id, a.ring[0], a.ring[1]] as [string, number, number]),
      ...cityServiceDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...v1Spots().map((s) => [s.id, s.at[0], s.at[1]] as [string, number, number]),
    ];
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
      expect(Math.hypot(rings[i][1] - rings[j][1], rings[i][2] - rings[j][2]), `${rings[i][0]} / ${rings[j][0]}`).toBeGreaterThanOrEqual(8.5);
    }
  });

  it('a door opens its page told it came from the city; coming back you stand beside it, facing it', async () => {
    const { cityArrival, citySpots, cityRings } = await import('@/lib/babylon/modes/CityMode');
    const spots = citySpots(ON), rings = cityRings(ON);
    for (const d of cityServiceDoors(ON)) {
      expect(isCitySpot(d.id), d.id).toBe(true);
      expect(spots.find((s) => s.id === d.id)?.at, d.id).toEqual(d.ring);
      expect(rings.find((r) => r.id === d.id), d.id).toEqual({ id: d.id, x: d.ring[0], z: d.ring[1] });
      expect(cityDoorHref(d, d.opens[0].href)).toBe(`${d.opens[0].href}?from=city&spot=${d.id}`);
      expect(arrivalFrom(`?spot=${d.id}`, null)).toEqual({ kind: 'spot', spot: d.id });
      const a = cityArrival(world, `?spot=${d.id}`)!;
      expect([a.pos.x, a.pos.z], d.id).toEqual([d.back[0], d.back[1]]);
      expect(a.look, d.id).toEqual(d.face);
    }
    expect(citySpots(DOORS_ALL).some((s) => SERVICE_IDS.includes(s.id))).toBe(false);
    expect(serviceDoorById('mk.store', DOORS_ALL)).toBeUndefined();
  });
});

describe('"Back to the city" (§5.4 step 5): only on a page a service door opened', () => {
  const NOW = 1_000_000_000;

  it('the lean module\'s constants are the city\'s own', () => {
    const src = readFileSync('lib/adventure/city/cityServiceLinks.ts', 'utf8');
    expect(src).not.toMatch(/^import /m);
    expect(src).toContain(`const ROUTE = '${CITY_ROUTE}';`);
    expect(src).toContain(`const FROM = '${FROM_CITY}';`);
    expect(src).toContain(`const RETURN_KEY = '${CITY_RETURN_KEY}';`);
    expect(src).toMatch(/const TTL_MS = 3 \* 60 \* 60 \* 1000;/);
    expect(3 * 60 * 60 * 1000).toBe(CITY_RETURN_TTL_MS);
  });

  it('from the query: the door\'s own pages only; a game door, an arch, an unknown spot or another page get nothing', () => {
    expect(serviceBackFor('/market', '?from=city&spot=mk.bazaar', NOW, null)).toEqual({ href: cityHrefFor('mk.bazaar'), spot: 'mk.bazaar', name: 'The Bazaar' });
    expect(serviceBackFor('/shop/shards', '?from=city&spot=mk.store', NOW, null)?.href).toBe('/play/city?spot=mk.store');
    expect(serviceBackFor('/press/some-book', '?from=city&spot=mk.press', NOW, null)?.spot).toBe('mk.press');   // a page under /press
    for (const [path, q] of [
      ['/market', ''], ['/market', '?from=venice&spot=mk.bazaar'], ['/market', '?from=city&spot=com.courts'], ['/market', '?from=city&spot=dark.mk.bazaar'],
      ['/wallet', '?from=city&spot=mk.bazaar'], ['/marketing', '?from=city&spot=mk.bazaar'], ['/play/city', '?from=city&spot=mk.bazaar'],
      ['/login', '?from=city&spot=mk.bazaar'],
    ] as const) expect(serviceBackFor(path, q, NOW, null), `${path}${q}`).toBeNull();
  });

  it('from the mark (a sign-in in between drops the query): fresh, a service door, on its pages; spent when you leave them', () => {
    const s = mem();
    writeCityReturn('mk.ledger', cityDoorHref({ id: 'mk.ledger' }, '/wallet'), NOW, s as never);
    expect(serviceBackFor('/wallet', '', NOW + 60_000, s)?.spot).toBe('mk.ledger');
    expect(serviceBackFor('/wallet', '', NOW + CITY_RETURN_TTL_MS + 1, s)).toBeNull();   // stale
    expect(serviceBackFor('/wallet', '', NOW - 1, s)).toBeNull();                         // from the future
    expect(leavesServicePages('/login', s)).toBe(false);      // the gate's sign-in keeps it
    expect(leavesServicePages('/wallet/history', s)).toBe(false);
    expect(leavesServicePages('/play', s)).toBe(true);        // a menu: the mark is spent
    expect(leavesServicePages('/play/city', s)).toBe(true);   // back in the city: spent
    spendServiceMark(s);
    expect(s.m.has(CITY_RETURN_KEY)).toBe(false);
    // a game door's mark is never spent here: its end screen reads it
    writeCityReturn('com.courts', '/play/threevthree?from=city&spot=com.courts', NOW, s as never);
    expect(leavesServicePages('/play/threevthree', s)).toBe(false);
    spendServiceMark(s);
    expect(s.m.has(CITY_RETURN_KEY)).toBe(true);
    expect(serviceBackFor('/play/threevthree', '', NOW, s)).toBeNull();
    s.setItem(CITY_RETURN_KEY, '{not json');
    expect(serviceBackFor('/wallet', '', NOW, s)).toBeNull();
  });

  it('a door\'s pages are its routes and the pages under them, never a route that merely starts the same', () => {
    const c = serviceCardById('mk.bazaar')!;
    expect([onServicePage(c, '/market'), onServicePage(c, '/market/'), onServicePage(c, '/Market/item-1'), onServicePage(c, '/marketing')]).toEqual([true, true, true, false]);
  });

  it('the chip is one commented line in the root layout, lean (no world code in every page\'s bundle), behind city.services', () => {
    const layout = readFileSync('app/layout.tsx', 'utf8');
    expect(layout.match(/<CityBackChip \/>/g)?.length).toBe(1);
    const chip = readFileSync('components/shell/city-back-chip.tsx', 'utf8');
    const imports = [...chip.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
    // '@/lib/i18n': the shell's message seam (tests/i18n-ratchet.test.ts: components/shell keeps its words in messages/en/shell.json);
    // the tab bar already brings it into every page, so the chip adds nothing to the bundle with it
    expect(imports).toEqual(['next/link', '@/lib/i18n', 'next/navigation', 'react', 'lucide-react', '@/lib/adventure/city/cityServiceLinks']);
    expect(chip).toMatch(/import\('@\/lib\/feel-panel\/feel'\)\.then\(\(m\) => \{ if \(live && m\.feel\('city\.services', CITY_SERVICES_DEF\) >= 0\.5\) setBack\(b\); \}\)/);
    expect(chip).toContain('serviceBackFor(pathname, window.location.search, Date.now(), store)');
  });

  it('the city opens a service page directly (its own gate decides), with its return mark and the way back in history', () => {
    const stage = readFileSync('app/play/city/stage.tsx', 'utf8');
    expect(stage).toMatch(/const openService = \(href: string \| undefined = svcOpens\[0\]\?\.href\) => \{\s*if \(!spot \|\| !href \|\| !cityPageOpen\(href\)\) return;\s*writeCityReturn\(spot\.id, href, Date\.now\(\)\);\s*markBack\(spot\.id\);\s*router\.push\(href\);/);
    // TEST CHANGED (owner, decision card 2026-12-26: "Show 'Opens soon'"): the opener now also refuses a page in a closed room
    // (was `if (!spot || !href) return;`), and the buttons are the card's OPEN pages (was `serviceOpens(svc, flags).map(...)`); the
    // closed ones are drawn as lines (tests/quality/city-closed-doors.test.tsx).
    expect(stage).toMatch(/const svcSplit = cityOpensSplit\(svc \? serviceOpens\(svc, flags\) : \[\]\);/);
    expect(stage).toMatch(/svcSplit\.open\.map\(\(o\) => \(\{ key: o\.href, label: o\.label, href: cityDoorHref\(svc, o\.href\) \}\)\)/);
  });
});
