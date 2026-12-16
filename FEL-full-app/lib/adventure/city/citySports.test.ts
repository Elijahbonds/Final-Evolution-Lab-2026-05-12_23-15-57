// lane/city-c5 (2026-12-16): Lanternside phase 5 — sports grounds and the fighting quarter (docs/WORLD-LOCATIONS-SPEC.md §6 phase 5).
// The cards in step with the spec's place list; every button an existing page or game, with a query only the mode already reads; no
// price; each non-Venice door on its dark arch's slot (nothing else moves) and drawn on the arch's own boxes (the far mesh does not
// grow: it is at its shared cap); Venice's ten on the seam street, drawn near-only; every ring and way back stood on and walked to;
// one ring shown at a time; drained only under the life switch and still opening; the switch's 0 = today's city.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITY_PLACES } from './cityPlaces';
import { DOORS_ALL, DOORS_OFF, CITY_DOORS, type DoorsOn } from './cityDoors';
import { cityDarkArches, unbuiltPlaces } from './cityArches';
import { cityServiceDoors } from './cityServices';
import { cityArtsDoors, VENICE_ARTS } from './cityArts';
import { SPORTS_CARDS, SPORTS_CITY_IDS, SPORTS_IDS, sportsCardById } from './citySportsLinks';
import { SPORTS_RING_SHOW_M, SPORTS_ROOMS, VENICE_SPORTS, citySportsDoors, sportsDoorBoxes, sportsDoorById, sportsDrained, sportsNearOf, sportsRoomDoors, sportsRoomOf } from './citySports';
import { sportsNearAt, sportsNearGeometry, sportsRingShown } from './citySportsView';
import { SERVICE_FLAGS_OFF, serviceOpens } from './cityServiceLinks';
import { arrivalFrom, cityDoorHref, isCitySpot } from './cityReturn';
import { CITY_RING_R, CITY_WALKUPS, SEAM, cityDistrictAt } from './cityLayout';
import { CITY_SPORTS, CITY_SPORTS_ROOMS, cityDoorsOn } from './cityUi';
import { standable, wrapCityWorld, type CityWorld } from './cityWorld';
import { farGeometry } from './cityView';
import { ROOM_MAX_TRIS, roomTris } from './interior/roomKit';
import { buildHubWorld, v1Area, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { hubHome } from '@/lib/adventure/venice/layout';
import { MODE_INFO } from '@/lib/game-data';
import { PLACE_LOOKS } from '@/lib/babylon/nexus/placeLooks';
import { arenasFor, type CombatModeId } from '@/lib/babylon/combat/arenas';
import { COURT_LOCATION_IDS } from '@/lib/babylon/nexus/courtLocations';

const JSON_PLACES = JSON.parse(readFileSync('docs/world-locations.json', 'utf8')) as Array<{ id: string; name: string; district: string; phase: number; opens: string[]; unlock: string; interior: boolean }>;
/** Every switch of phases 2–4 on (the most crowded city), and the sports on top. */
const C4: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true };
const ON: DoorsOn = { ...C4, sports: true };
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

describe('the cards, in step with the spec (§3.2, §3.4, §3.8, §3.9, §6 phase 5)', () => {
  const MINE = ['ven.skate', 'ven.break', 'ven.nets', 'ven.bowl', 'ven.pitch', 'ven.paddle', 'ven.bikepath', 'ven.ring', 'ven.weights', 'ven.sandlot',
    'fh.arena', 'fh.stadium', 'fh.ballpark', 'fh.clay', 'fh.banners', 'cs.dojo', 'cs.ringhall', 'cs.cage', 'cs.yard', 'cs.canopy', 'com.green'];

  it('the twenty-one places of the brief, each with the spec\'s name, district, story gate and interior', () => {
    expect([...SPORTS_IDS].sort()).toEqual([...MINE].sort());
    expect(JSON_PLACES.filter((p) => p.phase === 5).map((p) => p.id).sort()).toEqual([...MINE].sort());
    for (const c of SPORTS_CARDS) {
      const p = JSON_PLACES.find((q) => q.id === c.id)!;
      expect([c.name, c.district], c.id).toEqual([p.name, p.district]);
      expect(c.unlock ? `story:${c.unlock}` : 'core', c.id).toBe(p.unlock);
      expect(c.room, c.id).toBe(p.interior);
      expect(!!c.drained, c.id).toBe(!!c.unlock);
      if (c.district !== 'venice') expect(CITY_PLACES.find((q) => q.id === c.id), c.id).toBeDefined();
    }
  });

  it('every button opens an existing page the app has (a game: a mode of the shelf at its own route); no price', () => {
    for (const c of SPORTS_CARDS) {
      expect(c.opens.length, c.id).toBeGreaterThan(0);
      for (const o of c.opens) {
        const path = o.href.split('?')[0];
        expect(existsSync(`app${path}/page.tsx`), `${o.href} is a page`).toBe(true);
        if (o.mode) {
          expect(MODE_INFO[o.mode], `${c.id} ${o.mode}`).toBeDefined();
          expect(MODE_INFO[o.mode].href, `${c.id} ${o.mode}`).toBe(path);
        }
        expect(o.label, o.href).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC)\b|price|free/i);
      }
      for (const w of [c.line, c.note ?? '', c.drained ?? '']) expect(w, c.id).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC|%)|\bad\b|sponsor/i);
      expect(serviceOpens(c, SERVICE_FLAGS_OFF).length, c.id).toBeGreaterThan(0);   // never an empty card
    }
  });

  it('a query is one the mode already reads, with a value it knows (a place look, a combat arena, a court location)', () => {
    for (const o of SPORTS_CARDS.flatMap((c) => c.opens)) {
      const [path, q = ''] = o.href.split('?');
      const mode = path.replace('/play/', '');
      for (const [k, v] of new URLSearchParams(q)) {
        if (k === 'place') expect((PLACE_LOOKS[mode === 'soccer' ? 'penalty' : mode] ?? []).map((l) => l.id), o.href).toContain(v);
        else if (k === 'arena') expect(arenasFor((mode === 'karate-vs' ? 'karate_vs' : mode) as CombatModeId).map((a) => a.id), o.href).toContain(v);
        else if (k === 'location') expect([...COURT_LOCATION_IDS], o.href).toContain(v);
        else throw new Error(`${o.href}: ${k} is not a query this lane may add`);
      }
    }
  });

  it('the combat cards say each fight keeps its own gate; the city adds none and loosens none (it links the page, the page decides)', () => {
    const fights = SPORTS_CARDS.filter((c) => c.opens.some((o) => /karate|mixedcombat|duel|showdown/.test(o.href)));
    expect(fights.length).toBeGreaterThan(0);
    for (const c of fights.filter((q) => q.id === 'ven.ring' || q.id === 'cs.dojo')) expect(c.note, c.id).toMatch(/own sign-in and age rules/);
    const src = (readFileSync('lib/adventure/city/citySports.ts', 'utf8') + readFileSync('lib/adventure/city/citySportsLinks.ts', 'utf8')).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');   // the code, not its comments
    expect(src).not.toMatch(/birth|dob|isAdult|ageGate|age_gate/i);
  });

  it('no card names a commercial product or an outside brand; Physics Arena is a door only', () => {
    for (const c of SPORTS_CARDS) expect(`${c.name} ${c.line} ${c.opens.map((o) => o.label).join(' ')}`, c.id).not.toMatch(/\b(2K|NBA|NFL|FIFA|UFC|WWE|Nintendo|Sony|Xbox|YouTube|Twitch|Netflix|Spotify|Nike|Adidas)\b/i);
  });
});

describe('where they stand', () => {
  it('city.sports and city.sportsRooms ship as measured; 0 (or absent) = today\'s city exactly', () => {
    expect([CITY_SPORTS, CITY_SPORTS_ROOMS].every((v) => v === 0 || v === 1)).toBe(true);
    expect(cityDoorsOn().sports ?? false).toBe((CITY_SPORTS as number) === 1);
    expect(citySportsDoors(C4)).toEqual([]);
    expect(citySportsDoors({ ...C4, sports: false })).toEqual([]);
    expect(citySportsDoors(DOORS_OFF)).toEqual([]);
    expect(cityDarkArches({ ...C4, sports: false })).toEqual(cityDarkArches(C4));
    expect(farGeometry({ ...C4, sports: false }).idx.length).toBe(farGeometry(C4).idx.length);
    expect(sportsRoomDoors(C4)).toEqual([]);
  });

  it('the eleven non-Venice places take their arches\' exact slots; every other arch, service and arts door stays', () => {
    const c4 = cityDarkArches(C4), c5 = cityDarkArches(ON), doors = citySportsDoors(ON).filter((d) => !VENICE_SPORTS[d.id]);
    expect(doors.map((d) => d.id).sort()).toEqual([...SPORTS_CITY_IDS].sort());
    for (const d of doors) {
      const was = c4.find((a) => a.id === `dark.${d.id}`)!;
      expect(was, d.id).toBeDefined();
      expect([d.x, d.z, d.onWall, d.ring], d.id).toEqual([was.x, was.z, was.onWall, was.ring]);
      expect(cityDistrictAt(d.x, d.z)?.id, d.id).toBe(d.district);
    }
    expect(c5).toEqual(c4.filter((a) => !SPORTS_IDS.includes(a.id.replace(/^dark\./, ''))));
    expect(unbuiltPlaces(ON).length).toBe(unbuiltPlaces(C4).length - doors.length);
    expect(cityServiceDoors(ON)).toEqual(cityServiceDoors(C4));
    expect(cityArtsDoors(ON)).toEqual(cityArtsDoors(C4));
    expect(citySportsDoors({ ...ON, dark: false })).toEqual(citySportsDoors(ON));   // the slots do not depend on the arches being drawn
    expect(citySportsDoors({ ...ON, arts: false, services: false, cards: false, nexus: false, promos: false })).toEqual(citySportsDoors(ON));
  });

  it('Venice\'s ten stand on the seam street out of Venice\'s park, clear of C4a\'s stage, screen and arcade', () => {
    const park = v1Area();
    const ven = citySportsDoors(ON).filter((d) => VENICE_SPORTS[d.id]);
    expect(ven.length).toBe(10);
    for (const d of ven) {
      expect(d.ring[0] - CITY_RING_R, d.id).toBeGreaterThan(park.maxX);   // outside the park (a phone's quiet rule is the park's)
      expect(d.ring[0]).toBeGreaterThanOrEqual(SEAM.minX); expect(d.ring[0]).toBeLessThanOrEqual(SEAM.maxX);
      for (const p of [d.ring, d.back]) { expect(p[1], d.id).toBeGreaterThan(SEAM.minZ); expect(p[1], d.id).toBeLessThan(SEAM.maxZ); }
      // its stand and prop off the street, beside (never on) C4a's three
      for (const b of sportsNearOf(d).boxes) {
        expect(d.side === 1 ? b.maxZ <= SEAM.minZ + 0.01 : b.minZ >= SEAM.maxZ - 0.01, b.id).toBe(true);
        for (const a of Object.values(VENICE_ARTS)) expect(Math.abs((b.minX + b.maxX) / 2 - a.x) > 8 || Math.sign(a.z - (SEAM.minZ + SEAM.maxZ) / 2) !== -d.side, `${b.id} / ${a.x}`).toBe(true);
      }
    }
  });

  it('the far mesh: each door is its arch\'s four boxes re-coloured, so the far mesh does not grow (it is at the shared cap)', () => {
    const boxes = sportsDoorBoxes(citySportsDoors(ON));
    for (const b of boxes) expect(b.open, b.id).toBe(true);
    for (const id of SPORTS_CITY_IDS) expect(boxes.filter((b) => b.id.startsWith(`sports.${id}`)).length, id).toBe(4);
    expect(boxes.some((b) => b.id.startsWith('sports.ven.'))).toBe(false);   // Venice's ten: near-only
    const c4 = farGeometry(C4).idx.length / 3, c5 = farGeometry(ON).idx.length / 3, off = farGeometry(DOORS_OFF).idx.length / 3;
    expect(c5).toBeLessThanOrEqual(c4);
    expect(c5 - off).toBeLessThanOrEqual(4500);
    // CONTROL: the doors are in the far mesh (without the dark arches it would be smaller by exactly their boxes)
    expect(farGeometry({ ...ON, dark: false }).idx.length / 3).toBeGreaterThan(farGeometry({ ...C4, dark: false }).idx.length / 3);
  });

  it('the near mesh: a few boxes a place, all open; only the near pieces\' places, small in triangles', () => {
    const ds = citySportsDoors(ON);
    for (const d of ds) {
      const n = sportsNearOf(d);
      for (const b of n.boxes) expect(b.open, b.id).toBe(true);
      expect(n.boxes.length, d.id).toBeLessThanOrEqual(8);
      if (d.side) expect(n.boxes.length, d.id).toBeGreaterThanOrEqual(5);   // a Venice spot: its stand and its prop
    }
    const all = sportsNearGeometry(ds).idx.length / 3;
    expect(all).toBeLessThanOrEqual(1200);
    // a phone at the seam street holds Venice's ten and nothing of Cedar Steps or Floodlight Hill
    const seam = sportsNearAt(ds, 100, -20, 'mobile').map((d) => d.id);
    for (const id of Object.keys(VENICE_SPORTS)) expect(seam, id).toContain(id);
    expect(seam.some((id) => id.startsWith('fh.') || id.startsWith('cs.'))).toBe(false);
    expect(sportsNearAt(ds, 608, -192, 'mobile').some((d) => d.id.startsWith('ven.'))).toBe(false);
  });
});

describe('standing, walking and coming back', () => {
  const world = worldWith(ON);
  const reached = walkFrom(world);

  it('the façades are not solid: the city stands the same with the sports on or off', () => {
    const c4 = worldWith(C4);
    for (const d of citySportsDoors(ON)) for (const dz of [-0.5, -1, -2, 0.5, 1, 2]) expect(standable(world, d.x, d.z + dz), `${d.id} ${dz}`).toBe(standable(c4, d.x, d.z + dz));
  });

  it('every ring and its way back are open ground, reached on foot from Venice\'s court gate; the way back is outside the ring', () => {
    for (const d of citySportsDoors(ON)) {
      for (const [what, p] of [['ring', d.ring], ['back', d.back]] as const) {
        expect(standable(world, p[0], p[1]), `${d.id} ${what} standable`).toBe(true);
        expect(reached(p[0], p[1]), `${d.id} ${what} reached`).toBe(true);
      }
      expect(Math.hypot(d.back[0] - d.ring[0], d.back[1] - d.ring[1]), d.id).toBeGreaterThan(CITY_RING_R + 0.5);
    }
  });

  it('no two walk-up rings overlap (8.5 m apart at least), and no way back stands in another ring', () => {
    const rings: Array<[string, number, number]> = [
      ...CITY_WALKUPS.map((w) => [w.id, w.x, w.z] as [string, number, number]),
      ...CITY_DOORS.map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityDarkArches(ON).map((a) => [a.id, a.ring[0], a.ring[1]] as [string, number, number]),
      ...cityServiceDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityArtsDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...citySportsDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...v1Spots().map((s) => [s.id, s.at[0], s.at[1]] as [string, number, number]),
    ];
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
      expect(Math.hypot(rings[i][1] - rings[j][1], rings[i][2] - rings[j][2]), `${rings[i][0]} / ${rings[j][0]}`).toBeGreaterThanOrEqual(8.5);
    }
    for (const d of citySportsDoors(ON)) for (const r of rings) if (r[0] !== d.id) expect(Math.hypot(d.back[0] - r[1], d.back[1] - r[2]), `${d.id} back / ${r[0]}`).toBeGreaterThan(CITY_RING_R + 0.5);
  });

  it('a door opens its page told it came from the city; coming back you stand beside it, facing it', async () => {
    const { cityArrival, citySpots, cityRings } = await import('@/lib/babylon/modes/CityMode');
    const spots = citySpots(ON), rings = cityRings(ON);
    for (const d of citySportsDoors(ON)) {
      expect(isCitySpot(d.id), d.id).toBe(true);
      expect(spots.find((s) => s.id === d.id)?.at, d.id).toEqual(d.ring);
      expect(rings.find((r) => r.id === d.id), `${d.id}: its ring is the sports view's (one at a time), not the city view's`).toBeUndefined();
      expect(cityDoorHref(d, d.opens[0].href)).toMatch(new RegExp(`from=city&spot=${d.id.replace('.', '\\.')}`));
      expect(arrivalFrom(`?spot=${d.id}`, null)).toEqual({ kind: 'spot', spot: d.id });
      const a = cityArrival(world, `?spot=${d.id}`)!;
      expect([a.pos.x, a.pos.z], d.id).toEqual([d.back[0], d.back[1]]);
      expect(a.look, d.id).toEqual(d.face);
    }
    expect(citySpots(C4).some((s) => SPORTS_IDS.includes(s.id))).toBe(false);
  });

  it('one sports ring at most is shown, anywhere: your own from its way back, and only within its distance', () => {
    const ds = citySportsDoors(ON);
    for (const d of ds) expect(sportsRingShown(ds, d.back[0], d.back[1]), d.id).toBe(d.id);
    for (const d of ds) expect(sportsRingShown(ds, d.ring[0], d.ring[1]), d.id).toBe(d.id);
    expect(sportsRingShown(ds, 608, -100)).toBeNull();
    const view = readFileSync('lib/adventure/city/citySportsView.ts', 'utf8');
    expect(view).toMatch(/if \(r !== shown\) \{ if \(shown\) rings\.get\(shown\)\?\.setEnabled\(false\); shown = r; if \(r\) rings\.get\(r\)\?\.setEnabled\(true\); \}/);
    expect(SPORTS_RING_SHOW_M).toBeLessThanOrEqual(16);
  });
});

describe('drained (the story gate) and the rooms', () => {
  it('drained only under the life switch, each place by its own flag; Venice\'s (core) never; a drained door keeps every button', () => {
    expect(sportsDrained(false, () => true)).toEqual([]);
    const all = sportsDrained(true, () => true);
    expect(all.sort()).toEqual(SPORTS_CITY_IDS.slice().sort());
    expect(all.some((id) => id.startsWith('ven.'))).toBe(false);
    expect(sportsDrained(true, (f) => f === 'chapter.ch01.done').every((id) => id.startsWith('cs.') || id === 'com.green')).toBe(true);
    const drained = citySportsDoors({ ...ON, sportsDrained: all });
    for (const d of drained) {
      expect(d.isDrained, d.id).toBe(all.includes(d.id));
      expect(d.opens, d.id).toEqual(sportsCardById(d.id)!.opens);   // owner pick 3: the door still opens
    }
    const lit = sportsDoorBoxes(citySportsDoors(ON)), dark = sportsDoorBoxes(drained);
    expect(dark.map((b) => [b.id, b.minX, b.maxZ])).toEqual(lit.map((b) => [b.id, b.minX, b.maxZ]));
    expect(dark.find((b) => b.id === 'sports.fh.arena.opening')!.wall).not.toBe(lit.find((b) => b.id === 'sports.fh.arena.opening')!.wall);
  });

  it('the five interiors have a room from the kit, inside its triangle cap; the open-air places none; the switch hands them over', () => {
    expect(Object.keys(SPORTS_ROOMS).sort()).toEqual(SPORTS_CARDS.filter((c) => c.room).map((c) => c.id).sort());
    expect(Object.keys(SPORTS_ROOMS).sort()).toEqual(['cs.cage', 'cs.dojo', 'cs.ringhall', 'fh.arena', 'fh.banners']);
    for (const c of SPORTS_CARDS) expect(!!sportsRoomOf(c.id), c.id).toBe(c.room);
    for (const s of Object.values(SPORTS_ROOMS)) expect(roomTris(s), s.id).toBeLessThanOrEqual(ROOM_MAX_TRIS);
    const rd = sportsRoomDoors(ON);
    expect(rd.map((r) => r.id).sort()).toEqual(Object.keys(SPORTS_ROOMS).sort());
    for (const r of rd) { const d = sportsDoorById(r.id, ON)!; expect([r.back, r.face]).toEqual([d.back, d.face]); }
  });
});
