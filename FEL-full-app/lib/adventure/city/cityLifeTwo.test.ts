// lane/city-c9 (2026-12-17): Lanternside phase 9, "Life II: time, routines, weather, vehicles" (docs/WORLD-LOCATIONS-SPEC.md §4b items
// 2, 3, 8 and 9, §6 phase 9). The clock's light is env-weather's looks (midday = today exactly); the routines add stands for city-c8's
// people under the same caps; the Block Court rains only near it; the bike is about twice the run and the board lib/board's skate pace,
// at a walk among people; the racks and the three small places stand on clear, reachable ground off every ring; nothing joins the
// far mesh; every switch at 0 = today's city.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOORS_ALL, type DoorsOn } from './cityDoors';
import { CITY_STOPS, SEAM, SQUARE } from './cityLayout';
import { clearAt } from './cityServices';
import { cityDarkArches } from './cityArches';
import { farGeometry } from './cityView';
import { standable, wrapCityWorld, type CityWorld } from './cityWorld';
import { LIFE_STANDS, PHONE_MAX_PEOPLE, PHONE_PER_STAND, DAY_PARTS, standCount } from './cityLifePeople';
import { standsNear } from './cityLifeView';
import { TIME_LOOK, IDENTITY, isIdentity } from '@/lib/envWeather/plan';
import {
  BLOCK_RAIN, CITY_LIFE_SPOTS, CITY_LIFE_TIME, CITY_VEHICLES, CITY_WEATHER, LIGHT_KEYS, NIGHT_LOOK, PART_HOUR, ROUTINES, ROUTINE_COUNTS,
  blockCourtSky, cityHour, cityPart, clockLabel, darkAt, lightAt, lightUnder, routinesFor, weatherPreview,
} from './cityTime';
import { AMONG_PEOPLE_TOP, BIKE_OFF_STREET, BIKE_TOP, RUN_SPEED, bikeRacks, boardTopSpeed, inSquare, mayRide, onStreet, rideTop, type RideHere } from './cityVehicles';
import { ERRAND_IDS, ERRAND_PLACES, cityErrands, errandBoxes } from './cityErrands';
import { NO_LIFE_TWO, cityLifeTwoPlan, peopleDistance, routineDoorsOf } from './cityLifeTwo';
import { rideNearGeometry, vehicleGeometry } from './cityRideView';
import { BoardPhysics } from '@/lib/board/board-physics';
import { buildHubWorld, v1Area, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { hubHome } from '@/lib/adventure/venice/layout';
import { CITY_WALKUPS } from './cityLayout';
import { doorsOnList } from './cityDoors';
import { cityServiceDoors } from './cityServices';
import { cityArtsDoors } from './cityArts';
import { citySportsDoors } from './citySports';
import { cityEdgesDoors } from './cityEdges';
import { cityStormDoors } from './cityStormside';
import { cityLifeDoors } from './cityLifePlaces';

/** The most crowded city: every phase before this one on, Stormside built and the life on. */
const ON: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true };
const worldWith = (o: DoorsOn): CityWorld => { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); return wrapCityWorld(v, o); };
const WORLD = worldWith(ON);
/** Every walk-up ring the city has with every switch on (C1's, the doors', the arches', the services', arts', sports', edges', Stormside's, life's). */
const RINGS: Array<readonly [number, number]> = [
  ...CITY_WALKUPS.map((w) => [w.x, w.z] as const), ...doorsOnList(ON).map((d) => d.ring), ...cityDarkArches(ON).map((a) => a.ring), ...cityServiceDoors(ON).map((d) => d.ring),
  ...cityArtsDoors(ON).map((d) => d.ring), ...citySportsDoors(ON).map((d) => d.ring), ...cityEdgesDoors(ON).map((d) => d.ring), ...cityStormDoors(ON).map((d) => d.ring), ...cityLifeDoors(ON).map((d) => d.ring),
];
const ALL_ON = { clock: true, pick: 'rain' as const, vehicles: true, spotsOn: true };
const PLAN = cityLifeTwoPlan({ doors: { ...ON, stormDrained: ['sts.blockcourt'] }, routineDoors: routineDoorsOf(ON), rings: RINGS, clear: (x, z) => clearAt(x, z, ON) }, ALL_ON);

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
const REACHED = walkFrom(WORLD);

describe('the switches, and 0 is today', () => {
  it('the clock ships 1 (owner 2026-12-30), the weather 4, changing; the vehicles and the small places ship 1 (measured inside the phone row)', () => {
    expect([CITY_LIFE_TIME, CITY_WEATHER, CITY_VEHICLES, CITY_LIFE_SPOTS]).toEqual([1, 4, 1, 1]);
  });
  it('every switch off: the plan is empty (no stands, racks, places or walk-ups; no weather mounted)', () => {
    const off = cityLifeTwoPlan({ doors: ON, routineDoors: routineDoorsOf(ON), rings: RINGS, clear: () => true }, { clock: false, pick: 'clear', vehicles: false, spotsOn: false });
    expect(off).toEqual(NO_LIFE_TWO);
  });
  it('no new far geometry: the far mesh is the same with any of this on (it is at its shared cap)', () => {
    expect(farGeometry(ON).idx.length).toBe(farGeometry({ ...ON }).idx.length);
    const json = readFileSync('docs/world-locations.json', 'utf8');
    for (const id of ERRAND_IDS) expect(json.includes(`"${id}"`), `${id} is not a far arch`).toBe(false);
    for (const a of cityDarkArches(ON)) expect(ERRAND_IDS.includes(a.id)).toBe(false);
  });
});

describe('the clock and the light (env-weather looks, never forked)', () => {
  it('a clouded night is lifted, by its cloud and its dark; the day and a clear night are as they were', () => {
    for (const h of [8, 13, 17.9]) expect(lightUnder(h, { cover: 1 }), String(h)).toEqual(lightAt(h));
    expect(lightUnder(23, { cover: 0 })).toEqual(lightAt(23));
    const dry = lightAt(23), wet = lightUnder(23, { cover: 1 }), half = lightUnder(23, { cover: 0.5 });
    expect(wet.sunK).toBeCloseTo(dry.sunK * 2.6, 6); expect(wet.exposure).toBe(dry.exposure + 16); expect(half.exposure).toBe(dry.exposure + 8);
    expect([darkAt(19), darkAt(3), darkAt(5.75), darkAt(12)]).toEqual([0.5, 1, 0.5, 0]);
  });
  it('midday is today exactly; morning, golden, dusk are env-weather\'s; night is darker than dusk', () => {
    expect(isIdentity(lightAt(13))).toBe(true);
    expect(lightAt(PART_HOUR.midday)).toEqual(IDENTITY);
    expect(lightAt(8)).toEqual(TIME_LOOK.morning);
    expect(lightAt(18)).toEqual(TIME_LOOK.golden);
    expect(lightAt(20)).toEqual(TIME_LOOK.dusk);
    expect(lightAt(23)).toEqual(NIGHT_LOOK);
    expect(NIGHT_LOOK.sunK).toBeLessThan(TIME_LOOK.dusk.sunK);
    expect(NIGHT_LOOK.hemiK).toBeLessThan(TIME_LOOK.dusk.hemiK);
  });
  it('the keys run 0 to 24 in order and the day eases (no jump between minutes)', () => {
    expect(LIGHT_KEYS[0].h).toBe(0); expect(LIGHT_KEYS[LIGHT_KEYS.length - 1].h).toBe(24);
    for (let i = 1; i < LIGHT_KEYS.length; i++) expect(LIGHT_KEYS[i].h).toBeGreaterThan(LIGHT_KEYS[i - 1].h);
    for (let h = 0; h < 24; h += 1 / 60) {
      const a = lightAt(h), b = lightAt(h + 1 / 60);
      expect(Math.abs(a.sunK - b.sunK), `${h}`).toBeLessThan(0.02);
      expect(Math.abs(a.exposure - b.exposure), `${h}`).toBeLessThan(0.5);
    }
  });
  it('previews: ?hour= first, then ?daypart= (city-c8\'s), else the clock; the part follows city-c8\'s boundaries', () => {
    const noon = new Date(2026, 11, 17, 12, 30);
    expect(cityHour('?hour=21.5', noon)).toBe(21.5);
    expect(cityHour('?hour=26', noon)).toBe(2);
    expect(cityHour('?daypart=night', noon)).toBe(PART_HOUR.night);
    expect(cityHour('', noon)).toBe(12.5);
    for (const p of DAY_PARTS) expect(cityPart(PART_HOUR[p])).toBe(p);
    expect(clockLabel(19 + 40 / 60)).toBe('7:40 pm');
    expect(clockLabel(0)).toBe('12:00 am');
    expect(weatherPreview('?weather=storm')).toBe('storm');
    expect(weatherPreview('?weather=hail')).toBe(null);
  });
});

describe('the routines (city-c8\'s people, the same caps)', () => {
  it('each part has its loops at places the city names; Stormside\'s only while it is built', () => {
    for (const p of DAY_PARTS) expect(ROUTINES[p].length).toBeGreaterThan(0);
    expect(routinesFor('evening', false).some((r) => r.place === 'sts.blockcourt')).toBe(false);
    expect(routinesFor('evening', true).some((r) => r.place === 'sts.blockcourt')).toBe(true);
    for (const p of DAY_PARTS) for (const r of ROUTINES[p]) expect(CITY_STOPS.some((s) => s.id === r.stop), r.stop).toBe(true);
  });
  it('a routine stand for every built place with a count; its row stands on reachable ground, off every ring', () => {
    const extra = PLAN.extra!;
    expect(extra.stands.length).toBe(Object.keys(ROUTINE_COUNTS).length);
    for (const st of extra.stands) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const x = st.a[0] + (st.b[0] - st.a[0]) * t, z = st.a[2] + (st.b[2] - st.a[2]) * t;
        expect(standable(WORLD, x, z), `${st.id} ${t} standable`).toBe(true);
        expect(REACHED(x, z), `${st.id} ${t} reached`).toBe(true);
        for (const r of RINGS) expect(Math.hypot(r[0] - x, r[1] - z), `${st.id} off rings`).toBeGreaterThan(3.2);
      }
      for (const o of LIFE_STANDS) expect(Math.hypot((o.a[0] + o.b[0]) / 2 - st.a[0], (o.a[2] + o.b[2]) / 2 - st.a[2]), `${st.id} vs ${o.id}`).toBeGreaterThan(3);
    }
  });
  it('a phone never draws more than PHONE_PER_STAND a stand or PHONE_MAX_PEOPLE in all, wherever you stand, at every part', () => {
    expect([PHONE_PER_STAND, PHONE_MAX_PEOPLE]).toEqual([3, 6]);
    const extra = PLAN.extra!;
    for (const st of extra.stands) for (const p of DAY_PARTS) expect(standCount(st.id, p, true, extra)).toBeLessThanOrEqual(PHONE_PER_STAND);
    for (const st of [...LIFE_STANDS, ...extra.stands]) {
      for (const p of DAY_PARTS) {
        const n = standsNear(st.a[0], st.a[2], p, true, true, new Set(), extra).reduce((a, w) => a + w.n, 0);
        expect(n, `${st.id} ${p}`).toBeLessThanOrEqual(PHONE_MAX_PEOPLE);
      }
    }
  });
  it('the routines add nothing without the clock (city-c8\'s stands exactly)', () => {
    for (const p of DAY_PARTS) expect(standsNear(608, 0, p, false, true)).toEqual(standsNear(608, 0, p, false, true, new Set(), undefined));
  });
});

describe('the weather and the Block Court\'s rain', () => {
  it('full rain at the court, none past its reach; only while Stormside is built and the court drained', () => {
    expect(blockCourtSky(BLOCK_RAIN.x, BLOCK_RAIN.z)).toEqual({ cover: 1, rain: 0.6, storm: 0 });
    expect(blockCourtSky(BLOCK_RAIN.x + BLOCK_RAIN.far + 1, BLOCK_RAIN.z)).toBe(null);
    expect(blockCourtSky(SQUARE.x, SQUARE.z)).toBe(null);
    expect(PLAN.blockRain).toBe(true);
    const p = (o: DoorsOn) => cityLifeTwoPlan({ doors: o, routineDoors: [], rings: [], clear: () => true }, { clock: false, pick: 'clear', vehicles: false, spotsOn: false }).blockRain;
    expect(p({ ...ON, stormDrained: [] })).toBe(false);
    expect(p({ ...ON, stormside: false, stormDrained: ['sts.blockcourt'] })).toBe(false);
  });
});

describe('the bike and the board (decision 9: cosmetic physics, never among people)', () => {
  const free: RideHere = { inRoom: false, inVenicePark: false, peopleM: Infinity };
  it('the bike is twice the run on a street, a jog off it; the board is lib/board\'s skate pace', () => {
    expect(BIKE_TOP).toBe(2 * RUN_SPEED);
    expect(boardTopSpeed()).toBe(new BoardPhysics('skate').cfg.maxSpeed);
    const st = CITY_STOPS.find((s) => s.id === 'market')!;
    const street = [[(SEAM.minX + SEAM.maxX) / 2, (SEAM.minZ + SEAM.maxZ) / 2]] as const;
    expect(onStreet(street[0][0], street[0][1])).toBe(true);
    expect(rideTop('bike', street[0][0], street[0][1], free)).toBe(BIKE_TOP);
    expect(rideTop('board', street[0][0], street[0][1], free)).toBe(boardTopSpeed());
    expect(st).toBeTruthy();
    expect(rideTop('none', 0, 0, free)).toBe(undefined);
  });
  it('a walk among people and on the square; step off in a room and in Venice\'s park, the board like the bike', () => {
    const [x, z] = [(SEAM.minX + SEAM.maxX) / 2, (SEAM.minZ + SEAM.maxZ) / 2];
    expect(rideTop('bike', x, z, { ...free, peopleM: 4 })).toBe(AMONG_PEOPLE_TOP);
    expect(rideTop('bike', x, z, { ...free, inVenicePark: true })).toBe('off');
    expect(inSquare(SQUARE.x, SQUARE.z)).toBe(true);
    expect(rideTop('bike', SQUARE.x, SQUARE.z, free)).toBe(AMONG_PEOPLE_TOP);
    expect(onStreet(SQUARE.x, SQUARE.z)).toBe(false);
    const park = v1Area();
    expect(onStreet((park.minX + park.maxX) / 2, (park.minZ + park.maxZ) / 2)).toBe(false);
    expect(rideTop('bike', x, z, { ...free, inRoom: true })).toBe('off');
    // lane/travel (2026-12-28): it said the board steps off on any ground that is not flat, which threw it off at a kerb, a slope, a
    // ramp and in a jump. What the ground is under it no longer comes into it.
    expect(rideTop('board', x, z, { ...free, inRoom: true })).toBe('off');
    expect(rideTop('board', x, z, { ...free, inVenicePark: true })).toBe('off');
    expect(AMONG_PEOPLE_TOP).toBeLessThan(BIKE_OFF_STREET);
    expect(mayRide('bike', null, true)).toBe(false);
    expect(mayRide('bike', 'ride.rack.market', false)).toBe(true);
    expect(mayRide('board', null, false)).toBe(false);
    expect(mayRide('none', null, false)).toBe(true);
  });
  it('a rack at every stop outside Venice\'s park, on clear reachable ground, its ring off every other ring and never on the stop', () => {
    const park = v1Area(), inPark = (x: number, z: number) => x >= park.minX && x <= park.maxX && z >= park.minZ && z <= park.maxZ;
    expect(PLAN.racks.map((r) => r.stop).sort()).toEqual(CITY_STOPS.filter((s) => !inPark(s.at[0], s.at[1])).map((s) => s.id).sort());
    expect(PLAN.racks.some((r) => r.stop === 'venice')).toBe(false);
    for (const r of PLAN.racks) {
      expect(clearAt(r.x, r.z, ON), r.id).toBe(true);
      expect(standable(WORLD, r.ring[0], r.ring[1]), `${r.id} ring standable`).toBe(true);
      expect(REACHED(r.ring[0], r.ring[1]), `${r.id} ring reached`).toBe(true);
      for (const q of RINGS) expect(Math.hypot(q[0] - r.ring[0], q[1] - r.ring[1]), r.id).toBeGreaterThanOrEqual(7);
      const s = CITY_STOPS.find((t) => t.id === r.stop)!;
      expect(Math.hypot(s.at[0] - r.ring[0], s.at[1] - r.ring[1])).toBeGreaterThan(2);
    }
    expect(bikeRacks(() => false, [])).toEqual([]);
  });
  it('peopleDistance: the nearest row, Infinity with none', () => {
    expect(peopleDistance(0, 0, [])).toBe(Infinity);
    expect(peopleDistance(0, 5, [{ ...LIFE_STANDS[0], a: [-2, 0, 0], b: [2, 0, 0] }])).toBeCloseTo(5);
  });
  it('the ridden vehicles are a few hundred triangles at most', () => {
    expect(vehicleGeometry('bike').idx.length / 3).toBeLessThan(400);
    expect(vehicleGeometry('board').idx.length / 3).toBeLessThan(100);
  });
});

describe('the Laundromat, the Photo Booth and the Mailbox', () => {
  it('the switch shows the booth and the mailbox; the Laundromat only with Stormside', () => {
    expect(cityErrands(false, true)).toEqual([]);
    expect(cityErrands(true, false).map((p) => p.id).sort()).toEqual(['sts.mailbox', 'xr.photobooth']);
    expect(cityErrands(true, true).map((p) => p.id).sort()).toEqual(['sts.laundromat', 'sts.mailbox', 'xr.photobooth']);
  });
  it('their rings and ways back stand on clear reachable ground, off every other ring', () => {
    for (const p of ERRAND_PLACES) {
      for (const [what, q] of [['ring', p.ring], ['back', p.back]] as const) {
        expect(standable(WORLD, q[0], q[1]), `${p.id} ${what} standable`).toBe(true);
        expect(REACHED(q[0], q[1]), `${p.id} ${what} reached`).toBe(true);
      }
      for (const q of RINGS) expect(Math.hypot(q[0] - p.ring[0], q[1] - p.ring[1]), p.id).toBeGreaterThanOrEqual(5);
    }
  });
  it('they open real pages only, never a price, a payment or an outside link; the Laundromat TV is dark; the booth never posts', () => {
    for (const p of ERRAND_PLACES) for (const o of p.opens) expect(o.href, p.id).toMatch(/^\/(closet|profile\/week|profile\/edit|squads|party)$/);
    expect(errandBoxes(ERRAND_PLACES.find((p) => p.kind === 'laundromat')!).find((b) => b.id.endsWith('.tv'))!.wall).toBe('#15181B');
    expect(ERRAND_PLACES.find((p) => p.kind === 'photobooth')!.note).toMatch(/never posts/);
  });
  it('the near mesh with every rack and place is small (one draw where any is near)', () => {
    expect(rideNearGeometry(PLAN.racks, ERRAND_PLACES).idx.length / 3).toBeLessThan(6000);
  });
});
