/**
 * LANTERNSIDE, PHASE C4 — THE SHARED INTERIOR KIT (lane/city-c4a; docs/WORLD-LOCATIONS-SPEC.md §5.3 "Interiors: separate light scenes
 * behind doors": "One shared interior kit (walls, counters, shelves, chairs, screens, lights), re-dressed per place. That keeps every
 * interior cheap and lets the art agent make one kit, not forty rooms").
 *
 * A room is DATA: its size, its palette and a list of kit pieces placed on its floor. This module turns that data into
 *   roomBoxes(spec)       what is drawn: coloured boxes and quads in the room's own frame (roomView draws them as ONE mesh);
 *   roomSolids(spec, at)  what stands: the walls and the solid pieces as world blocks (the movement sim's pieces);
 *   roomSpots(spec, at)   the two walk-ups every room has: the desk (the place's card) and the way out.
 * The same spec is the whole room, so what is drawn and what is solid always agree.
 *
 * THE FRAME. x across the room (−w/2 … +w/2), z from the back wall (−d/2) to the door wall (+d/2): you come in through the door
 * in the middle of the +z wall, facing −z. A piece's `turn` (0–3, quarter turns) turns it about its own centre; turn 0 faces the door
 * (+z). Walls are drawn facing IN only, so a camera outside a wall sees through it (a dollhouse cut, no camera rule needed); the
 * ceiling faces down, so a camera above it sees in.
 *
 * Used by lane/city-c4a (the arts rooms) and lane/city-c4b (Evolution Hall, the Nexus, the Broadcast House). Keep the API small:
 * add a KitKind here, never a second kit. Pure: no Babylon. Every size is a first-cut layout size ([TUNE]), not a tuned feel number.
 */

import { block, flat, type GroundPiece } from '@/lib/babylon/adventure/world/pieces';

/** The kit's pieces. */
export type KitKind =
  | 'counter' | 'shelf' | 'chair' | 'table' | 'screen' | 'light' | 'stage' | 'rug' | 'rack' | 'mirror'
  | 'booth' | 'speaker' | 'cabinet' | 'seats' | 'locker' | 'crate' | 'bench' | 'board' | 'plant';

export interface RoomPalette {
  floor: string;
  wall: string;
  /** The skirting, the frames, the ceiling's beams. */
  trim: string;
  /** The place's own colour: counters' fronts, the seats, the rug. */
  accent: string;
  /** Lit things: screens, lamps, the door's daylight. */
  lit: string;
}

export interface RoomItem {
  kind: KitKind;
  /** Its centre on the floor (room frame, m). */
  x: number;
  z: number;
  /** Width across and depth (m); each kind has its own default. */
  w?: number;
  d?: number;
  /** Quarter turns about its centre (0 faces the door, +z). */
  turn?: 0 | 1 | 2 | 3;
  /** Its own colour in place of the palette's. */
  color?: string;
}

export interface RoomSpec {
  id: string;
  /** Width (x) and depth (z) inside the walls, and the ceiling's height (m). */
  w: number;
  d: number;
  h?: number;
  palette: RoomPalette;
  items: readonly RoomItem[];
  /** Where the desk's ring is (room frame): the card with the place's pages. */
  desk: readonly [x: number, z: number];
}

/** One drawn box (room frame): four sides and a top (`top` colour), from y0 to y1; `solid` = a piece the player walks round. */
export interface KitBox { minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number; side: string; top: string; solid: boolean }
/** One drawn quad (room frame): an axis-aligned rectangle facing `n`. */
export interface KitQuad { p: ReadonlyArray<readonly [number, number, number]>; n: readonly [number, number, number]; color: string }
export interface RoomDraw { boxes: KitBox[]; quads: KitQuad[] }

/** The ceiling (m) when a spec gives none. */
export const ROOM_H = 4.2;
/** The door in the +z wall: its width and height (m). */
export const DOOR_W = 2.4, DOOR_H = 3;
/** The walls' thickness as solids (m, outside the room), and their height: well above a jump. */
export const WALL_T = 0.6, WALL_SOLID_H = 6;
/** The rings: the desk's and the way out's radius (m), and how far in front of the door the way out stands. */
export const ROOM_RING_R = 1.8, EXIT_IN = 2.6;
/** The movement sim's step (adventure/movement): a piece lower than this is walked onto, not into. */
const STEP = 0.45;

/** Each kind's default footprint (w × d) and whether it stands (a solid the player walks round). */
const KIND: Readonly<Record<KitKind, { w: number; d: number; solid: boolean }>> = {
  counter: { w: 3, d: 0.8, solid: true }, shelf: { w: 2.4, d: 0.5, solid: true }, chair: { w: 0.6, d: 0.6, solid: false },
  table: { w: 1.6, d: 0.9, solid: true }, screen: { w: 4, d: 0.12, solid: false }, light: { w: 1.4, d: 0.3, solid: false },
  stage: { w: 6, d: 3, solid: false }, rug: { w: 4, d: 3, solid: false }, rack: { w: 2, d: 0.5, solid: true },
  mirror: { w: 3, d: 0.06, solid: false }, booth: { w: 2.2, d: 2, solid: true }, speaker: { w: 0.8, d: 0.6, solid: true },
  cabinet: { w: 0.8, d: 0.8, solid: true }, seats: { w: 5, d: 0.7, solid: false }, locker: { w: 3, d: 0.5, solid: true },
  crate: { w: 0.8, d: 0.6, solid: true }, bench: { w: 2.4, d: 1, solid: true }, board: { w: 3, d: 0.08, solid: false },
  plant: { w: 0.6, d: 0.6, solid: true },
};
export const KIT_KINDS: readonly KitKind[] = Object.keys(KIND) as KitKind[];
export const kitSolid = (k: KitKind): boolean => KIND[k].solid;

/** Lighten or darken a #rrggbb colour by `k` (−1 … 1). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const out = c.map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return `#${out.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/** The item's local boxes, as (across, depth) about its centre, unturned: [x0, x1, z0, z1, y0, y1, colour]. The front is +z. */
function parts(it: RoomItem, pal: RoomPalette): Array<[number, number, number, number, number, number, string]> {
  const w = it.w ?? KIND[it.kind].w, d = it.d ?? KIND[it.kind].d;
  const a = it.color ?? pal.accent, hw = w / 2, hd = d / 2, dark = shade(pal.trim, -0.35);
  switch (it.kind) {
    case 'counter': return [[-hw, hw, -hd, hd, 0, 0.98, a], [-hw - 0.05, hw + 0.05, -hd - 0.05, hd + 0.05, 0.98, 1.06, shade(pal.trim, 0.25)]];
    case 'shelf': return [[-hw, hw, -hd, -hd + 0.06, 0, 2.2, pal.trim], ...[0.1, 0.8, 1.5, 2.14].map((y) => [-hw, hw, -hd, hd, y, y + 0.06, shade(pal.trim, 0.15)] as [number, number, number, number, number, number, string]),
      [-hw + 0.1, hw - 0.1, -hd + 0.08, hd - 0.1, 0.16, 0.55, a], [-hw + 0.1, hw - 0.4, -hd + 0.08, hd - 0.12, 0.86, 1.22, shade(a, 0.3)], [-hw + 0.3, hw - 0.1, -hd + 0.08, hd - 0.12, 1.56, 1.9, shade(a, -0.2)]];
    case 'chair': return [[-hw, hw, -hd, hd, 0.42, 0.5, a], [-0.06, 0.06, -0.06, 0.06, 0, 0.42, dark], [-hw, hw, -hd, -hd + 0.08, 0.5, 1.0, a]];
    case 'table': return [[-0.15, 0.15, -0.15, 0.15, 0, 0.7, dark], [-hw, hw, -hd, hd, 0.7, 0.76, shade(pal.trim, 0.2)]];
    case 'screen': return [[-hw - 0.12, hw + 0.12, -hd, hd, 1.08, 3.72, dark], [-hw, hw, hd, hd + 0.02, 1.2, 3.6, it.color ?? pal.lit]];
    case 'light': return [[-hw, hw, -hd, hd, 0, 0.12, it.color ?? pal.lit]];   // hung by roomBoxes at the ceiling
    case 'stage': return [[-hw, hw, -hd, hd, 0, 0.4, shade(pal.trim, -0.1)], [-hw, hw, hd - 0.02, hd, 0.05, 0.38, a]];
    case 'rug': return [[-hw, hw, -hd, hd, 0, 0.015, a]];
    case 'rack': return [[-hw, -hw + 0.06, -0.03, 0.03, 0, 1.7, dark], [hw - 0.06, hw, -0.03, 0.03, 0, 1.7, dark], [-hw, hw, -0.03, 0.03, 1.6, 1.66, dark],
      ...[-0.6, -0.2, 0.2, 0.6].map((u, i) => [u * w - 0.16, u * w + 0.16, -hd + 0.05, hd - 0.05, 0.75, 1.6, i % 2 ? a : shade(a, 0.35)] as [number, number, number, number, number, number, string])];
    case 'mirror': return [[-hw - 0.06, hw + 0.06, -hd, hd, 0.25, 2.55, pal.trim], [-hw, hw, hd, hd + 0.01, 0.3, 2.5, '#BFD3DE']];
    case 'booth': return [[-hw, hw, -hd, -hd + 0.08, 0, 2.4, pal.trim], [-hw, -hw + 0.08, -hd, hd, 0, 2.4, '#9CC4D2'], [hw - 0.08, hw, -hd, hd, 0, 2.4, '#9CC4D2'],
      [-hw, hw, -hd, hd, 2.4, 2.5, pal.trim], [-0.3, 0.3, -hd + 0.2, -hd + 0.6, 0, 1.0, dark]];
    case 'speaker': return [[-hw, hw, -hd, hd, 0, 1.6, '#24262B'], [-hw + 0.12, hw - 0.12, hd, hd + 0.01, 0.25, 0.75, '#4A4E57'], [-hw + 0.2, hw - 0.2, hd, hd + 0.01, 1.0, 1.4, '#4A4E57']];
    case 'cabinet': return [[-hw, hw, -hd, hd, 0, 1.9, a], [-hw + 0.08, hw - 0.08, hd, hd + 0.01, 1.05, 1.6, pal.lit], [-hw, hw, -hd, hd, 1.9, 2.05, shade(a, 0.4)]];
    case 'seats': {
      const n = Math.max(1, Math.round(w / 0.7)), out: Array<[number, number, number, number, number, number, string]> = [[-hw, hw, -hd, hd, 0, 0.2, dark]];
      for (let i = 0; i < n; i++) { const x0 = -hw + (i * w) / n + 0.05, x1 = -hw + ((i + 1) * w) / n - 0.05; out.push([x0, x1, -hd, hd, 0.2, 0.45, a], [x0, x1, -hd, -hd + 0.1, 0.45, 0.95, a]); }
      return out;
    }
    case 'locker': return [[-hw, hw, -hd, hd, 0, 2, a], ...[-0.25, 0, 0.25].map((u) => [u * w - 0.015, u * w + 0.015, hd, hd + 0.01, 0.1, 1.9, dark] as [number, number, number, number, number, number, string])];
    case 'crate': return [[-hw, hw, -hd, hd, 0, 0.5, shade(pal.trim, 0.1)], [-hw + 0.06, hw - 0.06, -hd + 0.06, hd - 0.06, 0.5, 0.78, a]];
    case 'bench': return [[-hw, hw, -hd, hd, 0.84, 0.92, shade(pal.trim, 0.25)], [-hw, -hw + 0.1, -hd, hd, 0, 0.84, dark], [hw - 0.1, hw, -hd, hd, 0, 0.84, dark], [-hw + 0.2, -hw + 0.8, -hd + 0.15, hd - 0.15, 0.92, 1.3, a]];
    case 'board': return [[-hw - 0.08, hw + 0.08, -hd, hd, 0.9, 2.5, pal.trim], [-hw, hw, hd, hd + 0.01, 1.0, 2.4, it.color ?? shade(pal.lit, -0.1)]];
    case 'plant': return [[-hw, hw, -hd, hd, 0, 0.5, '#7A5A44'], [-hw - 0.1, hw + 0.1, -hd - 0.1, hd + 0.1, 0.5, 1.4, '#4F8A3E']];
  }
}

/** Turn a local (across, depth) point by `t` quarter turns about the item's centre (turn 0 faces +z, 1 faces +x, 2 −z, 3 −x). */
function turnXZ(x: number, z: number, t: number): [number, number] {
  switch (((t % 4) + 4) % 4) {
    case 1: return [z, -x];
    case 2: return [-x, -z];
    case 3: return [-z, x];
    default: return [x, z];
  }
}

/** The room's drawn boxes and quads (room frame). The shell is quads (walls facing in, the ceiling facing down); the pieces boxes. */
export function roomBoxes(spec: RoomSpec): RoomDraw {
  const { w, d, palette: pal } = spec, h = spec.h ?? ROOM_H, hw = w / 2, hd = d / 2, boxes: KitBox[] = [], quads: KitQuad[] = [];
  const q = (p: Array<[number, number, number]>, n: [number, number, number], color: string) => quads.push({ p, n, color });
  // the floor (up) and the ceiling (down)
  q([[-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd]], [0, 1, 0], pal.floor);
  q([[-hw, h, hd], [hw, h, hd], [hw, h, -hd], [-hw, h, -hd]], [0, -1, 0], shade(pal.wall, -0.25));
  // the walls, facing in (corners anticlockwise seen from inside); the door wall in three parts round the door
  q([[hw, 0, -hd], [-hw, 0, -hd], [-hw, h, -hd], [hw, h, -hd]], [0, 0, 1], pal.wall);            // back (−z), seen from +z
  q([[-hw, 0, -hd], [-hw, 0, hd], [-hw, h, hd], [-hw, h, -hd]], [1, 0, 0], shade(pal.wall, -0.08));   // west (−x), seen from +x
  q([[hw, 0, hd], [hw, 0, -hd], [hw, h, -hd], [hw, h, hd]], [-1, 0, 0], shade(pal.wall, -0.08));      // east (+x), seen from −x
  const dw = DOOR_W / 2;
  q([[-hw, 0, hd], [-dw, 0, hd], [-dw, h, hd], [-hw, h, hd]], [0, 0, -1], shade(pal.wall, 0.04));    // door wall, west of the door
  q([[dw, 0, hd], [hw, 0, hd], [hw, h, hd], [dw, h, hd]], [0, 0, -1], shade(pal.wall, 0.04));        // east of it
  q([[-dw, DOOR_H, hd], [dw, DOOR_H, hd], [dw, h, hd], [-dw, h, hd]], [0, 0, -1], shade(pal.wall, 0.04));   // over it
  q([[-dw, 0, hd - 0.01], [dw, 0, hd - 0.01], [dw, DOOR_H, hd - 0.01], [-dw, DOOR_H, hd - 0.01]], [0, 0, -1], pal.lit);   // the daylight in the door
  // the skirting round three walls (thin boxes, seen from inside)
  const sk = shade(pal.trim, -0.15);
  boxes.push({ minX: -hw, maxX: hw, minZ: -hd, maxZ: -hd + 0.05, y0: 0, y1: 0.14, side: sk, top: sk, solid: false });
  boxes.push({ minX: -hw, maxX: -hw + 0.05, minZ: -hd, maxZ: hd, y0: 0, y1: 0.14, side: sk, top: sk, solid: false });
  boxes.push({ minX: hw - 0.05, maxX: hw, minZ: -hd, maxZ: hd, y0: 0, y1: 0.14, side: sk, top: sk, solid: false });
  // the pieces
  for (const it of spec.items) {
    const t = it.turn ?? 0, lift = it.kind === 'light' ? h - 0.14 : 0, solid = kitSolid(it.kind);
    for (const [x0, x1, z0, z1, y0, y1, c] of parts(it, pal)) {
      const [ax, az] = turnXZ(x0, z0, t), [bx, bz] = turnXZ(x1, z1, t);
      boxes.push({ minX: it.x + Math.min(ax, bx), maxX: it.x + Math.max(ax, bx), minZ: it.z + Math.min(az, bz), maxZ: it.z + Math.max(az, bz), y0: y0 + lift, y1: y1 + lift, side: c, top: shade(c, 0.12), solid });
    }
  }
  // the two rings on the floor: the desk's and the way out's (gold, as Venice's)
  for (const [x, z] of [spec.desk, exitAt(spec)]) ringQuads(quads, x, z, ROOM_RING_R);
  return { boxes, quads };
}

/** A flat gold ring of 16 segments (room frame), a hand's width wide, just over the floor (and over a rug). */
function ringQuads(out: KitQuad[], x: number, z: number, r: number): void {
  const N = 16, w = 0.14, y = 0.03;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    const P = (a: number, rr: number): [number, number, number] => [x + Math.cos(a) * rr, y, z + Math.sin(a) * rr];
    out.push({ p: [P(a0, r + w / 2), P(a1, r + w / 2), P(a1, r - w / 2), P(a0, r - w / 2)], n: [0, 1, 0], color: '#FACC15' });
  }
}

/** Where the way out's ring stands (room frame): just inside the door. */
export const exitAt = (spec: Pick<RoomSpec, 'd'>): [number, number] => [0, spec.d / 2 - EXIT_IN];
/** Where you stand when you come in (room frame), facing the desk: just inside the way out's ring, toward the room. */
export const entryAt = (spec: Pick<RoomSpec, 'd'>): [number, number] => [0, spec.d / 2 - EXIT_IN - ROOM_RING_R - 1.2];

/** The room's solids, at world point `at` (the room's centre): the floor, the four walls (outside the room), the standing pieces. */
export function roomSolids(spec: RoomSpec, at: readonly [x: number, z: number]): GroundPiece[] {
  const { w, d } = spec, hw = w / 2, hd = d / 2, [ox, oz] = at, T = WALL_T, H = WALL_SOLID_H, id = `room.${spec.id}`;
  const out: GroundPiece[] = [
    flat(`${id}.floor`, ox - hw - T, ox + hw + T, oz - hd - T, oz + hd + T, 0),
    block(`${id}.wall.n`, ox - hw - T, ox + hw + T, oz - hd - T, oz - hd, H),
    block(`${id}.wall.s`, ox - hw - T, ox + hw + T, oz + hd, oz + hd + T, H),   // the door is closed to walking: the way out is its ring
    block(`${id}.wall.w`, ox - hw - T, ox - hw, oz - hd, oz + hd, H),
    block(`${id}.wall.e`, ox + hw, ox + hw + T, oz - hd, oz + hd, H),
  ];
  const draw = roomBoxes(spec);
  draw.boxes.forEach((b, i) => {
    if (!b.solid || b.y0 > 1.5) return;                    // only what stands on the floor (a shelf's top board is part of the shelf)
    const top = b.y1 < STEP ? b.y1 : Math.max(b.y1, 1.2);  // low pieces are stepped on; the rest are walls you walk round
    out.push(block(`${id}.p${i}`, ox + b.minX, ox + b.maxX, oz + b.minZ, oz + b.maxZ, top, 0));
  });
  return out;
}

export interface RoomSpot { id: string; kind: 'desk' | 'exit'; x: number; z: number; r: number }
export const roomDeskId = (placeId: string): string => `room.${placeId}`;
export const roomExitId = (placeId: string): string => `room.${placeId}.out`;
/** Is a walk-up id one of a room's? Its place and which ring. */
export function roomSpotOf(id: string | null | undefined): { place: string; kind: 'desk' | 'exit' } | null {
  if (!id || !id.startsWith('room.')) return null;
  const rest = id.slice(5);
  return rest.endsWith('.out') ? { place: rest.slice(0, -4), kind: 'exit' } : { place: rest, kind: 'desk' };
}

/** The room's two walk-ups, at world point `at`. */
export function roomSpots(spec: RoomSpec, at: readonly [x: number, z: number]): RoomSpot[] {
  const [ex, ez] = exitAt(spec);
  return [
    { id: roomDeskId(spec.id), kind: 'desk', x: at[0] + spec.desk[0], z: at[1] + spec.desk[1], r: ROOM_RING_R },
    { id: roomExitId(spec.id), kind: 'exit', x: at[0] + ex, z: at[1] + ez, r: ROOM_RING_R },
  ];
}

/** The interior budget's first cut (§5.8, `assumption:`): ≤ 150 draws, ≤ 100 meshes, ≤ 32 MB, ≤ 6 bodies. A room is ONE mesh with no
 *  texture; this caps its size so a phone never draws a heavy one. */
export const ROOM_MAX_TRIS = 6000;
export const roomTris = (spec: RoomSpec): number => { const r = roomBoxes(spec); return r.boxes.length * 10 + r.quads.length * 2; };
