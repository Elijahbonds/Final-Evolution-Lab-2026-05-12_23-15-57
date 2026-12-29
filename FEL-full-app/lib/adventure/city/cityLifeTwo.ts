/**
 * LANTERNSIDE, PHASE 9 "LIFE II" — the city mode's one hook (lane/city-c9). CityMode keeps to small commented lines: it asks this
 * module for the plan (what the switches turn on, the routines' extra stands for city-c8's people, the racks, the errand places and
 * their walk-up spots), then mounts it once and calls `frame` each frame. Every piece is behind its own knob (cityTime.ts), and with
 * all four at 0 the plan is empty and nothing mounts: today's city exactly.
 */

import type { Scene, TransformNode } from '@babylonjs/core';
import type { LightRigHandle } from '@/lib/babylon/scene/LightRig';
import type { Spot } from '@/lib/adventure/venice/layout';
import { v1Area } from '@/lib/adventure/venice/hubWorld';
import type { DoorsOn } from './cityDoors';
import { LIFE_STANDS, type ExtraStands, type LifeStand } from './cityLifePeople';
import { cityLifeTimeOn, cityLifeSpotsOn, cityVehiclesOn, cityWeatherPick, routineStands, type RoutineSpot } from './cityTime';
import { mountCityTime, type CityTime } from './cityTimeView';
import { bikeRacks, rideUi, RACK_RING_R, FLAT_EPS, type BikeRack, type RideHere } from './cityVehicles';
import { cityErrands, ERRAND_RING_R, type ErrandPlace } from './cityErrands';
import { mountRideView, type Rider, type RideView } from './cityRideView';
import type { Sky, WeatherPick } from '@/lib/envWeather/plan';
import { doorsOnList } from './cityDoors';
import { cityServiceDoors } from './cityServices';
import { cityArtsDoors } from './cityArts';
import { citySportsDoors } from './citySports';
import { cityEdgesDoors } from './cityEdges';
import { cityStormDoors } from './cityStormside';
import { cityLifeDoors } from './cityLifePlaces';
import { ROUTINE_COUNTS } from './cityTime';

export interface LifeTwoPlan {
  clock: boolean;
  pick: WeatherPick;
  vehicles: boolean;
  spotsOn: boolean;
  /** Stormside is built and its Block Court drained: its rain that never stops (§3.3). */
  blockRain: boolean;
  /** The routines' stands for city-c8's people (undefined: none, today's stands only). */
  extra: ExtraStands | undefined;
  racks: BikeRack[];
  errands: readonly ErrandPlace[];
  /** The racks' and the errand places' walk-ups (the page's cards read them by id). */
  spots: Spot[];
}

/** A door the routines may stand beside (any built door kind: its ring and the point it faces). */
export interface RoutineDoor { id: string; ring: readonly [number, number]; face: readonly [number, number] }

export interface LifeTwoInput {
  doors: DoorsOn;
  /** Every built door with a ring and a face (services, arts, sports, edges, Stormside, life). */
  routineDoors: readonly RoutineDoor[];
  /** The walk-up rings already in the city (a rack never stands on one). */
  rings: ReadonlyArray<readonly [number, number]>;
  /** A point clear of every solid (cityServices.clearAt with the doors). */
  clear: (x: number, z: number) => boolean;
}

/** The built, open doors a routine stands beside (a drained or "soon" door has no routine's regulars). */
export function routineDoorsOf(o: DoorsOn): RoutineDoor[] {
  type D = { id: string; ring: readonly [number, number]; face: readonly [number, number]; isDrained?: boolean; look?: string };
  const all: D[] = [...doorsOnList(o), ...cityServiceDoors(o), ...cityArtsDoors(o), ...citySportsDoors(o), ...cityEdgesDoors(o), ...cityStormDoors(o), ...cityLifeDoors(o)] as D[];
  return all.filter((d) => !!ROUTINE_COUNTS[d.id] && !d.isDrained && d.look !== 'soon').map((d) => ({ id: d.id, ring: d.ring, face: d.face }));
}

export const NO_LIFE_TWO: LifeTwoPlan = Object.freeze({ clock: false, pick: 'clear' as WeatherPick, vehicles: false, spotsOn: false, blockRain: false, extra: undefined, racks: [], errands: [], spots: [] });

/** Pure (given the knob readers): the plan. Every knob at 0 = NO_LIFE_TWO's content. */
export function cityLifeTwoPlan(i: LifeTwoInput, read: { clock: boolean; pick: WeatherPick; vehicles: boolean; spotsOn: boolean } = readLifeTwo()): LifeTwoPlan {
  const { clock, pick, vehicles, spotsOn } = read;
  const blockRain = !!i.doors.stormside && !!i.doors.stormDrained?.includes('sts.blockcourt');
  let extra: ExtraStands | undefined;
  if (clock) {
    const spots: RoutineSpot[] = i.routineDoors.map((d) => ({ id: d.id, place: d.id, ring: d.ring, face: d.face }));
    const r = routineStands(spots);
    if (r.stands.length) extra = r;
  }
  const errands = cityErrands(spotsOn, !!i.doors.stormside);
  // a rack at every stop outside Venice's park (in the park you go on foot: its courts and watchers, Venice's phone frame exactly)
  const park = v1Area(), inPark = (x: number, z: number) => x >= park.minX && x <= park.maxX && z >= park.minZ && z <= park.maxZ;
  const racks = vehicles ? bikeRacks(i.clear, [...i.rings, ...errands.map((p) => p.ring)]).filter((r) => !inPark(r.ring[0], r.ring[1]) && !inPark(r.x, r.z)) : [];
  const spots: Spot[] = [
    ...racks.map((r): Spot => ({ id: r.id, label: 'Bike rack', district: '', at: r.ring, radius: RACK_RING_R, modes: [], route: '', kind: 'plaza' })),
    ...errands.map((p): Spot => ({ id: p.id, label: p.name, district: p.district, at: p.ring, radius: ERRAND_RING_R, modes: [], route: p.opens[0]?.href ?? '', kind: 'plaza' })),
  ];
  return { clock, pick, vehicles, spotsOn, blockRain, extra, racks, errands, spots };
}
export function readLifeTwo(): { clock: boolean; pick: WeatherPick; vehicles: boolean; spotsOn: boolean } {
  try { return { clock: cityLifeTimeOn(), pick: cityWeatherPick(), vehicles: cityVehiclesOn(), spotsOn: cityLifeSpotsOn() }; }
  catch { return { clock: false, pick: 'clear', vehicles: false, spotsOn: false }; }
}

/** Pure: how far (m) a point is from the nearest of these stands' rows (Infinity: none). */
export function peopleDistance(x: number, z: number, stands: readonly LifeStand[]): number {
  let best = Infinity;
  for (const s of stands) {
    const ax = s.a[0], az = s.a[2], bx = s.b[0], bz = s.b[2], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = L > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

export interface LifeTwoWorld {
  tier: string;
  streamOn: boolean;
  lights: LightRigHandle | null | undefined;
  rider: Rider | null;
  /** Inside a room now. */
  inRoom: () => boolean;
  inVenicePark: (x: number, z: number) => boolean;
  groundY: (x: number, z: number) => number | null;
  /** The stand ids city-c8's people are drawn at now (cityLifeView stats().stands), or none. */
  peopleStands: () => readonly string[];
}

export interface LifeTwo {
  stream(x: number, z: number): void;
  frame(dt: number, x: number, z: number): void;
  setOn(on: boolean): void;
  /** The ride's pace for movement (undefined: the run, today). */
  rideTop(): number | undefined;
  hour(): number | null;
  /** quality pass 28 (read only): the sky the weather drew last frame (lib/envWeather state), or null with no weather mounted. */
  sky(): Sky | null;
  stats(): Record<string, unknown>;
  dispose(): void;
}

/** How often where-you-are for the ride's pace is read again (s). */
const HERE_EVERY_S = 0.2;

/** Mount the plan (null when it has nothing to draw: every knob at 0). */
export function mountLifeTwo(scene: Scene, parent: TransformNode, plan: LifeTwoPlan, w: LifeTwoWorld): LifeTwo | null {
  const time: CityTime | null = plan.clock || plan.pick !== 'clear' || plan.blockRain
    ? mountCityTime(scene, { lights: w.lights, phone: w.tier === 'mobile', clock: plan.clock, pick: plan.pick, blockRain: plan.blockRain })
    : null;
  const view: RideView | null = plan.racks.length || plan.errands.length || plan.vehicles
    ? mountRideView(scene, parent, { tier: w.tier, streamOn: w.streamOn, racks: plan.racks, places: plan.errands, rider: w.rider, vehicles: plan.vehicles })
    : null;
  if (!time && !view) return null;
  const standById = new Map<string, LifeStand>([...LIFE_STANDS, ...(plan.extra?.stands ?? [])].map((s) => [s.id, s]));
  let hereSec = HERE_EVERY_S, here: RideHere = { inRoom: false, inVenicePark: false, peopleM: Infinity, flat: true };
  const flatAt = (x: number, z: number): boolean => {
    try {
      const y = [w.groundY(x + 0.5, z), w.groundY(x - 0.5, z), w.groundY(x, z + 0.5), w.groundY(x, z - 0.5)];
      if (y.some((v) => v === null)) return false;
      const [a, b, c, d] = y as number[];
      return Math.abs(a - b) <= 2 * FLAT_EPS && Math.abs(c - d) <= 2 * FLAT_EPS;
    } catch { return false; }
  };
  return {
    stream: (x, z) => view?.stream(x, z),
    frame(dt, x, z) {
      if (!view || !plan.vehicles) return;
      hereSec += dt;
      if (hereSec >= HERE_EVERY_S) {
        hereSec = 0;
        const stands = w.peopleStands().map((id) => standById.get(id)).filter((s): s is LifeStand => !!s);
        here = { inRoom: w.inRoom(), inVenicePark: w.inVenicePark(x, z), peopleM: peopleDistance(x, z, stands), flat: flatAt(x, z) };
      }
      view.frame(dt, x, z, here);
    },
    setOn: (on) => view?.setOn(on),
    rideTop: () => view?.top(),
    hour: () => (time && plan.clock ? time.hour() : null),
    sky: () => time?.weather?.state().sky ?? null,   // quality pass 28: read only
    stats: () => ({ time: time ? { hour: plan.clock ? time.hour() : null, pick: plan.pick, blockRain: plan.blockRain, weather: !!time.weather } : null, ride: view?.stats() ?? null, here }),
    dispose() { view?.dispose(); time?.dispose(); rideUi.reset(); },
  };
}
