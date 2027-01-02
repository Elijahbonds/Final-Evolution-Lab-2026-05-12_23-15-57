/**
 * LANTERNSIDE, THE CITY SHELL — drawn (lane/city-shell, phase C1; WORLD-LOCATIONS-SPEC §5.2 "Streaming, so phones hold up").
 *
 * Everything reads cityBlocks / cityLayout, the same data the sim stands on. No art file, no download: placeholder massing in
 * each district's colours, painted by vertex colour (Venice's story gate's recipe, storyDoorView.ts), so the city adds no
 * texture but two small ones (the window tile and the sign atlas).
 *
 *   far        ONE mesh for the whole city round Venice: every piece's ground and streets, every building's massing, the
 *              square's fountain, gate ring and map stone, the harbour water, the bluffs, the hills and the land and sea past
 *              the grid. One draw, one material; it takes the haze, so beyond ~500 m it is the haze's colour (the far silhouette).
 *   landmarks  ONE mesh, out of the haze: the floodlight masts, the Tall Screen's tower, the clock tower, the hangar and tower,
 *              the cranes, the lift's pylons and the mountain behind them, tinted toward the haze — the city reads as one place
 *              from anywhere (§5.2's landmark rule).
 *   near       the pieces in the rings round the player (phone 3 × 3 full and 5 × 5 lod; desktop 5 × 5 and 7 × 7):
 *              the facades (windows, one merged mesh, rebuilt when the rings move), the lamp posts and tree trunks (thin
 *              instances: one draw per kind, full ring only), the district signs (one merged mesh, lod ring).
 *              The rings move with hysteresis (cityLayout.streamCentre), so the near meshes are rebuilt once per 64 m walked.
 * Venice draws itself: the city draws nothing over Venice's block but the ground fill under it and the seam street out of it.
 *
 * perf: `city.streamOn` 1 streams; 0 draws every piece near (the measuring control).
 */

import { sceneModeId } from '@/lib/babylon/scene/lookPolicy';
import { p5CrossroadsDressOn, isCrossroadsPiece, crossroadsFaceUvs, createCrossroadsAtlasTexture, mountPhase5CrossroadsDress, buildCrossroadsFacadeMesh, type CrossroadsDressHandle } from './phase5CrossroadsDress';
import { sweepPlaceholder } from '@/lib/ui/placeholderTags';   // lane/fel-quality-phase1 #4 (ui.placeholderSweep, ships 0)
import {
  Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Texture, TransformNode, Vector3, VertexData,
  type InstancedMesh, type Scene,
} from '@babylonjs/core';
import {
  CITY_COLS, CITY_DISTRICTS, CITY_RECT, CITY_ROWS, CITY_STOPS, CITY_WALKUPS, FOUNTAIN, GATE_ARCHES, SEAM, cellKey, cityTiersAround, districtOfCell,
  isVeniceCell, ringsFor, streamCentre, type CityCell, type CityTier,
} from './cityLayout';
import { MOUNTAIN, cityPieces, squareFurniture, type Building, type Patch, type PieceContent } from './cityBlocks';
import { VENICE_RECT } from './cityWorld';
import { DOORS_OFF, type DoorsOn } from './cityDoors';   // lane/city-c2: the doors' lots, drawn into the far mesh (no draw added)
import { cityDarkArches, darkArchBoxes } from './cityArches';
import { cityServiceDoors, serviceDoorBoxes } from './cityServices';   // lane/city-c3: the real services' façades, in the far mesh too
import { artsDoorBoxes, cityArtsDoors } from './cityArts';   // lane/city-c4a: the arts' façades, in the far mesh too
import { citySportsDoors, sportsDoorBoxes } from './citySports';   // lane/city-c5: the sports doors, on their arches' boxes
import { cityEdgesDoors, edgesDoorBoxes } from './cityEdges';   // lane/city-c6: the edges' doors, on their arches' own boxes (the rest is near-only: cityEdgesView)
import { cityLifeDoors, lifeDoorBoxes } from './cityLifePlaces';   // lane/city-c8: phase 8's doors, on their arches' boxes
import { cityFarTrimOn, hiddenBoxFaces, type FarBox } from './cityFarTrim';   // lane/city-finish: the far mesh's hidden faces left out

// ── geometry ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export class Geo {   // lane/city-c5: exported, the sports' near mesh (citySportsView) draws with it
  pos: number[] = []; nrm: number[] = []; col: number[] = []; uv: number[] = []; idx: number[] = [];
  /** lane/city-finish: with a log, box() only records its box (farGeometry's first pass); with masks, the n-th box() call leaves out
   *  the faces its mask names (cityFarTrim.FACE bits). Neither set = every face, as before. */
  boxLog?: FarBox[]; boxMasks?: readonly number[]; private nBox = 0;
  get empty(): boolean { return this.idx.length === 0; }
  private c4(hex: string, tint: [Color3, number] | null): [number, number, number] {
    const c = Color3.FromHexString(hex);
    if (tint) Color3.LerpToRef(c, tint[0], tint[1], c);
    return [c.r, c.g, c.b];
  }
  /** One quad: four corners in order, a flat normal, a colour, optional uvs. */
  quad(p: number[][], n: [number, number, number], hex: string, uv: number[][] | null = null, tint: [Color3, number] | null = null): void {
    const base = this.pos.length / 3, [r, g, b] = this.c4(hex, tint);
    for (let i = 0; i < 4; i++) {
      this.pos.push(p[i][0], p[i][1], p[i][2]); this.nrm.push(...n); this.col.push(r, g, b, 1);
      this.uv.push(...(uv ? uv[i] : [0, 0]));
    }
    // Babylon's front face (left-handed, clockwise seen from the front): corners are given anticlockwise seen from the front
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  ground(g: Patch): void {
    this.quad([[g.minX, g.y, g.minZ], [g.maxX, g.y, g.minZ], [g.maxX, g.y, g.maxZ], [g.minX, g.y, g.maxZ]], [0, 1, 0], g.color);
  }
  /** An axis-aligned box: four walls and a roof (the bottom is never seen). `taper` 0..1 draws in the roof (a crown, a hill). */
  box(b: Pick<Building, 'minX' | 'maxX' | 'minZ' | 'maxZ' | 'h' | 'y0' | 'wall' | 'roof'>, taper = 0, tint: [Color3, number] | null = null): void {
    if (this.boxLog) { this.boxLog.push({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, h: b.h, y0: b.y0, taper }); return; }   // lane/city-finish
    const skip = this.boxMasks?.[this.nBox++] ?? 0;   // lane/city-finish: 1 roof, 2 north, 4 east, 8 south, 16 west
    const y0 = b.y0 ?? 0, y1 = b.h;
    const ix = ((b.maxX - b.minX) / 2) * taper, iz = ((b.maxZ - b.minZ) / 2) * taper;
    const t = [[b.minX + ix, y1, b.minZ + iz], [b.maxX - ix, y1, b.minZ + iz], [b.maxX - ix, y1, b.maxZ - iz], [b.minX + ix, y1, b.maxZ - iz]];
    const lo = [[b.minX, y0, b.minZ], [b.maxX, y0, b.minZ], [b.maxX, y0, b.maxZ], [b.minX, y0, b.maxZ]];
    if (!(skip & 1)) this.quad(t, [0, 1, 0], b.roof, null, tint);
    if (!(skip & 2)) this.quad([lo[0], lo[1], t[1], t[0]], [0, 0, -1], b.wall, null, tint);   // north
    if (!(skip & 4)) this.quad([lo[1], lo[2], t[2], t[1]], [1, 0, 0], b.wall, null, tint);    // east
    if (!(skip & 8)) this.quad([lo[2], lo[3], t[3], t[2]], [0, 0, 1], b.wall, null, tint);    // south
    if (!(skip & 16)) this.quad([lo[3], lo[0], t[0], t[3]], [-1, 0, 0], b.wall, null, tint);   // west
  }
  /** A box turned by `yaw` round its centre (the gate arches). */
  turned(cx: number, cz: number, yaw: number, w: number, d: number, y0: number, y1: number, hex: string): void {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const at = (lx: number, lz: number, y: number): number[] => [cx + lx * c - lz * s, y, cz + lx * s + lz * c];
    const hw = w / 2, hd = d / 2;
    const t = [at(-hw, -hd, y1), at(hw, -hd, y1), at(hw, hd, y1), at(-hw, hd, y1)];
    const lo = [at(-hw, -hd, y0), at(hw, -hd, y0), at(hw, hd, y0), at(-hw, hd, y0)];
    const nx = (lx: number, lz: number): [number, number, number] => [lx * c - lz * s, 0, lx * s + lz * c];
    this.quad(t, [0, 1, 0], hex);
    this.quad([lo[0], lo[1], t[1], t[0]], nx(0, -1), hex);
    this.quad([lo[1], lo[2], t[2], t[1]], nx(1, 0), hex);
    this.quad([lo[2], lo[3], t[3], t[2]], nx(0, 1), hex);
    this.quad([lo[3], lo[0], t[0], t[3]], nx(-1, 0), hex);
  }
  mesh(name: string, scene: Scene, uvs = false): Mesh {
    const m = new Mesh(name, scene), vd = new VertexData();
    vd.positions = this.pos; vd.normals = this.nrm; vd.indices = this.idx; vd.colors = this.col;
    if (uvs) vd.uvs = this.uv;
    vd.applyToMesh(m, false);
    return m;
  }
}

/** Taper by kind: a tree's crown and a cedar narrow to their top; hills and bluffs slope. */
function taperOf(b: Building): number {
  if (/\.canopy\./.test(b.id)) return 0.45;
  if (/\.cedar\./.test(b.id)) return 0.85;
  if (/\.(hill|bluff)$/.test(b.id)) return 0.55;
  return 0;
}

/** The far mesh's geometry: the whole city round Venice (pure apart from Babylon's colour maths; the test counts it).
 *  lane/city-c2: with C2's switches, the doors' lots and the dark arches join it (one mesh still; DOORS_OFF = C1's). */
export function farGeometry(doors: DoorsOn = DOORS_OFF, trim: boolean = cityFarTrimOn()): Geo {
  // lane/city-finish (city.farTrim): the boxes first, then the far mesh without the faces that lie inside another box (cityFarTrim)
  if (!trim) return fillFar(new Geo(), doors);
  const log = new Geo(); log.boxLog = []; fillFar(log, doors);
  const g = new Geo(); g.boxMasks = hiddenBoxFaces(log.boxLog);
  return fillFar(g, doors);
}
function fillFar(g: Geo, doors: DoorsOn): Geo {
  // past the grid: the sea west and south, land north and east (under everything, so the world does not end at the grid)
  const R = CITY_RECT, F = 2600;
  g.ground({ minX: R.minX - F, maxX: VENICE_RECT.minX + 20, minZ: R.minZ - F, maxZ: R.maxZ + F, color: '#1E5A86', y: -0.5 });
  g.ground({ minX: VENICE_RECT.minX + 20, maxX: R.maxX + F, minZ: R.maxZ, maxZ: R.maxZ + F, color: '#1E5A86', y: -0.5 });
  g.ground({ minX: VENICE_RECT.minX + 20, maxX: R.maxX + F, minZ: R.minZ - F, maxZ: R.minZ, color: '#7E8A5E', y: -0.05 });
  g.ground({ minX: R.maxX, maxX: R.maxX + F, minZ: R.minZ, maxZ: R.maxZ, color: '#7E8A5E', y: -0.05 });
  // under Venice's block: a sand fill below Venice's own sand (y −0.02), east of its sea, so no gap shows round the park
  g.ground({ minX: VENICE_RECT.minX + 20, maxX: VENICE_RECT.maxX, minZ: VENICE_RECT.minZ, maxZ: VENICE_RECT.maxZ, color: '#D9C08A', y: -0.08 });
  // the seam street out of Venice's park (the city's road colour)
  g.ground({ minX: SEAM.minX, maxX: SEAM.maxX, minZ: SEAM.minZ, maxZ: SEAM.maxZ, color: '#5A5F66', y: 0.012 });
  for (const p of cityPieces(doors)) {
    const d = districtOfCell(p.k, p.r);
    if (!d || isVeniceCell(p.k, p.r)) continue;
    for (const q of p.ground) g.ground(d.massing === 'water' ? { ...q, y: -0.45 } : q);
    for (const b of p.buildings) if (!b.landmark) g.box(b, taperOf(b));
  }
  for (const b of darkArchBoxes(cityDarkArches(doors))) g.box(b);   // lane/city-c2
  for (const b of serviceDoorBoxes(cityServiceDoors(doors))) g.box(b);   // lane/city-c3 (none unless city.services)
  for (const b of artsDoorBoxes(cityArtsDoors(doors))) g.box(b);   // lane/city-c4a (none unless city.arts)
  for (const b of sportsDoorBoxes(citySportsDoors(doors))) g.box(b);   // lane/city-c5 (none unless city.sports; the arches' own box count)
  for (const b of edgesDoorBoxes(cityEdgesDoors(doors))) g.box(b);   // lane/city-c6 (none unless city.edges)
  for (const b of lifeDoorBoxes(cityLifeDoors(doors))) g.box(b);   // lane/city-c8 (none unless city.lifeNpcs; the arches' own box count)
  // the square: the fountain's rim and its water, the map stone; the gate ring's arches (posts, lintel, the opening's light)
  // lane/city-c7 (city.restore): the water dry until Chapter 1 is done, then light (cityRestoreView draws the light); the stone is
  // core and never changes; the same triangles, only the water's colour; absent or 'today' = as C1 drew it
  const water = doors.fountain === 'dry' ? '#8E8474' : doors.fountain === 'light' ? '#FFE9A8' : '#9FB6BF';
  for (const b of squareFurniture()) if (!/\.post/.test(b.id)) g.box(b);
  g.ground({ minX: FOUNTAIN.x - FOUNTAIN.r + 0.6, maxX: FOUNTAIN.x + FOUNTAIN.r - 0.6, minZ: FOUNTAIN.z - FOUNTAIN.r + 0.6, maxZ: FOUNTAIN.z + FOUNTAIN.r - 0.6, color: water, y: 0.72 });
  for (const a of GATE_ARCHES) {
    for (const s of [-1, 1]) g.turned(a.x + Math.cos(a.yaw) * 3 * s, a.z + Math.sin(a.yaw) * 3 * s, a.yaw, 1, 1, 0, 6, '#B9AE9C');
    g.turned(a.x, a.z, a.yaw, 7.4, 1.2, 6, 6.9, '#A39883');
    g.turned(a.x, a.z, a.yaw, 5, 0.12, 0.2, 5.8, a.lit ? '#FFC65A' : '#4A4F5C');
  }
  return g;
}

/** The haze the landmarks are tinted toward (the golden hour's, scene/Atmosphere HAZE), and how far. */
const LANDMARK_TINT: [Color3, number] = [Color3.FromHexString('#D8C2A4'), 0.3];

export function landmarkGeometry(doors: DoorsOn = DOORS_OFF): Geo {
  const g = new Geo();
  for (const p of cityPieces(doors)) for (const b of p.buildings) if (b.landmark) g.box(b, 0, LANDMARK_TINT);
  const M = MOUNTAIN;
  g.box({ minX: M.x - M.w / 2, maxX: M.x + M.w / 2, minZ: M.z - M.d / 2, maxZ: M.z + M.d / 2, h: M.h, wall: '#7C8794', roof: '#E8EEF2' }, 0.8, LANDMARK_TINT);
  return g;
}

/** The facades of the buildings on `pieces`: a quad over each wall, windows by the metre (u: 4 m a bay, v: 3.5 m a floor). */
export function facadeGeometry(pieces: readonly PieceContent[], modeId?: string | null): Geo {
  const g = new Geo(), o = 0.06, BAY = 4, FLOOR = 3.5;
  const p5On = p5CrossroadsDressOn(modeId);
  for (const p of pieces) {
    const useAtlas = p5On && isCrossroadsPiece(p);
    let bIdx = 0;
    for (const b of p.buildings) {
      bIdx++;
      if (!b.windows || b.open || b.h < 4) continue;
      const y0 = 0.4, y1 = b.h - 0.8, w = b.maxX - b.minX, d = b.maxZ - b.minZ;
      const seed = (p.k * 31 + p.r * 17) | 0;
      const uvs = (len: number): number[][] =>
        useAtlas ? crossroadsFaceUvs(seed, bIdx, false) : [[0, y0 / FLOOR], [len / BAY, y0 / FLOOR], [len / BAY, y1 / FLOOR], [0, y1 / FLOOR]];
    g.quad([[b.minX, y0, b.minZ - o], [b.maxX, y0, b.minZ - o], [b.maxX, y1, b.minZ - o], [b.minX, y1, b.minZ - o]], [0, 0, -1], b.wall, uvs(w));
    g.quad([[b.maxX + o, y0, b.minZ], [b.maxX + o, y0, b.maxZ], [b.maxX + o, y1, b.maxZ], [b.maxX + o, y1, b.minZ]], [1, 0, 0], b.wall, uvs(d));
    g.quad([[b.maxX, y0, b.maxZ + o], [b.minX, y0, b.maxZ + o], [b.minX, y1, b.maxZ + o], [b.maxX, y1, b.maxZ + o]], [0, 0, 1], b.wall, uvs(w));
    g.quad([[b.minX - o, y0, b.maxZ], [b.minX - o, y0, b.minZ], [b.minX - o, y1, b.minZ], [b.minX - o, y1, b.maxZ]], [-1, 0, 0], b.wall, uvs(d));
    }
  }
  return g;
}

// ── the signs ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface CitySign { district: string; text: string; x: number; z: number; yaw: number }
/** One sign per district: a board across its stop's street 14 m ahead (the street is 10 m, the board 9: it spans the road on its two
 *  posts, a street sign you walk under), facing the stop; and Venice's at the seam street. */
export function citySigns(): CitySign[] {
  const out: CitySign[] = [];
  for (const s of CITY_STOPS) {
    if (s.district === 'venice') continue;
    const dx = s.look[0] - s.at[0], dz = s.look[1] - s.at[1], L = Math.hypot(dx, dz) || 1, fx = dx / L, fz = dz / L;
    const x = s.at[0] + fx * 14, z = s.at[1] + fz * 14;
    const d = CITY_DISTRICTS.find((q) => q.id === s.district)!;
    out.push({ district: d.id, text: d.name, x, z, yaw: Math.atan2(-fx, -fz) });   // the board's face looks back at the stop
  }
  out.push({ district: 'venice', text: 'Venice Beach', x: SEAM.maxX + 6, z: SEAM.minZ - 3, yaw: Math.atan2(1, 0) });   // faces east: read walking west
  out.push({ district: 'commons', text: 'Lanternside', x: SEAM.maxX + 6, z: SEAM.maxZ + 3, yaw: Math.atan2(-1, 0) });   // faces west: read leaving Venice
  return out;
}

const SIGN = { w: 9, h: 1.4, y: 3.6, cols: 2, rows: 8, texW: 1024, texH: 512 } as const;

function signAtlas(scene: Scene, texts: string[]): { tex: DynamicTexture; slot: Map<string, [number, number, number, number]> } {
  const tex = new DynamicTexture('city_sign_atlas', { width: SIGN.texW, height: SIGN.texH }, scene, true);
  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  const cw = SIGN.texW / SIGN.cols, ch = SIGN.texH / SIGN.rows, slot = new Map<string, [number, number, number, number]>();
  g.fillStyle = '#1B1D22'; g.fillRect(0, 0, SIGN.texW, SIGN.texH);
  texts.forEach((t, i) => {
    const cx = (i % SIGN.cols) * cw, cy = Math.floor(i / SIGN.cols) * ch;
    g.fillStyle = '#20232A'; g.fillRect(cx + 2, cy + 2, cw - 4, ch - 4);
    g.strokeStyle = '#F2C14E'; g.lineWidth = 3; g.strokeRect(cx + 5, cy + 5, cw - 10, ch - 10);
    g.fillStyle = '#FFFFFF'; g.font = `bold ${Math.round(ch * 0.5)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(sweepPlaceholder(t.replace('[PLACEHOLDER] ', '')), cx + cw / 2, cy + ch / 2 + 1, cw - 24);
    // uv rect (v up from the bottom of the texture)
    slot.set(t, [cx / SIGN.texW, 1 - (cy + ch) / SIGN.texH, (cx + cw) / SIGN.texW, 1 - cy / SIGN.texH]);
  });
  tex.update(true);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE; tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  return { tex, slot };
}

function signGeometry(signs: readonly CitySign[], slot: Map<string, [number, number, number, number]>): Geo {
  const g = new Geo();
  for (const s of signs) {
    const uv = slot.get(s.text);
    if (!uv) continue;
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw), hw = SIGN.w / 2, y0 = SIGN.y, y1 = SIGN.y + SIGN.h;
    // the board's face looks along (sin yaw, cos yaw); its width runs across that
    const ax = c, az = -sn, nx = sn, nz = c;
    const P = (u: number, y: number, back: number): number[] => [s.x + ax * u * hw + nx * back, y, s.z + az * u * hw + nz * back];
    g.quad([P(-1, y0, 0.05), P(1, y0, 0.05), P(1, y1, 0.05), P(-1, y1, 0.05)], [nx, 0, nz], '#FFFFFF', [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
    g.quad([P(1, y0, -0.05), P(-1, y0, -0.05), P(-1, y1, -0.05), P(1, y1, -0.05)], [-nx, 0, -nz], '#FFFFFF', [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
    for (const u of [-0.85, 0.85]) {   // two posts
      const px = s.x + ax * u * hw, pz = s.z + az * u * hw;
      g.box({ minX: px - 0.12, maxX: px + 0.12, minZ: pz - 0.12, maxZ: pz + 0.12, h: y0, wall: '#3A3D44', roof: '#3A3D44' });
    }
  }
  return g;
}

// ── the window tile ──────────────────────────────────────────────────────────────────────────────────────────────────────

function windowTile(scene: Scene): DynamicTexture {
  const t = new DynamicTexture('city_window_tile', { width: 64, height: 64 }, scene, true);
  const g = t.getContext() as unknown as CanvasRenderingContext2D;
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#E4E4E4'; g.fillRect(0, 58, 64, 6);                 // the floor's band
  g.fillStyle = '#3A4552'; g.fillRect(14, 14, 36, 34);                // the window
  g.fillStyle = '#6E8094'; g.fillRect(14, 14, 36, 8);                 // the sky in its top
  g.fillStyle = '#D9D9D9'; g.fillRect(31, 14, 2, 34);                 // the mullion
  t.update(true);
  t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

// ── the props (thin instances) ───────────────────────────────────────────────────────────────────────────────────────────

function propMaster(scene: Scene, kind: 'lamp' | 'trunk', mat: StandardMaterial): Mesh {
  const g = new Geo();
  if (kind === 'lamp') {
    g.box({ minX: -0.08, maxX: 0.08, minZ: -0.08, maxZ: 0.08, h: 5.4, wall: '#2E3136', roof: '#2E3136' });
    g.box({ minX: -0.3, maxX: 0.3, minZ: -0.3, maxZ: 0.3, y0: 5.4, h: 5.75, wall: '#FFE2A0', roof: '#3A3D44' });
  } else {
    g.box({ minX: -0.25, maxX: 0.25, minZ: -0.25, maxZ: 0.25, h: 3.2, wall: '#5A4632', roof: '#5A4632' }, 0.3);
  }
  // venue_props_*: the light rig's never-cast list (scene/LightRig NEVER_CAST): a street of lamp shadows costs a draw per cascade
  const m = g.mesh(`venue_props_city_${kind}`, scene);
  m.material = mat; m.isPickable = false;
  return m;
}

// ── the view ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface CityViewStats { far?: boolean; centre: string; full: number; lod: number; facades: number; lamps: number; trunks: number; signs: number; rebuilds: number }
export interface CityView {
  root: TransformNode;
  /** Where the player is: moves the rings (with hysteresis) and rebuilds the near meshes when they move. */
  stream(x: number, z: number): void;
  /** Once per frame: the sky rides the camera. */
  frame(camX: number, camZ: number): void;
  /** Draw the far city and the landmarks (false: neither, e.g. a phone inside Venice's park, cityUi.CITY_PHONE_PARK_QUIET). */
  setFar(on: boolean): void;
  /** lane/rich-city: leave the lamp posts of these pieces to whoever draws them (null: draw them all, as before). They stay solid. */
  dropLamps(which: ((p: PieceContent) => boolean) | null): void;
  /** lane/rich-city: the walls wear this material over the same window tile (null: the city's own). */
  skinWalls(m: StandardMaterial | null): void;
  stats(): CityViewStats;
  dispose(): void;
}

/** The sky dome round the city: Venice's 280 m dome, grown so the landmarks show inside it, riding the camera (the Coast's
 *  rule). [TUNE] */
export const CITY_SKY_SCALE = 3.2;

export function mountCityView(scene: Scene, parent: TransformNode | null, o: { tier: string; streamOn: boolean; doors?: DoorsOn; rings?: ReadonlyArray<{ id: string; x: number; z: number }>; nearRings?: ReadonlySet<string>; closeRings?: { ids: ReadonlySet<string>; r: number } }): CityView {
  const doors = o.doors ?? DOORS_OFF;   // lane/city-c2 (absent: C1's city)
  const root = new TransformNode('city_root', scene);
  root.parent = parent;
  const mats: StandardMaterial[] = [];
  const mat = (name: string): StandardMaterial => {
    const m = new StandardMaterial(name, scene); m.specularColor = new Color3(0.04, 0.04, 0.04); mats.push(m); return m;
  };
  const freeze = (m: Mesh): Mesh => { m.parent = root; m.isPickable = false; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; return m; };

  // far: one mesh, receives the player's shadow (its name carries "ground": scene/LightRig RECEIVER_HINTS)
  const farMat = mat('city_far_mat');
  const far = freeze(farGeometry(doors).mesh('city_far_ground', scene));
  far.material = farMat;
  // landmarks: one mesh, out of the haze
  const lmMat = mat('city_landmark_mat');
  lmMat.emissiveColor = new Color3(0.18, 0.16, 0.14);
  const landmarks = freeze(landmarkGeometry(doors).mesh('city_landmarks', scene));
  landmarks.material = lmMat; landmarks.applyFog = false;

  // near: the facades, the props, the signs
  // the two textures (the window tile, the sign atlas) are made the first time a city piece comes near: a walk round Venice's
  // courts never pays for them
  const facadeMat = mat('city_facade_mat');
  let facades: Mesh | null = null;
  let p5Crossroads: CrossroadsDressHandle | null = null;
  let p5CrossroadsFacades: Mesh | null = null;
  let p5CrossroadsFacadeMat: StandardMaterial | null = null;
  const propMat = mat('city_prop_mat');
  propMat.emissiveColor = new Color3(0.12, 0.1, 0.08);
  const lamps = propMaster(scene, 'lamp', propMat); lamps.parent = root;
  const trunks = propMaster(scene, 'trunk', propMat); trunks.parent = root;
  const signs = citySigns();
  let atlas: ReturnType<typeof signAtlas> | null = null;
  const signMat = mat('city_sign_mat');
  signMat.diffuseColor = Color3.Black(); signMat.disableLighting = true; signMat.emissiveColor = new Color3(0.12, 0.12, 0.12);
  let signMesh: Mesh | null = null;

  // the gate ring's and the map stone's walk-up rings: instances of Venice's gold ring (courtsView 'venice_ring'), no draw of their own
  const rings: InstancedMesh[] = [];
  // lane/city-c3: rings named in `nearRings` (the services': nineteen of them, many in one sideways view) are drawn only on the pieces
  // the near rings hold — measured +17 active meshes sideways in the Commons with every ring always on; C2's rings are as before
  const nearOnly: Array<{ m: InstancedMesh; k: number; r: number }> = [];
  // lane/city-c4a: rings named in `closeRings` (the arts': eight on Soundcheck Row's one street) show only within r of the player —
  // the near-only rule kept them all on across a sideways view (+5 active meshes typical, +6 worst there)
  const closeOnly: Array<{ m: InstancedMesh; x: number; z: number; on: boolean }> = [];
  const master = scene.getMeshByName('venice_ring');
  if (master instanceof Mesh) {
    // lane/city-c2: the open doors' rings too (the page hands them in; absent = C1's two)
    for (const w of o.rings ?? CITY_WALKUPS) {
      const i = master.createInstance(`venice_ring_${w.id}`); i.parent = root; i.position.set(w.x, 0.08, w.z); i.isPickable = false; rings.push(i);
      if (o.nearRings?.has(w.id)) nearOnly.push({ m: i, k: Math.floor((w.x - CITY_RECT.minX) / 64), r: Math.floor((w.z - CITY_RECT.minZ) / 64) });
      else if (o.closeRings?.ids.has(w.id)) { i.setEnabled(false); closeOnly.push({ m: i, x: w.x, z: w.z, on: false }); }   // lane/city-c4a
    }
  }

  const pieces = cityPieces(doors);
  const byKey = new Map(pieces.map((p) => [cellKey(p.k, p.r), p] as const));
  const rings2 = ringsFor(o.tier);
  let centre: CityCell | null = null;
  let skin: StandardMaterial | null = null;   // lane/rich-city
  let lampsOut: ((p: PieceContent) => boolean) | null = null;   // lane/rich-city
  const st: CityViewStats = { centre: '', full: 0, lod: 0, facades: 0, lamps: 0, trunks: 0, signs: 0, rebuilds: 0 };
  const TMP_M = new Matrix(), ONE = new Vector3(1, 1, 1), Q = Quaternion.Identity(), TMP_V = new Vector3(), TMP_P = new Vector3();

  const rebuild = (tiers: ReadonlyMap<string, CityTier>): void => {
    st.rebuilds++;
    const near: PieceContent[] = [], full: PieceContent[] = [];
    for (const [key, t] of tiers) {
      const p = byKey.get(key);
      if (!p || isVeniceCell(p.k, p.r)) continue;
      if (t !== 'far') near.push(p);
      if (t === 'full') full.push(p);
    }
    st.full = full.length; st.lod = near.length - full.length;
    if (near.length && !facadeMat.diffuseTexture) facadeMat.diffuseTexture = windowTile(scene);
    facades?.dispose(); facades = null;
    (p5CrossroadsFacades as Mesh | null)?.dispose(); p5CrossroadsFacades = null;
    p5Crossroads?.dispose(); (p5CrossroadsFacades as Mesh | null)?.dispose(); p5CrossroadsFacadeMat?.diffuseTexture?.dispose(); p5CrossroadsFacadeMat?.dispose(); p5Crossroads = null;
    const modeId = sceneModeId(scene);
    const crOn = p5CrossroadsDressOn(modeId);
    const basePieces = crOn ? near.filter((p) => !isCrossroadsPiece(p)) : near;
    const crPieces = crOn ? near.filter(isCrossroadsPiece) : [];
    const fg = facadeGeometry(basePieces, modeId);
    if (!fg.empty) { facades = freeze(fg.mesh('city_facades', scene, true)); if (skin) skin.diffuseTexture = facadeMat.diffuseTexture; facades.material = skin ?? facadeMat; }
    let crFaceCount = 0;
    if (crPieces.length) {
      if (!p5CrossroadsFacadeMat) {
        p5CrossroadsFacadeMat = new StandardMaterial('p5_crossroads_facade_mat', scene);
        p5CrossroadsFacadeMat.diffuseTexture = createCrossroadsAtlasTexture(scene);
        p5CrossroadsFacadeMat.specularColor = Color3.Black();
      }
      const crFg = facadeGeometry(crPieces, modeId);
      if (!crFg.empty) {
        p5CrossroadsFacades = freeze(buildCrossroadsFacadeMesh(crFg, 'p5_crossroads_facades', scene));
        p5CrossroadsFacades.material = p5CrossroadsFacadeMat;
        crFaceCount = crFg.idx.length / 6;
      }
    }
    st.facades = fg.idx.length / 6 + crFaceCount;
    const fill = (m: Mesh, kinds: ReadonlyArray<string>, excludeCrossroads = false): number => {
      const src0 = excludeCrossroads ? full.filter((p) => !isCrossroadsPiece(p)) : full, src = lampsOut && m === lamps ? src0.filter((p) => !lampsOut!(p)) : src0;
      const spots = src.flatMap((p) => p.props.filter((q) => kinds.includes(q.kind)));
      const buf = new Float32Array(spots.length * 16);
      spots.forEach((q, i) => { Matrix.ComposeToRef(ONE.scaleToRef(q.s, TMP_V), Q, TMP_P.set(q.x, 0, q.z), TMP_M); TMP_M.copyToArray(buf, i * 16); });
      m.thinInstanceSetBuffer('matrix', buf, 16, true);
      m.setEnabled(spots.length > 0);
      if (spots.length) m.thinInstanceRefreshBoundingInfo(false);
      return spots.length;
    };
    st.lamps = fill(lamps, ['lamp'], crOn);
    st.trunks = fill(trunks, ['tree', 'pine']);
    p5Crossroads = mountPhase5CrossroadsDress(scene, near);
    signMesh?.dispose(); signMesh = null;
    const nearSigns = signs.filter((s) => { const k = Math.floor((s.x - CITY_RECT.minX) / 64), r = Math.floor((s.z - CITY_RECT.minZ) / 64); return (tiers.get(cellKey(k, r)) ?? 'far') !== 'far'; });
    if (nearSigns.length && !atlas) { atlas = signAtlas(scene, [...new Set(signs.map((s) => s.text))]); signMat.emissiveTexture = atlas.tex; }
    const sg = signGeometry(nearSigns, atlas?.slot ?? new Map());
    if (!sg.empty) { signMesh = freeze(sg.mesh('venue_props_city_signs', scene, true)); signMesh.material = signMat; }
    st.signs = nearSigns.length;
    for (const q of nearOnly) q.m.setEnabled((tiers.get(cellKey(q.k, q.r)) ?? 'far') !== 'far');   // lane/city-c3
  };

  const all = (): Map<string, CityTier> => { const m = new Map<string, CityTier>(); for (let r = 0; r < CITY_ROWS; r++) for (let k = 0; k < CITY_COLS; k++) m.set(cellKey(k, r), 'full'); return m; };
  const sky: Mesh[] = [];
  return {
    root,
    stream(x, z) {
      for (const q of closeOnly) { const on = Math.hypot(q.x - x, q.z - z) <= o.closeRings!.r; if (on !== q.on) { q.on = on; q.m.setEnabled(on); } }   // lane/city-c4a
      if (!o.streamOn) { if (!centre) { centre = [0, 0]; st.centre = 'all'; rebuild(all()); } return; }
      const c = streamCentre(centre, x, z);
      if (centre && c[0] === centre[0] && c[1] === centre[1]) return;
      centre = c; st.centre = cellKey(c[0], c[1]);
      rebuild(cityTiersAround(x, z, rings2));
    },
    frame(camX, camZ) {
      if (!sky.length) for (const n of ['bk_dome', 'bk_ring']) { const m = scene.getMeshByName(n); if (m instanceof Mesh) { m.scaling.setAll(CITY_SKY_SCALE); sky.push(m); } }
      for (const m of sky) { m.position.x = camX; m.position.z = camZ; }
    },
    skinWalls(m) { skin = m; if (facades && !facades.isDisposed()) { if (m) m.diffuseTexture = facadeMat.diffuseTexture; facades.material = m ?? facadeMat; } },
    dropLamps(which) { if (root.isDisposed()) return; lampsOut = which; if (o.streamOn) centre = null; else if (centre) rebuild(all()); },   // the next step rebuilds the rings
    setFar(on) { if (far.isEnabled() !== on) { far.setEnabled(on); landmarks.setEnabled(on); } },
    stats: () => ({ ...st, far: far.isEnabled() }),
    dispose() {
      for (const r of rings) r.dispose();
      facades?.dispose(); p5Crossroads?.dispose(); (p5CrossroadsFacades as Mesh | null)?.dispose(); p5CrossroadsFacadeMat?.diffuseTexture?.dispose(); p5CrossroadsFacadeMat?.dispose(); signMesh?.dispose(); far.dispose(); landmarks.dispose(); lamps.dispose(); trunks.dispose();
      atlas?.tex.dispose(); facadeMat.diffuseTexture?.dispose();
      for (const m of mats) m.dispose();
      root.dispose();
    },
  };
}

