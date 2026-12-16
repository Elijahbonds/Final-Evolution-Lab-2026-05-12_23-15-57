/**
 * LANTERNSIDE, PHASE 6 — "wheels and edges": where they stand, what is drawn, their rooms (lane/city-c6; docs/WORLD-LOCATIONS-SPEC.md
 * §6 phase 6, §2.3, §5.3; the cards are cityEdgesLinks.ts).
 *
 *   far      the five places (the Harbor Circuit, Pit Row Garage, the Freight Yard, the Airfield, the Cable Car) take the slots their
 *            dark arches had (cityArches.archSlotOf), as C3's services and C4's places did, so switching `city.edges` moves nothing
 *            else. Each is drawn in the far city's ONE mesh as the arch's own four boxes, re-coloured (its posts, lintel and lit
 *            opening): the dark arch leaves the far mesh as the door joins it, so the far mesh does not grow by one triangle (the
 *            shared far mesh is at 4,492 of its 4,500-triangle cap with every phase-4 switch on; that cap is never raised).
 *   near     everything else — each place's extras (the circuit's start gantry and painted grid on the street, the garage's sign
 *            band and the kart out front, the freight gate's crane beam and barrier, the Airfield's windsock and plane, the Cable
 *            Car's station roof, cable and cabin) and every start grid (§2.3: the chequered line, the slots, the gantry with its
 *            lights and its name board) — is drawn by cityEdgesView.ts into ONE small mesh of its own, built only from the places on
 *            the pieces the near rings hold (C3's near-only rule, per piece), and hidden in Venice's park on a phone (the quiet rule).
 *            No texture, no file. Not solid (C3's rule): paint on the street and open frames.
 *   rings    one ring at most: the nearest edges ring within EDGES_RING_SHOW_M (city-c5's rule for its sports rings).
 *   grids    a start grid is not a place of the JSON: it stands where its card's anchor says, moved outward to the first spot that is
 *            open ground of its own district, clear of every solid the city builds, whose ring keeps 8.5 m from every other ring of
 *            the city (every arch slot, door, walk-up and house screen, whatever is switched on) and 6 m from every stop.
 *   drained  a place or grid with a story gate (`unlock`) is drawn drained — its opening dark, its lintel grey, its lights off — under
 *            env-restore's life level (`world.lifeOn`, shipped 0) while its flag is unset; its door still opens (owner pick 3).
 *   rooms    the spec's two interiors (Pit Row Garage: your kart on a lift; the Cable Car: a cabin) get a room from the shared interior
 *            kit (interior/roomKit, lane/city-c4a), re-dressed. Behind `city.edgesRooms`.
 *
 * Pure: no Babylon. Every number is a first-cut layout size ([TUNE]), not a tuned feel number.
 */

import type { Building, Patch } from './cityBlocks';
import { archSlotOf, cityDarkArches } from './cityArches';
import { CITY_DOORS, doorFrame, type DoorsOn } from './cityDoors';
import { BACK_OUT, clearAt } from './cityServices';
import { houseFixtureSpots } from './cityHouse';
import { citySportsDoors } from './citySports';   // merging lane/city-c5: its rings too
import { CITY_MIN_X, CITY_MIN_Z, CITY_RING_R, CITY_STOPS, CITY_WALKUPS, FOUNTAIN, GATE_ARCHES, MAP_STONE, PIECE_M, cityDistrictAt, isVeniceCell, pieceAt } from './cityLayout';
import { EDGES_CARDS, edgesCardById, edgesIdsOn, type EdgesCard } from './cityEdgesLinks';
import { shade, type RoomSpec } from './interior/roomKit';
import type { RoomDoor } from './interior/cityRooms';

export interface EdgesDoor extends EdgesCard {
  /** The façade's base: an arch slot (its face looks north, −z), or a grid's gantry middle. */
  x: number;
  z: number;
  onWall: boolean;
  /** A grid's direction from its ring to its gantry (unit, axis-aligned): the line runs across it. [0, 0] for a place. */
  dir: readonly [dx: number, dz: number];
  ring: readonly [x: number, z: number];
  back: readonly [x: number, z: number];
  face: readonly [x: number, z: number];
  /** Drawn drained now (world.lifeOn on, its story flag unset). */
  isDrained: boolean;
}

/** An edges ring shows only while it is the nearest edges ring within this many metres (cityEdgesView). [TUNE] */
export const EDGES_RING_SHOW_M = 12;
/** A grid's half-width across its line (m): its gantry's posts stand this far each side of the middle. [TUNE] */
export const GRID_HALF = 5.5;
/** A grid's search (m): rings outward from its anchor, angles per ring; its ring this far in front of the gantry, the way back further. [TUNE] */
const GRID_RADII = [0, 4, 7, 10, 13, 16, 20, 24, 28, 33, 38] as const;
const GRID_ANGLES = 16;
const GRID_RING_OUT = 4, GRID_BACK_OUT = 11;
/** Every grid ring keeps this far from every other ring, and this far from a stop's arrival point (C4b's house rule). */
export const EDGES_RING_GAP = 8.5, EDGES_STOP_GAP = 6;

// ── where they stand ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Every ring of the city that is not this lane's, whatever is switched on (the slots do not move with the switches): C1's walk-ups,
 *  C2's doors, every place's arch slot (the dark ones and the ones a door stands on), the house's promo screens and city-c5's sports. */
export function edgesOtherRings(o: Pick<DoorsOn, 'hoops'>): Array<readonly [number, number]> {
  const all: DoorsOn = { hoops: o.hoops, story: true, dark: true, drained: false };
  return [
    ...CITY_WALKUPS.map((w) => [w.x, w.z] as const),
    ...CITY_DOORS.map((d) => d.ring),
    ...cityDarkArches(all).map((a) => a.ring),
    ...houseFixtureSpots(all).map((s) => s.ring),
    ...citySportsDoors({ ...all, sports: true }).map((d) => d.ring),   // lane/city-c5's sports places (the seam street's too)
  ];
}

/** Is (x, z) at least `m` clear of every solid the city builds (buildings and props) and the square's furniture? */
function clearOf(x: number, z: number, m: number, o: DoorsOn): boolean {
  const p = pieceAt(x, z);
  if (!p || isVeniceCell(p[0], p[1])) return false;
  if (!clearAt(x, z, o, m)) return false;
  if (Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < FOUNTAIN.r + m + 1) return false;
  if (Math.hypot(x - MAP_STONE.x, z - MAP_STONE.z) < m + 2) return false;
  for (const g of GATE_ARCHES) if (Math.hypot(x - g.x, z - g.z) < m + 4) return false;
  return true;
}

type Spot = Omit<EdgesDoor, keyof EdgesCard | 'isDrained'>;

/** A grid's spot: searching outward from its anchor, the first whose ring, gantry posts and way back stand on walkable ground of its
 *  own district, clear of every solid, the ring clear of every other ring and stop. */
function placeGrid(c: EdgesCard, taken: ReadonlyArray<readonly [number, number]>, o: DoorsOn): Spot | undefined {
  const [ax, az] = c.grid!.anchor;
  for (const r of GRID_RADII) {
    const n = r ? GRID_ANGLES : 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rx = ax + Math.cos(a) * r, rz = az + Math.sin(a) * r;   // the ring's centre
      for (const [dx, dz] of [[0, -1], [0, 1], [1, 0], [-1, 0]] as const) {
        const gx = rx + dx * GRID_RING_OUT, gz = rz + dz * GRID_RING_OUT;   // the gantry's middle
        const bx = rx - dx * (GRID_BACK_OUT - GRID_RING_OUT), bz = rz - dz * (GRID_BACK_OUT - GRID_RING_OUT);
        const ux = Math.abs(dz), uz = Math.abs(dx);   // across the direction
        const posts = [-1, 1].map((s) => [gx + ux * s * GRID_HALF, gz + uz * s * GRID_HALF] as const);
        const pts: ReadonlyArray<readonly [number, number]> = [[rx, rz], [gx, gz], [bx, bz], ...posts];
        if (!pts.every(([px, pz]) => { const d = cityDistrictAt(px, pz); return !!d && d.id === c.district && d.walkable; })) continue;
        if (!clearOf(rx, rz, 1.5, o) || !clearOf(bx, bz, 1.2, o) || !clearOf(gx, gz, 0.8, o) || !posts.every(([px, pz]) => clearOf(px, pz, 0.6, o))) continue;
        if (taken.some(([tx, tz]) => Math.hypot(tx - rx, tz - rz) < EDGES_RING_GAP)) continue;
        if (CITY_STOPS.some((s) => Math.hypot(s.at[0] - rx, s.at[1] - rz) < EDGES_STOP_GAP)) continue;
        return { x: gx, z: gz, onWall: false, dir: [dx, dz], ring: [rx, rz], back: [bx, bz], face: [gx, gz] };
      }
    }
  }
  return undefined;
}

const spotCache = new Map<string, Array<Omit<EdgesDoor, 'isDrained'>>>();

/** Every edges walk-up's spot (the places on their slots, the grids placed by rule), whatever is switched on: the spots do not move
 *  with the switches, so a way back always finds its place. */
export function edgesSpots(o: DoorsOn): ReadonlyArray<Omit<EdgesDoor, 'isDrained'>> {
  const key = `${+o.hoops}${+o.story}`;
  const hit = spotCache.get(key);
  if (hit) return hit;
  const out: Array<Omit<EdgesDoor, 'isDrained'>> = [];
  const taken = edgesOtherRings(o);
  for (const c of EDGES_CARDS.filter((q) => !q.grid)) {
    const slot = archSlotOf(c.id, o);
    if (!slot) continue;   // cityEdges.test.ts holds that every place has its slot
    const [dx, dz] = BACK_OUT.find(([a, b]) => clearAt(slot.x + a, slot.z - b, o)) ?? [0, CITY_RING_R + 2];
    out.push({ ...c, x: slot.x, z: slot.z, onWall: slot.onWall, dir: [0, 0], ring: slot.ring, back: [slot.x + dx, slot.z - dz], face: [slot.x, slot.z] });
  }
  for (const c of EDGES_CARDS.filter((q) => q.grid)) {
    const s = placeGrid(c, taken, o);
    if (!s) continue;   // cityEdges.test.ts holds that every grid finds its spot
    out.push({ ...c, ...s });
    taken.push(s.ring);
  }
  spotCache.set(key, out);
  return out;
}

const cache = new Map<string, EdgesDoor[]>();

/** The edges' walk-ups with these switches (none unless `city.edges` is on; Highpine's two only with `city.edgesHighpine` too). */
export function cityEdgesDoors(o: DoorsOn): readonly EdgesDoor[] {
  if (!o.edges) return [];
  const drained = new Set(o.edgesDrained ?? []);
  const key = `${+o.hoops}${+o.story}${+!!o.edgesHighpine}|${[...drained].sort().join(',')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const on = new Set(edgesIdsOn(o));
  const out = edgesSpots(o).filter((s) => on.has(s.id)).map((s) => ({ ...s, isDrained: !!s.unlock && drained.has(s.id) }));
  cache.set(key, out);
  return out;
}

export const edgesDoorById = (id: string | null | undefined, o: DoorsOn): EdgesDoor | undefined => (id ? cityEdgesDoors(o).find((d) => d.id === id) : undefined);

/** The places and grids drawn drained: under the life switch, those whose story flag is unset (env-restore's lifeFromFlags < 1). */
export function edgesDrained(lifeOn: boolean, unset: (flag: string) => boolean): string[] {
  if (!lifeOn) return [];
  return EDGES_CARDS.filter((c) => !!c.unlock && unset(c.unlock)).map((c) => c.id);
}

/** The piece a walk-up's near geometry stands on (the near rings' unit). */
export const edgesPieceOf = (d: Pick<EdgesDoor, 'x' | 'z'>): [k: number, r: number] =>
  [Math.floor((d.x - CITY_MIN_X) / PIECE_M), Math.floor((d.z - CITY_MIN_Z) / PIECE_M)];

/** Which edges ring shows (city-c5's rule): the nearest within EDGES_RING_SHOW_M of the player, or none. */
export function edgesRingShown(doors: readonly Pick<EdgesDoor, 'id' | 'ring'>[], x: number, z: number): string | null {
  let best: string | null = null, bd = EDGES_RING_SHOW_M;
  for (const d of doors) {
    const m = Math.hypot(d.ring[0] - x, d.ring[1] - z);
    if (m <= bd) { bd = m; best = d.id; }
  }
  return best;
}

// ── what is drawn ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

const box = (id: string, x0: number, x1: number, z0: number, z1: number, y0: number, h: number, wall: string, roof = wall): Building =>
  ({ id, minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), y0, h, wall, roof, windows: false, open: true });
const patch = (x0: number, x1: number, z0: number, z1: number, color: string, y: number): Patch =>
  ({ minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), color, y });

/** Each place's door in the far mesh: its width and height (m). The arch's are 3 × 3.8; the same four boxes, re-coloured. [TUNE] */
const DOOR_SIZE: Readonly<Record<string, { w: number; h: number }>> = {
  gate: { w: 3.4, h: 4 }, roll: { w: 3.4, h: 3.6 }, yard: { w: 3.6, h: 4.2 }, field: { w: 3, h: 3.6 }, lift: { w: 3, h: 3.8 },
};
const DARK = { lintel: '#4A4F5C', glow: '#2E2A26', light: '#3A3A3A' } as const;

/** The far mesh's share: each place as its dark arch's four boxes, re-coloured (the same count: the far mesh does not grow). The grids
 *  draw nothing here. */
export function edgesDoorBoxes(doors: readonly EdgesDoor[]): Building[] {
  const out: Building[] = [];
  for (const d of doors) {
    if (d.grid) continue;
    const s = DOOR_SIZE[d.look] ?? DOOR_SIZE.gate;
    const { frame, awning, lit } = d.colors;
    out.push(...doorFrame(`edges.${d.id}`, d.x, d.z, 'n', { post: frame, lintel: d.isDrained ? DARK.lintel : awning, opening: d.isDrained ? DARK.glow : lit }, s.w, s.h));
  }
  return out;
}

export interface EdgesNear { patches: Patch[]; boxes: Building[] }

/** A start line at (x, z), across `dir` (which points from the ring to the gantry): the chequered line, two staggered columns of slots
 *  on the ring's side, the gantry (two posts, the beam, five lights and the name board). */
function startGrid(id: string, x: number, z: number, dir: readonly [number, number], c: EdgesCard['colors'], dark: boolean, half = GRID_HALF): EdgesNear {
  const [dx, dz] = dir, ax = Math.abs(dz), az = Math.abs(dx);   // across the direction
  const at = (u: number, v: number): [number, number] => [x + ax * u + dx * v, z + az * u + dz * v];   // u across, v along (+ toward the gantry's far side)
  const rect = (u0: number, u1: number, v0: number, v1: number): [number, number, number, number] => {
    const [x0, z0] = at(u0, v0), [x1, z1] = at(u1, v1);
    return [x0, x1, z0, z1];
  };
  const patches: Patch[] = [], boxes: Building[] = [];
  // the chequered line under the gantry: two rows of squares, 0.6 m each
  const SQ = 0.6, n = Math.floor((half * 2) / SQ);
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    const u0 = -half + i * SQ, [x0, x1, z0, z1] = rect(u0, u0 + SQ, -j * SQ, -(j + 1) * SQ);
    patches.push(patch(x0, x1, z0, z1, (i + j) % 2 ? '#F2F2F2' : '#1B1D22', 0.034));
  }
  // the slots behind the line (toward the ring): two staggered columns of three, each a white bar
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const v = -(2.4 + k * 3 + (s > 0 ? 1.5 : 0)), u = s * half * 0.45;
    const [x0, x1, z0, z1] = rect(u - 1.1, u + 1.1, v, v - 0.16);
    patches.push(patch(x0, x1, z0, z1, '#F2F2F2', 0.034));
  }
  // the gantry over the line
  for (const s of [-1, 1]) { const [px, pz] = at(s * half, 0); boxes.push(box(`${id}.post${s}`, px - 0.16, px + 0.16, pz - 0.16, pz + 0.16, 0, 5.6, c.frame)); }
  { const [x0, x1, z0, z1] = rect(-half, half, -0.15, 0.15); boxes.push(box(`${id}.beam`, x0, x1, z0, z1, 5.1, 5.6, c.frame)); }
  { const [x0, x1, z0, z1] = rect(-2.2, 2.2, -0.22, -0.16); boxes.push(box(`${id}.board`, x0, x1, z0, z1, 5.65, 6.5, dark ? DARK.lintel : c.awning, c.frame)); }
  for (let i = -2; i <= 2; i++) { const [x0, x1, z0, z1] = rect(i * 0.7 - 0.18, i * 0.7 + 0.18, -0.24, -0.16); boxes.push(box(`${id}.light${i}`, x0, x1, z0, z1, 4.7, 5.05, dark ? DARK.light : '#E0453A')); }
  return { patches, boxes };
}

/** What a walk-up draws in the near mesh (the extras round a place's door; a grid entire). */
export function edgesNearOf(d: EdgesDoor): EdgesNear {
  const { frame, awning, lit } = d.colors, x = d.x, z = d.z, id = `edges.${d.id}`, dark = d.isDrained;
  const glow = dark ? DARK.glow : lit, band = dark ? DARK.lintel : awning;
  switch (d.look) {
    case 'grid': return startGrid(id, x, z, d.dir, d.colors, dark);
    case 'gate': {   // the Harbor Circuit: a short grid on the quay in front of its door, the line running east–west; a sign over the door
      const g = startGrid(id, x, z - 9, [0, 1], d.colors, dark, 4.2);
      g.boxes.push(box(`${id}.sign`, x - 2.4, x + 2.4, z - 0.2, z - 0.02, 4.5, 5.4, glow, frame));
      return g;
    }
    case 'roll': {   // Pit Row Garage: the sign band over the roll door, its slats, a kart parked out front
      const boxes: Building[] = [box(`${id}.sign`, x - 2.4, x + 2.4, z - 0.2, z - 0.02, 4.1, 4.9, band, frame)];
      for (let i = 0; i < 4; i++) boxes.push(box(`${id}.slat${i}`, x - 1.6, x + 1.6, z - 0.2, z - 0.16, 0.5 + i * 0.8, 0.58 + i * 0.8, shade(frame, 0.25)));
      const kx = x + 3.2, kz = z - 4.5;
      boxes.push(box(`${id}.kart`, kx - 0.6, kx + 0.6, kz - 0.95, kz + 0.95, 0.2, 0.55, awning));
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) boxes.push(box(`${id}.wheel${sx}${sz}`, kx + sx * 0.72 - 0.12, kx + sx * 0.72 + 0.12, kz + sz * 0.6 - 0.2, kz + sz * 0.6 + 0.2, 0, 0.4, '#1B1D22'));
      return { patches: [patch(x - 3, x + 3, z - 6, z, '#5A5C60', 0.028)], boxes };
    }
    case 'yard': {   // the Freight Yard: a crane beam over the gate, a striped barrier beside it, the yard's light mast
      const boxes: Building[] = [
        box(`${id}.beam`, x - 3.6, x + 3.6, z - 1.2, z - 0.6, 6.2, 6.8, '#D9A23A'),
        box(`${id}.leg0`, x - 3.6, x - 3.2, z - 1.2, z - 0.6, 0, 6.2, '#D9A23A'), box(`${id}.leg1`, x + 3.2, x + 3.6, z - 1.2, z - 0.6, 0, 6.2, '#D9A23A'),
        box(`${id}.mast`, x + 6, x + 6.3, z - 2.3, z - 2, 0, 9, '#5A5F66'),
        box(`${id}.lamp`, x + 5.4, x + 6.9, z - 2.5, z - 1.8, 9, 9.4, dark ? DARK.light : '#FFB347'),
      ];
      for (let i = 0; i < 5; i++) boxes.push(box(`${id}.bar${i}`, x - 3.1 - (i + 1) * 0.6, x - 3.1 - i * 0.6, z - 2.4, z - 2.2, 0.95, 1.1, i % 2 ? '#F2F2F2' : '#E0453A'));
      return { patches: [patch(x - 3, x + 3, z - 4, z, '#4D4A44', 0.028)], boxes };
    }
    case 'field': {   // the Airfield: a gate sign, a windsock on its pole, a plane on the apron (fuselage, wings, tail)
      const boxes: Building[] = [
        box(`${id}.sign`, x - 2.2, x + 2.2, z - 0.2, z - 0.02, 4.1, 4.8, band, frame),
        box(`${id}.pole`, x - 6.1, x - 5.9, z - 3.1, z - 2.9, 0, 6, '#9AA0A8'),
        box(`${id}.sock`, x - 5.95, x - 3.9, z - 3.2, z - 2.8, 5.3, 5.8, dark ? '#7A6A5A' : '#F08A3A'),
      ];
      const px = x + 8, pz = z - 9;   // the plane, nose north
      boxes.push(box(`${id}.fuselage`, px - 0.6, px + 0.6, pz - 3.6, pz + 3.6, 0.6, 1.8, '#E8EEF2'));
      boxes.push(box(`${id}.wing`, px - 4.8, px + 4.8, pz - 1.2, pz + 0.2, 1.1, 1.3, awning));
      boxes.push(box(`${id}.tailplane`, px - 1.8, px + 1.8, pz + 2.9, pz + 3.5, 1.6, 1.75, awning));
      boxes.push(box(`${id}.fin`, px - 0.08, px + 0.08, pz + 2.8, pz + 3.6, 1.7, 3, awning));
      boxes.push(box(`${id}.gear`, px - 0.12, px + 0.12, pz - 2.9, pz - 2.6, 0, 0.6, '#1B1D22'));
      return { patches: [patch(px - 6, px + 6, pz - 5, pz + 5, '#5A5C60', 0.028)], boxes };
    }
    case 'lift': {   // the Cable Car: the station's roof over the door, the cable going north up the hill, a cabin on it
      const boxes: Building[] = [
        box(`${id}.roof`, x - 3.4, x + 3.4, z - 2, z + 0.4, 4.3, 4.6, shade(frame, -0.25)),
        box(`${id}.sign`, x - 2, x + 2, z - 0.2, z - 0.02, 3.95, 4.3, band, frame),
        box(`${id}.tower`, x + 2.8, x + 3.3, z - 0.2, z + 0.3, 0, 7.6, '#6A6E72'),
        box(`${id}.cable`, x + 2.98, x + 3.12, z - 40, z, 7.4, 7.5, '#3A3D44'),
        box(`${id}.hanger`, x + 2.98, x + 3.12, z - 14.2, z - 13.8, 5.6, 7.4, '#3A3D44'),
        box(`${id}.cabin`, x + 2, x + 4.1, z - 15.2, z - 12.8, 3.6, 5.6, dark ? '#6A6E72' : '#C9473A', '#E8EEF2'),
        box(`${id}.window`, x + 1.96, x + 4.14, z - 14.9, z - 13.1, 4.4, 5.2, glow),
      ];
      return { patches: [patch(x - 3.4, x + 3.4, z - 3, z, '#8A7E6A', 0.028)], boxes };
    }
  }
  return { patches: [], boxes: [] };
}

// ── the rooms (the shared interior kit, re-dressed) ──────────────────────────────────────────────────────────────────────────

export const EDGES_ROOMS: Readonly<Record<string, RoomSpec>> = {
  // Pit Row Garage: your kart on its lift (a low stage with a crate for the kart), the tool wall, the tyre racks, the parts counter
  'hb.garage': {
    id: 'hb.garage', w: 16, d: 14, desk: [0, -2.4],
    palette: { floor: '#5A5C60', wall: '#8A8F96', trim: '#3A3D44', accent: '#B5523B', lit: '#FFD9A0' },
    items: [
      { kind: 'stage', x: 0, z: -5, w: 4.4, d: 2.6, color: '#C9A23A' }, { kind: 'crate', x: 0, z: -5, w: 1.6, d: 1.2, color: '#B5523B' },
      { kind: 'board', x: 0, z: -6.95, w: 6, color: '#6A6E72' },
      { kind: 'rack', x: -7.4, z: -3, w: 3, turn: 1, color: '#2A2C30' }, { kind: 'rack', x: -7.4, z: 1, w: 3, turn: 1, color: '#2A2C30' },
      { kind: 'counter', x: 6.6, z: -3, w: 2.4, turn: 3 }, { kind: 'locker', x: 7.65, z: 1.5, turn: 3 },
      { kind: 'cabinet', x: -4.6, z: -6.2 }, { kind: 'cabinet', x: 4.6, z: -6.2 },
      { kind: 'light', x: -4, z: -2, color: '#FFE2B0' }, { kind: 'light', x: 4, z: -2, color: '#FFE2B0' }, { kind: 'light', x: 0, z: 2 },
    ],
  },
  // the Cable Car's cabin: benches along the sides, the windows (screens of sky), the route board at the front
  'hp.lift': {
    id: 'hp.lift', w: 10, d: 10, desk: [0, -1.6],
    palette: { floor: '#6A5A48', wall: '#C9473A', trim: '#3A3D44', accent: '#2F5A3A', lit: '#E8F2FF' },
    items: [
      { kind: 'board', x: 0, z: -4.95, w: 4, color: '#E8EEF2' },
      { kind: 'screen', x: -4.9, z: -1, w: 5, turn: 1, color: '#BFD8FF' }, { kind: 'screen', x: 4.9, z: -1, w: 5, turn: 3, color: '#BFD8FF' },
      { kind: 'bench', x: -3.9, z: 0.4, w: 3.4, d: 0.8, turn: 1 }, { kind: 'bench', x: 3.9, z: 0.4, w: 3.4, d: 0.8, turn: 3 },
      { kind: 'rack', x: 0, z: -4.4, w: 2.6, color: '#3A3D44' },
      { kind: 'light', x: 0, z: -2 }, { kind: 'light', x: 0, z: 1.5 },
    ],
  },
};

/** The edges' rooms as the controller takes them (cityRooms.RoomDoor), with these switches. */
export function edgesRoomDoors(o: DoorsOn): RoomDoor[] {
  return cityEdgesDoors(o).filter((d) => d.room && EDGES_ROOMS[d.id]).map((d) => ({ id: d.id, name: d.name, district: d.district, spec: EDGES_ROOMS[d.id], back: d.back, face: d.face }));
}

/** A card's room, by the place's id. */
export const edgesRoomOf = (id: string | null | undefined): RoomSpec | undefined => (edgesCardById(id)?.room ? EDGES_ROOMS[id!] : undefined);
