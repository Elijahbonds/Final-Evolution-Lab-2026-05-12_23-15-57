// lane/city-c4a (2026-12-16): Lanternside phase 4 part A — the arts and the party (docs/WORLD-LOCATIONS-SPEC.md §6 phase 4; owner card
// 2026-12-08 pick 6). The cards in step with the spec's place list; every button a real page or game, no price, no route the app does
// not have; each façade on its dark arch's slot (nothing else moves) or on Venice's seam street; the far mesh inside the C2 guard; every
// ring and way back stood on and walked to; drained only under the life switch and still opening; the switch's 0 = C3's city.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITY_PLACES } from './cityPlaces';
import { DOORS_ALL, DOORS_OFF, CITY_DOORS, type DoorsOn } from './cityDoors';
import { cityDarkArches, unbuiltPlaces } from './cityArches';
import { cityServiceDoors } from './cityServices';
import { ARTS_CARDS, ARTS_IDS, artsCardById } from './cityArtsLinks';
import { ARTS_RING_SHOW_M, ARTS_ROOMS, VENICE_ARTS, artsDoorBoxes, artsDoorById, artsDrained, artsRoomDoors, artsRoomOf, cityArtsDoors } from './cityArts';
import { SERVICE_FLAGS_OFF, serviceOpens } from './cityServiceLinks';
import { arrivalFrom, cityDoorHref, isCitySpot } from './cityReturn';
import { CITY_RING_R, CITY_WALKUPS, SEAM, cityDistrictAt } from './cityLayout';
import { CITY_ARTS, CITY_ARTS_ROOMS, cityDoorsOn } from './cityUi';
import { doorsDrained } from './cityLife';
import { standable, wrapCityWorld, type CityWorld } from './cityWorld';
import { farGeometry } from './cityView';
import { buildHubWorld, v1Area, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { hubHome } from '@/lib/adventure/venice/layout';
import { MODE_INFO } from '@/lib/game-data';

const JSON_PLACES = JSON.parse(readFileSync('docs/world-locations.json', 'utf8')) as Array<{ id: string; name: string; district: string; phase: number; opens: string[]; unlock: string; interior: boolean }>;
const C3: DoorsOn = { ...DOORS_ALL, services: true };
const ON: DoorsOn = { ...C3, arts: true };
const worldWith = (o: DoorsOn): CityWorld => { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); return wrapCityWorld(v, o); };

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

describe('the cards, in step with the spec (§3.2, §3.4, §3.5, §6 phase 4 part A)', () => {
  const MINE = ['ven.stage', 'ven.screen', 'ven.arcade', 'com.lawn', 'com.bandshell', 'com.clubhouse', 'sr.studio', 'sr.cypher', 'sr.theatre', 'sr.cinema', 'sr.records', 'sr.maker', 'sr.chair', 'sr.rooftop'];

  it('the fourteen places of the brief, each with the spec\'s name, district, story gate and interior', () => {
    expect([...ARTS_IDS].sort()).toEqual([...MINE].sort());
    for (const c of ARTS_CARDS) {
      const p = JSON_PLACES.find((q) => q.id === c.id)!;
      expect(p.phase, c.id).toBe(4);
      expect([c.name, c.district], c.id).toEqual([p.name, p.district]);
      expect(c.unlock ? `story:${c.unlock}` : 'core', c.id).toBe(p.unlock);
      expect(c.room, c.id).toBe(p.interior);
      expect(!!c.drained, c.id).toBe(!!c.unlock);   // every place with a gate says so when drained
      if (c.district !== 'venice') expect(CITY_PLACES.find((q) => q.id === c.id), c.id).toBeDefined();
    }
  });

  it('every button opens a route its spec card lists, on a page the app has; a game is a mode of the shelf; no price', () => {
    for (const c of ARTS_CARDS) {
      const card = JSON_PLACES.find((p) => p.id === c.id)!;
      expect(c.opens.length, c.id).toBeGreaterThan(0);
      for (const o of c.opens) {
        expect(card.opens, `${c.id} ${o.href}`).toContain(o.href);
        const path = o.href.split('?')[0];
        expect(existsSync(`app${path}/page.tsx`), `${o.href} is a page`).toBe(true);
        if (o.mode) {
          expect(MODE_INFO[o.mode], `${c.id} ${o.mode}`).toBeDefined();
          expect(MODE_INFO[o.mode].href, `${c.id} ${o.mode}`).toBe(path);
        }
        expect(o.label, o.href).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC)\b|price|free/i);
      }
      for (const w of [c.line, c.note ?? '', c.drained ?? '']) expect(w, c.id).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC|%)|\bad\b|sponsor/i);
    }
  });

  it('every listed route the app has is offered; a route it does not have yet is not (and is the only one left out)', () => {
    for (const c of ARTS_CARDS) {
      const card = JSON_PLACES.find((p) => p.id === c.id)!;
      for (const r of card.opens.filter((h) => h.startsWith('/'))) {
        const has = existsSync(`app${r.split('?')[0]}/page.tsx`);
        expect(c.opens.some((o) => o.href === r), `${c.id} ${r}`).toBe(has);
      }
    }
    // the two the spec names that the app does not have: the cinema's scene pack and the record shop's music discipline
    expect(existsSync('app/create/scene/page.tsx') || existsSync('app/create/music/page.tsx')).toBe(false);
  });

  it('the Homebrew Shelf is offered only while its server switch is on (its page 404s while off); the page reads the switch', () => {
    const arcade = artsCardById('ven.arcade')!;
    expect(serviceOpens(arcade, SERVICE_FLAGS_OFF).map((o) => o.href)).toEqual(['/play/brain-brawl']);
    expect(serviceOpens(arcade, { ...SERVICE_FLAGS_OFF, gbShelf: true }).map((o) => o.href)).toEqual(['/play/brain-brawl', '/play/gb-shelf']);
    expect(readFileSync('app/play/gb-shelf/page.tsx', 'utf8')).toMatch(/if \(!isBinjgbShelfEnabled\(\)\) notFound\(\);/);
    expect(readFileSync('app/play/city/page.tsx', 'utf8')).toMatch(/gbShelf: isBinjgbShelfEnabled\(\)/);
    for (const c of ARTS_CARDS) expect(serviceOpens(c, SERVICE_FLAGS_OFF).length, c.id).toBeGreaterThan(0);   // never an empty card
  });

  it('no card names a commercial product or an outside brand; [PLACEHOLDER] names stay as the spec has them', () => {
    for (const c of ARTS_CARDS) expect(`${c.name} ${c.line}`, c.id).not.toMatch(/\b(2K|NBA|Nintendo|Game ?Boy|Sony|Xbox|YouTube|Twitch|Netflix|Spotify)\b/i);
  });
});

describe('where they stand', () => {
  it('city.arts and city.artsRooms ship as measured; 0 (or absent) = C3\'s city exactly', () => {
    expect([CITY_ARTS, CITY_ARTS_ROOMS].every((v) => v === 0 || v === 1)).toBe(true);
    expect(cityDoorsOn().arts ?? false).toBe((CITY_ARTS as number) === 1);
    expect(cityArtsDoors(C3)).toEqual([]);
    expect(cityArtsDoors({ ...C3, arts: false })).toEqual([]);
    expect(cityArtsDoors(DOORS_OFF)).toEqual([]);
    expect(cityDarkArches({ ...C3, arts: false })).toEqual(cityDarkArches(C3));
    expect(farGeometry({ ...C3, arts: false }).idx.length).toBe(farGeometry(C3).idx.length);
    expect(artsRoomDoors(C3)).toEqual([]);
  });

  it('Soundcheck Row\'s and the Commons\' places take their arches\' exact slots; every other arch and every service stays', () => {
    const c3 = cityDarkArches(C3), c4 = cityDarkArches(ON), doors = cityArtsDoors(ON).filter((d) => !VENICE_ARTS[d.id]);
    expect(doors.length).toBe(11);
    for (const d of doors) {
      const was = c3.find((a) => a.id === `dark.${d.id}`)!;
      expect(was, d.id).toBeDefined();
      expect([d.x, d.z, d.onWall, d.ring], d.id).toEqual([was.x, was.z, was.onWall, was.ring]);
      expect(cityDistrictAt(d.x, d.z)?.id, d.id).toBe(d.district);
    }
    expect(c4).toEqual(c3.filter((a) => !ARTS_IDS.includes(a.id.replace(/^dark\./, ''))));
    expect(unbuiltPlaces(ON).length).toBe(unbuiltPlaces(C3).length - doors.length);
    expect(cityServiceDoors(ON)).toEqual(cityServiceDoors(C3));
    expect(cityArtsDoors({ ...ON, dark: false })).toEqual(cityArtsDoors(ON));   // the slots do not depend on the arches being drawn
  });

  it('Venice\'s three stand on the seam street out of Venice\'s park, at Venice\'s own spots\' x; Venice\'s code draws nothing there', () => {
    const park = v1Area();
    const venice = { 'ven.stage': 'stage.cypher', 'ven.screen': 'screen.night', 'ven.arcade': 'arcade.cabinets' } as const;
    for (const [id, v] of Object.entries(VENICE_ARTS)) {
      expect(v.ring[0], id).toBeGreaterThan(park.maxX + CITY_RING_R);           // outside the park (a phone's quiet rule is the park's)
      expect(v.ring[0]).toBeGreaterThanOrEqual(SEAM.minX); expect(v.ring[0]).toBeLessThanOrEqual(SEAM.maxX);
      expect(v.ring[1]).toBeGreaterThan(SEAM.minZ); expect(v.ring[1]).toBeLessThan(SEAM.maxZ);
      expect(v.back[1]).toBeGreaterThan(SEAM.minZ); expect(v.back[1]).toBeLessThan(SEAM.maxZ);
      const spot = v1Spots().find((s) => s.id === venice[id as keyof typeof venice]);
      expect(spot, `${id} is not a V1 spot: Venice's page does not draw it`).toBeUndefined();
    }
    expect(readFileSync('lib/adventure/venice/layout.ts', 'utf8')).toMatch(/id: 'stage\.cypher'.*at: \[64, -96\]/);   // Venice's own spot, untouched
  });

  it('a façade is the arch\'s four boxes re-coloured (no growth) or a few boxes, all open; the far mesh stays inside the C2 guard\'s 4,500', () => {
    const boxes = artsDoorBoxes(cityArtsDoors(ON));
    for (const b of boxes) expect(b.open, b.id).toBe(true);
    const per = (id: string) => boxes.filter((b) => b.id.startsWith(`arts.${id}.`)).length;
    for (const c of ARTS_CARDS.filter((q) => q.look === 'door' || q.look === 'stand' || q.look === 'shell')) expect(per(c.id), c.id).toBe(4);
    const off = farGeometry(DOORS_OFF).idx.length / 3, c3 = farGeometry(C3).idx.length / 3, c4 = farGeometry(ON).idx.length / 3;
    expect(c4).toBeGreaterThan(c3);   // CONTROL: the façades are in the far mesh
    expect(c4 - c3).toBeLessThanOrEqual(120);   // lane/city-c4a's share, leaving the rest of the cap to lane/city-c4b
    expect(c4 - off).toBeLessThanOrEqual(4500);
  });
});

describe('standing, walking and coming back', () => {
  const world = worldWith(ON);
  const reached = walkFrom(world);

  it('the façades are not solid: the city stands the same with the arts on or off', () => {
    const c3 = worldWith(C3);
    for (const d of cityArtsDoors(ON)) for (const dz of [-0.5, -1, -2]) expect(standable(world, d.x, d.z + dz), `${d.id} ${dz}`).toBe(standable(c3, d.x, d.z + dz));
  });

  it('every ring and its way back are open ground, reached on foot from Venice\'s court gate; the way back is outside the ring', () => {
    for (const d of cityArtsDoors(ON)) {
      for (const [what, p] of [['ring', d.ring], ['back', d.back]] as const) {
        expect(standable(world, p[0], p[1]), `${d.id} ${what} standable`).toBe(true);
        expect(reached(p[0], p[1]), `${d.id} ${what} reached`).toBe(true);
      }
      expect(Math.hypot(d.back[0] - d.ring[0], d.back[1] - d.ring[1]), d.id).toBeGreaterThan(CITY_RING_R + 0.5);
    }
  });

  it('no two walk-up rings overlap (8.5 m apart at least), the arts\' included', () => {
    const rings: Array<[string, number, number]> = [
      ...CITY_WALKUPS.map((w) => [w.id, w.x, w.z] as [string, number, number]),
      ...CITY_DOORS.map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityDarkArches(ON).map((a) => [a.id, a.ring[0], a.ring[1]] as [string, number, number]),
      ...cityServiceDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityArtsDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...v1Spots().map((s) => [s.id, s.at[0], s.at[1]] as [string, number, number]),
    ];
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
      expect(Math.hypot(rings[i][1] - rings[j][1], rings[i][2] - rings[j][2]), `${rings[i][0]} / ${rings[j][0]}`).toBeGreaterThanOrEqual(8.5);
    }
  });

  it('a door opens its page told it came from the city; coming back you stand beside it, facing it; its ring is near-only', async () => {
    const { cityArrival, citySpots, cityRings } = await import('@/lib/babylon/modes/CityMode');
    const spots = citySpots(ON), rings = cityRings(ON);
    for (const d of cityArtsDoors(ON)) {
      expect(isCitySpot(d.id), d.id).toBe(true);
      expect(spots.find((s) => s.id === d.id)?.at, d.id).toEqual(d.ring);
      expect(rings.find((r) => r.id === d.id), d.id).toEqual({ id: d.id, x: d.ring[0], z: d.ring[1] });
      expect(cityDoorHref(d, d.opens[0].href)).toMatch(new RegExp(`from=city&spot=${d.id.replace('.', '\\.')}`));
      expect(arrivalFrom(`?spot=${d.id}`, null)).toEqual({ kind: 'spot', spot: d.id });
      const a = cityArrival(world, `?spot=${d.id}`)!;
      expect([a.pos.x, a.pos.z], d.id).toEqual([d.back[0], d.back[1]]);
      expect(a.look, d.id).toEqual(d.face);
    }
    expect(citySpots(C3).some((s) => ARTS_IDS.includes(s.id))).toBe(false);
    expect(readFileSync('lib/babylon/modes/CityMode.ts', 'utf8')).toMatch(/closeRings: \{ ids: new Set\(cityArtsDoors\(doors\)\.map\(\(d\) => d\.id\)\), r: ARTS_RING_SHOW_M \}/);
  });
  it('the arts rings show only close by: your own ring from its way back, never more than three at once anywhere', () => {
    const ds = cityArtsDoors(ON);
    for (const d of ds) expect(Math.hypot(d.ring[0] - d.back[0], d.ring[1] - d.back[1]), d.id).toBeLessThan(ARTS_RING_SHOW_M - 4);
    let most = 0;
    for (let x = -200; x <= 700; x += 4) for (let z = -500; z <= 300; z += 4) most = Math.max(most, ds.filter((d) => Math.hypot(d.ring[0] - x, d.ring[1] - z) <= ARTS_RING_SHOW_M).length);
    expect(most).toBeLessThanOrEqual(3);
  });
});

describe('drained (the story gate) and the rooms', () => {
  it('drained only under the life switch, each place by its own flag; core places never; a drained door keeps every button', () => {
    expect(artsDrained(false, () => true)).toEqual([]);
    const all = artsDrained(true, () => true);
    expect(all.sort()).toEqual(['sr.cinema', 'sr.records', 'sr.rooftop', 'sr.studio', 'sr.cypher', 'sr.theatre'].sort());
    expect(artsDrained(true, (f) => f === 'chapter.ch02.done').sort()).toEqual(['sr.cinema', 'sr.rooftop', 'sr.theatre']);
    const drained = cityArtsDoors({ ...ON, artsDrained: all });
    for (const d of drained) {
      expect(d.isDrained, d.id).toBe(all.includes(d.id));
      expect(d.opens, d.id).toEqual(artsCardById(d.id)!.opens);   // owner pick 3: the door still opens
    }
    // drawn dark (the lintel grey, the opening dim) and the same boxes in the same places
    const lit = artsDoorBoxes(cityArtsDoors(ON)), dark = artsDoorBoxes(drained);
    expect(dark.map((b) => [b.id, b.minX, b.maxZ])).toEqual(lit.map((b) => [b.id, b.minX, b.maxZ]));
    expect(dark.find((b) => b.id === 'arts.sr.studio.opening')!.wall).not.toBe(lit.find((b) => b.id === 'arts.sr.studio.opening')!.wall);
    expect(dark.find((b) => b.id === 'arts.sr.maker.opening')!.wall).toBe(lit.find((b) => b.id === 'arts.sr.maker.opening')!.wall);
    expect(doorsDrained(false, null)).toBe(false);   // the gym's rule, untouched
  });

  it('the nine interiors have a room from the kit; the open-air places none; the rooms switch hands them to the controller', () => {
    expect(Object.keys(ARTS_ROOMS).sort()).toEqual(ARTS_CARDS.filter((c) => c.room).map((c) => c.id).sort());
    expect(Object.keys(ARTS_ROOMS).length).toBe(9);
    for (const c of ARTS_CARDS) expect(!!artsRoomOf(c.id), c.id).toBe(c.room);
    const rd = artsRoomDoors(ON);
    expect(rd.map((r) => r.id).sort()).toEqual(Object.keys(ARTS_ROOMS).sort());
    for (const r of rd) { const d = artsDoorById(r.id, ON)!; expect([r.back, r.face]).toEqual([d.back, d.face]); }
  });
});
