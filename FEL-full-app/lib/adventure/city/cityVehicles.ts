/**
 * LANTERNSIDE, PHASE 9 "LIFE II" — the bike and the board (lane/city-c9; docs/WORLD-LOCATIONS-SPEC.md §4b item 8 and §6.1 decision 9,
 * owner card 2026-12-08 pick 8: "Bike and board in the city; the kart on circuits only; the car as a taxi cutaway"). Pure: no Babylon.
 *
 *   racks   one at every Lantern Line stop, beside it (never on another ring): take a bike there, leave it at any rack or just get
 *           off (it goes back to its rack: nothing is lost, nothing is owned).
 *   bike    rides the streets and the seam street's bike path at about twice the run (the run's 9 m/s → 18). Cosmetic physics
 *           only: it is the player's own movement with a higher top speed (movement's `rideTopOf`, like a mount's pace), so the
 *           solids, the slopes, the turning and the skid are the run's. Off the street it rolls at a jog.
 *   board   from your inventory (every player has one: no item, no price), anywhere outside, slopes and ramps included, at lib/board's skate
 *           pace (BoardPhysics 'skate' maxSpeed, 13 m/s): the board modes' ride feel at the city's scale.
 *   people  "no driving among people" (decision 9): within PEOPLE_CLEAR_M of a stand that has people and on the square, a vehicle
 *           goes at a walk. Inside a room and in Venice's park (its courts and watchers: untouched) you step off.
 *   never   no kart in the city, no car (the taxi is fast travel), no driving among people. No new database row, nothing bought.
 *
 * Every number is a first-cut size or pace ([TUNE]), not a tuned feel number: the run's own numbers are untouched.
 */

import { BoardPhysics } from '@/lib/board/board-physics';
import { CITY_MIN_X, CITY_MIN_Z, CITY_STOPS, PIECE_M, SEAM, SQUARE, cityDistrictAt, isVeniceCell, pieceAt, type CityStop } from './cityLayout';
import { ROAD_HALF } from './cityBlocks';

export type Ride = 'none' | 'bike' | 'board';

/** The run's top (adventure movement params, ground.runSpeed). The bike rides at about twice it (§4b item 8). [TUNE] */
export const RUN_SPEED = 9;
export const BIKE_TOP = 2 * RUN_SPEED;
/** Off the street the bike rolls at a jog (the run's jogSpeed). [TUNE] */
export const BIKE_OFF_STREET = 6;
/** Among people and on the square: a walk. [TUNE] */
export const AMONG_PEOPLE_TOP = 3.2;
export const PEOPLE_CLEAR_M = 10;
/** The board's top: lib/board's skate pace (BoardPhysics 'skate' cfg.maxSpeed), the board modes' own feel. */
let boardTop: number | null = null;
export function boardTopSpeed(): number {
  if (boardTop === null) { try { boardTop = new BoardPhysics('skate').cfg.maxSpeed; } catch { boardTop = 13; } }
  return boardTop;
}

/** Is (x, z) on a street of the city (the 10 m road along every piece edge, outside Venice and the square) or the seam street? */
export function onStreet(x: number, z: number): boolean {
  if (x >= SEAM.minX && x <= SEAM.maxX && z >= SEAM.minZ && z <= SEAM.maxZ) return true;   // the seam street, the bike path's door
  const c = pieceAt(x, z);
  if (!c || isVeniceCell(c[0], c[1]) || inSquare(x, z)) return false;
  const d = cityDistrictAt(x, z);
  if (!d || !d.walkable) return false;
  const lx = (x - CITY_MIN_X) - Math.round((x - CITY_MIN_X) / PIECE_M) * PIECE_M;
  const lz = (z - CITY_MIN_Z) - Math.round((z - CITY_MIN_Z) / PIECE_M) * PIECE_M;
  return Math.min(Math.abs(lx), Math.abs(lz)) <= ROAD_HALF + 0.5;
}
export const inSquare = (x: number, z: number): boolean => Math.abs(x - SQUARE.x) <= SQUARE.half && Math.abs(z - SQUARE.z) <= SQUARE.half;

/** Where a vehicle is, for its pace. */
export interface RideHere {
  /** Inside a room (an interior): step off. */
  inRoom: boolean;
  /** In Venice's park (its courts and watchers). */
  inVenicePark: boolean;
  /** The nearest stand with people, in metres (Infinity: none). */
  peopleM: number;
  /** lane/travel: not the city's ground (the Coast): no streets and no square are looked up. */
  open?: boolean;
}

/** Pure: a vehicle's top speed at (x, z), or 'off' (you step off: a room or Venice's park). lane/travel, 2026-12-28:
 *  the board stays under you on a slope, over a kerb, off a ramp and in the air (it used to be thrown off by all four). */
export function rideTop(ride: Ride, x: number, z: number, h: RideHere): number | 'off' | undefined {
  if (ride === 'none') return undefined;
  if (h.inRoom || h.inVenicePark) return 'off';   // Venice's park (its courts and watchers): on foot, and a phone draws Venice's frame exactly
  if (h.open) return ride === 'board' ? boardTopSpeed() : 'off';
  if (h.peopleM < PEOPLE_CLEAR_M || inSquare(x, z)) return AMONG_PEOPLE_TOP;
  if (ride === 'bike') return onStreet(x, z) ? BIKE_TOP : BIKE_OFF_STREET;
  return boardTopSpeed();
}

// ── the racks ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface BikeRack { id: string; stop: string; x: number; z: number; /** the rack runs along x (true) or z */ alongX: boolean; ring: readonly [number, number] }
/** A rack's walk-up ring radius (smaller than a door's: it stands beside a stop). [TUNE] */
export const RACK_RING_R = 2.5;
/** Rack spots to try round a stop (dx, dz, along x): beside it on the pavement first. [TUNE] */
const RACK_TRY: ReadonlyArray<readonly [number, number, boolean]> = [[7, 0, false], [-7, 0, false], [0, 7, true], [0, -7, true], [9, 3, false], [-9, 3, false], [3, 9, true], [-3, -9, true], [11, 0, false], [0, 11, true]];

/**
 * Pure: a rack beside every stop. `clear(x, z)` says a point is clear of every solid (cityServices.clearAt), `rings` the walk-up
 * rings already there (a rack never stands on one): the first tried spot clear for the rack's length and its ring wins.
 */
export function bikeRacks(clear: (x: number, z: number) => boolean, rings: ReadonlyArray<readonly [number, number]>, stops: readonly CityStop[] = CITY_STOPS): BikeRack[] {
  const out: BikeRack[] = [];
  for (const s of stops) {
    for (const [dx, dz, alongX] of RACK_TRY) {
      const x = s.at[0] + dx, z = s.at[1] + dz;
      const ends: Array<[number, number]> = alongX ? [[x - 1.6, z], [x, z], [x + 1.6, z]] : [[x, z - 1.6], [x, z], [x, z + 1.6]];
      const ring: [number, number] = alongX ? [x, z + (dz >= 0 ? -2.2 : 2.2)] : [x + (dx >= 0 ? -2.2 : 2.2), z];
      if (!ends.every(([a, b]) => clear(a, b)) || !clear(ring[0], ring[1])) continue;
      if (rings.some(([a, b]) => Math.hypot(a - ring[0], b - ring[1]) < 4 + RACK_RING_R + 0.5)) continue;
      if (Math.hypot(ring[0] - s.at[0], ring[1] - s.at[1]) < 2) continue;   // you arrive at a stop: never straight into the rack's card
      out.push({ id: `ride.rack.${s.id}`, stop: s.id, x, z, alongX, ring });
      break;
    }
  }
  return out;
}
export const rackPieceOf = (r: Pick<BikeRack, 'x' | 'z'>): [number, number] => [Math.floor((r.x - CITY_MIN_X) / PIECE_M), Math.floor((r.z - CITY_MIN_Z) / PIECE_M)];

// ── what the page asks, and what it shows ──────────────────────────────────────────────────────────────────────────────────
/** The page's store for the ride (Venice's hubUi pattern): the mode writes the state, the page asks to get on or off. */
export interface RideState { ride: Ride; /** the board can be ridden here (outside, not among people) */ boardOk: boolean; atRack: string | null }
class RideUi {
  private state: RideState = { ride: 'none', boardOk: false, atRack: null };
  private ask: Ride | null = null;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): RideState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  set(s: RideState): void {
    if (s.ride === this.state.ride && s.boardOk === this.state.boardOk && s.atRack === this.state.atRack) return;
    this.state = s; this.listeners.forEach((fn) => fn());
  }
  /** Ask to ride ('bike' at a rack, 'board' anywhere outside) or to get off ('none'). The mode takes it on its next frame. */
  request(r: Ride): void { this.ask = r; }
  take(): Ride | null { const a = this.ask; this.ask = null; return a; }
  reset(): void { this.ask = null; this.set({ ride: 'none', boardOk: false, atRack: null }); }
}
export const rideUi = new RideUi();

/** Pure: may the player take this ride now (a bike only at a rack; the board only where it rolls; never inside a room)? */
export function mayRide(r: Ride, atRack: string | null, boardOk: boolean): boolean {
  return r === 'none' || (r === 'bike' && !!atRack) || (r === 'board' && boardOk);
}
