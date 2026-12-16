// lane/city-c7 (2026-12-16): Lanternside phase 7 — Stormside's six story places (docs/WORLD-LOCATIONS-SPEC.md §3.3, §6 phase 7).
// The cards in step with the spec's place list; every button a real page or game, no price; the switch's 0 = the city before; on, the
// six stand on their own lots and street faces and no other arch or block moves; near only (the far mesh gets smaller, never bigger);
// every ring and way back stood on and reached on foot; a drained place draws fewer pieces than its restored one; the Corner Store's
// room walked like C4a's.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pieceY } from '@/lib/babylon/adventure/world/pieces';
import { DOORS_ALL, CITY_DOORS, type DoorsOn } from './cityDoors';
import { cityPieces } from './cityBlocks';
import { cityDarkArches, unbuiltPlaces } from './cityArches';
import { cityServiceDoors } from './cityServices';
import { cityArtsDoors } from './cityArts';
import { citySportsDoors } from './citySports';
import { cityEdgesDoors } from './cityEdges';
import { SERVICE_FLAGS_OFF, serviceOpens } from './cityServiceLinks';
import { arrivalFrom, cityDoorHref, isCitySpot } from './cityReturn';
import { CITY_RING_R, CITY_WALKUPS, cityDistrictAt } from './cityLayout';
import { standable, wrapCityWorld, type CityWorld } from './cityWorld';
import { farGeometry } from './cityView';
import { CITY_STORMSIDE, CH02_BEAT_FLAGS, STORMSIDE_CLEARED, STORMSIDE_IDS, STORY_PLACES } from './cityRestoreLinks';
import {
  BLOCK_COURT, CORNER_STORE_ROOM, FIRST_COURT, SCHOOL_YARD, STORM_CARDS, STORM_RING_SHOW_M, cityStormDoors, stormDoorById, stormNearOf,
  stormRoomDoors, stormRoomOf, stormTris,
} from './cityStormside';
import { stormNearAt, stormNearGeometry, stormRingShown } from './cityRestoreView';
import { ROOM_MAX_TRIS, ROOM_RING_R, entryAt, roomBoxes, roomSolids, roomSpots, roomTris } from './interior/roomKit';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { hubHome } from '@/lib/adventure/venice/layout';
import { MODE_INFO } from '@/lib/game-data';

const JSON_PLACES = JSON.parse(readFileSync('docs/world-locations.json', 'utf8')) as Array<{ id: string; name: string; district: string; phase: number; opens: string[]; unlock: string; interior: boolean }>;
/** The city with every phase before this one on (C2's doors, C3's services, C4a's arts, C4b's house, C5's sports, C6's edges). */
const BEFORE: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true };
const ON: DoorsOn = { ...BEFORE, stormside: true };
const worldWith = (o: DoorsOn): CityWorld => { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); return wrapCityWorld(v, o); };
/** Routes the spec lists that the cards leave out, and why (asserted below, so a change is seen). */
const NOT_OFFERED: Readonly<Record<string, string>> = {
  '/play/adventure': 'the First Court\'s Chapter 2 is not built: the card offers the game it has today, no story content is invented',
  '/profile/referrals': 'a 404 while its server switch (COACH_REFERRAL_TRACKING_ENABLED) is off; the city\'s card flags do not carry it',
  dance: 'a mode name, not a route (its route /play/dance is offered)',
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

describe('the six cards, in step with the spec (§3.3, §6 phase 7)', () => {
  it('the spec\'s six phase-7 places of Stormside, each with its name, district, story gate and interior', () => {
    const spec = JSON_PLACES.filter((p) => p.phase === 7);
    expect(spec.map((p) => p.id).sort()).toEqual([...STORMSIDE_IDS].sort());
    expect(STORM_CARDS.map((c) => c.id).sort()).toEqual([...STORMSIDE_IDS].sort());
    for (const c of STORM_CARDS) {
      const p = spec.find((q) => q.id === c.id)!;
      expect([c.name, c.district, `story:${c.unlock}`, c.room], c.id).toEqual([p.name, p.district, p.unlock, p.interior]);
      expect(STORY_PLACES[c.id].flags, c.id).toContain(c.unlock);
      expect(c.drained, c.id).toMatch(/Chapter 2/);
    }
    // Chapter 2's beat flags are the spec's proposed names, read only: nothing in the app sets them yet
    expect(Object.values(CH02_BEAT_FLAGS).sort()).toEqual(['ch02.b04', 'ch02.b09', 'ch02.b10']);
  });

  it('every button opens a route its spec card lists, on a page the app has; a game is a mode of the shelf; no price, no ad', () => {
    for (const c of STORM_CARDS) {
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
      expect(`${c.name} ${c.line}`, c.id).not.toMatch(/\b(2K|NBA|Nintendo|Game ?Boy|Sony|Xbox|YouTube|Twitch|Netflix|Spotify)\b/i);
      expect(serviceOpens(c, SERVICE_FLAGS_OFF).length, c.id).toBeGreaterThan(0);   // never an empty card
      // every listed route is offered, but the ones NOT_OFFERED names (each with its reason)
      for (const r of card.opens) expect(c.opens.some((o) => o.href === r) || r in NOT_OFFERED, `${c.id} ${r}`).toBe(true);
    }
    expect(existsSync('app/profile/referrals/page.tsx')).toBe(true);   // CONTROL: it is a page; it is left out for its switch, above
  });
});

describe('the switch', () => {
  it('city.stormside ships as measured; 0 (or absent) = the city before exactly', () => {
    expect([0, 1]).toContain(CITY_STORMSIDE);
    expect(cityStormDoors(BEFORE)).toEqual([]);
    expect(cityStormDoors({ ...BEFORE, stormside: false })).toEqual([]);
    expect(stormRoomDoors(BEFORE)).toEqual([]);
    expect(cityDarkArches({ ...BEFORE, stormside: false })).toEqual(cityDarkArches(BEFORE));
    expect(farGeometry({ ...BEFORE, stormside: false }).idx.length).toBe(farGeometry(BEFORE).idx.length);
    expect(JSON.stringify(cityPieces({ ...BEFORE, stormside: false }))).toBe(JSON.stringify(cityPieces(BEFORE)));
  });

  it('on: the six arches go and no other arch moves; Your Place and the Bus Stop keep theirs; every service and arts door stays', () => {
    const was = cityDarkArches(BEFORE), now = cityDarkArches(ON);
    expect(now).toEqual(was.filter((a) => !STORMSIDE_IDS.includes(a.id.replace(/^dark\./, ''))));
    expect(was.length - now.length).toBe(6);
    for (const id of ['dark.sts.home', 'dark.sts.busstop']) expect(now.find((a) => a.id === id), id).toEqual(was.find((a) => a.id === id));
    expect(unbuiltPlaces(ON).length).toBe(unbuiltPlaces(BEFORE).length - 6);
    expect(cityServiceDoors(ON)).toEqual(cityServiceDoors(BEFORE));
    expect(cityArtsDoors(ON)).toEqual(cityArtsDoors(BEFORE));
    expect(citySportsDoors(ON)).toEqual(citySportsDoors(BEFORE));
    expect(cityEdgesDoors(ON)).toEqual(cityEdgesDoors(BEFORE));
  });

  it('on: only the four cleared blocks go; every other block of the city is exactly as before', () => {
    const ids = (o: DoorsOn) => cityPieces(o).flatMap((p) => p.buildings);
    const was = ids(BEFORE), now = ids(ON);
    for (const id of STORMSIDE_CLEARED) {
      expect(was.some((b) => b.id === id), id).toBe(true);
      expect(now.some((b) => b.id === id), id).toBe(false);
    }
    expect(JSON.stringify(now)).toBe(JSON.stringify(was.filter((b) => !STORMSIDE_CLEARED.has(b.id))));
  });

  it('near only: the far mesh gets smaller with Stormside on (its arches and blocks leave it), never bigger', () => {
    const was = farGeometry(BEFORE).idx.length / 3, now = farGeometry(ON).idx.length / 3;
    expect(now).toBeLessThan(was);
    expect(readFileSync('lib/adventure/city/cityView.ts', 'utf8')).not.toMatch(/cityStormside|stormNear/);
  });
});

describe('standing, walking and coming back', () => {
  const world = worldWith(ON);
  const reached = walkFrom(world);
  const doors = cityStormDoors(ON);

  it('every place is in Stormside; every ring and its way back are open ground, reached on foot; the way back is outside the ring', () => {
    expect(doors.map((d) => d.id).sort()).toEqual([...STORMSIDE_IDS].sort());
    for (const d of doors) {
      expect(cityDistrictAt(d.ring[0], d.ring[1])?.id, d.id).toBe('stormside');
      for (const [what, p] of [['ring', d.ring], ['back', d.back]] as const) {
        expect(standable(world, p[0], p[1]), `${d.id} ${what} standable`).toBe(true);
        expect(reached(p[0], p[1]), `${d.id} ${what} reached`).toBe(true);
      }
      expect(Math.hypot(d.back[0] - d.ring[0], d.back[1] - d.ring[1]), d.id).toBeGreaterThan(CITY_RING_R + 0.5);
    }
  });

  it('the courts are open ground with Stormside on (their blocks cleared); before, their middles were a block', () => {
    const before = worldWith(BEFORE);
    const blocks = cityPieces(BEFORE).flatMap((p) => p.buildings).filter((b) => STORMSIDE_CLEARED.has(b.id));
    expect(blocks.length).toBe(STORMSIDE_CLEARED.size);
    for (const b of blocks) {
      const x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2;
      expect(standable(world, x, z), `${b.id} on`).toBe(true);
      expect(standable(before, x, z), `${b.id} before`).toBe(false);   // CONTROL
      expect([FIRST_COURT, SCHOOL_YARD, BLOCK_COURT].some((C) => x > C.minX && x < C.maxX && z > C.minZ && z < C.maxZ), `${b.id} under a court`).toBe(true);
    }
  });

  it('no two walk-up rings overlap (8.5 m apart at least), Stormside\'s included', () => {
    const rings: Array<[string, number, number]> = [
      ...CITY_WALKUPS.map((w) => [w.id, w.x, w.z] as [string, number, number]),
      ...CITY_DOORS.map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityDarkArches(ON).map((a) => [a.id, a.ring[0], a.ring[1]] as [string, number, number]),
      ...cityServiceDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityArtsDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...citySportsDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityEdgesDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...doors.map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...v1Spots().map((s) => [s.id, s.at[0], s.at[1]] as [string, number, number]),
    ];
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
      expect(Math.hypot(rings[i][1] - rings[j][1], rings[i][2] - rings[j][2]), `${rings[i][0]} / ${rings[j][0]}`).toBeGreaterThanOrEqual(8.5);
    }
  });

  it('a door opens its page told it came from the city; coming back you stand beside it, facing it (whatever the switch)', async () => {
    const { cityArrival, citySpots } = await import('@/lib/babylon/modes/CityMode');
    const spots = citySpots(ON);
    for (const d of doors) {
      expect(isCitySpot(d.id), d.id).toBe(true);
      expect(spots.find((s) => s.id === d.id)?.at, d.id).toEqual(d.ring);
      expect(cityDoorHref(d, d.opens[0].href)).toMatch(new RegExp(`from=city&spot=${d.id.replace('.', '\\.')}`));
      expect(arrivalFrom(`?spot=${d.id}`, null)).toEqual({ kind: 'spot', spot: d.id });
      const a = cityArrival(world, `?spot=${d.id}`)!;
      expect([a.pos.x, a.pos.z], d.id).toEqual([d.back[0], d.back[1]]);
      expect(a.look, d.id).toEqual(d.face);
      expect(stormDoorById(d.id, ON)).toBe(d);
    }
    expect(citySpots(BEFORE).some((s) => STORMSIDE_IDS.includes(s.id))).toBe(false);
  });

  it('one ring at a time: your own from its way back, the nearest only, none far off', () => {
    for (const d of doors) {
      expect(Math.hypot(d.ring[0] - d.back[0], d.ring[1] - d.back[1]), d.id).toBeLessThan(STORM_RING_SHOW_M - 4);
      expect(stormRingShown(doors, d.ring[0], d.ring[1]), d.id).toBe(d.id);
    }
    expect(stormRingShown(doors, 0, 0)).toBeNull();
  });
});

describe('drained and restored, near only', () => {
  const all = cityStormDoors({ ...ON, stormDrained: [...STORMSIDE_IDS] }), lit = cityStormDoors(ON);

  it('drained only as cityLife says; a drained door keeps every button (owner pick 3)', () => {
    for (const d of all) {
      expect(d.isDrained, d.id).toBe(true);
      expect(d.opens, d.id).toEqual(STORM_CARDS.find((c) => c.id === d.id)!.opens);
    }
    for (const d of lit) expect(d.isDrained, d.id).toBe(false);
  });

  it('each place: drained draws no more than restored (a phone only ever draws less for the grey), and they differ; none of it is in the walk world (C3: a façade is not solid)', () => {
    for (const d of lit) {
      const dr = stormNearOf({ kind: d.kind, isDrained: true }), re = stormNearOf({ kind: d.kind, isDrained: false });
      expect(stormTris(dr), d.id).toBeLessThanOrEqual(stormTris(re));
      expect(JSON.stringify(dr), d.id).not.toBe(JSON.stringify(re));
    }
    for (const f of ['cityWorld.ts', 'cityBlocks.ts']) expect(readFileSync(`lib/adventure/city/${f}`, 'utf8'), f).not.toMatch(/cityStormside|stormNear/);
  });

  it('the near mesh is small: all six restored under 1,600 triangles; the geometry is what stormTris counts', () => {
    const tris = lit.reduce((n, d) => n + stormTris(stormNearOf(d)), 0);
    expect(tris).toBeLessThanOrEqual(1600);
    expect(stormNearGeometry(lit).idx.length / 3).toBe(tris);
  });

  it('a phone draws the places of its near pieces only: none from the square, some at the Stormside stop', () => {
    expect(stormNearAt(lit, 0, 0, 'mobile')).toEqual([]);
    expect(stormNearAt(lit, 352, 256, 'mobile').length).toBeGreaterThan(0);
  });
});

describe('the Corner Store\'s room', () => {
  /** Every 0.25 m cell reached on foot from (x0, z0) on ground lower than a step (roomKit.test's walk). */
  function walk(from: readonly [number, number]): (x: number, z: number) => boolean {
    const spec = CORNER_STORE_ROOM, pieces = roomSolids(spec, [0, 0]);
    const g = (x: number, z: number): number | null => { let best: number | null = null; for (const p of pieces) { const y = pieceY(p, x, z); if (y !== null && (best === null || y > best)) best = y; } return best; };
    const S = 0.25, nx = Math.ceil((spec.w + 2) / S), nz = Math.ceil((spec.d + 2) / S), x0 = -spec.w / 2 - 1, z0 = -spec.d / 2 - 1;
    const ok = (i: number, j: number) => { const y = g(x0 + i * S + S / 2, z0 + j * S + S / 2); return y !== null && y < 0.46; };
    const idx = (x: number, z: number) => Math.floor((x - x0) / S) + Math.floor((z - z0) / S) * nx;
    const seen = new Uint8Array(nx * nz), q = [idx(from[0], from[1])];
    seen[q[0]] = 1;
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
    return (x, z) => seen[idx(x, z)] === 1;
  }

  it('in at the door, the desk and the way out reached on foot; nothing to walk into by the desk; small enough for a phone', () => {
    const spec = CORNER_STORE_ROOM, entry = entryAt(spec), reached = walk(entry);
    for (const s of roomSpots(spec, [0, 0])) {
      expect(reached(s.x, s.z), `${s.kind} reached`).toBe(true);
      expect(Math.hypot(entry[0] - s.x, entry[1] - s.z), `${s.kind}: the entry is outside its ring`).toBeGreaterThan(ROOM_RING_R + 0.3);
    }
    expect(roomTris(spec)).toBeLessThanOrEqual(ROOM_MAX_TRIS);
    for (const it of spec.items) { expect(Math.abs(it.x), `${it.kind} x`).toBeLessThan(spec.w / 2); expect(Math.abs(it.z), `${it.kind} z`).toBeLessThan(spec.d / 2); }
    const [dx, dz] = spec.desk, R = ROOM_RING_R + 1;
    const into = roomBoxes(spec).boxes.filter((q) => !q.solid && q.y1 > 0.45 && q.y0 < 1.8
      && Math.max(q.minX - dx, 0, dx - q.maxX) ** 2 + Math.max(q.minZ - dz, 0, dz - q.maxZ) ** 2 < R * R);
    expect(into.length).toBe(0);
  });

  it('the controller gets it with Stormside on, its way back the door\'s; no other place has a room', () => {
    const rd = stormRoomDoors(ON), d = stormDoorById('sts.cornerstore', ON)!;
    expect(rd.map((r) => r.id)).toEqual(['sts.cornerstore']);
    expect([rd[0].back, rd[0].face]).toEqual([d.back, d.face]);
    for (const c of STORM_CARDS) expect(!!stormRoomOf(c.id), c.id).toBe(c.room);
  });
});
