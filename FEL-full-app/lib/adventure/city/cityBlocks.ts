/**
 * LANTERNSIDE, THE CITY SHELL — what stands on each piece (lane/city-shell, phase C1): the streets, the building massing and the
 * landmarks, as plain data the sim and the view both read (one source for what is drawn and what is solid; Venice's rule,
 * hubSolids.ts). Placeholder massing in each district's look (cityLayout.ts `look`), seeded per piece so every load, every probe
 * and every phone builds the same city. Nothing here is a place: no door, no walk-up (C2 adds those).
 *
 * THE STREETS. Every piece edge is a street: a 10 m road on the line, 5 m each side, so every piece corner is a crossing and every
 * walkable piece joins its neighbours (city.test.ts walks it). A building stands only inside its piece's 54 × 54 m lot.
 * Pure: no Babylon. Every number is [TUNE].
 */

import {
  CITY_COLS, CITY_DISTRICTS, CITY_ROWS, FOUNTAIN, GATE_ARCHES, MAP_STONE, SQUARE, districtOfCell, isVeniceCell, pieceRect,
  type CityDistrict, type Massing, type Rect,
} from './cityLayout';
import { DOORS_OFF, doorLot, doorsKey, type DoorsOn } from './cityDoors';   // lane/city-c2: a door's lot (absent = C1's massing)
import { HOME_CELL, HOME_CLEARED, HOME_GRASS } from '@/lib/homes/plotCell';   // lane/homes-cities: your plot's ground
import { DRESS_DISTRICTS, farColours, farTree, plainTree } from '@/lib/homes/dressLooks';
import { STREET_BLOCKS, STREET_CLEARED } from '@/lib/homes/streetSites';
import { STORMSIDE_CLEARED } from './cityRestoreLinks';   // lane/city-c7: the blocks Stormside's courts stand on

/** Half a street's width (m): the road straddles every piece edge. */
export const ROAD_HALF = 5;

export interface Building {
  id: string;
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** Height of the top (m). */
  h: number;
  /** Height of the bottom (m): 0 = on the ground; a crane's jib or a mast's lamp bank hangs higher. */
  y0?: number;
  wall: string;
  roof: string;
  /** A landmark: drawn as a far silhouette from everywhere (WORLD-LOCATIONS-SPEC §5.2), not only through the haze. */
  landmark?: boolean;
  /** A thin thing (a tower's mast, a crane's jib, a tree's canopy): not solid, not faced with windows. */
  open?: boolean;
  /** Faced with windows in the near rings (the facade texture); trees, stacks and stone are not. */
  windows?: boolean;
}

/** A flat patch on the ground (a road, the plaza's paving, a runway, a lawn), drawn a few millimetres apart. */
export interface Patch { minX: number; maxX: number; minZ: number; maxZ: number; color: string; y: number }

/** A small thing the near ring draws (thin instances): a lamp post or a tree. */
export interface PropSpot { kind: 'lamp' | 'tree' | 'pine'; x: number; z: number; s: number }

export interface PieceContent { k: number; r: number; district: string; ground: Patch[]; buildings: Building[]; props: PropSpot[] }

/** mulberry32: the same city every load. */
function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => { t += 0x6D2B79F5; let q = Math.imul(t ^ (t >>> 15), 1 | t); q ^= q + Math.imul(q ^ (q >>> 7), 61 | q); return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
}
const pick = <T,>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The square's pieces: Crossroads Court's middle 2 × 2 (no building: the plaza). */
export function isSquarePiece(k: number, r: number): boolean {
  const p = pieceRect(k, r);
  return p.minX >= SQUARE.x - 64 && p.maxX <= SQUARE.x + 64 && p.minZ >= SQUARE.z - 64 && p.maxZ <= SQUARE.z + 64;
}

/** The lot of a piece: inside its streets. */
export function lotOf(k: number, r: number): Rect {
  const p = pieceRect(k, r);
  return { minX: p.minX + ROAD_HALF, maxX: p.maxX - ROAD_HALF, minZ: p.minZ + ROAD_HALF, maxZ: p.maxZ - ROAD_HALF };
}

function bld(id: string, x0: number, x1: number, z0: number, z1: number, h: number, wall: string, roof: string, o: Partial<Building> = {}): Building {
  return { id, minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), h, wall, roof, windows: true, ...o };
}

/** Split a lot into a grid of `nx × nz` buildings with `gap` alleys; each gets a height from the district's band. */
function grid(id: string, lot: Rect, nx: number, nz: number, gap: number, d: CityDistrict, R: () => number, o: Partial<Building> = {}): Building[] {
  const out: Building[] = [];
  const w = (lot.maxX - lot.minX - gap * (nx - 1)) / nx, l = (lot.maxZ - lot.minZ - gap * (nz - 1)) / nz;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x0 = lot.minX + i * (w + gap), z0 = lot.minZ + j * (l + gap);
    const shrink = R() * 2;
    out.push(bld(`${id}.${i}${j}`, x0 + shrink, x0 + w - shrink, z0 + shrink, z0 + l - shrink, Math.round(lerp(d.look.lo, d.look.hi, R())), pick(R, d.look.walls), d.look.roof, o));
  }
  return out;
}

const LAMPS_EVERY = 16;
/** Lamp posts along the piece's north and west streets (the next piece lights its own east and south). */
function streetLamps(k: number, r: number): PropSpot[] {
  const p = pieceRect(k, r), out: PropSpot[] = [];
  for (let t = 8; t < 64; t += LAMPS_EVERY) {
    out.push({ kind: 'lamp', x: p.minX + t, z: p.minZ + ROAD_HALF + 0.6, s: 1 });
    out.push({ kind: 'lamp', x: p.minX + ROAD_HALF + 0.6, z: p.minZ + t, s: 1 });
  }
  return out;
}

function trees(lot: Rect, n: number, R: () => number, kind: 'tree' | 'pine', avoid: Rect[] = []): PropSpot[] {
  const out: PropSpot[] = [];
  for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
    const x = lerp(lot.minX + 3, lot.maxX - 3, R()), z = lerp(lot.minZ + 3, lot.maxZ - 3, R());
    if (avoid.some((a) => x > a.minX - 3 && x < a.maxX + 3 && z > a.minZ - 3 && z < a.maxZ + 3)) continue;
    out.push({ kind, x, z, s: lerp(0.8, 1.3, R()) }); i++;
  }
  return out;
}

/** Everything on one piece. Venice's pieces are empty here: Venice draws itself (courtsView and the env lanes).
 *  lane/city-c2: `doors` names C2's switches; a door's piece holds its door (cityDoors.doorLot). DOORS_OFF = C1's piece exactly. */
export function pieceContent(k: number, r: number, doors: DoorsOn = DOORS_OFF): PieceContent {
  const d = districtOfCell(k, r);
  const out: PieceContent = { k, r, district: d?.id ?? '', ground: [], buildings: [], props: [] };
  if (!d || isVeniceCell(k, r)) return out;
  const p = pieceRect(k, r), lot = lotOf(k, r), id = `city.${k}.${r}`;
  const R = rng(k * 7919 + r * 104729 + 17);
  const L = d.look;
  // the ground: the district's floor, then its streets (not on the water, the bluffs or the hills)
  out.ground.push({ minX: p.minX, maxX: p.maxX, minZ: p.minZ, maxZ: p.maxZ, color: L.ground, y: 0 });
  const paved = d.walkable;
  if (paved) {
    out.ground.push({ minX: p.minX, maxX: p.maxX, minZ: p.minZ - ROAD_HALF, maxZ: p.minZ + ROAD_HALF, color: L.street, y: 0.02 });
    out.ground.push({ minX: p.minX - ROAD_HALF, maxX: p.minX + ROAD_HALF, minZ: p.minZ, maxZ: p.maxZ, color: L.street, y: 0.02 });
    // the last column and row close their east and south streets too
    if (k === CITY_COLS - 1 || !districtOfCell(k + 1, r)?.walkable) out.ground.push({ minX: p.maxX - ROAD_HALF, maxX: p.maxX, minZ: p.minZ, maxZ: p.maxZ, color: L.street, y: 0.02 });
    if (r === CITY_ROWS - 1 || !districtOfCell(k, r + 1)?.walkable) out.ground.push({ minX: p.minX, maxX: p.maxX, minZ: p.maxZ - ROAD_HALF, maxZ: p.maxZ, color: L.street, y: 0.02 });
    out.props.push(...streetLamps(k, r));
  }
  const door = doorLot(k, r, doors);   // lane/city-c2
  const looks = !!doors.street || !!doors.home, tree = doors.street ? farTree : plainTree;   // lane/world-on: your home's neighbours wear them too: tint and shape only, no draw
  if (door?.replace) { out.ground.push(...door.ground); out.buildings.push(...(looks ? door.buildings.flatMap(tree) : door.buildings)); out.props.push(...door.props); return out; }
  const m: Massing = d.massing;
  switch (m) {
    case 'downtown': {
      if (isSquarePiece(k, r)) {   // the square: stone paving over the whole piece, its inner streets too (lamps, no building)
        out.ground.push({ minX: p.minX, maxX: p.maxX, minZ: p.minZ, maxZ: p.maxZ, color: '#CDBFA6', y: 0.03 });
        break;
      }
      const towers = grid(id, lot, 2, 2, 8, d, R);
      // the Tall Screen's tower (xr.tallscreen, a landmark): the east side of the square, its face to the fountain
      if (k === 13 && r === 6) { towers.length = 0; towers.push(bld(`${id}.tall`, lot.minX + 6, lot.minX + 30, lot.minZ + 4, lot.maxZ - 4, 78, '#8C7E6E', '#4A4038', { landmark: true })); }
      out.buildings.push(...towers);
      break;
    }
    case 'warehouses':
      out.buildings.push(...grid(id, lot, 1, 2, 8, d, R));
      break;
    case 'park': {
      const pav = (k + r) % 3 === 0 ? [bld(`${id}.pav`, lot.minX + 18, lot.maxX - 18, lot.minZ + 20, lot.maxZ - 20, 5, pick(R, L.walls), L.roof)] : [];
      out.buildings.push(...pav);
      out.ground.push({ minX: lot.minX + 2, maxX: lot.maxX - 2, minZ: lot.minZ + 2, maxZ: lot.maxZ - 2, color: '#78AE5E', y: 0.01 });
      // the big trees: canopies the far ring draws as one green mass each; the near ring adds their trunks
      const canopy = door?.canopy ?? { wall: '#4F8A3E', roof: '#5E9A48' };   // lane/city-c2: Blossom's cherries
      for (const t of trees(lot, 5, R, 'tree', door ? [...pav, ...door.avoid] : pav)) {
        out.props.push(t);
        out.buildings.push(bld(`${id}.canopy.${out.buildings.length}`, t.x - 3.2 * t.s, t.x + 3.2 * t.s, t.z - 3.2 * t.s, t.z + 3.2 * t.s, 9 * t.s, canopy.wall, canopy.roof, { open: true, windows: false }));
      }
      break;
    }
    case 'lowrise':
      // lane/city-c7 (city.stormside): the First Court's, the School Yard's and the Block Court's blocks are not built (the same
      // random draws, so every other block is exactly as before)
      out.buildings.push(...grid(id, lot, 2, 2, 7, d, R).filter((b) => !(doors.stormside && STORMSIDE_CLEARED.has(b.id)) && !(doors.home && HOME_CLEARED.has(b.id)) && !(doors.street && STREET_CLEARED.has(b.id))));
      if (doors.street) for (const b of STREET_BLOCKS) if (k === b.cell[0] && r === b.cell[1]) { out.ground.push(...b.paving); }   // lane/homes-cities: their walls are the street's own (cityStreetView withStreetWorld), so you can walk in
      if (doors.home && k === HOME_CELL[0] && r === HOME_CELL[1]) out.ground.push({ ...HOME_GRASS });   // lane/homes-cities
      break;
    case 'market': {
      const rows = grid(id, lot, 3, 2, 5, d, R);
      if (k === 11 && r === 10) rows.push(bld(`${id}.clock`, lot.minX + 23, lot.minX + 31, lot.minZ + 23, lot.minZ + 31, 34, '#B98A5A', '#6A3A2A', { landmark: true }));
      out.buildings.push(...rows.filter((b) => !(k === 11 && r === 10 && (b.id.endsWith('.10') || b.id.endsWith('.11')))));
      break;
    }
    case 'yard': {
      for (let i = 0; i < 4; i++) out.ground.push({ minX: p.minX, maxX: p.maxX, minZ: lot.minZ + 8 + i * 10, maxZ: lot.minZ + 9.5 + i * 10, color: '#5A524A', y: 0.03 });
      if ((k + r) % 2 === 0) out.buildings.push(bld(`${id}.shed`, lot.minX + 6, lot.maxX - 6, lot.minZ + 40, lot.maxZ - 2, Math.round(lerp(L.lo, L.hi, R())), pick(R, L.walls), L.roof));
      break;
    }
    case 'campus': {
      out.buildings.push(bld(`${id}.a`, lot.minX + 4, lot.minX + 30, lot.minZ + 6, lot.maxZ - 10, Math.round(lerp(L.lo, L.hi, R())), pick(R, L.walls), L.roof));
      if ((k + r) % 2) out.buildings.push(bld(`${id}.b`, lot.minX + 36, lot.maxX - 4, lot.minZ + 20, lot.maxZ - 6, Math.round(lerp(L.lo, L.hi, R())), pick(R, L.walls), L.roof));
      else out.ground.push({ minX: lot.minX + 34, maxX: lot.maxX - 2, minZ: lot.minZ + 2, maxZ: lot.maxZ - 2, color: '#6FAE5A', y: 0.01 });
      out.props.push(...trees(lot, 3, R, 'tree', out.buildings));
      break;
    }
    case 'stadia': {
      // one big venue per 2 × 2 of the hill, the rest concourse; floodlight towers at the hill's four corners (landmarks)
      if (k % 2 === 0 && r % 2 === 0 && r < 4) out.buildings.push(bld(`${id}.venue`, lot.minX + 4, lot.maxX - 4, lot.minZ + 4, lot.maxZ - 4, Math.round(lerp(L.lo, L.hi, R())), pick(R, L.walls), L.roof));
      if ((k === 10 || k === 13) && (r === 0 || r === 4)) {
        const fx = k === 10 ? lot.minX + 4 : lot.maxX - 4, fz = r === 0 ? lot.minZ + 4 : lot.maxZ - 4;
        out.buildings.push(bld(`${id}.mast`, fx - 0.8, fx + 0.8, fz - 0.8, fz + 0.8, 44, '#9AA2AC', '#9AA2AC', { landmark: true, windows: false }));
        out.buildings.push(bld(`${id}.lamps`, fx - 4, fx + 4, fz - 0.8, fz + 0.8, 48, '#FFF3C4', '#FFF3C4', { landmark: true, open: true, windows: false, y0: 44 }));
      }
      break;
    }
    case 'grove': {
      if ((k + r) % 3 === 1) out.buildings.push(bld(`${id}.hall`, lot.minX + 14, lot.maxX - 14, lot.minZ + 16, lot.maxZ - 16, Math.round(lerp(L.lo, L.hi, R())), pick(R, L.walls), L.roof, { windows: false }));
      for (const t of trees(lot, 9, R, 'pine', out.buildings)) {
        out.props.push(t);
        out.buildings.push(bld(`${id}.cedar.${out.buildings.length}`, t.x - 2.2 * t.s, t.x + 2.2 * t.s, t.z - 2.2 * t.s, t.z + 2.2 * t.s, 13 * t.s, '#2F5A34', '#3A6A3E', { open: true, windows: false }));
      }
      break;
    }
    case 'docks': {
      // container stacks in rows (the freight yard) and a shed; cranes on the water's edge every third piece (landmarks)
      const cols = ['#B5523B', '#3F6E8C', '#C9A23A', '#5E7F4A', '#8A8F96'];
      for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) {
        if (R() < 0.3) continue;
        const x0 = lot.minX + 2 + i * 18, z0 = lot.minZ + 4 + row * 16;
        out.buildings.push(bld(`${id}.box.${row}${i}`, x0, x0 + 14, z0, z0 + 6, 2.6 * (1 + Math.floor(R() * 3)), pick(R, cols), '#4A4D52', { windows: false }));
      }
      if (r === 16 && k % 3 === 1) {
        out.buildings.push(bld(`${id}.crane`, lot.minX + 24, lot.minX + 28, lot.maxZ - 6, lot.maxZ - 2, 38, '#D9A23A', '#D9A23A', { landmark: true, windows: false }));
        out.buildings.push(bld(`${id}.jib`, lot.minX + 24, lot.minX + 28, lot.maxZ - 34, lot.maxZ + 20, 38, '#D9A23A', '#D9A23A', { landmark: true, open: true, windows: false, y0: 35 }));
      }
      break;
    }
    case 'airfield': {
      if (r === 3) out.ground.push({ minX: p.minX, maxX: p.maxX, minZ: p.minZ + 22, maxZ: p.maxZ - 22, color: '#3E4044', y: 0.03 });   // the runway
      if (k === 18 && r === 5) out.buildings.push(bld(`${id}.hangar`, p.minX - 40, p.maxX - 6, lot.minZ + 2, lot.maxZ - 2, 30, '#B8BCC2', '#7A8088', { landmark: true }));
      if (k === 15 && r === 1) out.buildings.push(bld(`${id}.tower`, lot.minX + 20, lot.minX + 28, lot.minZ + 20, lot.minZ + 28, 28, '#9AA0A8', '#5A6470', { landmark: true }));
      break;
    }
    case 'lift': {
      if (r === 2) out.buildings.push(bld(`${id}.station`, lot.minX + 10, lot.maxX - 10, lot.minZ + 10, lot.maxZ - 22, 10, '#9C7A52', L.roof));
      if (r < 2) for (const t of trees(lot, 7, R, 'pine')) out.props.push(t);
      // the cable's pylons, north up the hill (landmarks)
      if (k === 4) out.buildings.push(bld(`${id}.pylon`, p.minX + 30, p.minX + 32, p.minZ + 30, p.minZ + 32, 22 + (2 - r) * 10, '#6A6E72', '#6A6E72', { landmark: true, windows: false }));
      break;
    }
    case 'bluffs':
      out.buildings.push(bld(`${id}.bluff`, p.minX, p.maxX, p.minZ, p.maxZ, 6 + 10 * (2 - r) / 2 + R() * 4, '#A89A78', '#B5A884', { windows: false }));
      break;
    case 'hills':
      out.buildings.push(bld(`${id}.hill`, p.minX, p.maxX, p.minZ, p.maxZ, 10 + R() * 16, '#6A7A4A', '#7A8A5A', { windows: false }));
      break;
    case 'water':
    case 'venice':
      break;
  }
  if (door) { out.ground.push(...door.ground); out.buildings.push(...door.buildings); out.props.push(...door.props); }   // lane/city-c2
  if (looks && DRESS_DISTRICTS.has(out.district)) out.buildings = out.buildings.map(farColours).flatMap(tree);   // lane/homes-cities: the colours they wear when you come near (blockDress)
  return out;
}

const cache = new Map<string, PieceContent[]>();
/** Every piece's content (built once per mix of C2's switches; DOORS_OFF = C1's city). */
export function cityPieces(doors: DoorsOn = DOORS_OFF): readonly PieceContent[] {
  const key = doorsKey(doors);
  let c = cache.get(key);
  if (!c) {
    c = [];
    for (let r = 0; r < CITY_ROWS; r++) for (let k = 0; k < CITY_COLS; k++) c.push(pieceContent(k, r, doors));
    cache.set(key, c);
  }
  return c;
}

/** The far mountain beyond Highpine (a landmark silhouette north of the grid: the Mountain zone the lift goes up to). */
export const MOUNTAIN = { x: 96, z: -720, w: 520, d: 240, h: 150 } as const;

/** The square's furniture as landmarks of the hub (always drawn with the square): the fountain rim, the gate arches, the stone. */
export function squareFurniture(): Building[] {
  const out: Building[] = [];
  const f = FOUNTAIN;
  out.push(bld('xr.fountain', f.x - f.r, f.x + f.r, f.z - f.r, f.z + f.r, 0.7, '#B9AE9C', '#8FB8C9', { windows: false }));
  for (const a of GATE_ARCHES) {
    // two posts and a lintel, the arch's opening facing the fountain; the posts sit across the arch (perpendicular to its yaw)
    const cx = Math.cos(a.yaw), sz = Math.sin(a.yaw), half = 3;
    for (const s of [-1, 1]) {
      const px = a.x + cx * half * s, pz = a.z + sz * half * s;
      out.push(bld(`${a.id}.post${s}`, px - 0.5, px + 0.5, pz - 0.5, pz + 0.5, 6, '#B9AE9C', '#A39883', { windows: false }));
    }
  }
  out.push(bld('xr.mapstone', MAP_STONE.x - 1.4, MAP_STONE.x + 1.4, MAP_STONE.z - 0.9, MAP_STONE.z + 0.9, 1, '#8C8274', '#A8C0A0', { windows: false }));
  return out;
}

/** Districts as a list for the guard and the map. */
export const WALKABLE_DISTRICTS = CITY_DISTRICTS.filter((d) => d.walkable && d.id !== 'venice').map((d) => d.id);
