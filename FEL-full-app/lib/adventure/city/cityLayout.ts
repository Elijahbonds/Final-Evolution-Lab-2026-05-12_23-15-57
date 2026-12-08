/**
 * LANTERNSIDE, THE CITY SHELL — the map as data (lane/city-shell, phase C1 of docs/WORLD-LOCATIONS-SPEC.md §6; owner card
 * 2026-12-08: the city is Lanternside with the drafted districts).
 *
 * The frame is Venice's and the Adventure's (lib/adventure/venice/layout.ts): metres, 64 m world pieces, x west (−) to east (+),
 * NORTH IS −z. Venice keeps its own coordinates as the city's west block: Venice's 5 × 8 grid (x −160..160, z −256..256) is
 * city columns 0..4, rows 3..10, so nothing built in Venice moves. Piece (k, r): column k from the west, row r from the north.
 *
 *   k:   0 1 2 | 3 4 | 5 . . . 9 | 10 . . 13 | 14 . . 17 | 18 19 | 20
 *   r0   bluffs| HP  | CEDAR     | FLOODLIGHT| SKYFIELD (edge, 6 × 8)   | east
 *   r1-2 bluffs| HP  | CEDAR     | FLOODLIGHT|                          | hills
 *   r3-5 VENICE (5×8)| SOUNDCHECK| FLOODLIGHT|                          |
 *   r5-8   ...       | ...       | CROSSROADS|                          |
 *   r6-9   ...       | COMMONS   | (r5..8)   |                          |
 *   r8-12  ...       | ...       | MARKET r9-11 | DAWNLINE (r8..12)     | hills
 *   r10-13 harbour   | STORMSIDE | YARD r12-13  | hills                 |
 *   r14-16 harbour|  HARBORLINE (k2..16)                    | hills
 *
 * The sizes are the spec's §2.1 table (pieces), placed by its sketch. `assumption:` the spec's sketch is not to scale and its
 * district stacks do not add up to its "about 21 × 16"; the city here is 21 × 17 pieces (1.34 × 1.09 km) so every district keeps
 * its tabled size. Edges (the sea west of the grid, the harbour water south of Venice, the bluffs north of Venice and the hills
 * east) are drawn, never walked. Every name is the owner's pick (Lanternside and its districts, card 2026-12-08) or a
 * `[PLACEHOLDER]`; every number is [TUNE], a first cut for the shell to measure, not a tuned feel number.
 *
 * Pure: no Babylon.
 */

import { PIECE_M } from '@/lib/adventure/venice/layout';
import { STORY_DOOR_ADVENTURE } from '@/lib/nav/doors';

export { PIECE_M };
export const CITY_NAME = 'Lanternside';
export const CITY_COLS = 21;
export const CITY_ROWS = 17;
/** The city's west and north edges: Venice's own (layout.ts HUB_MIN_X), and three rows above Venice's top. */
export const CITY_MIN_X = -160;
export const CITY_MIN_Z = -448;
export const CITY_MAX_X = CITY_MIN_X + CITY_COLS * PIECE_M;
export const CITY_MAX_Z = CITY_MIN_Z + CITY_ROWS * PIECE_M;
/** Venice's block in city pieces (layout.ts HUB_COLS × HUB_ROWS, unchanged). */
export const VENICE_CELLS = { k0: 0, k1: 4, r0: 3, r1: 10 } as const;

export type CityCell = readonly [k: number, r: number];
export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }

/** How a district is massed: the kind of block its pieces grow (cityBlocks.ts reads it). */
export type Massing = 'venice' | 'downtown' | 'warehouses' | 'park' | 'lowrise' | 'market' | 'campus' | 'stadia' | 'grove' | 'docks' | 'airfield' | 'lift' | 'yard'
  | 'water' | 'bluffs' | 'hills';

export interface CityDistrict {
  id: string;
  name: string;
  /** Edge land: drawn, not walked (the sea, the harbour water, the bluffs, the hills); Skyfield and Highpine are walkable edges. */
  edge: boolean;
  walkable: boolean;
  massing: Massing;
  cells: readonly CityCell[];
  /** §2.2's look and mood, as the shell's placeholder colours: the ground, the street, the walls (a few), the roofs. */
  look: { ground: string; street: string; walls: readonly string[]; roof: string; lo: number; hi: number };
  /** The spec's one-line mood (WORLD-LOCATIONS-SPEC §2.2), for the map and the sign. */
  mood: string;
  /** The map colour. */
  color: string;
}

const rect = (k0: number, k1: number, r0: number, r1: number): CityCell[] => {
  const out: CityCell[] = [];
  for (let r = r0; r <= r1; r++) for (let k = k0; k <= k1; k++) out.push([k, r]);
  return out;
};

/** Every district and edge. Every city cell belongs to exactly one (city.test.ts holds it). */
export const CITY_DISTRICTS: readonly CityDistrict[] = [
  { id: 'venice', name: 'Venice Beach', edge: false, walkable: true, massing: 'venice', cells: rect(0, 4, 3, 10),
    look: { ground: '#D9C08A', street: '#3A3F46', walls: ['#E8D3A8'], roof: '#C7BBA6', lo: 0, hi: 0 },
    mood: 'Golden hour, sea to the west, palms, painted walls, the pier, the four courts. Loud, sunny, everybody playing.', color: '#E0A040' },
  { id: 'crossroads', name: 'Crossroads Court', edge: false, walkable: true, massing: 'downtown', cells: rect(10, 13, 5, 8),
    look: { ground: '#B9AE9C', street: '#4A4744', walls: ['#C9B79C', '#B49A7A', '#D8C7A6', '#9C8670'], roof: '#6E6258', lo: 18, hi: 46 },
    mood: 'A wide stone square round a dry fountain, lamp posts, a ring of gate arches, tall buildings with one giant screen. Warm evening light, busy, hopeful.', color: '#F2C14E' },
  { id: 'floodlight', name: 'Floodlight Hill', edge: false, walkable: true, massing: 'stadia', cells: rect(10, 13, 0, 4),
    look: { ground: '#7E9A6A', street: '#45484D', walls: ['#8C96A3', '#A9B1BB', '#6F7B8A'], roof: '#5A6470', lo: 10, hi: 26 },
    mood: 'A hill crowned with floodlight towers you can see from everywhere. Banners, ticket gates, big concourses. Quiet by day, roaring at night.', color: '#5B8BD9' },
  { id: 'market', name: 'Hearth Market', edge: false, walkable: true, massing: 'market', cells: rect(10, 13, 9, 11),
    look: { ground: '#B08F6A', street: '#4D4640', walls: ['#C8743F', '#D9A066', '#B5563A', '#E0B97A'], roof: '#8A3E2A', lo: 7, hi: 14 },
    mood: 'Covered market streets, steam and lanterns, awnings, a clock tower. Warm, crowded at lunch and dinner.', color: '#E07B39' },
  { id: 'yard', name: 'Lantern Line Yard', edge: false, walkable: true, massing: 'yard', cells: rect(10, 13, 12, 13),
    look: { ground: '#7D776E', street: '#3E3B37', walls: ['#7A6E62', '#8D8276'], roof: '#55504A', lo: 5, hi: 8 },
    mood: 'The Lantern Line\'s south yard: rails, sheds and signal gantries between the market and the harbour.', color: '#8D8276' },
  { id: 'soundcheck', name: 'Soundcheck Row', edge: false, walkable: true, massing: 'warehouses', cells: rect(5, 9, 3, 5),
    look: { ground: '#8E7D6E', street: '#3F3A3A', walls: ['#9A4A3A', '#7E3B33', '#B0604A', '#6A3A4A'], roof: '#4A3036', lo: 10, hi: 18 },
    mood: 'Brick warehouses turned into studios, murals, string lights, a rooftop court above it all. Best at dusk and night.', color: '#B0567A' },
  { id: 'commons', name: 'The Commons', edge: false, walkable: true, massing: 'park', cells: rect(5, 9, 6, 9),
    look: { ground: '#6FA05A', street: '#8A8378', walls: ['#E2D6C0', '#C9B8A0'], roof: '#7A5A44', lo: 4, hi: 7 },
    mood: 'Lawns and big trees, night lights on poles, a bandshell, picnic tables. Relaxed, social, families.', color: '#4FA35A' },
  { id: 'stormside', name: 'Stormside', edge: false, walkable: true, massing: 'lowrise', cells: rect(5, 9, 10, 13),
    look: { ground: '#7A7C7E', street: '#3B3D40', walls: ['#7E848C', '#8A8F96', '#767C84', '#9096A0'], roof: '#55585C', lo: 8, hi: 15 },
    mood: 'Low-rise flats, chain-link, a cracked park court, a corner store, a school yard, a bus stop. Grey and storm-dimmed until Chapter 2 plays the colour back.', color: '#7E848C' },
  { id: 'dawnline', name: 'Dawnline Campus', edge: false, walkable: true, massing: 'campus', cells: rect(14, 17, 8, 12),
    look: { ground: '#93B38A', street: '#505860', walls: ['#CFE3EE', '#A8C6D8', '#E6EEF2'], roof: '#7D97A8', lo: 8, hi: 20 },
    mood: 'A clean campus where the sun comes up first: glass gym fronts, a running loop, a library, a field lined for testing. Early-morning energy.', color: '#7FC8E8' },
  { id: 'cedar', name: 'Cedar Steps', edge: false, walkable: true, massing: 'grove', cells: rect(5, 9, 0, 2),
    look: { ground: '#6E7A55', street: '#9A9182', walls: ['#B9AE9C', '#8C6A4A'], roof: '#4A3A2E', lo: 5, hi: 9 },
    mood: 'Stone steps through cedars, lanterns on the gravel, a shrine courtyard at the top, the forest edge behind. Calm and disciplined.', color: '#3F6B3A' },
  { id: 'harbor', name: 'Harborline', edge: false, walkable: true, massing: 'docks', cells: rect(2, 16, 14, 16),
    look: { ground: '#6E6A64', street: '#34363A', walls: ['#B5523B', '#3F6E8C', '#C9A23A', '#5E7F4A', '#8A8F96'], roof: '#4A4D52', lo: 5, hi: 12 },
    mood: 'Cranes, container stacks, a hump bridge, the marina hairpin, sodium lights. Industrial, fast, a bit loud.', color: '#C9A23A' },
  { id: 'skyfield', name: 'Skyfield', edge: true, walkable: true, massing: 'airfield', cells: rect(14, 19, 0, 7),
    look: { ground: '#8FAF6A', street: '#4A4C50', walls: ['#B8BCC2', '#9AA0A8'], roof: '#6A7078', lo: 6, hi: 14 },
    mood: 'Open grass and runways, wind socks, a control tower, one enormous hangar with its doors half open. Big sky.', color: '#A8C8E8' },
  { id: 'highpine', name: 'Highpine Lift', edge: true, walkable: true, massing: 'lift', cells: rect(3, 4, 0, 2),
    look: { ground: '#5E7048', street: '#8A7E6A', walls: ['#9C7A52', '#C9D6DC'], roof: '#5A4A3A', lo: 6, hi: 10 },
    mood: 'A base station of timber and glass at the foot of the pines, cable car cabins sliding up into cloud, a warming lodge.', color: '#2F5A3A' },
  // ── edges: drawn, never walked ──────────────────────────────────────────────────────────────────────────────────────────────
  { id: 'edge.bluffs', name: 'The North Bluffs', edge: true, walkable: false, massing: 'bluffs', cells: rect(0, 2, 0, 2),
    look: { ground: '#A89A78', street: '#A89A78', walls: ['#8A7E62'], roof: '#7A6E54', lo: 0, hi: 0 },
    mood: 'Sandstone bluffs north of the beach.', color: '#8A7E62' },
  { id: 'edge.harbour', name: 'The Harbour', edge: true, walkable: false, massing: 'water', cells: [...rect(0, 4, 11, 13), ...rect(0, 1, 14, 16)],
    look: { ground: '#2F6F99', street: '#2F6F99', walls: ['#2F6F99'], roof: '#2F6F99', lo: 0, hi: 0 },
    mood: 'The harbour water south of the beach, the pier and the boat out.', color: '#2F6F99' },
  { id: 'edge.east', name: 'The East Hills', edge: true, walkable: false, massing: 'hills',
    cells: [...rect(20, 20, 0, 16), ...rect(18, 19, 8, 16), ...rect(14, 17, 13, 13), ...rect(17, 17, 14, 16)],
    look: { ground: '#7A8A5A', street: '#7A8A5A', walls: ['#6A7A4A'], roof: '#5A6A3E', lo: 0, hi: 0 },
    mood: 'Green hills east of the city, where the canyon country starts.', color: '#6A7A4A' },
];

const byCell = new Map<string, CityDistrict>();
for (const d of CITY_DISTRICTS) for (const [k, r] of d.cells) byCell.set(`${k},${r}`, d);

export const cellKey = (k: number, r: number): string => `${k},${r}`;

/** A city piece's footprint (m). */
export function pieceRect(k: number, r: number): Rect {
  const minX = CITY_MIN_X + k * PIECE_M, minZ = CITY_MIN_Z + r * PIECE_M;
  return { minX, maxX: minX + PIECE_M, minZ, maxZ: minZ + PIECE_M };
}

/** The piece under a point, or null outside the city. */
export function pieceAt(x: number, z: number): CityCell | null {
  const k = Math.floor((x - CITY_MIN_X) / PIECE_M), r = Math.floor((z - CITY_MIN_Z) / PIECE_M);
  return k >= 0 && k < CITY_COLS && r >= 0 && r < CITY_ROWS ? [k, r] : null;
}

export function districtOfCell(k: number, r: number): CityDistrict | null { return byCell.get(cellKey(k, r)) ?? null; }
export function cityDistrictAt(x: number, z: number): CityDistrict | null {
  const p = pieceAt(x, z);
  return p ? districtOfCell(p[0], p[1]) : null;
}
export function cityDistrictById(id: string): CityDistrict | undefined { return CITY_DISTRICTS.find((d) => d.id === id); }

/** A district's footprint (its cells' bounding box; every district but the two edge Ls is a rectangle). */
export function districtRect(d: Pick<CityDistrict, 'cells'>): Rect {
  const rs = d.cells.map(([k, r]) => pieceRect(k, r));
  return { minX: Math.min(...rs.map((q) => q.minX)), maxX: Math.max(...rs.map((q) => q.maxX)), minZ: Math.min(...rs.map((q) => q.minZ)), maxZ: Math.max(...rs.map((q) => q.maxZ)) };
}

export const CITY_RECT: Rect = { minX: CITY_MIN_X, maxX: CITY_MAX_X, minZ: CITY_MIN_Z, maxZ: CITY_MAX_Z };

// ── the seam street: Venice's park to the city ──────────────────────────────────────────────────────────────────────────────

/**
 * The seam street (WORLD-LOCATIONS-SPEC §5.2): the one walk out of Venice's park. Venice V1's park (hubWorld.v1Area, x −110..46,
 * z −142..14) is held in by a rim; in the city its east rim opens on this street, which runs east off the park from beside the
 * court gate (12, −20), over Venice's bike path and boardwalk, into the Commons at x 160. 24 m wide. [TUNE]
 */
export const SEAM = { minX: 46, maxX: 160, minZ: -32, maxZ: -8 } as const;

// ── Crossroads Court: the square and the gate ring ──────────────────────────────────────────────────────────────────────────

/** The square (xr.square): the open stone plaza in the middle of Crossroads Court's 4 × 4, 128 m across, round its fountain. */
export const SQUARE = { x: 608, z: 0, half: 56 } as const;
export const FOUNTAIN = { x: 608, z: 8, r: 7 } as const;
/** The gate ring (xr.gates): stone arches round the north side of the square, each facing the fountain (south). Stonerise is lit;
 *  the others stay dark (the spec's Gate Ring card: each arch grey until its chapter is reached). Only Stonerise opens (C1). */
export interface GateArch { id: string; name: string; x: number; z: number; yaw: number; lit: boolean; opens: string | null }
const arcR = 46;
const arch = (id: string, name: string, deg: number, lit: boolean, opens: string | null): GateArch => {
  const a = (deg * Math.PI) / 180;   // 0 = due north of the fountain; + = toward the east
  return { id, name, x: FOUNTAIN.x + Math.sin(a) * arcR, z: FOUNTAIN.z - Math.cos(a) * arcR, yaw: a, lit, opens };
};
/** The story route the Play tab's Story door opens (lib/nav/doors.ts STORY_DOOR_ADVENTURE): reused, unchanged — the city's gate is
 *  one more way to that door's page, never a new link of its own. */
export const STONERISE_ROUTE = STORY_DOOR_ADVENTURE;
export const STONERISE_SPOT_ID = 'xr.gate.stonerise';
export const GATE_ARCHES: readonly GateArch[] = [
  arch(STONERISE_SPOT_ID, 'The Stonerise Gate', 0, true, STONERISE_ROUTE),
  arch('xr.gate.lantern', '[PLACEHOLDER] The Lantern Gym arch', 34, false, null),
  arch('xr.gate.side', '[PLACEHOLDER] The side arch', -34, false, null),
];
/** The Map Stone (xr.mapstone): a stone table on the square's south side; walking up opens the city map. */
export const MAP_STONE = { id: 'xr.mapstone', name: 'The Map Stone', x: 608, z: 40 } as const;
/** The walk-up ring's reach round an arch or the stone (m). [TUNE] */
export const CITY_RING_R = 4;
/** The city's own walk-ups (C1: the Stonerise gate and the Map Stone): the ring stands 3 m in front, on the fountain's side. */
export interface CityWalkup { id: string; name: string; x: number; z: number; kind: 'gate' | 'map' }
export const CITY_WALKUPS: readonly CityWalkup[] = [
  { id: STONERISE_SPOT_ID, name: 'The Stonerise Gate', x: GATE_ARCHES[0].x, z: GATE_ARCHES[0].z + 3, kind: 'gate' },
  { id: MAP_STONE.id, name: MAP_STONE.name, x: MAP_STONE.x, z: MAP_STONE.z + 3, kind: 'map' },
];

// ── the stops (fast travel) and arrivals ────────────────────────────────────────────────────────────────────────────────────

/** A fast-travel stop: one per walkable district, on an open street, plus Venice's court gate. `at` is where you stand, `look`
 *  the point the camera faces on arrival. */
export interface CityStop { id: string; district: string; name: string; at: readonly [number, number]; look: readonly [number, number] }

/** Where the street grid leaves room: every piece edge is a street (cityBlocks.ts), so a piece corner is a crossing. */
export const CITY_STOPS: readonly CityStop[] = [
  { id: 'crossroads', district: 'crossroads', name: 'Downtown · Crossroads Court', at: [608, 52], look: [608, 0] },
  { id: 'venice', district: 'venice', name: 'Venice Beach', at: [12, -20], look: [-44, -69] },
  { id: 'soundcheck', district: 'soundcheck', name: 'Soundcheck Row', at: [352, -128], look: [352, -200] },
  { id: 'commons', district: 'commons', name: 'The Commons', at: [224, -64], look: [224, 0] },
  { id: 'stormside', district: 'stormside', name: 'Stormside', at: [352, 256], look: [352, 320] },
  { id: 'market', district: 'market', name: 'Hearth Market', at: [608, 192], look: [608, 256] },
  { id: 'floodlight', district: 'floodlight', name: 'Floodlight Hill', at: [608, -192], look: [608, -320] },
  { id: 'dawnline', district: 'dawnline', name: 'Dawnline Campus', at: [800, 192], look: [800, 256] },
  { id: 'cedar', district: 'cedar', name: 'Cedar Steps', at: [288, -320], look: [288, -400] },
  { id: 'harbor', district: 'harbor', name: 'Harborline', at: [416, 512], look: [544, 512] },
  { id: 'yard', district: 'yard', name: 'Lantern Line Yard', at: [608, 384], look: [672, 384] },
  { id: 'skyfield', district: 'skyfield', name: 'Skyfield', at: [800, -128], look: [800, -200] },
  { id: 'highpine', district: 'highpine', name: 'Highpine Lift', at: [96, -320], look: [96, -420] },
];
export const stopById = (id: string): CityStop | undefined => CITY_STOPS.find((s) => s.id === id);
/** Where a first visit (no save, no `?at=`) lands: the square (the spec's xr.square card: "you arrive here on first load"). */
export const FIRST_STOP = 'crossroads';

// ── streaming (WORLD-LOCATIONS-SPEC §5.2) ────────────────────────────────────────────────────────────────────────────────────

export type CityTier = 'full' | 'lod' | 'far';
/** Rings in pieces round the player's piece: the phone 3 × 3 full and 5 × 5 lod; desktop and up 5 × 5 full and 7 × 7 lod. [TUNE] */
export function ringsFor(tier: string): { full: number; lod: number } {
  return tier === 'mobile' ? { full: 1, lod: 2 } : { full: 2, lod: 3 };
}

/** The tier of every city piece for a player at (x, z) (Chebyshev rings, the Venice and Coast rule). */
export function cityTiersAround(x: number, z: number, rings: { full: number; lod: number }): Map<string, CityTier> {
  const here = pieceAt(x, z) ?? [
    Math.max(0, Math.min(CITY_COLS - 1, Math.floor((x - CITY_MIN_X) / PIECE_M))),
    Math.max(0, Math.min(CITY_ROWS - 1, Math.floor((z - CITY_MIN_Z) / PIECE_M))),
  ] as const;
  const out = new Map<string, CityTier>();
  for (let r = 0; r < CITY_ROWS; r++) for (let k = 0; k < CITY_COLS; k++) {
    const d = Math.max(Math.abs(k - here[0]), Math.abs(r - here[1]));
    out.set(cellKey(k, r), d <= rings.full ? 'full' : d <= rings.lod ? 'lod' : 'far');
  }
  return out;
}

/** Hysteresis (the plan's "drop with hysteresis"): the piece the rings centre on changes only once the player is this far (m)
 *  past the edge of the current one, so walking along a seam does not rebuild the rings every step. [TUNE] */
export const STREAM_HYSTERESIS_M = 6;
export function streamCentre(prev: CityCell | null, x: number, z: number, margin = STREAM_HYSTERESIS_M): CityCell {
  const now = pieceAt(x, z) ?? [
    Math.max(0, Math.min(CITY_COLS - 1, Math.floor((x - CITY_MIN_X) / PIECE_M))),
    Math.max(0, Math.min(CITY_ROWS - 1, Math.floor((z - CITY_MIN_Z) / PIECE_M))),
  ] as const;
  if (!prev || (prev[0] === now[0] && prev[1] === now[1])) return now;
  const p = pieceRect(prev[0], prev[1]);
  const inside = x >= p.minX - margin && x <= p.maxX + margin && z >= p.minZ - margin && z <= p.maxZ + margin;
  return inside ? prev : now;
}

/** Whether a piece is one of Venice's (Venice draws itself: the city never draws over it). */
export const isVeniceCell = (k: number, r: number): boolean =>
  k >= VENICE_CELLS.k0 && k <= VENICE_CELLS.k1 && r >= VENICE_CELLS.r0 && r <= VENICE_CELLS.r1;
