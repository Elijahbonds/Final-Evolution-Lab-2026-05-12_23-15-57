/**
 * LANTERNSIDE, PHASE 4 PART B — where the house screens stand (lane/city-c4b; docs/WORLD-LOCATIONS-SPEC.md §4f "Promos and the
 * studio", §6 phase 4 and its channel-step table).
 *
 * Evolution Hall, the Nexus campus and the Broadcast House are places with a dark arch of their own: C3's machinery
 * (cityServices.cityServiceDoors) puts their doors on those slots. The promo surfaces are fixtures the spec hangs on other places
 * (cityArches CITY_FIXTURES: no arch, no slot), so they are placed here, by rule, so every load and every phone builds the same city:
 *
 *   the Show Board      beside the Broadcast House's door, on the same street front;
 *   the Tall Screen     its ring at the foot of the Tall Screen's tower (cityBlocks, the square's east side), facing the fountain;
 *                       nothing is drawn (the tower is the screen: posters, no video yet);
 *   billboards          one on the square, one each in Soundcheck Row, Hearth Market and the Commons, near the district's stop;
 *   stop panels         one at every Lantern Line stop of the city's own districts (Venice's stop is Venice's code).
 *
 * Each spot is the first, searching outward from its anchor, that stands on open ground of its own district (clear of every
 * building and prop the city builds, the square's fountain and gate ring), whose ring keeps 8.5 m from every other walk-up ring
 * and 6 m from a stop's arrival point, with a clear way back outside the ring. Not solid (a slab on a post), so no street changes.
 * Pure: no Babylon. Every number is a first-cut layout size ([TUNE]), not a tuned feel number.
 */

import { CITY_STOPS, CITY_WALKUPS, FOUNTAIN, GATE_ARCHES, MAP_STONE, SQUARE, cityDistrictAt, isVeniceCell, pieceAt, pieceRect, stopById } from './cityLayout';
import { cityPieces, lotOf, squareFurniture } from './cityBlocks';
import { archSlotOf, cityDarkArches } from './cityArches';
import { CITY_DOORS, type DoorsOn } from './cityDoors';
import { BILLBOARD_IDS, PROMO_SURFACE_IDS, STOP_PANEL_STOPS, houseCardById } from './cityServiceLinks';
import { pickCityPromo } from '@/lib/stream/program-guide';

export interface HouseSpot {
  id: string;
  /** The slab's foot (the Tall Screen: the tower's face). */
  x: number;
  z: number;
  ring: readonly [x: number, z: number];
  back: readonly [x: number, z: number];
  face: readonly [x: number, z: number];
}

/** The Tall Screen's tower (cityBlocks: piece 13, 6, the lot's west 6–30 m): its face to the fountain. */
export function tallScreenFace(): { x: number; z: number } {
  const lot = lotOf(13, 6);
  return { x: lot.minX + 6, z: (lot.minZ + lot.maxZ) / 2 };
}

/** The billboards' anchors: the square's north-west corner, and the stops of three busy districts. */
const BILLBOARD_AT: Readonly<Record<string, readonly [number, number]>> = {
  'xr.billboards.square': [SQUARE.x - 40, SQUARE.z - 40],
  'xr.billboards.soundcheck': stopById('soundcheck')!.at,
  'xr.billboards.market': stopById('market')!.at,
  'xr.billboards.commons': stopById('commons')!.at,
};

/** Rings no house ring may come within 8.5 m of: C1's walk-ups, the doors of C2, and every place arch's slot (the services', the
 *  house's and the dark ones: the same slots whatever is switched on) and the gate arches. */
function otherRings(o: DoorsOn): Array<readonly [number, number]> {
  const slots = cityDarkArches({ hoops: o.hoops, story: true, dark: true, drained: false });
  return [
    ...CITY_WALKUPS.map((w) => [w.x, w.z] as const),
    ...CITY_DOORS.map((d) => d.ring),
    ...slots.map((a) => a.ring),
  ];
}

/** Is (x, z) at least `m` metres clear of every solid the city builds (buildings and props), the square's furniture included? */
function clear(x: number, z: number, m: number, o: DoorsOn): boolean {
  const p = pieceAt(x, z);
  if (!p || isVeniceCell(p[0], p[1])) return false;
  for (const q of cityPieces(o)) {
    const r = pieceRect(q.k, q.r);
    if (x < r.minX - 40 || x > r.maxX + 40 || z < r.minZ - 40 || z > r.maxZ + 40) continue;
    for (const b of q.buildings) if (!b.open && x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m) return false;
    for (const s of q.props) if (Math.hypot(s.x - x, s.z - z) < m + 0.5) return false;
  }
  if (Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < FOUNTAIN.r + m + 1) return false;
  if (Math.hypot(x - MAP_STONE.x, z - MAP_STONE.z) < m + 2) return false;
  for (const g of GATE_ARCHES) if (Math.hypot(x - g.x, z - g.z) < m + 4) return false;
  for (const b of squareFurniture()) if (x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m) return false;
  return true;
}

const RADII = [7, 9, 11, 13, 16, 19, 23, 27] as const;
const ANGLES = 16;
const RING_OUT = 2.5, BACK_OUT = 8.5;

/** The first clear spot round an anchor (searching outward), or undefined. The slab faces the anchor, its ring in front of it. */
function placeNear(id: string, ax: number, az: number, district: string, taken: Array<readonly [number, number]>, o: DoorsOn): HouseSpot | undefined {
  for (const r of RADII) {
    for (let i = 0; i < ANGLES; i++) {
      const a = (i / ANGLES) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a);
      const x = ax + ux * r, z = az + uz * r;
      // the ring between the slab and the anchor; the way back further toward the anchor (the street the stop stands on)
      const ring = [x - ux * RING_OUT, z - uz * RING_OUT] as const;
      const back = [x - ux * BACK_OUT, z - uz * BACK_OUT] as const;
      if (!spotOk(x, z, ring, back, district, taken, o)) continue;
      return { id, x, z, ring, back, face: [x, z] };
    }
  }
  return undefined;
}

function spotOk(x: number, z: number, ring: readonly [number, number], back: readonly [number, number], district: string, taken: Array<readonly [number, number]>, o: DoorsOn): boolean {
  for (const [px, pz] of [[x, z], ring, back]) {
    const d = cityDistrictAt(px, pz);
    if (!d || d.id !== district || !d.walkable) return false;
  }
  if (!clear(x, z, 0.8, o) || !clear(ring[0], ring[1], 1.5, o) || !clear(back[0], back[1], 1.2, o)) return false;
  if (taken.some(([tx, tz]) => Math.hypot(tx - ring[0], tz - ring[1]) < 8.5)) return false;
  if (CITY_STOPS.some((s) => Math.hypot(s.at[0] - ring[0], s.at[1] - ring[1]) < 6)) return false;
  return true;
}

const cache = new Map<string, HouseSpot[]>();

/** Every promo fixture's spot (the Show Board, the Tall Screen, the billboards, the stop panels), whatever is switched on (the
 *  spots do not move with the switches, so a way back always finds its place). */
export function houseFixtureSpots(o: DoorsOn): readonly HouseSpot[] {
  const key = `${+o.hoops}${+o.story}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out: HouseSpot[] = [];
  const taken = otherRings(o);
  const add = (s: HouseSpot | undefined) => { if (s) { out.push(s); taken.push(s.ring); } };
  // the Show Board: on the Broadcast House's street front, beside its door (9–14 m along), its face north like the door's
  const house = archSlotOf('bc.house', o);
  if (house) {
    for (const dx of [9, -9, 10.5, -10.5, 12, -12, 14, -14]) {
      const x = house.x + dx, z = house.z - 0.3, ring = [x, house.z - RING_OUT] as const, back = [x, house.z - BACK_OUT - 2] as const;
      if (cityDistrictAt(ring[0], ring[1])?.id === 'crossroads' && clear(ring[0], ring[1], 1.5, o) && clear(back[0], back[1], 1.2, o)
        && !taken.some(([tx, tz]) => Math.hypot(tx - ring[0], tz - ring[1]) < 8.5)) {
        add({ id: 'bc.showboard', x, z, ring, back, face: [x, z] });
        break;
      }
    }
  }
  // the Tall Screen: the ring in front of the tower's face, toward the fountain
  const t = tallScreenFace();
  for (const [dx, dz] of [[-5, 0], [-6, 0], [-5, 6], [-5, -6], [-7, 10], [-7, -10]] as const) {
    const ring = [t.x + dx, t.z + dz] as const, back = [ring[0] - 6.5, ring[1]] as const;
    const ok = [ring, back].every(([px, pz]) => cityDistrictAt(px, pz)?.id === 'crossroads')
      && clear(ring[0], ring[1], 1.5, o) && clear(back[0], back[1], 1.2, o)
      && !taken.some(([tx, tz]) => Math.hypot(tx - ring[0], tz - ring[1]) < 8.5)
      && !CITY_STOPS.some((st) => Math.hypot(st.at[0] - ring[0], st.at[1] - ring[1]) < 6);
    if (ok) { add({ id: 'xr.tallscreen', x: t.x, z: ring[1], ring, back, face: [t.x, ring[1]] }); break; }
  }
  for (const id of BILLBOARD_IDS) {
    const [ax, az] = BILLBOARD_AT[id];
    add(placeNear(id, ax, az, houseCardById(id)!.district, taken, o));
  }
  for (const s of STOP_PANEL_STOPS) {
    const stop = stopById(s);
    if (stop) add(placeNear(`xr.stoppanels.${s}`, stop.at[0], stop.at[1], s, taken, o));
  }
  cache.set(key, out);
  return out;
}

export const houseFixtureSpot = (id: string, o: DoorsOn): HouseSpot | undefined => houseFixtureSpots(o).find((s) => s.id === id);

// ── the day's promo on a surface ────────────────────────────────────────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;
/** The surfaces in a fixed order (the Show Board and the Tall Screen first): each starts at its own place in the house list. */
const SURFACES: readonly string[] = ['bc.showboard', 'xr.tallscreen', ...PROMO_SURFACE_IDS];

export interface CityPromoOpen {
  headline: string;
  cta: string;
  /** The page's path and query (the door adds `?from=city&spot=`), and its hash after that. */
  path: string;
  hash: string;
  /** A promo for a place of the city (`/play/city?at=<stop>`): the stop the city takes you to; no page is opened. */
  at?: string;
}

/** The house promo a surface shows at `now` (the UTC day): FEL's own (program-guide cityPromos), the same for everyone. */
export function cityPromoOpen(surfaceId: string, now: number): CityPromoOpen | null {
  const i = Math.max(0, SURFACES.indexOf(surfaceId));
  const p = pickCityPromo(i, Math.floor(now / DAY_MS));
  if (!p) return null;
  const [beforeHash, hash = ''] = p.href.split('#');
  const [path, query = ''] = beforeHash.split('?');
  const at = path === '/play/city' ? new URLSearchParams(query).get('at') ?? undefined : undefined;
  return { headline: p.headline, cta: p.cta, path: beforeHash, hash: hash ? `#${hash}` : '', ...(at && stopById(at) ? { at } : {}) };
}
