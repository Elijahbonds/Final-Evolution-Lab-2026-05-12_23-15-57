/**
 * LANTERNSIDE — THE ROOM DRESSING KIT (quality pass 11, docs/PASS-LEDGER.md: audit Phase 11, "interiors"). The street kit's idea
 * (cityDressKit.ts) for the rooms you go into (interior/roomKit.ts): a room's dressing is DATA, and one builder places it by rule.
 *
 *   a PIECE   one of nine kinds with palette keys: inlay (a frame in the floor), band (a strip high on a wall), bench, shelf (hung),
 *             lamp (a floor lamp, lit), plant, rug, counter, banner (hung)
 *   a THEME   a palette, a motif in words and a list of pieces (the themes are in cityRoomDressSpecs.ts)
 *
 * PLACED BY RULE. A piece names a wall and the places along it to try; the first free ones are used. A place is free when the piece
 * does not touch anything the room already has (roomKit's own boxes), stands clear of the desk's ring, the way out's ring, the spot
 * you arrive on and the straight lines between them, keeps off the door, and stays inside the walls. What does not fit is left out
 * and listed with the reason.
 *
 * NOTHING HERE IS SOLID. roomSolids (what the player walks round) is not touched: the dressing adds no collider, so it cannot trap
 * anyone (a dressing bench can be walked through, as the street kit's). At most TWO more meshes a room (one lit, one for lamp light),
 * two materials, no texture, no file. `city.dressRooms` (ships 0): off, none of it is built.
 *
 * assumption: every size and height below is a first guess. Nobody has seen any of it. Vertex-colour boxes: not final art.
 */
import { Color3, Mesh, StandardMaterial, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import { DOOR_W, ROOM_H, ROOM_RING_R, entryAt, exitAt, roomBoxes, type RoomSpec } from './roomKit';

export type RoomDressKind = 'inlay' | 'band' | 'bench' | 'shelf' | 'lamp' | 'plant' | 'rug' | 'counter' | 'banner';
export const ROOM_DRESS_KINDS: readonly RoomDressKind[] = ['inlay', 'band', 'bench', 'shelf', 'lamp', 'plant', 'rug', 'counter', 'banner'];
export type RoomWall = 'back' | 'west' | 'east' | 'door';

export interface RoomDressPiece {
  kind: RoomDressKind;
  /** The wall it stands against or hangs on (not for an inlay or a rug: those lie on the floor). */
  wall?: RoomWall;
  /** Where along the wall to try, 0..1 from its low end (west for the back and door walls, the back for the side walls), in order. */
  tries?: readonly number[];
  /** A rug: its centre to try, as fractions of the room (across, from the back wall), in order. */
  spots?: ReadonlyArray<readonly [number, number]>;
  /** How many to place (default 1). */
  n?: number;
  /** Width along the wall and depth (m); each kind has its own default. An inlay: `w` its strip's width, `d` its inset from the walls. */
  w?: number;
  d?: number;
  /** Palette keys, by the kind's own order (its doc line in ROOM_DRESS_COLS). `room.accent` and the like name the room's own palette. */
  cols: readonly string[];
}

export interface RoomDressTheme {
  id: string;
  identity: { palette: string; motif: string };
  palette: Readonly<Record<string, string>>;
  pieces: readonly RoomDressPiece[];
}

/** What each kind's `cols` are, in order. */
export const ROOM_DRESS_COLS: Readonly<Record<RoomDressKind, readonly string[]>> = {
  inlay: ['strip'], band: ['band'], bench: ['seat', 'legs'], shelf: ['board', 'things', 'more things'], lamp: ['stand', 'shade (lit)'],
  plant: ['pot', 'leaves'], rug: ['border', 'field'], counter: ['body', 'top'], banner: ['cloth', 'rod'],
};
const DEFAULT: Readonly<Record<RoomDressKind, { w: number; d: number }>> = {
  inlay: { w: 0.22, d: 0.9 }, band: { w: 0, d: 0.03 }, bench: { w: 1.8, d: 0.55 }, shelf: { w: 1.6, d: 0.3 }, lamp: { w: 0.44, d: 0.6 },
  plant: { w: 0.72, d: 0.74 }, rug: { w: 2.6, d: 1.8 }, counter: { w: 1.7, d: 0.6 }, banner: { w: 0.9, d: 0.07 },
};

/** The most a room's dressing may add: meshes, materials, textures, and triangles (assumption: a tenth of a room's own cap). */
export const ROOM_DRESS_ADDS = { meshes: 2, materials: 2, textures: 0 } as const;
export const ROOM_DRESS_MAX_TRIS = 600;
/** How far a raised piece keeps from a ring's edge, from the arrival spot and from a walk line's middle (m). assumption */
export const ROOM_DRESS_RING_GAP = 0.3, ROOM_DRESS_ENTRY_R = 1, ROOM_DRESS_LANE = 1;
/** A part at or under this height is paint; a part whose underside is this high is overhead (m). */
export const ROOM_DRESS_FLAT_Y = 0.05, ROOM_DRESS_HEAD_Y = 2.4;

export interface DressBox { kind: RoomDressKind; mesh: 'lit' | 'glow'; minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number; color: string }
export interface RoomDressDraw { boxes: DressBox[]; placed: Array<{ kind: RoomDressKind; wall: RoomWall | 'floor'; x: number; z: number }>; dropped: Array<{ kind: RoomDressKind; why: string }> }

type Local = [a0: number, a1: number, p0: number, p1: number, y0: number, y1: number, col: number, mesh?: 'glow'];
/** A wall piece's boxes: `a` along the wall about the piece's middle, `p` out from the wall into the room. */
function wallParts(kind: RoomDressKind, w: number, d: number, h: number): Local[] {
  const hw = w / 2;
  switch (kind) {
    case 'bench': return [[-hw, hw, 0.1, d, 0.36, 0.46, 0], [-hw + 0.1, -hw + 0.2, 0.14, d - 0.05, 0, 0.36, 1], [hw - 0.2, hw - 0.1, 0.14, d - 0.05, 0, 0.36, 1], [-hw, hw, 0.02, 0.1, 0.46, 0.9, 0]];
    case 'shelf': return [[-hw, hw, 0.01, d, 1.5, 1.56, 0], [-hw + 0.2, -hw + 0.5, 0.06, d - 0.04, 1.56, 1.86, 1], [-0.1, 0.15, 0.06, d - 0.04, 1.56, 1.76, 2], [hw - 0.45, hw - 0.15, 0.06, d - 0.04, 1.56, 1.96, 1]];
    case 'lamp': return [[-0.18, 0.18, d / 2 - 0.18, d / 2 + 0.18, 0, 0.06, 0], [-0.04, 0.04, d / 2 - 0.04, d / 2 + 0.04, 0.06, 1.7, 0], [-hw, hw, d / 2 - hw, d / 2 + hw, 1.7, 2.05, 1, 'glow']];
    case 'plant': return [[-hw + 0.08, hw - 0.08, 0.09, d - 0.09, 0, 0.5, 0], [-hw, hw, 0.02, d, 0.5, 1.35, 1]];
    case 'counter': return [[-hw + 0.05, hw - 0.05, 0.04, d - 0.06, 0, 0.94, 0], [-hw, hw, 0.01, d, 0.94, 1, 1]];
    case 'banner': return [[-hw - 0.05, hw + 0.05, 0.01, d, h - 0.9, h - 0.84, 1], [-hw, hw, 0.02, 0.05, h - 1.7, h - 0.9, 0], [-hw / 2, hw / 2, 0.02, 0.05, h - 1.92, h - 1.7, 0]];
    case 'band': return [[-hw, hw, 0.005, d, h - 0.34, h - 0.2, 0]];
    default: return [];
  }
}

const distToRect = (x: number, z: number, r: { minX: number; maxX: number; minZ: number; maxZ: number }): number => Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));
/** The nearest a rectangle comes to a segment (sampled every 0.2 m). */
function distToSeg(r: { minX: number; maxX: number; minZ: number; maxZ: number }, a: readonly [number, number], b: readonly [number, number]): number {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.2));
  let best = Infinity;
  for (let i = 0; i <= n; i++) best = Math.min(best, distToRect(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, r));
  return best;
}
/** The straight lines a player walks in a room: from where they arrive to the desk's ring, to the way out's ring, and between the two. */
export function roomWalkLines(spec: Pick<RoomSpec, 'd' | 'desk'>): Array<[readonly [number, number], readonly [number, number]]> {
  const entry = entryAt(spec), exit = exitAt(spec);
  return [[entry, spec.desk], [entry, exit], [spec.desk, exit]];
}

const colourOf = (theme: RoomDressTheme, spec: RoomSpec, key: string | undefined): string => {
  if (!key) return '#FF00FF';
  if (key.startsWith('room.')) return (spec.palette as unknown as Record<string, string>)[key.slice(5)] ?? '#FF00FF';
  return theme.palette[key] ?? '#FF00FF';
};

/** Why a raised box may not be where it is in this room (null: it may). The tests ask the same of the finished dressing. */
export function roomDressBlocked(b: Pick<DressBox, 'minX' | 'maxX' | 'minZ' | 'maxZ' | 'y0' | 'y1'>, spec: RoomSpec, taken: ReadonlyArray<Pick<DressBox, 'minX' | 'maxX' | 'minZ' | 'maxZ' | 'y0' | 'y1'>>): string | null {
  const hw = spec.w / 2, hd = spec.d / 2, E = 0.001;
  if (b.minX < -hw - E || b.maxX > hw + E || b.minZ < -hd - E || b.maxZ > hd + E || b.y1 > (spec.h ?? ROOM_H) + E) return 'outside the room';
  if (b.y1 <= ROOM_DRESS_FLAT_Y) return null;
  const M = 0.06;
  for (const o of taken) if (b.y0 < o.y1 - E && b.y1 > o.y0 + E && b.minX < o.maxX + M && b.maxX > o.minX - M && b.minZ < o.maxZ + M && b.maxZ > o.minZ - M) return 'something is there';
  // the door: nothing on or beside it, at any height
  if (b.maxZ > hd - 1.2 && b.minX < DOOR_W / 2 + 0.5 && b.maxX > -DOOR_W / 2 - 0.5) return 'the door';
  if (b.y0 >= ROOM_DRESS_HEAD_Y) return null;
  const exit = exitAt(spec), entry = entryAt(spec);
  if (distToRect(spec.desk[0], spec.desk[1], b) < ROOM_RING_R + ROOM_DRESS_RING_GAP) return 'the desk ring';
  if (distToRect(exit[0], exit[1], b) < ROOM_RING_R + ROOM_DRESS_RING_GAP) return 'the way out ring';
  if (distToRect(entry[0], entry[1], b) < ROOM_DRESS_ENTRY_R) return 'the arrival spot';
  for (const [p, q] of roomWalkLines(spec)) if (distToSeg(b, p, q) < ROOM_DRESS_LANE) return 'a walk line';
  return null;
}

/** What the room already has that a piece must not touch: roomKit's own boxes, but not its skirting or its flat rugs. */
export function roomObstacles(spec: RoomSpec): Array<Pick<DressBox, 'minX' | 'maxX' | 'minZ' | 'maxZ' | 'y0' | 'y1'>> {
  return roomBoxes(spec).boxes.filter((b) => b.y1 > 0.14 + 1e-6).map((b) => ({ minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, y0: b.y0, y1: b.y1 }));
}

const DEFAULT_TRIES = [0.14, 0.86, 0.3, 0.7, 0.5, 0.22, 0.78, 0.4, 0.6] as const;

/** A room's dressing in a theme (room frame): the boxes to draw, what was placed where, what was left out and why. Pure. */
export function roomDressDraw(spec: RoomSpec, theme: RoomDressTheme): RoomDressDraw {
  const out: RoomDressDraw = { boxes: [], placed: [], dropped: [] };
  const hw = spec.w / 2, hd = spec.d / 2, h = spec.h ?? ROOM_H;
  const taken = roomObstacles(spec), flats = roomBoxes(spec).boxes.filter((b) => b.y0 === 0 && b.y1 <= 0.45 && b.maxX - b.minX > 0.5 && b.maxZ - b.minZ > 0.5);   // the room's own rugs and stages
  const C = (p: RoomDressPiece, i: number): string => colourOf(theme, spec, p.cols[i] ?? p.cols[0]);
  for (const p of theme.pieces) {
    const w = p.w ?? DEFAULT[p.kind].w, d = p.d ?? DEFAULT[p.kind].d, want = p.n ?? 1;
    if (p.kind === 'inlay') {
      // a frame in the floor, `d` in from the walls, `w` wide: paint, under everything
      const x0 = -hw + d, x1 = hw - d, z0 = -hd + d, z1 = hd - d, y = 0.008, col = C(p, 0);
      if (x1 - x0 < 2 || z1 - z0 < 2) { out.dropped.push({ kind: p.kind, why: 'the room is too small' }); continue; }
      const strip = (a: number, b: number, c: number, e: number): DressBox => ({ kind: 'inlay', mesh: 'lit', minX: a, maxX: b, minZ: c, maxZ: e, y0: 0, y1: y, color: col });
      out.boxes.push(strip(x0, x1, z0, z0 + w), strip(x0, x1, z1 - w, z1), strip(x0, x0 + w, z0 + w, z1 - w), strip(x1 - w, x1, z0 + w, z1 - w));
      out.placed.push({ kind: p.kind, wall: 'floor', x: 0, z: 0 });
      continue;
    }
    if (p.kind === 'rug') {
      let done = 0;
      for (const [fx, fz] of p.spots ?? [[0.5, 0.5]]) {
        if (done >= want) break;
        const cx = -hw + fx * spec.w, cz = -hd + fz * spec.d;
        const r = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 };
        const inside = r.minX >= -hw + 0.1 && r.maxX <= hw - 0.1 && r.minZ >= -hd + 0.1 && r.maxZ <= hd - 0.1;
        // not over a rug or a stage the room has (two flat things at one height shimmer), not under another dressing rug
        const clash = [...flats, ...out.boxes.filter((b) => b.kind === 'rug')].some((o) => r.minX < o.maxX && r.maxX > o.minX && r.minZ < o.maxZ && r.maxZ > o.minZ);
        if (!inside || clash) continue;
        out.boxes.push({ kind: 'rug', mesh: 'lit', ...r, y0: 0, y1: 0.02, color: C(p, 0) });
        out.boxes.push({ kind: 'rug', mesh: 'lit', minX: r.minX + 0.18, maxX: r.maxX - 0.18, minZ: r.minZ + 0.18, maxZ: r.maxZ - 0.18, y0: 0.02, y1: 0.024, color: C(p, 1) });
        out.placed.push({ kind: 'rug', wall: 'floor', x: cx, z: cz }); done++;
      }
      if (done < want) out.dropped.push({ kind: p.kind, why: 'no free floor' });
      continue;
    }
    const wall = p.wall ?? 'back', len = wall === 'back' || wall === 'door' ? spec.w : spec.d;
    // a local (along, out) point to the room's frame
    const toRoom = (a: number, o: number): [number, number] => wall === 'back' ? [-hw + a, -hd + o] : wall === 'door' ? [-hw + a, hd - o] : wall === 'west' ? [-hw + o, -hd + a] : [hw - o, -hd + a];
    const build = (mid: number, pw: number): DressBox[] => wallParts(p.kind, pw, d, h).map(([a0, a1, p0, p1, y0, y1, ci, mesh]) => {
      const [xa, za] = toRoom(mid + a0, p0), [xb, zb] = toRoom(mid + a1, p1);
      return { kind: p.kind, mesh: mesh ?? 'lit', minX: Math.min(xa, xb), maxX: Math.max(xa, xb), minZ: Math.min(za, zb), maxZ: Math.max(za, zb), y0, y1, color: C(p, ci) };
    });
    if (p.kind === 'band') {
      // the whole wall, end to end (the door wall too: the band is above the door)
      const boxes = build(len / 2, len), why = boxes.map((b) => roomDressBlocked(b, spec, taken)).find((q) => q);
      if (why && why !== 'the door') { out.dropped.push({ kind: p.kind, why }); continue; }
      out.boxes.push(...boxes); out.placed.push({ kind: p.kind, wall, x: boxes[0].minX, z: boxes[0].minZ });
      continue;
    }
    let done = 0, last = 'no place to try';
    for (const t of p.tries ?? DEFAULT_TRIES) {
      if (done >= want) break;
      const mid = Math.max(w / 2 + 0.1, Math.min(len - w / 2 - 0.1, t * len)), boxes = build(mid, w);
      const why = boxes.map((b) => roomDressBlocked(b, spec, taken)).find((q) => q);
      if (why) { last = why; continue; }
      out.boxes.push(...boxes); taken.push(...boxes);
      const [x, z] = toRoom(mid, d / 2);
      out.placed.push({ kind: p.kind, wall, x, z }); done++;
    }
    for (let i = done; i < want; i++) out.dropped.push({ kind: p.kind, why: last });
  }
  return out;
}

export const roomDressTris = (draw: Pick<RoomDressDraw, 'boxes'>): number => draw.boxes.length * 10;

export interface RoomDressGeometry { positions: number[]; normals: number[]; colors: number[]; indices: number[] }
/** The boxes of one of the two meshes as geometry (room frame): a top and four sides a box (roomView's winding). */
export function roomDressGeometry(boxes: readonly DressBox[], mesh: 'lit' | 'glow'): RoomDressGeometry {
  const g: RoomDressGeometry = { positions: [], normals: [], colors: [], indices: [] };
  const quad = (p: ReadonlyArray<readonly [number, number, number]>, n: readonly [number, number, number], c: Color3, k: number): void => {
    const base = g.positions.length / 3;
    for (let i = 0; i < 4; i++) { g.positions.push(p[i][0], p[i][1], p[i][2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k), 1); }
    g.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (const b of boxes) {
    if (b.mesh !== mesh) continue;
    const c = Color3.FromHexString(b.color);
    const t: Array<[number, number, number]> = [[b.minX, b.y1, b.minZ], [b.maxX, b.y1, b.minZ], [b.maxX, b.y1, b.maxZ], [b.minX, b.y1, b.maxZ]];
    const lo: Array<[number, number, number]> = [[b.minX, b.y0, b.minZ], [b.maxX, b.y0, b.minZ], [b.maxX, b.y0, b.maxZ], [b.minX, b.y0, b.maxZ]];
    quad(t, [0, 1, 0], c, 1.1);
    quad([lo[0], lo[1], t[1], t[0]], [0, 0, -1], c, 1);
    quad([lo[1], lo[2], t[2], t[1]], [1, 0, 0], c, 1);
    quad([lo[2], lo[3], t[3], t[2]], [0, 0, 1], c, 1);
    quad([lo[3], lo[0], t[0], t[3]], [-1, 0, 0], c, 1);
  }
  return g;
}

export interface RoomDressView { meshes: number; tris: number; placed: number; dropped: number; dispose(): void }

/**
 * Draw a room's dressing under the room's own root (roomView.mountRoom calls this, only with city.dressRooms on and only for a room
 * that has a theme). At most two meshes and two materials; their names keep them out of the shadow casters as the room's does.
 */
export function mountRoomDress(scene: Scene, spec: RoomSpec, theme: RoomDressTheme, root: TransformNode, selfLight: number): RoomDressView {
  const draw = roomDressDraw(spec, theme), made: Mesh[] = [], mats: StandardMaterial[] = [];
  const add = (which: 'lit' | 'glow'): void => {
    const g = roomDressGeometry(draw.boxes, which);
    if (!g.indices.length) return;
    const m = new Mesh(`venue_props_city_room_dress_${which}_${spec.id}`, scene), vd = new VertexData();
    vd.positions = g.positions; vd.normals = g.normals; vd.indices = g.indices; vd.colors = g.colors;
    vd.applyToMesh(m, false);
    const mat = new StandardMaterial(`city_room_dress_${which}_mat_${spec.id}`, scene);
    mat.specularColor = new Color3(0.04, 0.04, 0.04);
    if (which === 'glow') { mat.disableLighting = true; mat.emissiveColor = Color3.White(); mat.diffuseColor = Color3.Black(); }
    else mat.emissiveColor = new Color3(selfLight, selfLight, selfLight);
    m.material = mat; m.parent = root; m.isPickable = false;
    m.computeWorldMatrix(true); m.freezeWorldMatrix();
    made.push(m); mats.push(mat);
  };
  add('lit'); add('glow');
  return {
    meshes: made.length, tris: roomDressTris(draw), placed: draw.placed.length, dropped: draw.dropped.length,
    dispose() { for (const m of made) m.dispose(); for (const m of mats) m.dispose(); },
  };
}
