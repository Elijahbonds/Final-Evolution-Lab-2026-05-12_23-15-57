/**
 * HOMES AND BUILDINGS: the city's older rooms, standing inside the buildings their doors are on (lane/homes-cities; `homes.doors`). They
 * were built off to the side, behind a card and a fade. Here the building's ground floor behind the door is hollow: real walls with a real
 * doorway, the same room, the same desk. Everything is worked out from what the city already has: the door's place, the building it stands
 * on and the room's own data. Pure: no scene, no switch (hollowView.ts draws and opens it).
 *
 *   the room   its door wall against the building's street face, its middle as near the door as the building allows;
 *   the cut    the piece of the street face in front of the room: it stands with a doorway in it, and lets go when you are in;
 *   solid      far off and from the air the building is one solid block, roof and all, as before; on foot at its door it is walls.
 */
import { block, type BlockPiece } from '@/lib/babylon/adventure/world/pieces';
import type { RoomDoor } from '@/lib/adventure/city/interior/cityRooms';
import { DOOR_H, ROOM_H, exitAt, roomBoxes, roomSolids, shade, type KitQuad, type RoomSpec } from '@/lib/adventure/city/interior/roomKit';

/** The doorway in the street face and in the room (half width, height); how far the room stands behind the face; the cut's top; the floor's lift. [TUNE] */
export const HOLLOW = { half: 1.35, way: 1.2, top: 3.6, behind: 0.12, cut: 4.35, lift: 0.045, wall: 0.3 } as const;
/** The room's windows onto the street, each side of the door: from, width, sill and top (m). */
const WINDOWS = { from: 1.5, w: 2.4, y0: 0.95, y1: 2.55 } as const;

export interface Host { id: string; minX: number; maxX: number; minZ: number; maxZ: number; h: number; y0?: number; open?: boolean }
export interface Hollow {
  id: string; name: string; district: string; spec: RoomSpec;
  /** The door on the building's north (street, -z) face; `south`: on its south one, the room turned round with it (the Corner Store). */
  south?: true;
  /** A doorway of its own size (absent: HOLLOW's). */
  door?: { half: number; way: number; top: number };
  x: number; z: number;
  back: readonly [number, number];
  host: Host;
  /** The room's middle in the city; its door wall looks north, so a room's (x, z) is the city's (cx - x, cz - z). */
  cx: number; cz: number;
  /** The room inside its walls. */
  minX: number; maxX: number; minZ: number; maxZ: number;
}
/** Their front is a wall of frames, not a doorway: they stay behind their card. */
export const NO_DOORWAY: ReadonlySet<string> = new Set(['ev.walls']);
/** Can this door's room stand in its own building? Where, or null: it stays as it was. */
export function hollowOf(d: RoomDoor, buildings: readonly Host[]): Hollow | null {
  const [x, z] = d.face, { w, d: deep } = d.spec, m = HOLLOW.wall;
  const host = buildings.find((b) => !b.open && !(b.y0 ?? 0) && Math.abs(b.minZ - z) < 0.05 && x > b.minX && x < b.maxX);
  if (!host || NO_DOORWAY.has(d.id) || host.maxX - host.minX < w + 2 * m || host.maxZ - host.minZ < deep + HOLLOW.behind + m || host.h < HOLLOW.cut + 0.5) return null;
  const cx = Math.max(host.minX + m + w / 2, Math.min(host.maxX - m - w / 2, x)), cz = host.minZ + HOLLOW.behind + deep / 2;
  if (Math.abs(cx - x) > w / 2 - HOLLOW.half - 0.4) return null;
  return { id: d.id, name: d.name, district: d.district, spec: d.spec, x, z, back: d.back, host, cx, cz, minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - deep / 2, maxZ: cz + deep / 2 };
}
/** The one south door: its shop front's own frame is narrower and lower than the others' (cityStormside `sts.cs.door`: 2.2 by 3 m). */
const SOUTH_DOOR = { half: 1.1, way: 1.0, top: 3 } as const;
/** The same for a door on a building's south face (`homes.cornerDoor`): apart from hollowOf, whose thirteen rooms stay thirteen. */
export function hollowSouthOf(d: RoomDoor, buildings: readonly Host[]): Hollow | null {
  const [x, zIn] = d.face, { w, d: deep } = d.spec, m = HOLLOW.wall;   // this door's `face` is a point inside its block, not on the wall
  const host = buildings.find((b) => !b.open && !(b.y0 ?? 0) && zIn > b.minZ && zIn <= b.maxZ + 0.05 && d.back[1] > b.maxZ && x > b.minX && x < b.maxX), z = host?.maxZ ?? zIn;
  if (!host || host.maxX - host.minX < w + 2 * m || host.maxZ - host.minZ < deep + HOLLOW.behind + m || host.h < HOLLOW.cut + 0.5) return null;
  const cx = Math.max(host.minX + m + w / 2, Math.min(host.maxX - m - w / 2, x)), cz = host.maxZ - HOLLOW.behind - deep / 2;
  if (Math.abs(cx - x) > w / 2 - SOUTH_DOOR.half - 0.4) return null;
  return { id: d.id, name: d.name, district: d.district, spec: d.spec, south: true, door: { ...SOUTH_DOOR }, x, z, back: d.back, host, cx, cz, minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - deep / 2, maxZ: cz + deep / 2 };
}
export const doorwayOf = (h: Pick<Hollow, 'door'>): { half: number; way: number; top: number } => h.door ?? HOLLOW;
/** The street wall's line, and which way is out of it. */
export const streetFace = (h: Pick<Hollow, 'host' | 'south'>): { z: number; out: 1 | -1 } => (h.south ? { z: h.host.maxZ, out: 1 } : { z: h.host.minZ, out: -1 });
export const roomPoint = (h: Pick<Hollow, 'cx' | 'cz' | 'south'>, x: number, z: number): [number, number] => (h.south ? [h.cx + x, h.cz + z] : [h.cx - x, h.cz - z]);
export const inHollow = (h: Hollow, x: number, z: number): boolean => x > h.minX && x < h.maxX && (h.south ? z < h.host.maxZ + 0.05 && z > h.minZ : z > h.host.minZ - 0.05 && z < h.maxZ);

/** What is solid while you may walk in: the building round the room, its street wall with a doorway, and the room's standing things. */
export function hollowSolids(h: Hollow): BlockPiece[] {
  const b = h.host, id = `hollow.${h.id}`, out: BlockPiece[] = [], put = (n: string, x0: number, x1: number, z0: number, z1: number) => { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) out.push(block(`${id}.${n}`, x0, x1, z0, z1, b.h)); };
  put('west', b.minX, h.minX, b.minZ, b.maxZ); put('east', h.maxX, b.maxX, b.minZ, b.maxZ); const way = doorwayOf(h).way, [f0, f1] = h.south ? [b.maxZ - HOLLOW.wall, b.maxZ] : [b.minZ, b.minZ + HOLLOW.wall];
  if (h.south) put('back', h.minX, h.maxX, b.minZ, h.minZ); else put('back', h.minX, h.maxX, h.maxZ, b.maxZ);
  put('front.w', h.minX, h.x - way, f0, f1); put('front.e', h.x + way, h.maxX, f0, f1);
  for (const p of roomSolids(h.spec, [0, 0])) if (p.kind === 'block' && !/\.wall\./.test(p.id)) { const [ax, az] = roomPoint(h, p.minX, p.minZ), [cx, cz] = roomPoint(h, p.maxX, p.maxZ); out.push(block(`${id}.${p.id}`, Math.min(ax, cx), Math.max(ax, cx), Math.min(az, cz), Math.max(az, cz), p.top, p.y0)); }
  return out;
}

export interface RoomParts { room: KitQuad[]; wall: KitQuad[] }
/** The room's shell and floor marks without its door wall and way-out ring, and the new door wall: a doorway where the building's door is,
 *  a window each side, seen from inside (room frame). The standing things are roomBoxes' own. */
export function hollowQuads(h: Hollow): RoomParts {
  const { spec } = h, hw = spec.w / 2, hd = spec.d / 2, H = spec.h ?? ROOM_H, at = h.south ? h.x - h.cx : h.cx - h.x, [ex, ez] = exitAt(spec), wall: KitQuad[] = [];
  const room = roomBoxes(spec).quads.filter((q) => !(q.n[2] === -1 && q.p.every((p) => p[2] > hd - 0.02)) && !(q.n[1] === 1 && q.p.every((p) => p[1] > 0.02 && Math.hypot(p[0] - ex, p[2] - ez) < 2.1)));
  const c = shade(spec.palette.wall, 0.04), trim = shade(spec.palette.trim, 0.1);
  const put = (x0: number, x1: number, y0: number, y1: number, color: string, z = hd): void => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) wall.push({ p: [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], n: [0, 0, -1], color }); };
  const D = doorwayOf(h).half, holes = [-1, 1].map((s) => { const a = at + s * (D + WINDOWS.from), b = a + s * WINDOWS.w; return [Math.min(a, b), Math.max(a, b)] as const; }).filter(([a, b]) => a > -hw + 0.4 && b < hw - 0.4);
  put(-hw, hw, DOOR_H + 0.3, H, c);   // over everything
  let x = -hw; for (const [a, b, y0, y1] of [...holes.map(([p, q]) => [p, q, WINDOWS.y0, WINDOWS.y1] as const), [at - D, at + D, 0, DOOR_H + 0.3] as const].sort((p, q) => p[0] - q[0])) {
    put(x, a, 0, DOOR_H + 0.3, c); put(a, b, 0, y0, c); put(a, b, y1, DOOR_H + 0.3, c); x = b;
    const f = 0.1, z = hd - 0.02; put(a - f, a, y0, y1, trim, z); put(b, b + f, y0, y1, trim, z); put(a - f, b + f, y1, y1 + f, trim, z); if (y0 > 0) { put(a - f, b + f, y0 - f, y0, trim, z); put((a + b) / 2 - 0.04, (a + b) / 2 + 0.04, y0, y1, trim, z); }
  }
  put(x, hw, 0, DOOR_H + 0.3, c);
  return { room, wall };
}

/** One flat four-cornered piece of a mesh, corners anticlockwise from the front's lower left, as the city draws its walls. */
export interface FaceQuad { p: number[][]; n: number[]; c: number[]; uv: number[][] }
/** The same seen in a mirror, left for right: a south wall's quad is cut as a north one's and turned back. */
export const mirrorQuad = (q: FaceQuad): FaceQuad => ({ ...q, p: q.p.map((p) => [-p[0], p[1], p[2]]) });
/** A north wall's quad cut by a rectangle of the street: `rest` round it (above, and to each side), `cut` within it. Its picture (uv) is cut with it. Pure. */
export function cutFace(q: FaceQuad, r: { x0: number; x1: number; y0: number; y1: number }): { cut: FaceQuad[]; rest: FaceQuad[] } {
  const xs = q.p.map((p) => p[0]), ys = q.p.map((p) => p[1]), X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys), z = q.p[0][2], x0 = Math.max(X0, r.x0), x1 = Math.min(X1, r.x1), y0 = Math.max(Y0, r.y0), y1 = Math.min(Y1, r.y1);
  if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4) return { cut: [], rest: [q] };
  const u0 = q.uv[0], u1 = q.uv[2], uvAt = (x: number, y: number): number[] => { const a = (x - q.p[0][0]) / (q.p[2][0] - q.p[0][0]), b = (y - q.p[0][1]) / (q.p[2][1] - q.p[0][1]); return [u0[0] + (u1[0] - u0[0]) * a, u0[1] + (u1[1] - u0[1]) * b]; };
  const mk = (a: number, b: number, c: number, d: number): FaceQuad[] => (b - a < 1e-4 || d - c < 1e-4 ? [] : [{ p: [[a, c, z], [b, c, z], [b, d, z], [a, d, z]], n: q.n, c: q.c, uv: [uvAt(a, c), uvAt(b, c), uvAt(b, d), uvAt(a, d)] }]);
  return { cut: mk(x0, x1, y0, y1), rest: [...mk(X0, x0, Y0, Y1), ...mk(x1, X1, Y0, Y1), ...mk(x0, x1, Y0, y0), ...mk(x0, x1, y1, Y1)] };
}
