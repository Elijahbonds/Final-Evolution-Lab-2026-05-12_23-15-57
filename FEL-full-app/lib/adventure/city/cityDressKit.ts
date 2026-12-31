/**
 * LANTERNSIDE — THE DRESSING KIT (quality pass 10, docs/PASS-LEDGER.md: audit Phase 11, "a repeatable dressing kit; one Lanternside
 * district to final art"). Pass 7 dressed ONE district by hand (cityDress.ts). This is the same idea as a language:
 *
 *   a PIECE     one kind of street furniture or paint with its sizes and palette keys as plain data (DressPiece: kerb, laneDash,
 *               crosswalk, paving, rays, pole, gate, bench, planter, awning, plinth, bollard, lantern, tree, stall, sign, string,
 *               doorDress)
 *   a RULE      a piece, the lots it goes on (by what stands there: LotKind), the frame it is measured in (the lot, the piece, each
 *               building, or a point of the map), and the phone's cut (`lite`)
 *   a SPEC      a district's palette, motif and rules (DistrictDressSpec; the specs are in cityDressSpecs.ts)
 *
 * ONE builder (kitPiece / kitGeometry) turns specs into at most THREE meshes for every dressed district together, near pieces only:
 *   city_dress_kit_near   everything lit
 *   city_dress_kit_glow   lanterns and light strips (unlit, one lamp colour times the vertex colour)
 *   city_dress_kit_feet   a soft dark pool under furniture (vertex alpha)
 * No texture, no file, no model: vertex colour boxes and quads, as pass 7's. Scenery only (no colliders: cityWorld is not touched).
 *
 * KEEP-OUT. A spec with `clear: true` is placed by rule: a raised piece that would stand in a walk-up ring, on a door, in a street,
 * on a walk line or inside something solid is left out (kerbs and plinths are cut round it instead), so a district added in data
 * cannot put a bench in a doorway. Floodlight Hill's spec is `clear: false`: it is pass 7's output, vertex for vertex.
 * Nothing here was judged on a screen.
 */
import { Color3, Mesh, StandardMaterial, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import {
  CITY_COLS, CITY_MIN_X, CITY_MIN_Z, CITY_RING_R, CITY_ROWS, CITY_STOPS, PIECE_M, CITY_WALKUPS, GATE_ARCHES, cellKey, cityDistrictById, cityTiersAround, districtOfCell, districtRect, pieceAt, pieceRect,
  ringsFor, streamCentre, type CityCell, type Rect,
} from './cityLayout';
import { ROAD_HALF, cityPieces, isSquarePiece, lotOf, squareFurniture, type Building } from './cityBlocks';
import { DOORS_OFF, doorsOnList, type DoorsOn } from './cityDoors';
import { cityDarkArches } from './cityArches';
import { cityServiceDoors, clearAt } from './cityServices';
import { cityArtsDoors } from './cityArts';
import { citySportsDoors } from './citySports';
import { cityEdgesDoors, GRID_HALF } from './cityEdges';
import { cityStormDoors } from './cityStormside';
import { cityLifeDoors } from './cityLifePlaces';
import { LIFE_STANDS } from './cityLifePeople';
import { ERRAND_PLACES, ERRAND_RING_R } from './cityErrands';
import { RACK_RING_R, bikeRacks } from './cityVehicles';
import { Geo } from './cityView';
import { dressSpecsOn } from './cityDressSpecs';
import { offerKitHost } from './cityKitHost';   // wave 8: what rides the kit (the hype dressing) is told the kit is mounted

// ── the language ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A coordinate on a frame: from its low edge, its middle or its high edge, plus metres. */
export type Ax = readonly [edge: 'min' | 'mid' | 'max', off: number];
export interface Pt { x: Ax; z: Ax }
/** Where a point piece stands: one spot, a row, a mirrored pair, a ring round the frame's middle, or hung on walls. */
export type Spots =
  | { at: Pt }
  | { row: { from: Pt; to: Pt; n: number; spread: 'cells' | 'ends' } }
  | { pair: { at: Pt; d: readonly [dx: number, dz: number]; sides: readonly number[] } }
  /** degrees from north (−z) toward the east; each spot faces the middle */
  | { ring: { r: number; angles: readonly number[] } };
export interface FootSpec { w: number; d: number; dark: number }
export type Face = 'n' | 's' | 'e' | 'w';

/** Every colour is a KEY of the spec's palette. */
export type DressPiece =
  | { kind: 'kerb'; w: number; h: number; col: string }
  | { kind: 'laneDash'; n: number; inset: number; half: number; halfW: number; y: number; col: string; streets: ReadonlyArray<'n' | 'w'> }
  | { kind: 'crosswalk'; n: number; step: number; start: number; x0: number; x1: number; stripe: number; y: number; col: string }
  | { kind: 'paving'; x: readonly [Ax, Ax]; z: readonly [Ax, Ax]; y: number; col: string }
  | { kind: 'rays'; at?: Pt; angles: readonly number[]; r0: number; r1: number; w0: number; w1: number; y: number; col: string }
  | { kind: 'pole'; spots: Spots; t: number; h: number; col: string; banner?: { dx: number; w: number; d: number; y0: number; y1: number; cols: readonly [string, string] }; foot?: FootSpec }
  | { kind: 'gate'; at: Pt; w: number; d: number; y0: number; y1: number; postDx: number; postT: number; stiles: readonly number[]; stile: { w: number; d: number; h: number }; strip: { half: number; y0: number; y1: number; out: number }; cols: { canopy: string; post: string; stile: string; glow: string }; foot: FootSpec }
  | { kind: 'bench'; spots: Spots; seat: { w: number; l: number; y0: number; y1: number }; back: { off: number; t: number; y1: number }; cols: { seat: string; back: string }; foot?: FootSpec }
  | { kind: 'planter'; spots: Spots; base: { s: number; h: number }; bush: { s: number; y1: number; taper: number }; cols: { base: string; bush: string }; foot?: FootSpec }
  | { kind: 'awning'; faces: readonly Face[]; /** where along the face its middle is, 0..1 (absent: the middle) */ along?: number; out: number; w: number; d: number; y0: number; y1: number; col: string; strip?: { half: number; y0: number; y1: number; out: number; col: string }; foot?: FootSpec }
  | { kind: 'plinth'; t: number; h: number; col: string }
  | { kind: 'bollard'; spots: Spots; s: number; h: number; taper: number; col: string; foot?: FootSpec }
  | { kind: 'lantern'; spots: Spots; pole: { t: number; h: number }; lamp: { s: number; h: number }; cap?: { s: number; h: number }; cols: { pole: string; lamp: string; cap: string }; foot?: FootSpec }
  | { kind: 'tree'; spots: Spots; trunk: { t: number; h: number }; crowns: ReadonlyArray<{ s: number; y0: number; y1: number; taper: number; col: string }>; planter?: { s: number; h: number; col: string }; col: string; foot?: FootSpec }
  | { kind: 'stall'; face: Face; along: number; counter: { l: number; d: number; h: number }; panel: { t: number; h: number }; canopy: { l: number; d: number; y0: number; y1: number; taper: number }; strip?: { y0: number; y1: number; col: string }; cols: { counter: string; panel: string; canopy: string }; foot?: FootSpec }
  | { kind: 'sign'; spots: Spots; post: { t: number; h: number }; board: { w: number; t: number; y0: number; y1: number }; band: { h: number }; cols: { post: string; board: string; band: string }; foot?: FootSpec }
  /** a wire between the two walls that flank a point, lanterns hung under it */
  | { kind: 'string'; at: Pt; axis: 'x' | 'z'; reach: number; y: number; n: number; lamp: { s: number; h: number }; cols: { wire: string; lamp: string } }
  /** every door on the piece: a runner from its foot to its ring, a lantern each side (outside the ring) */
  | { kind: 'doorDress'; mat: { w: number; beyond: number; y: number; col: string }; lanterns?: { side: number; out: number; pole: { t: number; h: number }; lamp: { s: number; h: number }; cols: { pole: string; lamp: string }; foot?: FootSpec } };

export type DressPieceKind = DressPiece['kind'];
/** The kit's piece kinds (the docs list and the test read this). */
export const DRESS_PIECE_KINDS: readonly DressPieceKind[] = ['kerb', 'laneDash', 'crosswalk', 'paving', 'rays', 'pole', 'gate', 'bench', 'planter', 'awning', 'plinth', 'bollard', 'lantern', 'tree', 'stall', 'sign', 'string', 'doorDress'];

/** What stands on a piece decides which rules it takes: the square's open stone, a venue, an open lot (a concourse), a block of
 *  buildings, or a door's own lot (a game's building: only street rules go there). */
export type LotKind = 'plaza' | 'venue' | 'open' | 'blocks' | 'door';
export type DressFrame = 'lot' | 'piece' | 'each' | { at: readonly [x: number, z: number] };

export interface DressRule {
  /** the lots the rule goes on (ignored for a rule framed on a point of the map: that one goes on the piece under its point) */
  on: 'all' | readonly LotKind[];
  /** what the piece's coordinates are measured in: the lot (default), the whole piece, each building of the lot, or a map point */
  frame?: DressFrame;
  /** `each` only: the buildings whose id ends with one of these (cityBlocks ids: a grid's `.00 .10 .01 .11`, `.venue`, `.tall`) */
  suffix?: readonly string[];
  cells?: readonly CityCell[];
  except?: readonly CityCell[];
  piece: DressPiece;
  /** the phone's cut: false = not on a phone; an object = fields of the piece replaced on a phone */
  lite?: false | Readonly<Record<string, unknown>>;
}

export interface DistrictDressSpec {
  /** cityLayout district id */
  district: string;
  /** its switch (docs) and what it looks like in words */
  knob: string;
  identity: { palette: string; motif: string };
  palette: Readonly<Record<string, string>>;
  /** placed by rule (see KEEP-OUT above); false = every piece exactly where its rule says */
  clear: boolean;
  /** walk lines to keep clear of raised pieces, as map segments with a half width (m) */
  lanes?: ReadonlyArray<{ a: readonly [number, number]; b: readonly [number, number]; half: number }>;
  /** the most triangles this district may put near the player (all three meshes) */
  maxTris: { mobile: number; desktop: number };
  /** quality pass 11: 'full' = on a desktop too, only the pieces of the full ring are dressed (5 × 5 round the player), not the lod
   *  ring. Absent = pass 10's rule (every piece that is not far). A phone is its full ring either way. */
  reach?: 'full';
  rules: readonly DressRule[];
}

// ── what a build gives back ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface DressFoot { x: number; z: number; w: number; d: number; dark: number }
/** One drawn part, as the tests read it (the meshes hold the same parts merged). */
export interface DressPart { cell: string; district: string; kind: DressPieceKind; mesh: 'near' | 'glow' | 'feet'; minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number }
export interface KitGeometry { near: Geo; glow: Geo; feet: DressFoot[]; parts: DressPart[]; dropped: Array<{ cell: string; kind: DressPieceKind; why: string }> }

/** What the kit adds to a frame at most, however many districts are dressed: draws, active meshes, materials, textures. */
export const KIT_ADDS = { draws: 3, meshes: 3, materials: 3, textures: 0 } as const;
/** The most triangles the kit may put near the player with every dressed district on (all three meshes), per tier. assumption:
 *  the phone's is a little over pass 7's one-district cap (2200); the desktop's lets two whole districts be near at once. */
export const KIT_MAX_TRIS = { mobile: 2600, desktop: 14000 } as const;
/** A foot is a fan of eight triangles. */
export const KIT_FOOT_TRIS = 8;
/** The glow mesh's one lamp colour (pass 7's): a glow vertex colour is multiplied by it. */
export const KIT_GLOW = '#FFF3C4';
/** Geometry at or under this height (m) is paint: it may lie under a ring or across a street. */
export const FLAT_Y = 0.06;
/** A part whose underside is at least this high (m) is overhead: it may hang over a walk line or a ring (an awning, a string). assumption */
export const HEAD_Y = 2.4;
/** …and over a street's edge from this height (m). assumption */
export const OVER_ROAD_Y = 3;

export function kitTris(g: Pick<KitGeometry, 'near' | 'glow' | 'feet'>): number { return (g.near.idx.length + g.glow.idx.length) / 3 + g.feet.length * KIT_FOOT_TRIS; }

// ── lots ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const contentOf = (k: number, r: number, doors: DoorsOn) => cityPieces(doors)[r * CITY_COLS + k];
/** A lot's own buildings a rule can frame (not a mast, a canopy or a lamp bank). */
export function lotBlocks(k: number, r: number, doors: DoorsOn = DOORS_OFF): Building[] {
  const id = `city.${k}.${r}.`;
  return contentOf(k, r, doors).buildings.filter((b) => b.id.startsWith(id) && !b.open && b.maxX - b.minX >= 4 && b.maxZ - b.minZ >= 4);
}
export function lotKindOf(k: number, r: number, doors: DoorsOn = DOORS_OFF): LotKind {
  if (isSquarePiece(k, r)) return 'plaza';
  const id = `city.${k}.${r}.`, b = contentOf(k, r, doors).buildings;
  if (b.some((x) => !x.id.startsWith(id))) return 'door';
  if (b.some((x) => x.id.endsWith('.venue'))) return 'venue';
  return lotBlocks(k, r, doors).length ? 'blocks' : 'open';
}

// ── keep-out ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface KeepCircle { x: number; z: number; r: number; /** blocks only what stands under head height */ low: boolean; why: string }
export interface KeepSolid extends Rect { y0: number; h: number }
export interface DoorPoint { id: string; x: number; z: number; ring: readonly [number, number] }
export interface KeepOut { circles: KeepCircle[]; doorPoints: DoorPoint[] }

type Spotish = { id: string; kind?: string; x?: number; z?: number; ring: readonly [number, number]; back?: readonly [number, number]; grid?: unknown };
const doorSets = (o: DoorsOn): Spotish[] =>
  [...doorsOnList(o), ...cityDarkArches(o), ...cityServiceDoors(o), ...cityArtsDoors(o), ...citySportsDoors(o), ...cityEdgesDoors(o), ...cityStormDoors(o), ...cityLifeDoors(o)] as Spotish[];
/** Every optional family of doors on (the families that change no lot): a ring that could ever be there is kept clear too, so a
 *  switch flipped later does not find a planter in its doorway. */
const everyDoor = (o: DoorsOn): DoorsOn => ({ ...o, dark: true, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, life: true });
const flags = (o: DoorsOn): string => `${+o.hoops}${+o.story}${+o.dark}${+!!o.services}${+!!o.cards}${+!!o.nexus}${+!!o.promos}${+!!o.arts}${+!!o.sports}${+!!o.edges}${+!!o.edgesHighpine}${+!!o.stormside}${+!!o.life}`;

const keepCache = new Map<string, KeepOut>();
/** The rings, doors, stops, racks, errand places, standing people and walk lines of a district (and a margin round it). */
export function dressKeepOut(spec: Pick<DistrictDressSpec, 'district' | 'lanes'>, doors: DoorsOn = DOORS_OFF): KeepOut {
  const key = `${spec.district}|${flags(doors)}`;
  const hit = keepCache.get(key);
  if (hit) return hit;
  const d = cityDistrictById(spec.district), R = d ? districtRect(d) : { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, M = 16;
  const near = (x: number, z: number): boolean => x > R.minX - M && x < R.maxX + M && z > R.minZ - M && z < R.maxZ + M;
  const circles: KeepCircle[] = [], seen = new Set<string>();
  const add = (x: number, z: number, r: number, low: boolean, why: string): void => {
    if (!near(x, z)) return;
    const k = `${x.toFixed(2)},${z.toFixed(2)},${r},${+low}`;
    if (seen.has(k)) return;
    seen.add(k); circles.push({ x, z, r, low, why });
  };
  const line = (a: readonly [number, number], b: readonly [number, number], half: number, why: string): void => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / half));
    for (let i = 0; i <= n; i++) add(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, half, true, why);
  };
  for (const w of CITY_WALKUPS) add(w.x, w.z, CITY_RING_R, true, `ring ${w.id}`);
  for (const a of GATE_ARCHES) add(a.x - Math.sin(a.yaw) * 3, a.z + Math.cos(a.yaw) * 3, CITY_RING_R, true, `ring ${a.id}`);   // dark or lit (cityArches.gateArch)
  for (const s of CITY_STOPS) add(s.at[0], s.at[1], 2, true, `stop ${s.id}`);
  for (const st of LIFE_STANDS) line([st.a[0], st.a[2]], [st.b[0], st.b[2]], 1.6, `people ${st.id}`);
  for (const l of spec.lanes ?? []) line(l.a, l.b, l.half, 'walk line');
  for (const e of ERRAND_PLACES) { add(e.ring[0], e.ring[1], ERRAND_RING_R, true, `ring ${e.id}`); add(e.x, e.z, 1.8, false, `place ${e.id}`); line(e.back, e.ring, 1.2, `way ${e.id}`); }
  const doorPoints: DoorPoint[] = [];
  for (const [i, o] of [doors, everyDoor(doors)].entries()) {
    const set = doorSets(o);
    for (const s of set) {
      add(s.ring[0], s.ring[1], CITY_RING_R, true, `ring ${s.id}`);
      if (s.back) line(s.back, s.ring, 1.2, `way ${s.id}`);
      if (typeof s.x === 'number' && typeof s.z === 'number') {
        add(s.x, s.z, s.grid ? GRID_HALF + 1.5 : 2.6, false, `door ${s.id}`);
        if (i === 0 && !s.grid && s.kind !== 'gate' && near(s.x, s.z)) doorPoints.push({ id: s.id, x: s.x, z: s.z, ring: s.ring });
      }
    }
    const rings = [...CITY_WALKUPS.map((w) => [w.x, w.z] as const), ...set.map((s) => s.ring), ...ERRAND_PLACES.map((e) => e.ring)];
    for (const rk of bikeRacks((x, z) => clearAt(x, z, o), rings)) { add(rk.ring[0], rk.ring[1], RACK_RING_R, true, `ring ${rk.id}`); add(rk.x, rk.z, 2.2, false, `rack ${rk.id}`); }
  }
  const out = { circles, doorPoints };
  keepCache.set(key, out);
  return out;
}

/** The solids on a piece and the eight round it (what cityWorld makes walls of), and the square's furniture. */
export function solidsNear(k: number, r: number, doors: DoorsOn = DOORS_OFF): KeepSolid[] {
  const out: KeepSolid[] = [];
  for (let j = r - 1; j <= r + 1; j++) for (let i = k - 1; i <= k + 1; i++) {
    if (i < 0 || j < 0 || i >= CITY_COLS || j >= CITY_ROWS) continue;
    const p = contentOf(i, j, doors);
    for (const b of p.buildings) if (!b.open) out.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, y0: b.y0 ?? 0, h: b.h });
    for (const s of p.props) { const half = s.kind === 'lamp' ? 0.15 : 0.35; out.push({ minX: s.x - half, maxX: s.x + half, minZ: s.z - half, maxZ: s.z + half, y0: 0, h: s.kind === 'lamp' ? 6 : 4 }); }
  }
  for (const b of squareFurniture()) out.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, y0: 0, h: b.h });
  return out;
}
/** The streets round a piece and its neighbours: a 10 m band on every piece edge, but not between two pieces of the square. */
export function roadsNear(k: number, r: number): Rect[] {
  const out: Rect[] = [];
  for (let j = r - 1; j <= r + 2; j++) for (let i = k - 1; i <= k + 2; i++) {
    if (i < 0 || j < 0 || i >= CITY_COLS || j >= CITY_ROWS) continue;
    const p = pieceRect(i, j), sq = isSquarePiece(i, j);
    if (!(sq && j > 0 && isSquarePiece(i, j - 1))) out.push({ minX: p.minX, maxX: p.maxX, minZ: p.minZ - ROAD_HALF, maxZ: p.minZ + ROAD_HALF });
    if (!(sq && i > 0 && isSquarePiece(i - 1, j))) out.push({ minX: p.minX - ROAD_HALF, maxX: p.minX + ROAD_HALF, minZ: p.minZ, maxZ: p.maxZ });
  }
  return out;
}

const EPS = 0.01;
const overlaps = (a: Rect, b: Rect): boolean => a.minX < b.maxX - EPS && a.maxX > b.minX + EPS && a.minZ < b.maxZ - EPS && a.maxZ > b.minZ + EPS;
const distToRect = (x: number, z: number, r: Rect): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));
/** Why a raised part may not be where it is (null: it may). The tests ask the same question of the finished geometry. */
export function partBlocked(p: Rect & { y0: number; y1: number }, keep: Pick<KeepOut, 'circles'>, solids: readonly KeepSolid[], roads: readonly Rect[]): string | null {
  for (const c of keep.circles) { if (c.low && p.y0 >= HEAD_Y) continue; if (distToRect(c.x, c.z, p) < c.r - EPS) return c.why; }
  for (const s of solids) if (p.y0 < s.h - EPS && p.y1 > s.y0 + EPS && overlaps(p, s)) return 'a solid';
  if (p.y0 < OVER_ROAD_Y) for (const s of roads) if (overlaps(p, s)) return 'a street';
  return null;
}

// ── the builder ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

type Box = Pick<Building, 'minX' | 'maxX' | 'minZ' | 'maxZ' | 'h' | 'y0' | 'wall' | 'roof'>;
const box = (cx: number, cz: number, w: number, d: number, y0: number, y1: number, hex: string, top = hex): Box =>
  ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, y0, h: y1, wall: hex, roof: top });

type Prim =
  | { t: 'box'; g: 'near' | 'glow'; b: Box; taper: number }
  | { t: 'turned'; cx: number; cz: number; yaw: number; w: number; d: number; y0: number; y1: number; hex: string }
  | { t: 'ground'; minX: number; maxX: number; minZ: number; maxZ: number; color: string; y: number }
  | { t: 'quad'; g: 'near' | 'glow'; pts: number[][]; n: [number, number, number]; hex: string }
  | { t: 'foot'; f: DressFoot };

interface Ctx {
  k: number; r: number; cell: string; lot: Rect; piece: Rect; lite: boolean; spec: DistrictDressSpec; out: KitGeometry;
  keep: KeepOut | null; solids: KeepSolid[]; roads: Rect[]; doors: DoorPoint[];
}
interface Spot { x: number; z: number; i: number; side: number; yaw?: number }

const axv = (f: Rect, a: Ax, axis: 'x' | 'z'): number => {
  const lo = axis === 'x' ? f.minX : f.minZ, hi = axis === 'x' ? f.maxX : f.maxZ;
  return a[0] === 'min' ? lo + a[1] : a[0] === 'max' ? hi + a[1] : (lo + hi) / 2 + a[1];
};
const RAD = Math.PI / 180;
function spotsOf(f: Rect, s: Spots): Spot[] {
  if ('at' in s) return [{ x: axv(f, s.at.x, 'x'), z: axv(f, s.at.z, 'z'), i: 0, side: 1 }];
  if ('row' in s) {
    const { from, to, n, spread } = s.row, fx = axv(f, from.x, 'x'), fz = axv(f, from.z, 'z'), tx = axv(f, to.x, 'x'), tz = axv(f, to.z, 'z'), out: Spot[] = [];
    for (let i = 0; i < n; i++) {
      if (spread === 'cells') out.push({ x: fx + (tx - fx) * ((i + 0.5) / n), z: fz + (tz - fz) * ((i + 0.5) / n), i, side: 1 });
      else out.push({ x: fx + i * ((tx - fx) / Math.max(1, n - 1)), z: fz + i * ((tz - fz) / Math.max(1, n - 1)), i, side: 1 });
    }
    return out;
  }
  if ('pair' in s) {
    const x = axv(f, s.pair.at.x, 'x'), z = axv(f, s.pair.at.z, 'z');
    return s.pair.sides.map((side, i) => ({ x: x + side * s.pair.d[0], z: z + side * s.pair.d[1], i, side }));
  }
  const cx = (f.minX + f.maxX) / 2, cz = (f.minZ + f.maxZ) / 2;
  return s.ring.angles.map((deg, i) => {
    const sx = Math.sin(deg * RAD), sz = -Math.cos(deg * RAD);   // outward from the middle
    return { x: cx + sx * s.ring.r, z: cz + sz * s.ring.r, i, side: 1, yaw: Math.atan2(sz, sx) };
  });
}

const flatPrim = (p: Prim): boolean => p.t === 'ground' || p.t === 'foot' || (p.t === 'quad' && Math.max(...p.pts.map((q) => q[1])) <= FLAT_Y);
function primBounds(p: Prim): Rect & { y0: number; y1: number } {
  switch (p.t) {
    case 'box': return { minX: p.b.minX, maxX: p.b.maxX, minZ: p.b.minZ, maxZ: p.b.maxZ, y0: p.b.y0 ?? 0, y1: p.b.h };
    case 'turned': {
      const c = Math.abs(Math.cos(p.yaw)), s = Math.abs(Math.sin(p.yaw)), hx = (p.w / 2) * c + (p.d / 2) * s, hz = (p.w / 2) * s + (p.d / 2) * c;
      return { minX: p.cx - hx, maxX: p.cx + hx, minZ: p.cz - hz, maxZ: p.cz + hz, y0: p.y0, y1: p.y1 };
    }
    case 'ground': return { minX: p.minX, maxX: p.maxX, minZ: p.minZ, maxZ: p.maxZ, y0: p.y, y1: p.y };
    case 'quad': {
      const xs = p.pts.map((q) => q[0]), ys = p.pts.map((q) => q[1]), zs = p.pts.map((q) => q[2]);
      return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), y0: Math.min(...ys), y1: Math.max(...ys) };
    }
    case 'foot': return { minX: p.f.x - p.f.w * 0.75, maxX: p.f.x + p.f.w * 0.75, minZ: p.f.z - p.f.d * 0.75, maxZ: p.f.z + p.f.d * 0.75, y0: 0.05, y1: 0.05 };
  }
}
/** One instance of a piece: all of it is drawn, or (placed by rule, and something is in the way) none of it. */
function commit(c: Ctx, kind: DressPieceKind, prims: readonly Prim[]): boolean {
  if (!prims.length) return false;
  if (c.keep) for (const p of prims) {
    if (flatPrim(p)) continue;
    const why = partBlocked(primBounds(p), c.keep, c.solids, c.roads);
    if (why) { c.out.dropped.push({ cell: c.cell, kind, why }); return false; }
  }
  for (const p of prims) {
    const b = primBounds(p);
    c.out.parts.push({ cell: c.cell, district: c.spec.district, kind, mesh: p.t === 'foot' ? 'feet' : p.t === 'ground' || p.t === 'turned' ? 'near' : p.g, ...b });
    switch (p.t) {
      case 'box': c.out[p.g].box(p.b, p.taper); break;
      case 'turned': c.out.near.turned(p.cx, p.cz, p.yaw, p.w, p.d, p.y0, p.y1, p.hex); break;
      case 'ground': c.out.near.ground({ minX: p.minX, maxX: p.maxX, minZ: p.minZ, maxZ: p.maxZ, color: p.color, y: p.y }); break;
      case 'quad': c.out[p.g].quad(p.pts, p.n, p.hex); break;
      case 'foot': c.out.feet.push(p.f); break;
    }
  }
  return true;
}

/** The stretches of [a0, a1] along an axis a strip (its other extent c0..c1, on the ground) may keep: what is left once every
 *  keep-out circle and solid on the strip is cut out. Stretches shorter than a metre are dropped. */
function openSpans(c: Ctx, axis: 'x' | 'z', a0: number, a1: number, c0: number, c1: number): Array<[number, number]> {
  const cuts: Array<[number, number]> = [];
  for (const q of c.keep?.circles ?? []) {
    const along = axis === 'x' ? q.x : q.z, across = axis === 'x' ? q.z : q.x, d = Math.max(c0 - across, 0, across - c1);
    if (d >= q.r) continue;
    const hc = Math.sqrt(q.r * q.r - d * d);
    cuts.push([along - hc, along + hc]);
  }
  for (const s of c.solids) {
    if (s.y0 > 0.2) continue;
    const lo = axis === 'x' ? s.minX : s.minZ, hi = axis === 'x' ? s.maxX : s.maxZ, p0 = axis === 'x' ? s.minZ : s.minX, p1 = axis === 'x' ? s.maxZ : s.maxX;
    if (p0 < c1 - EPS && p1 > c0 + EPS) cuts.push([lo, hi]);
  }
  cuts.sort((p, q) => p[0] - q[0]);
  const out: Array<[number, number]> = [];
  let at = a0;
  for (const [lo, hi] of cuts) {
    if (hi <= at) continue;
    if (lo > at && Math.min(lo, a1) - at >= 1) out.push([at, Math.min(lo, a1)]);
    at = Math.max(at, hi);
    if (at >= a1) break;
  }
  if (a1 - at >= 1) out.push([at, a1]);
  return out;
}
/** A long low box along an axis: whole (not placed by rule), or in its open stretches. */
function strip(c: Ctx, kind: DressPieceKind, axis: 'x' | 'z', a0: number, a1: number, mid: number, t: number, y1: number, hex: string): void {
  const whole = (lo: number, hi: number): Prim => ({ t: 'box', g: 'near', b: axis === 'x' ? box((lo + hi) / 2, mid, hi - lo, t, 0, y1, hex) : box(mid, (lo + hi) / 2, t, hi - lo, 0, y1, hex), taper: 0 });
  for (const [lo, hi] of openSpans(c, axis, a0, a1, mid - t / 2, mid + t / 2)) commit(c, kind, [whole(lo, hi)]);
}

const foot = (x: number, z: number, f: FootSpec | undefined): Prim[] => (f ? [{ t: 'foot', f: { x, z, w: f.w, d: f.d, dark: f.dark } }] : []);

function emit(c: Ctx, f: Rect, piece: DressPiece): void {
  const P = (key: string): string => c.spec.palette[key] ?? '#FF00FF';
  const lot = c.lot, p = c.piece;
  switch (piece.kind) {
    case 'kerb': {
      const cx = (f.minX + f.maxX) / 2, cz = (f.minZ + f.maxZ) / 2, W = f.maxX - f.minX, D = f.maxZ - f.minZ, w = piece.w, col = P(piece.col);
      if (!c.keep) {
        commit(c, 'kerb', [
          { t: 'box', g: 'near', b: box(cx, f.minZ + w / 2, W, w, 0, piece.h, col), taper: 0 }, { t: 'box', g: 'near', b: box(cx, f.maxZ - w / 2, W, w, 0, piece.h, col), taper: 0 },
          { t: 'box', g: 'near', b: box(f.minX + w / 2, cz, w, D - 2 * w, 0, piece.h, col), taper: 0 }, { t: 'box', g: 'near', b: box(f.maxX - w / 2, cz, w, D - 2 * w, 0, piece.h, col), taper: 0 },
        ]);
        break;
      }
      strip(c, 'kerb', 'x', f.minX, f.maxX, f.minZ + w / 2, w, piece.h, col); strip(c, 'kerb', 'x', f.minX, f.maxX, f.maxZ - w / 2, w, piece.h, col);
      strip(c, 'kerb', 'z', f.minZ + w, f.maxZ - w, f.minX + w / 2, w, piece.h, col); strip(c, 'kerb', 'z', f.minZ + w, f.maxZ - w, f.maxX - w / 2, w, piece.h, col);
      break;
    }
    case 'laneDash': {
      const W = lot.maxX - lot.minX, D = lot.maxZ - lot.minZ, col = P(piece.col), n1 = Math.max(1, piece.n - 1);
      for (let i = 0; i < piece.n; i++) {
        if (piece.streets.includes('n')) {
          const t = lot.minX + piece.inset + i * ((W - 2 * piece.inset) / n1);
          commit(c, 'laneDash', [{ t: 'ground', minX: t - piece.half, maxX: t + piece.half, minZ: p.minZ - piece.halfW, maxZ: p.minZ + piece.halfW, color: col, y: piece.y }]);
        }
        if (piece.streets.includes('w')) {
          const u = lot.minZ + piece.inset + i * ((D - 2 * piece.inset) / n1);
          commit(c, 'laneDash', [{ t: 'ground', minX: p.minX - piece.halfW, maxX: p.minX + piece.halfW, minZ: u - piece.half, maxZ: u + piece.half, color: col, y: piece.y }]);
        }
      }
      break;
    }
    case 'crosswalk':
      for (let i = 0; i < piece.n; i++) {
        const z = p.minZ - ROAD_HALF + piece.start + i * piece.step;
        commit(c, 'crosswalk', [{ t: 'ground', minX: lot.minX + piece.x0, maxX: lot.minX + piece.x1, minZ: z, maxZ: z + piece.stripe, color: P(piece.col), y: piece.y }]);
      }
      break;
    case 'paving':
      commit(c, 'paving', [{ t: 'ground', minX: axv(f, piece.x[0], 'x'), maxX: axv(f, piece.x[1], 'x'), minZ: axv(f, piece.z[0], 'z'), maxZ: axv(f, piece.z[1], 'z'), color: P(piece.col), y: piece.y }]);
      break;
    case 'rays': {
      const cx = piece.at ? axv(f, piece.at.x, 'x') : (f.minX + f.maxX) / 2, cz = piece.at ? axv(f, piece.at.z, 'z') : (f.minZ + f.maxZ) / 2;
      for (const deg of piece.angles) {
        const dx = Math.sin(deg * RAD), dz = -Math.cos(deg * RAD), px = -dz, pz = dx;   // out, and across
        const at = (r: number, w: number): number[] => [cx + dx * r + px * w, piece.y, cz + dz * r + pz * w];
        commit(c, 'rays', [{ t: 'quad', g: 'near', pts: [at(piece.r0, piece.w0), at(piece.r0, -piece.w0), at(piece.r1, -piece.w1), at(piece.r1, piece.w1)], n: [0, 1, 0], hex: P(piece.col) }]);
      }
      break;
    }
    case 'pole':
      for (const s of spotsOf(f, piece.spots)) {
        const prims: Prim[] = [{ t: 'box', g: 'near', b: box(s.x, s.z, piece.t, piece.t, 0, piece.h, P(piece.col)), taper: 0 }];
        const bn = piece.banner;
        if (bn) prims.push({ t: 'box', g: 'near', b: box(s.x + bn.dx, s.z, bn.w, bn.d, bn.y0, bn.y1, P(bn.cols[(s.i + c.k + c.r) % 2])), taper: 0 });
        commit(c, 'pole', [...prims, ...foot(s.x, s.z, piece.foot)]);
      }
      break;
    case 'gate': {
      const cx = axv(f, piece.at.x, 'x'), gz = axv(f, piece.at.z, 'z'), C = piece.cols, st = piece.strip, zs = gz + st.out;
      const prims: Prim[] = [
        { t: 'box', g: 'near', b: box(cx, gz, piece.w, piece.d, piece.y0, piece.y1, P(C.canopy)), taper: 0 },
        { t: 'box', g: 'near', b: box(cx - piece.postDx, gz, piece.postT, piece.postT, 0, piece.y0, P(C.post)), taper: 0 },
        { t: 'box', g: 'near', b: box(cx + piece.postDx, gz, piece.postT, piece.postT, 0, piece.y0, P(C.post)), taper: 0 },
      ];
      for (const dx of piece.stiles) prims.push({ t: 'box', g: 'near', b: box(cx + dx, gz, piece.stile.w, piece.stile.d, 0, piece.stile.h, P(C.stile), P(C.canopy)), taper: 0 });
      prims.push({ t: 'quad', g: 'glow', pts: [[cx - st.half, st.y0, zs], [cx + st.half, st.y0, zs], [cx + st.half, st.y1, zs], [cx - st.half, st.y1, zs]], n: [0, 0, 1], hex: P(C.glow) });
      commit(c, 'gate', [...prims, ...foot(cx, gz, piece.foot)]);
      break;
    }
    case 'bench':
      for (const s of spotsOf(f, piece.spots)) {
        const { seat, back } = piece, prims: Prim[] = [];
        if (s.yaw === undefined) {
          prims.push({ t: 'box', g: 'near', b: box(s.x, s.z, seat.w, seat.l, seat.y0, seat.y1, P(piece.cols.seat)), taper: 0 });
          prims.push({ t: 'box', g: 'near', b: box(s.x + s.side * back.off, s.z, back.t, seat.l, seat.y1, back.y1, P(piece.cols.back)), taper: 0 });
        } else {
          prims.push({ t: 'turned', cx: s.x, cz: s.z, yaw: s.yaw, w: seat.w, d: seat.l, y0: seat.y0, y1: seat.y1, hex: P(piece.cols.seat) });
          prims.push({ t: 'turned', cx: s.x + Math.cos(s.yaw) * back.off, cz: s.z + Math.sin(s.yaw) * back.off, yaw: s.yaw, w: back.t, d: seat.l, y0: seat.y1, y1: back.y1, hex: P(piece.cols.back) });
        }
        commit(c, 'bench', [...prims, ...foot(s.x, s.z, piece.foot)]);
      }
      break;
    case 'planter':
      for (const s of spotsOf(f, piece.spots)) {
        commit(c, 'planter', [
          { t: 'box', g: 'near', b: box(s.x, s.z, piece.base.s, piece.base.s, 0, piece.base.h, P(piece.cols.base)), taper: 0 },
          { t: 'box', g: 'near', b: box(s.x, s.z, piece.bush.s, piece.bush.s, piece.base.h, piece.bush.y1, P(piece.cols.bush)), taper: piece.bush.taper },
          ...foot(s.x, s.z, piece.foot),
        ]);
      }
      break;
    case 'awning': {
      const al = piece.along, vx = al === undefined ? (f.minX + f.maxX) / 2 : f.minX + (f.maxX - f.minX) * al, vz = al === undefined ? (f.minZ + f.maxZ) / 2 : f.minZ + (f.maxZ - f.minZ) * al, st = piece.strip;
      for (const face of piece.faces) {
        const prims: Prim[] = [];
        if (face === 'n' || face === 's') {
          const n = face === 'n' ? -1 : 1, z = face === 'n' ? f.minZ - piece.out : f.maxZ + piece.out;
          prims.push({ t: 'box', g: 'near', b: box(vx, z, piece.w, piece.d, piece.y0, piece.y1, P(piece.col)), taper: 0 });
          if (st) prims.push({ t: 'quad', g: 'glow', pts: [[vx - st.half, st.y0, z + n * st.out], [vx + st.half, st.y0, z + n * st.out], [vx + st.half, st.y1, z + n * st.out], [vx - st.half, st.y1, z + n * st.out]], n: [0, 0, n], hex: P(st.col) });
          if (piece.foot) prims.push(...foot(vx, z, piece.foot));
        } else {
          const n = face === 'w' ? -1 : 1, x = face === 'w' ? f.minX - piece.out : f.maxX + piece.out;
          prims.push({ t: 'box', g: 'near', b: box(x, vz, piece.d, piece.w, piece.y0, piece.y1, P(piece.col)), taper: 0 });
          if (st) prims.push({ t: 'quad', g: 'glow', pts: [[x + n * st.out, st.y0, vz - st.half], [x + n * st.out, st.y0, vz + st.half], [x + n * st.out, st.y1, vz + st.half], [x + n * st.out, st.y1, vz - st.half]], n: [n, 0, 0], hex: P(st.col) });
          if (piece.foot) prims.push(...foot(x, vz, { w: piece.foot.d, d: piece.foot.w, dark: piece.foot.dark }));
        }
        commit(c, 'awning', prims);
      }
      break;
    }
    case 'plinth': {
      const vx = (f.minX + f.maxX) / 2, vz = (f.minZ + f.maxZ) / 2, vw = f.maxX - f.minX, vd = f.maxZ - f.minZ, t = piece.t, col = P(piece.col);
      if (!c.keep) {
        commit(c, 'plinth', [
          { t: 'box', g: 'near', b: box(vx, f.minZ - t / 2, vw + 2 * t, t, 0, piece.h, col), taper: 0 }, { t: 'box', g: 'near', b: box(vx, f.maxZ + t / 2, vw + 2 * t, t, 0, piece.h, col), taper: 0 },
          { t: 'box', g: 'near', b: box(f.minX - t / 2, vz, t, vd, 0, piece.h, col), taper: 0 }, { t: 'box', g: 'near', b: box(f.maxX + t / 2, vz, t, vd, 0, piece.h, col), taper: 0 },
        ]);
        break;
      }
      strip(c, 'plinth', 'x', f.minX - t, f.maxX + t, f.minZ - t / 2, t, piece.h, col); strip(c, 'plinth', 'x', f.minX - t, f.maxX + t, f.maxZ + t / 2, t, piece.h, col);
      strip(c, 'plinth', 'z', f.minZ, f.maxZ, f.minX - t / 2, t, piece.h, col); strip(c, 'plinth', 'z', f.minZ, f.maxZ, f.maxX + t / 2, t, piece.h, col);
      break;
    }
    case 'bollard':
      for (const s of spotsOf(f, piece.spots)) commit(c, 'bollard', [{ t: 'box', g: 'near', b: box(s.x, s.z, piece.s, piece.s, 0, piece.h, P(piece.col)), taper: piece.taper }, ...foot(s.x, s.z, piece.foot)]);
      break;
    case 'lantern':
      for (const s of spotsOf(f, piece.spots)) commit(c, 'lantern', lanternPrims(s.x, s.z, piece.pole, piece.lamp, piece.cap, P(piece.cols.pole), P(piece.cols.lamp), P(piece.cols.cap), piece.foot));
      break;
    case 'tree':
      for (const s of spotsOf(f, piece.spots)) {
        const prims: Prim[] = [];
        const y0 = piece.planter ? piece.planter.h : 0;
        if (piece.planter) prims.push({ t: 'box', g: 'near', b: box(s.x, s.z, piece.planter.s, piece.planter.s, 0, piece.planter.h, P(piece.planter.col)), taper: 0 });
        prims.push({ t: 'box', g: 'near', b: box(s.x, s.z, piece.trunk.t, piece.trunk.t, y0, piece.trunk.h, P(piece.col)), taper: 0 });
        for (const cr of piece.crowns) prims.push({ t: 'box', g: 'near', b: box(s.x, s.z, cr.s, cr.s, cr.y0, cr.y1, P(cr.col)), taper: cr.taper });
        commit(c, 'tree', [...prims, ...foot(s.x, s.z, piece.foot)]);
      }
      break;
    case 'stall': {
      // against one face of the frame (a building): the counter out from the wall, a panel on the wall, the canopy over both
      const { counter, panel, canopy, face } = piece, ns = face === 'n' || face === 's', sign = face === 'n' || face === 'w' ? -1 : 1;
      const wall = face === 'n' ? f.minZ : face === 's' ? f.maxZ : face === 'w' ? f.minX : f.maxX;
      const along = ns ? f.minX + (f.maxX - f.minX) * piece.along : f.minZ + (f.maxZ - f.minZ) * piece.along;
      const at = (out: number, l: number, d: number, y0: number, y1: number, hex: string, taper = 0): Prim =>
        ({ t: 'box', g: 'near', b: ns ? box(along, wall + sign * (out + d / 2), l, d, y0, y1, hex) : box(wall + sign * (out + d / 2), along, d, l, y0, y1, hex), taper });
      const prims: Prim[] = [
        at(0, counter.l, panel.t, 0, panel.h, P(piece.cols.panel)),
        at(panel.t, counter.l, counter.d, 0, counter.h, P(piece.cols.counter)),
        at(0, canopy.l, canopy.d, canopy.y0, canopy.y1, P(piece.cols.canopy), canopy.taper),
      ];
      if (piece.strip) {
        const o = wall + sign * (canopy.d - 0.02), h = counter.l / 2, st = piece.strip;
        prims.push(ns
          ? { t: 'quad', g: 'glow', pts: [[along - h, st.y0, o], [along + h, st.y0, o], [along + h, st.y1, o], [along - h, st.y1, o]], n: [0, 0, sign], hex: P(st.col) }
          : { t: 'quad', g: 'glow', pts: [[o, st.y0, along - h], [o, st.y0, along + h], [o, st.y1, along + h], [o, st.y1, along - h]], n: [sign, 0, 0], hex: P(st.col) });
      }
      const fx = ns ? along : wall + sign * (canopy.d / 2), fz = ns ? wall + sign * (canopy.d / 2) : along;
      commit(c, 'stall', [...prims, ...foot(fx, fz, piece.foot ? (ns ? piece.foot : { w: piece.foot.d, d: piece.foot.w, dark: piece.foot.dark }) : undefined)]);
      break;
    }
    case 'sign':
      for (const s of spotsOf(f, piece.spots)) {
        const { post, board, band } = piece;
        commit(c, 'sign', [
          { t: 'box', g: 'near', b: box(s.x, s.z, post.t, post.t, 0, post.h, P(piece.cols.post)), taper: 0 },
          { t: 'box', g: 'near', b: box(s.x, s.z, board.w, board.t, board.y0, board.y1, P(piece.cols.board)), taper: 0 },
          { t: 'box', g: 'near', b: box(s.x, s.z, board.w + 0.1, board.t + 0.04, board.y1, board.y1 + band.h, P(piece.cols.band)), taper: 0 },
          ...foot(s.x, s.z, piece.foot),
        ]);
      }
      break;
    case 'string': {
      // the nearest wall each way along the axis, tall enough to hang from; none within reach = no string
      const x = axv(f, piece.at.x, 'x'), z = axv(f, piece.at.z, 'z'), a = piece.axis === 'x' ? x : z, o = piece.axis === 'x' ? z : x;
      let lo = -Infinity, hi = Infinity;
      for (const s of c.solids) {
        if (s.h < piece.y + 0.2 || s.y0 > 0.2) continue;
        const s0 = piece.axis === 'x' ? s.minX : s.minZ, s1 = piece.axis === 'x' ? s.maxX : s.maxZ, p0 = piece.axis === 'x' ? s.minZ : s.minX, p1 = piece.axis === 'x' ? s.maxZ : s.maxX;
        if (o < p0 + 0.3 || o > p1 - 0.3 || s1 - s0 < 1) continue;
        if (s1 <= a) lo = Math.max(lo, s1); else if (s0 >= a) hi = Math.min(hi, s0); else { lo = Infinity; break; }
      }
      if (!(a - lo <= piece.reach && hi - a <= piece.reach) || hi - lo < 2) { c.out.dropped.push({ cell: c.cell, kind: 'string', why: 'no wall to hang from' }); break; }
      const mid = (lo + hi) / 2, len = hi - lo, wire = P(piece.cols.wire), lamp = P(piece.cols.lamp), prims: Prim[] = [];
      prims.push({ t: 'box', g: 'near', b: piece.axis === 'x' ? box(mid, o, len, 0.05, piece.y, piece.y + 0.05, wire) : box(o, mid, 0.05, len, piece.y, piece.y + 0.05, wire), taper: 0 });
      for (let i = 0; i < piece.n; i++) {
        const t = lo + (len * (i + 0.5)) / piece.n, lx = piece.axis === 'x' ? t : o, lz = piece.axis === 'x' ? o : t, h = piece.lamp.s / 2, y1 = piece.y - 0.08, y0 = y1 - piece.lamp.h;
        prims.push({ t: 'quad', g: 'glow', pts: [[lx - h, y0, lz], [lx + h, y0, lz], [lx + h, y1, lz], [lx - h, y1, lz]], n: [0, 0, 1], hex: lamp });
        prims.push({ t: 'quad', g: 'glow', pts: [[lx, y0, lz - h], [lx, y0, lz + h], [lx, y1, lz + h], [lx, y1, lz - h]], n: [1, 0, 0], hex: lamp });
      }
      commit(c, 'string', prims);
      break;
    }
    case 'doorDress':
      for (const d of c.doors) {
        const L = Math.hypot(d.ring[0] - d.x, d.ring[1] - d.z);
        if (L < 0.5) continue;
        const ux = (d.ring[0] - d.x) / L, uz = (d.ring[1] - d.z) / L, px = -uz, pz = ux, m = piece.mat, h = m.w / 2, far = L + m.beyond;
        const at = (along: number, across: number): number[] => [d.x + ux * along + px * across, m.y, d.z + uz * along + pz * across];
        commit(c, 'doorDress', [{ t: 'quad', g: 'near', pts: [at(0.2, h), at(0.2, -h), at(far, -h), at(far, h)], n: [0, 1, 0], hex: P(m.col) }]);
        const ln = piece.lanterns;
        if (ln) for (const side of [-1, 1]) {
          const x = d.x + px * side * ln.side + ux * ln.out, z = d.z + pz * side * ln.side + uz * ln.out;
          commit(c, 'doorDress', lanternPrims(x, z, ln.pole, ln.lamp, undefined, P(ln.cols.pole), P(ln.cols.lamp), '', ln.foot));
        }
      }
      break;
  }
}
function lanternPrims(x: number, z: number, pole: { t: number; h: number }, lamp: { s: number; h: number }, cap: { s: number; h: number } | undefined, poleHex: string, lampHex: string, capHex: string, f: FootSpec | undefined): Prim[] {
  const prims: Prim[] = [
    { t: 'box', g: 'near', b: box(x, z, pole.t, pole.t, 0, pole.h, poleHex), taper: 0 },
    { t: 'box', g: 'glow', b: box(x, z, lamp.s, lamp.s, pole.h, pole.h + lamp.h, lampHex), taper: 0.12 },
  ];
  if (cap) prims.push({ t: 'box', g: 'near', b: box(x, z, cap.s, cap.s, pole.h + lamp.h, pole.h + lamp.h + cap.h, capHex), taper: 0.5 });
  return [...prims, ...foot(x, z, f)];
}

const inCells = (list: readonly CityCell[] | undefined, k: number, r: number): boolean => !!list?.some(([a, b]) => a === k && b === r);

/** One piece of one district into `out`. `lite` is the phone's cut. */
export function kitPiece(out: KitGeometry, spec: DistrictDressSpec, k: number, r: number, doors: DoorsOn = DOORS_OFF, lite = false): void {
  const keep = spec.clear ? dressKeepOut(spec, doors) : null, cell = cellKey(k, r), piece = pieceRect(k, r);
  const c: Ctx = {
    k, r, cell, lot: lotOf(k, r), piece, lite, spec, out, keep,
    solids: spec.clear || spec.rules.some((q) => q.piece.kind === 'string') ? solidsNear(k, r, doors) : [], roads: spec.clear ? roadsNear(k, r) : [],
    doors: spec.rules.some((q) => q.piece.kind === 'doorDress')
      ? (keep ?? dressKeepOut(spec, doors)).doorPoints.filter((d) => { const at = pieceAt(d.x, d.z - 0.5) ?? pieceAt(d.x, d.z); return !!at && at[0] === k && at[1] === r; }) : [],
  };
  const kind = lotKindOf(k, r, doors);
  for (const rule of spec.rules) {
    if (lite && rule.lite === false) continue;
    if (rule.cells && !inCells(rule.cells, k, r)) continue;
    if (inCells(rule.except, k, r)) continue;
    const pc = (lite && rule.lite ? { ...rule.piece, ...rule.lite } : rule.piece) as DressPiece;
    const fr = rule.frame ?? 'lot';
    if (typeof fr === 'object') {
      const at = pieceAt(fr.at[0], fr.at[1]);
      if (at && at[0] === k && at[1] === r) emit(c, { minX: fr.at[0], maxX: fr.at[0], minZ: fr.at[1], maxZ: fr.at[1] }, pc);
      continue;
    }
    if (rule.on !== 'all' && !rule.on.includes(kind)) continue;
    if (fr === 'each') { for (const b of lotBlocks(k, r, doors)) if (!rule.suffix || rule.suffix.some((s) => b.id.endsWith(`.${s}`))) emit(c, b, pc); }
    else emit(c, fr === 'lot' ? c.lot : piece, pc);
  }
}

export interface KitCell { spec: DistrictDressSpec; k: number; r: number }
export const newKitGeometry = (): KitGeometry => ({ near: new Geo(), glow: new Geo(), feet: [], parts: [], dropped: [] });
/** The dressing for a list of pieces (each with its district's spec). */
export function kitGeometry(cells: readonly KitCell[], doors: DoorsOn = DOORS_OFF, lite = false): KitGeometry {
  const out = newKitGeometry();
  for (const c of cells) kitPiece(out, c.spec, c.k, c.r, doors, lite);
  return out;
}
/** A spec's pieces: its district's cells. */
export function specCells(spec: DistrictDressSpec): KitCell[] {
  return (cityDistrictById(spec.district)?.cells ?? []).filter(([k, r]) => districtOfCell(k, r)?.id === spec.district).map(([k, r]) => ({ spec, k, r }));
}
/** The pieces of these specs in the near rings of a player at (x, z) on a tier: a phone its full ring (3 × 3), a desktop every
 *  piece that is not far (pass 7's rule). */
export function kitNearAt(specs: readonly DistrictDressSpec[], x: number, z: number, tier: string): KitCell[] {
  const tiers = cityTiersAround(x, z, ringsFor(tier));
  return specs.flatMap(specCells).filter(({ spec, k, r }) => { const t = tiers.get(cellKey(k, r)) ?? 'far'; return tier === 'mobile' || spec.reach === 'full' ? t === 'full' : t !== 'far'; });
}

// ── quality pass 11: the cap, held by construction ──────────────────────────────────────────────────────────────────────────

const cellTrisCache = new Map<string, number>();
/** The triangles one piece's dressing costs (all three meshes). A piece's dressing does not depend on what else is near (the
 *  tests hold it), so the near total is the sum of these. Built once per piece, door mix and tier. */
export function kitCellTris(c: KitCell, doors: DoorsOn = DOORS_OFF, lite = false): number {
  const key = `${c.spec.district}|${c.k},${c.r}|${flags(doors)}|${+lite}`;
  let n = cellTrisCache.get(key);
  if (n === undefined) { n = kitTris(kitGeometry([c], doors, lite)); cellTrisCache.set(key, n); }
  return n;
}
/**
 * kitNearAt, under the kit's cap (KIT_MAX_TRIS): the near pieces are taken nearest first (rings round the player's piece, then the
 * list's own order) and the first one that would take the total over the cap ends the list, so with every district dressed the
 * total is under the cap wherever the player stands. The pieces come back in kitNearAt's order. With pass 10's two districts the
 * cap is never reached (pass 10's test), so this is kitNearAt exactly. `cut` = how many near pieces the cap left undressed.
 */
export function kitNearCapped(specs: readonly DistrictDressSpec[], x: number, z: number, tier: string, doors: DoorsOn = DOORS_OFF): { cells: KitCell[]; tris: number; cut: number } {
  const near = kitNearAt(specs, x, z, tier), lite = tier === 'mobile', cap = KIT_MAX_TRIS[tier === 'mobile' ? 'mobile' : 'desktop'];
  const here = pieceAt(x, z) ?? [Math.max(0, Math.min(CITY_COLS - 1, Math.floor((x - CITY_MIN_X) / PIECE_M))), Math.max(0, Math.min(CITY_ROWS - 1, Math.floor((z - CITY_MIN_Z) / PIECE_M)))] as const;
  const order = near.map((c, i) => ({ c, i, d: Math.max(Math.abs(c.k - here[0]), Math.abs(c.r - here[1])) })).sort((a, b) => a.d - b.d || a.i - b.i);
  const keep = new Set<number>();
  let tris = 0;
  for (const o of order) {
    const t = kitCellTris(o.c, doors, lite);
    if (tris + t > cap) break;
    tris += t; keep.add(o.i);
  }
  return { cells: near.filter((_, i) => keep.has(i)), tris, cut: near.length - keep.size };
}

// ── the view ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

function feetMesh(scene: Scene, feet: readonly DressFoot[]): Mesh {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (const f of feet) {
    const base = pos.length / 3;
    pos.push(f.x, 0.05, f.z); col.push(0, 0, 0, f.dark);
    for (let i = 0; i < KIT_FOOT_TRIS; i++) {
      const a = (i / KIT_FOOT_TRIS) * Math.PI * 2;
      pos.push(f.x + Math.cos(a) * f.w * 0.75, 0.05, f.z + Math.sin(a) * f.d * 0.75); col.push(0, 0, 0, 0);
    }
    for (let i = 0; i < KIT_FOOT_TRIS; i++) idx.push(base, base + 1 + ((i + 1) % KIT_FOOT_TRIS), base + 1 + i);
  }
  const m = new Mesh('city_dress_kit_feet', scene), vd = new VertexData();
  vd.positions = pos; vd.colors = col; vd.indices = idx; vd.normals = pos.map((_, i) => (i % 3 === 1 ? 1 : 0));
  vd.applyToMesh(m, false);
  m.hasVertexAlpha = true;
  return m;
}

export interface DressKitView {
  stream(x: number, z: number): void;
  /** `cut` (quality pass 11): near pieces the kit's cap left undressed this build. */
  stats(): { pieces: number; tris: number; meshes: number; districts: string[]; dropped: number; cut: number };
  dispose(): void;
}
/** The districts the kit draws now (their switches on). The kit is fetched and mounted only when this is not empty (cityDressLater.ts). */
export const dressKitDistricts = (): DistrictDressSpec[] => dressSpecsOn();

/**
 * Mount the kit's three near meshes for the dressed districts. Call only when dressKitDistricts() is not empty (cityDressLater.ts does): off,
 * nothing of this exists. With `at` the view follows that point by itself, once a frame (the rings move with the city's hysteresis,
 * so it rebuilds once per 64 m walked); without it the caller streams.
 */
export function mountDressKit(scene: Scene, parent: TransformNode | null, o: { tier: string; streamOn: boolean; doors?: DoorsOn; specs?: readonly DistrictDressSpec[]; at?: () => { x: number; z: number } }): DressKitView {
  const specs = o.specs ?? dressKitDistricts(), doors = o.doors ?? DOORS_OFF, lite = o.tier === 'mobile';
  const lit = new StandardMaterial('city_dress_kit_mat', scene); lit.specularColor = new Color3(0.05, 0.05, 0.05);
  const glow = new StandardMaterial('city_dress_kit_glow_mat', scene); glow.disableLighting = true; glow.backFaceCulling = false; glow.emissiveColor = Color3.FromHexString(KIT_GLOW); glow.diffuseColor = Color3.Black(); glow.specularColor = Color3.Black();
  const dark = new StandardMaterial('city_dress_kit_feet_mat', scene); dark.disableLighting = true; dark.emissiveColor = Color3.Black(); dark.diffuseColor = Color3.Black(); dark.specularColor = Color3.Black(); dark.zOffset = -2;
  let meshes: Mesh[] = [], near = '', tris = 0, pieces = 0, dropped = 0, cut = 0, centre: CityCell | null = null, gone = false;
  const build = (cells: readonly KitCell[]): void => {
    const key = cells.map((c) => cellKey(c.k, c.r)).join(';');
    if (key === near) return;
    near = key;
    for (const m of meshes) m.dispose();
    meshes = []; tris = 0; dropped = 0; pieces = cells.length;
    if (!cells.length) return;
    const g = kitGeometry(cells, doors, lite);
    const add = (m: Mesh, mat: StandardMaterial, shadows: boolean): void => {
      m.parent = parent; m.isPickable = false; m.material = mat; m.receiveShadows = shadows; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; meshes.push(m);
    };
    if (!g.near.empty) add(g.near.mesh('city_dress_kit_near', scene), lit, true);
    if (!g.glow.empty) add(g.glow.mesh('city_dress_kit_glow', scene), glow, false);
    if (g.feet.length) add(feetMesh(scene, g.feet), dark, false);
    tris = kitTris(g); dropped = g.dropped.length;
  };
  const stream = (x: number, z: number): void => {
    if (gone) return;
    if (!o.streamOn) { if (!centre) { centre = [0, 0]; build(specs.flatMap(specCells)); } return; }
    const c = streamCentre(centre, x, z);
    if (centre && c[0] === centre[0] && c[1] === centre[1]) return;
    centre = c;
    const capped = kitNearCapped(specs, x, z, o.tier, doors);   // quality pass 11: never over KIT_MAX_TRIS (pass 10's two districts: kitNearAt exactly)
    cut = capped.cut;
    build(capped.cells);
  };
  const follow = o.at ? scene.onBeforeRenderObservable.add(() => { if (parent && !parent.isEnabled()) return; const p = o.at!(); stream(p.x, p.z); }) : null;   // put away: you are on the Coast or in a room, not at a place of its map
  if (o.at) { const p = o.at(); stream(p.x, p.z); }
  // wave 8: with nothing riding (as shipped: rep.hype 0) this sets one variable. The kit's meshes, keys and counts are untouched.
  const withdraw = offerKitHost({ scene, parent, tier: o.tier, doors, at: o.at, tris: () => tris });
  return {
    stream,
    stats: () => ({ pieces, tris, meshes: meshes.length, districts: specs.map((s) => s.district), dropped, cut }),
    dispose() {
      gone = true;
      withdraw();
      if (follow) scene.onBeforeRenderObservable.remove(follow);
      for (const m of meshes) m.dispose();
      meshes = []; lit.dispose(); glow.dispose(); dark.dispose();
    },
  };
}
