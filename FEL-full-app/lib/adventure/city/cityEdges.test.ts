// lane/city-c6 (2026-12-16): Lanternside phase 6 — wheels and edges (docs/WORLD-LOCATIONS-SPEC.md §6 phase 6, §2.3). The five places'
// cards in step with the spec's place list; every button a real mode of the shelf, a circuit, track or venue it really has, no price;
// each place on its dark arch's slot (nothing else moves); every start grid in its own district on open ground, its ring clear of
// every other ring; nothing added to the far mesh; every ring and way back stood on and walked to; drained only under the life switch
// and still opening; the switch's 0 = today's city.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITY_PLACES } from './cityPlaces';
import { DOORS_ALL, DOORS_OFF, CITY_DOORS, type DoorsOn } from './cityDoors';
import { cityDarkArches, unbuiltPlaces } from './cityArches';
import { cityServiceDoors } from './cityServices';
import { cityArtsDoors } from './cityArts';
import { houseFixtureSpots } from './cityHouse';
import { citySportsDoors } from './citySports';   // merging lane/city-c5
import { EDGES_CARDS, EDGES_HIGHPINE_IDS, EDGES_IDS, EDGES_PLACE_IDS, edgesCardById } from './cityEdgesLinks';
import {
  EDGES_RING_GAP, EDGES_RING_SHOW_M, EDGES_ROOMS, EDGES_STOP_GAP, cityEdgesDoors, edgesDoorBoxes, edgesDoorById, edgesDrained, edgesNearOf,
  edgesRingShown, edgesRoomDoors, edgesRoomOf,
} from './cityEdges';
import { edgesNearAt, edgesNearGeometry } from './cityEdgesView';
import { SERVICE_FLAGS_OFF, serviceOpens } from './cityServiceLinks';
import { arrivalFrom, cityDoorHref, isCitySpot } from './cityReturn';
import { CITY_RING_R, CITY_STOPS, CITY_WALKUPS, cityDistrictAt, isVeniceCell, pieceAt } from './cityLayout';
import { CITY_EDGES, CITY_EDGES_HIGHPINE, CITY_EDGES_ROOMS, cityDoorsOn } from './cityUi';
import { standable, wrapCityWorld, type CityWorld } from './cityWorld';
import { farGeometry } from './cityView';
import { buildHubWorld, v1Area, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { hubHome } from '@/lib/adventure/venice/layout';
import { MODE_INFO } from '@/lib/game-data';
import { readyCourses } from '@/lib/babylon/core/RaceCourse';
import { FREERUN_TRACKS } from '@/lib/babylon/nexus/freeRunTracks';
import { readyVenues } from '@/lib/babylon/nexus/boardVenues';

const JSON_PLACES = JSON.parse(readFileSync('docs/world-locations.json', 'utf8')) as Array<{ id: string; name: string; district: string; phase: number; opens: string[]; unlock: string; interior: boolean }>;
const C4: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true };
const ON: DoorsOn = { ...C4, edges: true, edgesHighpine: true };   // every edge (Highpine's two wait on their own switch)
const LOW: DoorsOn = { ...C4, edges: true };   // the edges without Highpine's two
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

/** Is this link's circuit, track or venue a real ready one of its mode? (A bare mode link is.) */
function linkReal(href: string): boolean {
  const u = new URL(href, 'https://x'), p = u.pathname;
  const circuit = u.searchParams.get('circuit'), place = u.searchParams.get('place'), venue = u.searchParams.get('venue');
  if (circuit) return readyCourses(p === '/play/aero-aces' ? 'aero' : 'kart').some((c) => c.id === circuit);
  if (place) return p === '/play/freerun' && FREERUN_TRACKS.some((t) => t.id === place);
  if (venue) return readyVenues(p === '/play/snowboard' ? 'snow' : 'skate').some((v) => v.id === venue);
  return u.search === '';
}

describe('the cards, in step with the spec (§6 phase 6, §2.3)', () => {
  it('the five places of the brief, each with the spec\'s name, district, story gate and interior', () => {
    expect([...EDGES_PLACE_IDS].sort()).toEqual(['hb.circuit', 'hb.freight', 'hb.garage', 'hp.lift', 'sf.airfield']);
    expect(JSON_PLACES.filter((p) => p.phase === 6).map((p) => p.id).sort()).toEqual([...EDGES_PLACE_IDS].sort());   // the spec's phase 6, all of it
    for (const id of EDGES_PLACE_IDS) {
      const c = edgesCardById(id)!, p = JSON_PLACES.find((q) => q.id === id)!;
      expect([c.name, c.district], id).toEqual([p.name, p.district]);
      expect(c.unlock ? `story:${c.unlock}` : 'core', id).toBe(p.unlock);
      expect(c.room, id).toBe(p.interior);
      expect(!!c.drained, id).toBe(!!c.unlock);
      expect(CITY_PLACES.find((q) => q.id === id), id).toBeDefined();
    }
    expect(new Set(EDGES_IDS).size).toBe(EDGES_IDS.length);
  });

  it('every button opens a mode of the shelf on its own page; the places only the modes their spec card lists; no price', () => {
    for (const c of EDGES_CARDS) {
      expect(c.opens.length, c.id).toBeGreaterThan(0);
      const card = JSON_PLACES.find((p) => p.id === c.id);
      for (const o of c.opens) {
        const path = o.href.split('?')[0];
        expect(existsSync(`app${path}/page.tsx`), `${o.href} is a page`).toBe(true);
        expect(o.mode, o.href).toBeDefined();
        expect(MODE_INFO[o.mode!].href, `${c.id} ${o.mode}`).toBe(path);
        if (card) expect(card.opens, `${c.id} ${o.href}`).toContain(path);
        expect(linkReal(o.href), `${c.id} ${o.href} names a real, ready circuit, track or venue`).toBe(true);
        expect(o.label.replace(MODE_INFO[o.mode!].name, ''), o.href).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC)\b|price|free\b/i);   // the mode's own name aside (Free Run)
      }
      for (const w of [c.line, c.note ?? '', c.drained ?? '']) expect(w, c.id).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC|%)|\bad\b|sponsor/i);
      expect(serviceOpens(c, SERVICE_FLAGS_OFF).length, c.id).toBe(c.opens.length);   // no switch hides a button
    }
  });

  it('every start grid opens a route, is named [PLACEHOLDER], and every racing route with a place in the city has one', () => {
    const grids = EDGES_CARDS.filter((c) => c.grid);
    expect(grids.length).toBe(6);
    for (const g of grids) {
      expect(g.name, g.id).toMatch(/^\[PLACEHOLDER\] /);
      expect(g.opens.every((o) => /[?&](circuit|place|venue)=/.test(o.href)), g.id).toBe(true);
    }
    const linked = new Set(EDGES_CARDS.flatMap((c) => c.opens).map((o) => o.href));
    for (const id of ['harbor-run', 'stadium-oval', 'rooftop-circuit', 'alpine-descent', 'summit-climb', 'orbit-station']) expect(linked.has(`/play/velocity-kart?circuit=${id}`), id).toBe(true);
    for (const id of ['neon-rooftop', 'hydro-dam', 'freight-terminal']) expect(linked.has(`/play/freerun?place=${id}`), id).toBe(true);
  });

  it('no card names a commercial product or an outside brand; no ad', () => {
    for (const c of EDGES_CARDS) expect(`${c.name} ${c.line} ${c.note ?? ''} ${c.opens.map((o) => o.label).join(' ')}`, c.id).not.toMatch(/\b(Mario|Nintendo|Sony|Xbox|PlayStation|Forza|Gran Turismo|Red Bull|Monster|Nike|Adidas|Ferrari|Boeing|Airbus)\b/i);
  });
});

describe('where they stand', () => {
  it('city.edges and city.edgesRooms ship as measured; 0 (or absent) = today\'s city exactly', () => {
    expect([CITY_EDGES, CITY_EDGES_ROOMS, CITY_EDGES_HIGHPINE].every((v) => v === 0 || v === 1)).toBe(true);
    expect(cityDoorsOn().edges ?? false).toBe((CITY_EDGES as number) === 1);
    expect(cityDoorsOn().edgesHighpine ?? false).toBe((CITY_EDGES as number) === 1 && (CITY_EDGES_HIGHPINE as number) === 1);
    expect(cityEdgesDoors({ ...C4, edgesHighpine: true })).toEqual([]);   // Highpine's switch alone opens nothing
    expect(cityEdgesDoors(C4)).toEqual([]);
    expect(cityEdgesDoors({ ...C4, edges: false })).toEqual([]);
    expect(cityEdgesDoors(DOORS_OFF)).toEqual([]);
    expect(cityDarkArches({ ...C4, edges: false })).toEqual(cityDarkArches(C4));
    expect(farGeometry({ ...C4, edges: false }).idx.length).toBe(farGeometry(C4).idx.length);
    expect(edgesRoomDoors(C4)).toEqual([]);
  });

  it('the five places take their arches\' exact slots; every other arch, service and arts door stays', () => {
    const c4 = cityDarkArches(C4), c6 = cityDarkArches(ON), doors = cityEdgesDoors(ON).filter((d) => !d.grid);
    expect(doors.length).toBe(5);
    for (const d of doors) {
      const was = c4.find((a) => a.id === `dark.${d.id}`)!;
      expect(was, d.id).toBeDefined();
      expect([d.x, d.z, d.onWall, d.ring], d.id).toEqual([was.x, was.z, was.onWall, was.ring]);
      expect(cityDistrictAt(d.x, d.z)?.id, d.id).toBe(d.district);
    }
    expect(c6).toEqual(c4.filter((a) => !EDGES_PLACE_IDS.includes(a.id.replace(/^dark\./, ''))));
    expect(c6.some((a) => a.id === 'dark.sf.hangar')).toBe(true);   // the Hangar is phase 11: still a dark arch
    expect(unbuiltPlaces(ON).length).toBe(unbuiltPlaces(C4).length - doors.length);
    expect(cityServiceDoors(ON)).toEqual(cityServiceDoors(C4));
    expect(cityArtsDoors(ON)).toEqual(cityArtsDoors(C4));
    expect(cityEdgesDoors({ ...ON, dark: false })).toEqual(cityEdgesDoors(ON));   // the slots do not depend on the arches being drawn
    expect(cityEdgesDoors({ ...ON, arts: false, cards: false })).toEqual(cityEdgesDoors(ON));   // nor on the other phases' switches
  });

  it('without city.edgesHighpine, Highpine\'s two are not built: the Cable Car stays a dark arch, no grid there; the rest is the same', () => {
    expect([...EDGES_HIGHPINE_IDS].sort()).toEqual(['grid.highpine', 'hp.lift']);
    const low = cityEdgesDoors(LOW), all = cityEdgesDoors(ON);
    expect(low.map((d) => d.id).sort()).toEqual(all.map((d) => d.id).filter((id) => !EDGES_HIGHPINE_IDS.includes(id)).sort());
    for (const d of low) expect(d, d.id).toEqual(all.find((q) => q.id === d.id));   // nothing else moves
    expect(cityDarkArches(LOW).some((a) => a.id === 'dark.hp.lift')).toBe(true);
    expect(cityDarkArches(ON).some((a) => a.id === 'dark.hp.lift')).toBe(false);
    expect(edgesRoomDoors({ ...LOW }).map((r) => r.id)).toEqual(['hb.garage']);
    expect(farGeometry(LOW).idx.length).toBe(farGeometry(C4).idx.length);
  });

  it('every start grid stands in its own district, outside Venice, its ring clear of every other ring and every stop', () => {
    const grids = cityEdgesDoors(ON).filter((d) => d.grid);
    expect(grids.map((g) => g.id).sort()).toEqual(EDGES_CARDS.filter((c) => c.grid).map((c) => c.id).sort());   // every grid found its spot
    for (const g of grids) {
      for (const p of [g.ring, g.back, [g.x, g.z] as const]) {
        expect(cityDistrictAt(p[0], p[1])?.id, g.id).toBe(g.district);
        const k = pieceAt(p[0], p[1])!;
        expect(isVeniceCell(k[0], k[1]), g.id).toBe(false);
      }
      expect(Math.hypot(g.ring[0] - g.grid!.anchor[0], g.ring[1] - g.grid!.anchor[1]), g.id).toBeLessThanOrEqual(40);   // near where its card says
      for (const s of CITY_STOPS) expect(Math.hypot(s.at[0] - g.ring[0], s.at[1] - g.ring[1]), `${g.id} / ${s.id}`).toBeGreaterThanOrEqual(EDGES_STOP_GAP);
    }
  });

  it('the doors are the arches\' four boxes re-coloured, all open; the far mesh does not grow by one triangle', () => {
    const boxes = edgesDoorBoxes(cityEdgesDoors(ON));
    for (const b of boxes) expect(b.open, b.id).toBe(true);
    for (const id of EDGES_PLACE_IDS) expect(boxes.filter((b) => b.id.startsWith(`edges.${id}.`)).length, id).toBe(4);
    expect(boxes.some((b) => b.id.startsWith('edges.grid.'))).toBe(false);   // a grid draws nothing far
    expect(farGeometry(ON).idx.length).toBe(farGeometry(C4).idx.length);
    expect(farGeometry({ ...ON, dark: false }).idx.length).toBeGreaterThan(farGeometry({ ...C4, dark: false }).idx.length);   // CONTROL: they are in it
  });

  it('the near mesh: every walk-up draws something, all open; a phone builds only the near pieces\' (none far from them)', () => {
    const ds = cityEdgesDoors(ON);
    for (const d of ds) {
      const n = edgesNearOf(d);
      expect(n.boxes.length + n.patches.length, d.id).toBeGreaterThan(0);
      for (const b of n.boxes) expect(b.open, b.id).toBe(true);
    }
    expect(edgesNearAt(ds, 608, 300, 'mobile')).toEqual([]);
    expect(edgesNearAt(ds, 384, 454, 'mobile').map((d) => d.id)).toContain('hb.circuit');
    expect(edgesNearGeometry(edgesNearAt(ds, 384, 454, 'mobile')).idx.length).toBeGreaterThan(0);
  });
});

describe('standing, walking and coming back', () => {
  const world = worldWith(ON);
  const reached = walkFrom(world);

  it('nothing of the edges is solid: the city stands the same with the edges on or off', () => {
    const c4 = worldWith(C4);
    for (const d of cityEdgesDoors(ON)) {
      for (const dz of [-0.5, -1, -2]) expect(standable(world, d.x, d.z + dz), `${d.id} ${dz}`).toBe(standable(c4, d.x, d.z + dz));
      for (const b of edgesNearOf(d).boxes) {
        const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
        expect(standable(world, cx, cz), b.id).toBe(standable(c4, cx, cz));
      }
    }
  });

  it('every ring and its way back are open ground, reached on foot from Venice\'s court gate; the way back is outside the ring', () => {
    for (const d of cityEdgesDoors(ON)) {
      for (const [what, p] of [['ring', d.ring], ['back', d.back]] as const) {
        expect(standable(world, p[0], p[1]), `${d.id} ${what} standable`).toBe(true);
        expect(reached(p[0], p[1]), `${d.id} ${what} reached`).toBe(true);
      }
      expect(Math.hypot(d.back[0] - d.ring[0], d.back[1] - d.ring[1]), d.id).toBeGreaterThan(CITY_RING_R + 0.5);
    }
  });

  it('a grid\'s gantry and the places\' ground extras stand on open ground (no post inside a building)', () => {
    for (const d of cityEdgesDoors(ON)) {
      for (const b of edgesNearOf(d).boxes.filter((q) => (q.y0 ?? 0) === 0 && !/\.cable$/.test(q.id))) {
        const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
        expect(standable(world, cx, cz) || standable(world, cx + 0.6, cz) || standable(world, cx - 0.6, cz), `${b.id} at ${cx.toFixed(1)}, ${cz.toFixed(1)}`).toBe(true);
      }
    }
  });

  it('no two walk-up rings overlap (8.5 m apart at least), the edges\' included', () => {
    const rings: Array<[string, number, number]> = [
      ...CITY_WALKUPS.map((w) => [w.id, w.x, w.z] as [string, number, number]),
      ...CITY_DOORS.map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityDarkArches(ON).map((a) => [a.id, a.ring[0], a.ring[1]] as [string, number, number]),
      ...cityServiceDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityArtsDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...houseFixtureSpots(ON).map((s) => [s.id, s.ring[0], s.ring[1]] as [string, number, number]),
      ...citySportsDoors({ ...ON, sports: true }).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),   // lane/city-c5's
      ...cityEdgesDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...v1Spots().map((s) => [s.id, s.at[0], s.at[1]] as [string, number, number]),
    ];
    const mine = new Set(EDGES_IDS);
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
      if (!mine.has(rings[i][0]) && !mine.has(rings[j][0])) continue;   // the other lanes' own tests hold theirs
      expect(Math.hypot(rings[i][1] - rings[j][1], rings[i][2] - rings[j][2]), `${rings[i][0]} / ${rings[j][0]}`).toBeGreaterThanOrEqual(EDGES_RING_GAP);
    }
  });

  it('a door or grid opens its mode told it came from the city; coming back you stand beside it, facing it', async () => {
    const { cityArrival, citySpots, cityRings } = await import('@/lib/babylon/modes/CityMode');
    const spots = citySpots(ON);
    for (const d of cityEdgesDoors(ON)) {
      expect(isCitySpot(d.id), d.id).toBe(true);
      expect(spots.find((s) => s.id === d.id)?.at, d.id).toEqual(d.ring);
      expect(cityRings(ON).some((r) => r.id === d.id), `${d.id}: its ring is the edges view's, not the far view's`).toBe(false);
      const href = cityDoorHref(d, d.opens[0].href);
      expect(href).toMatch(new RegExp(`from=city&spot=${d.id.replace('.', '\\.')}`));
      if (d.opens[0].href.includes('?')) expect(href, d.id).toContain(d.opens[0].href.split('?')[1]);   // the circuit, track or venue survives
      expect(arrivalFrom(`?spot=${d.id}`, null)).toEqual({ kind: 'spot', spot: d.id });
      const a = cityArrival(world, `?spot=${d.id}`)!;
      expect([a.pos.x, a.pos.z], d.id).toEqual([d.back[0], d.back[1]]);
      expect(a.look, d.id).toEqual(d.face);
    }
    expect(citySpots(C4).some((s) => EDGES_IDS.includes(s.id))).toBe(false);
  });

  it('one edges ring shows at a time: the nearest within its distance; your own from its way back; none far off', () => {
    const ds = cityEdgesDoors(ON);
    for (const d of ds) {
      expect(edgesRingShown(ds, d.ring[0], d.ring[1]), d.id).toBe(d.id);
      expect(Math.hypot(d.ring[0] - d.back[0], d.ring[1] - d.back[1]), d.id).toBeLessThan(EDGES_RING_SHOW_M);
    }
    expect(edgesRingShown(ds, 608, 300)).toBeNull();
    expect(edgesRingShown(ds, 392, 454.5)).not.toBeNull();   // between the circuit and the garage: one of them, not both
  });
});

describe('drained (the story gate) and the rooms', () => {
  it('drained only under the life switch, by Chapter 3\'s flag; the core grids never; a drained door keeps every button', () => {
    expect(edgesDrained(false, () => true)).toEqual([]);
    const all = edgesDrained(true, () => true);
    expect(all.sort()).toEqual(EDGES_CARDS.filter((c) => c.unlock).map((c) => c.id).sort());
    expect(all).toEqual(expect.arrayContaining([...EDGES_PLACE_IDS]));
    expect(all).not.toContain('grid.plaza');   // a grid in the city's heart has no gate
    expect(edgesDrained(true, (f) => f !== 'chapter.ch03.done')).toEqual([]);
    const drained = cityEdgesDoors({ ...ON, edgesDrained: all });
    for (const d of drained) {
      expect(d.isDrained, d.id).toBe(all.includes(d.id));
      expect(d.opens, d.id).toEqual(edgesCardById(d.id)!.opens);   // owner pick 3: the door still opens
    }
    const lit = edgesDoorBoxes(cityEdgesDoors(ON)), dark = edgesDoorBoxes(drained);
    expect(dark.map((b) => [b.id, b.minX, b.maxZ])).toEqual(lit.map((b) => [b.id, b.minX, b.maxZ]));
    expect(dark.find((b) => b.id === 'edges.hb.circuit.opening')!.wall).not.toBe(lit.find((b) => b.id === 'edges.hb.circuit.opening')!.wall);
  });

  it('the two interiors have a room from the kit; the open-air places none; the rooms switch hands them to the controller', () => {
    expect(Object.keys(EDGES_ROOMS).sort()).toEqual(EDGES_CARDS.filter((c) => c.room).map((c) => c.id).sort());
    expect(Object.keys(EDGES_ROOMS).sort()).toEqual(['hb.garage', 'hp.lift']);
    for (const c of EDGES_CARDS) expect(!!edgesRoomOf(c.id), c.id).toBe(c.room);
    const rd = edgesRoomDoors(ON);
    expect(rd.map((r) => r.id).sort()).toEqual(['hb.garage', 'hp.lift']);
    for (const r of rd) { const d = edgesDoorById(r.id, ON)!; expect([r.back, r.face]).toEqual([d.back, d.face]); }
  });

  it('Venice\'s park is untouched: no edge or grid stands in it', () => {
    const park = v1Area();
    for (const d of cityEdgesDoors(ON)) expect(d.ring[0] > park.maxX || d.ring[0] < park.minX || d.ring[1] > park.maxZ || d.ring[1] < park.minZ, d.id).toBe(true);
  });
});
