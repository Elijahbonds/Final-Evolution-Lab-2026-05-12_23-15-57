// lane/city-shell (2026-12-08): Lanternside's shell — the map's rules (WORLD-LOCATIONS-SPEC §5.1's layout rules, carried over from
// Venice's layout.test.ts), the walk (every stop reached on foot from Venice's court gate), Venice unchanged inside its park, the
// arrivals, the way back, the streaming rings and the Stonerise gate's door.
import { describe, expect, it } from 'vitest';
import {
  CITY_COLS, CITY_DISTRICTS, CITY_ROWS, CITY_STOPS, CITY_WALKUPS, FIRST_STOP, GATE_ARCHES, SEAM, STONERISE_ROUTE, STONERISE_SPOT_ID,
  VENICE_CELLS, cityDistrictAt, cityTiersAround, districtOfCell, isVeniceCell, pieceAt, pieceRect, ringsFor, streamCentre,
} from './cityLayout';
import { ROAD_HALF, cityPieces, lotOf } from './cityBlocks';
import { NOGO_H, standable, wrapCityWorld } from './cityWorld';
import { citySigns, facadeGeometry, farGeometry, landmarkGeometry } from './cityView';
import {
  arrivalFrom, cityHrefFor, cityLaunchHref, cityReturnHref, consumeCityReturnHref, isCitySpot, nearestStop, readCityReturn, readSavedPos,
  stoneriseEntryHref, writeCityReturn, writeSavedPos, type StoreLike,
} from './cityReturn';
import { buildHubWorld, v1Area, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { HUB_COLS, HUB_MIN_X, HUB_MIN_Z, HUB_ROWS, PIECE_M, hubHome } from '@/lib/adventure/venice/layout';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { groundYOf } from '@/lib/babylon/adventure/world/pieces';
import { STORY_DOOR_ADVENTURE } from '@/lib/nav/doors';

const mem = (): StoreLike & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};
const cityWorld = () => { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); return { venice: v, city: wrapCityWorld(v) }; };

describe('the map', () => {
  it('every city cell belongs to exactly one district', () => {
    const seen = new Map<string, string>();
    for (const d of CITY_DISTRICTS) for (const [k, r] of d.cells) {
      expect(k >= 0 && k < CITY_COLS && r >= 0 && r < CITY_ROWS, `${d.id} ${k},${r} inside the grid`).toBe(true);
      expect(seen.has(`${k},${r}`), `${k},${r} is in ${seen.get(`${k},${r}`)} and ${d.id}`).toBe(false);
      seen.set(`${k},${r}`, d.id);
    }
    expect(seen.size).toBe(CITY_COLS * CITY_ROWS);
  });

  it('Venice keeps its coordinates: its 5 × 8 grid is the city\'s west block, cell for cell', () => {
    const v = CITY_DISTRICTS.find((d) => d.id === 'venice')!;
    expect(v.cells.length).toBe(HUB_COLS * HUB_ROWS);
    expect(VENICE_CELLS.k1 - VENICE_CELLS.k0 + 1).toBe(HUB_COLS);
    expect(VENICE_CELLS.r1 - VENICE_CELLS.r0 + 1).toBe(HUB_ROWS);
    const nw = pieceRect(VENICE_CELLS.k0, VENICE_CELLS.r0);
    expect([nw.minX, nw.minZ]).toEqual([HUB_MIN_X, HUB_MIN_Z]);
    for (const s of v1Spots()) expect(cityDistrictAt(s.at[0], s.at[1])?.id, s.id).toBe('venice');
  });

  it('the districts keep the spec\'s sizes (§2.1, in 64 m pieces)', () => {
    const size = (id: string) => CITY_DISTRICTS.find((d) => d.id === id)!.cells.length;
    expect({ crossroads: size('crossroads'), soundcheck: size('soundcheck'), commons: size('commons'), stormside: size('stormside'), market: size('market'), dawnline: size('dawnline'), floodlight: size('floodlight'), cedar: size('cedar'), harbor: size('harbor'), skyfield: size('skyfield'), highpine: size('highpine') })
      .toEqual({ crossroads: 16, soundcheck: 15, commons: 20, stormside: 20, market: 12, dawnline: 20, floodlight: 20, cedar: 15, harbor: 45, skyfield: 48, highpine: 6 });
  });

  it('every name is the owner\'s pick or a placeholder (the city and its districts, card 2026-12-08)', () => {
    const picked = ['Venice Beach', 'Crossroads Court', 'Floodlight Hill', 'Hearth Market', 'Soundcheck Row', 'The Commons', 'Stormside', 'Dawnline Campus', 'Cedar Steps', 'Harborline', 'Skyfield', 'Highpine Lift'];
    for (const d of CITY_DISTRICTS.filter((q) => q.walkable)) {
      if (d.id === 'yard') continue;   // the spec's "Lantern Line south yard": part of the transit the owner named (Lantern Line)
      expect(picked, d.id).toContain(d.name);
    }
  });

  it('every stop stands in its district, on open ground; the first visit lands on the square', () => {
    const { city } = cityWorld();
    for (const s of CITY_STOPS) {
      expect(cityDistrictAt(s.at[0], s.at[1])?.id, s.id).toBe(s.district);
      expect(standable(city, s.at[0], s.at[1]), `${s.id} standable`).toBe(true);
    }
    expect(FIRST_STOP).toBe('crossroads');
  });
});

describe('the streets and the blocks', () => {
  it('no building stands in a street: every building of a walkable piece is inside its lot (or is a landmark mast on its edge)', () => {
    for (const p of cityPieces()) {
      const d = districtOfCell(p.k, p.r)!;
      if (!d.walkable) continue;
      const lot = lotOf(p.k, p.r);
      for (const b of p.buildings) {
        if (b.open || b.id.endsWith('.hangar')) continue;   // open things (a crown, a jib) are not solid; the hangar spans two airfield lots
        expect(b.minX >= lot.minX - 0.01 && b.maxX <= lot.maxX + 0.01 && b.minZ >= lot.minZ - 0.01 && b.maxZ <= lot.maxZ + 0.01, `${b.id} in its lot`).toBe(true);
      }
    }
    expect(ROAD_HALF).toBe(5);
  });

  it('the city draws nothing on Venice\'s block (Venice draws itself)', () => {
    for (const p of cityPieces()) if (isVeniceCell(p.k, p.r)) expect(p.buildings.length + p.ground.length + p.props.length, `${p.k},${p.r}`).toBe(0);
  });

  it('on foot from Venice\'s court gate, through the seam street, every stop is reached (a 2 m walk grid over the city\'s world)', () => {
    const { city } = cityWorld();
    const STEP = 2, x0 = -160, z0 = -448, nx = 672, nz = 544;
    const ok = (i: number, j: number) => standable(city, x0 + i * STEP + 1, z0 + j * STEP + 1);
    const home = hubHome('V1');
    const start = [Math.floor((home.at[0] - x0) / STEP), Math.floor((home.at[1] - z0) / STEP)];
    const seen = new Uint8Array(nx * nz), q: number[] = [start[0] + start[1] * nx];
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
    for (const s of CITY_STOPS) {
      const i = Math.floor((s.at[0] - x0) / STEP), j = Math.floor((s.at[1] - z0) / STEP);
      expect(seen[i + j * nx], `${s.id} reached on foot`).toBe(1);
    }
    for (const w of CITY_WALKUPS) expect(seen[Math.floor((w.x - x0) / STEP) + Math.floor((w.z - z0) / STEP) * nx], `${w.id} reached`).toBe(1);
  });
});

describe('Venice inside the city', () => {
  it('inside its park, the ground is Venice\'s own: the same height at every metre (the courts, fences, benches, poles, hoops)', () => {
    const { venice, city } = cityWorld();
    const a = v1Area();
    let n = 0;
    for (let x = a.minX + 0.5; x < a.maxX; x += 1) for (let z = a.minZ + 0.5; z < a.maxZ; z += 1) {
      // inside the park (the rim's metre excepted, where the seam opens), the city adds nothing
      if (x > a.maxX - 1.5) continue;
      expect(city.source.groundY(x, z), `${x},${z}`).toBe(groundYOf(venice.pieces, x, z));
      n++;
    }
    expect(n).toBeGreaterThan(20000);
  });

  it('the park opens east only on the seam street: the east rim is off there and a wall everywhere else on that side', () => {
    const { city } = cityWorld();
    const a = v1Area();
    expect(standable(city, a.maxX + 3, (SEAM.minZ + SEAM.maxZ) / 2)).toBe(true);
    for (const z of [a.minZ + 4, -60, SEAM.maxZ + 4, a.maxZ - 2]) expect(city.source.groundY(a.maxX + 3, z), `z ${z}`).toBe(NOGO_H);
    // the sea and the sand west of the park stay out of reach
    expect(city.source.groundY(a.minX - 5, -60)).toBeGreaterThanOrEqual(1);
  });

  it('VeniceHubMode is unchanged without the city: its world is Venice\'s own (buildHubWorld; no rim switched off)', () => {
    const v = buildHubWorld();
    expect(v.pieces.some((p) => p.id === 'venice.rim.e' && !p.off)).toBe(true);
  });
});

describe('arriving and coming back', () => {
  it('?spot= beats ?at= beats the last position beats the square', () => {
    const saved = { x: 300, z: -100, yaw: 0, t: 1 };
    expect(arrivalFrom('?spot=court.run&at=market', saved)).toEqual({ kind: 'spot', spot: 'court.run' });
    expect(arrivalFrom(`?spot=${STONERISE_SPOT_ID}`, null)).toEqual({ kind: 'spot', spot: STONERISE_SPOT_ID });
    expect(arrivalFrom('?at=market', saved)).toEqual({ kind: 'stop', stop: 'market' });
    expect(arrivalFrom('?at=nowhere', saved)).toEqual({ kind: 'saved', pos: saved });
    expect(arrivalFrom('', null)).toEqual({ kind: 'first' });
    expect(arrivalFrom('?spot=somewhere.else', null)).toEqual({ kind: 'first' });
  });

  it('the last position round-trips through local storage, and junk reads as none', () => {
    const s = mem();
    expect(readSavedPos(s)).toBeNull();
    writeSavedPos({ x: 612.34, z: -40.06, yaw: 1.234, t: 5 }, s);
    expect(readSavedPos(s)).toEqual({ x: 612.3, z: -40.1, yaw: 1.23, t: 5 });
    s.setItem('fel.city.pos', '{"x":"no"}');
    expect(readSavedPos(s)).toBeNull();
    s.setItem('fel.city.pos', 'not json');
    expect(readSavedPos(s)).toBeNull();
  });

  it('a position inside a building is not standable; the nearest stop is the fallback', () => {
    const { city } = cityWorld();
    const b = cityPieces().find((p) => p.district === 'crossroads' && p.buildings.length && !p.buildings[0].open)!.buildings[0];
    expect(standable(city, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2)).toBe(false);
    expect(nearestStop(610, 40)).toBe('crossroads');
    expect(standable(city, Number.NaN, 0)).toBe(false);
  });

  it('a Venice court in the city opens its own page told it came from the city; the end screen comes back beside it', () => {
    const court = v1Spots()[1];
    const href = cityLaunchHref(court);
    expect(href).toBe('/play/threevthree?from=city&spot=court.run&location=venice');
    expect(cityReturnHref('/play/threevthree', '?from=city&spot=court.run&location=venice', 0)).toBe(cityHrefFor('court.run'));
    expect(cityReturnHref('/play/threevthree', '?from=venice&spot=court.run', 0, mem())).toBeNull();   // Venice's own return is Venice's
    const s = mem();
    writeCityReturn('court.run', href, 1000, s);
    expect(readCityReturn(1000, s)?.route).toBe('/play/threevthree');
    expect(consumeCityReturnHref('/play/threevthree', '', 2000, s)).toBe('/play/city?spot=court.run');
    expect(consumeCityReturnHref('/play/threevthree', '', 2000, s)).toBeNull();   // used up
  });

  it('the Stonerise gate opens the story by the route the Play tab\'s Story door uses (nothing in the story changes)', () => {
    expect(stoneriseEntryHref()).toBe(STORY_DOOR_ADVENTURE);
    expect(STONERISE_ROUTE).toBe(STORY_DOOR_ADVENTURE);
    expect(GATE_ARCHES.filter((a) => a.opens).map((a) => a.id)).toEqual([STONERISE_SPOT_ID]);   // C1: only Stonerise opens
    expect(GATE_ARCHES.find((a) => a.id === STONERISE_SPOT_ID)!.lit).toBe(true);
    expect(isCitySpot(STONERISE_SPOT_ID)).toBe(true);
  });
});

describe('streaming', () => {
  it('a phone holds 3 × 3 pieces near and a 5 × 5 ring; desktop 5 × 5 and 7 × 7', () => {
    const count = (tier: string) => { const t = cityTiersAround(608, 0, ringsFor(tier)); let f = 0, l = 0; for (const v of t.values()) { if (v === 'full') f++; else if (v === 'lod') l++; } return [f, f + l]; };
    expect(count('mobile')).toEqual([9, 25]);
    expect(count('desktop')).toEqual([25, 49]);
  });

  it('the rings move with hysteresis: a step over a seam keeps them; 6 m past it moves them', () => {
    const c0 = pieceAt(600, 10)!;
    expect(streamCentre(c0, pieceRect(c0[0], c0[1]).maxX + 3, 10)).toEqual(c0);
    expect(streamCentre(c0, pieceRect(c0[0], c0[1]).maxX + 7, 10)).not.toEqual(c0);
  });

  it('from Venice\'s courts no city piece is near on a phone: the city adds only its far mesh and its landmarks there', () => {
    for (const s of v1Spots()) {
      const t = cityTiersAround(s.at[0], s.at[1], ringsFor('mobile'));
      const near = [...t.entries()].filter(([k, v]) => v !== 'far' && !isVeniceCell(...(k.split(',').map(Number) as [number, number])));
      expect(near, s.id).toEqual([]);
    }
  });

  it('Venice unloads by distance in the city: hidden past VENICE_HIDE_M from its park, back inside VENICE_SHOW_M (hysteresis)', async () => {
    const { distToRect, VENICE_HIDE_M, VENICE_SHOW_M } = await import('@/lib/babylon/modes/CityMode');
    const a = v1Area();
    expect(distToRect(0, -60, a)).toBe(0);
    expect(VENICE_SHOW_M).toBeLessThan(VENICE_HIDE_M);
    const stop = (id: string) => CITY_STOPS.find((s) => s.id === id)!.at;
    expect(distToRect(...stop('crossroads'), a)).toBeGreaterThan(VENICE_HIDE_M);   // the square: Venice is not drawn
    expect(distToRect(...stop('commons'), a)).toBeLessThan(VENICE_SHOW_M);         // the Commons, next door: it is
  });

  it('the far and landmark meshes are built; the facades only for the pieces asked', () => {
    expect(farGeometry().idx.length).toBeGreaterThan(1000);
    expect(landmarkGeometry().idx.length).toBeGreaterThan(36);
    const xr = cityPieces().filter((p) => p.district === 'crossroads');
    expect(facadeGeometry(xr).idx.length).toBeGreaterThan(0);
    expect(facadeGeometry([]).empty).toBe(true);
  });

  it('every district sign stands clear of the buildings, on its district\'s ground', () => {
    const { city } = cityWorld();
    for (const s of citySigns()) expect(standable(city, s.x, s.z), `${s.district} sign at ${s.x.toFixed(0)},${s.z.toFixed(0)}`).toBe(true);
    expect(new Set(citySigns().map((s) => s.district)).size).toBe(CITY_DISTRICTS.filter((d) => d.walkable).length);
    expect(PIECE_M).toBe(64);
  });
});
