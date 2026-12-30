/**
 * HOMES AND BUILDINGS: walking into the city's older rooms (lane/homes-cities; `homes.doors`; the sums are hollow.ts's). One building at a
 * time, the one you are at, on foot. Its street wall is taken out of the city's big meshes in place (a few numbers changed on the card, the
 * mesh and its draws as they were) and stands again as its own pieces, with a doorway in it; the room is behind it, the doors swing open as
 * you come. In the room the wall in front of it lets go over the camera. Nothing here runs, or is built, with the switch at 0.
 */
import { Mesh, TransformNode, VertexBuffer, VertexData, type AbstractMesh, type Material, type Scene } from '@babylonjs/core';
import type { Spot } from '@/lib/adventure/venice/layout';
import type { HubWorld } from '@/lib/adventure/venice/hubWorld';
import type { CityWorld } from '@/lib/adventure/city/cityWorld';
import type { BlockPiece } from '@/lib/babylon/adventure/world/pieces';
import { WALKUP_DWELL, WALKUP_HOLD } from '@/lib/adventure/venice/hubSolids';
import { mountRoom, type RoomView } from '@/lib/adventure/city/interior/roomView';
import { roomDeskId } from '@/lib/adventure/city/interior/roomKit';
import type { RoomDoor } from '@/lib/adventure/city/interior/cityRooms';
import { HOLLOW, cutFace, doorwayOf, hollowOf, hollowSouthOf, mirrorQuad, streetFace, hollowQuads, hollowSolids, inHollow, roomPoint, type FaceQuad, type Host, type Hollow } from './hollow';
import { WALK } from './walkIn';
import { dayPartOf } from '@/lib/adventure/city/cityLifePeople';
import { folk } from './cityStreetView';
import { keeperSeats } from './hollowFolk';

/** On foot (m over the street): higher than this you are flying, and the building is whole. Its solid parts change within this of the door. [TUNE] */
export const ON_FOOT = 2.2, SOLID_IN = 9, SOLID_OUT = 14;
/** The big meshes a street wall is part of. */
const WALLS = ['city_far_ground', 'city_facades', 'p5_crossroads_facades'];
/** Where the Corner Store's own front is drawn: its frame, windows, awning and crate stand and go with the wall, whole; this wide and this far out (m). */
const SHOP = 'city_restore_near', SHOP_M = { half: 7.4, out: 1.9 } as const;
const DESK_R = 1.8;
/** In a room, the camera this near its street wall (m) is about to back out through it: the wall and its doors let go first. [TUNE] */
const BACKING = 1.4;

export interface CityHollows {
  /** Doors that are walked through now: their card, fade and room at the bay are not used. */
  readonly ids: ReadonlySet<string>;
  indoors(): string | null;
  savePos(): { x: number; z: number; yaw: number } | null;
  frame(dt: number, x: number, y: number, z: number): void;
  spots(): Spot[];
  /** The desk's card inside; `null` in a room away from it; undefined: not in a room of ours. */
  spot(x: number, z: number, dt: number): Spot | null | undefined;
  stats(): { ready: string | null; indoors: string | null; open: string | null; parts: number };
  /** People drawn now (the city's phone cap counts them). */
  people(): number;
  dispose(): void;
}

interface Taken { mesh: AbstractMesh; at: number; was: Float32Array }

export function mountHollows(o: { scene: Scene; parent: TransformNode; world: HubWorld; doors: readonly RoomDoor[]; buildings: readonly Host[]; /** the south door too (homes.cornerDoor) */ south?: boolean; /** somebody at the desk (homes.doorsFolk): the tier they are drawn for; absent = nobody */ people?: string; away(): boolean }): CityHollows | null {
  const index = (o.world as CityWorld).index;
  if (!index) return null;
  const all = o.doors.map((d) => hollowOf(d, o.buildings) ?? (o.south ? hollowSouthOf(d, o.buildings) : null)).filter((h): h is Hollow => !!h).map((h) => {
    const whole = index.at((h.host.minX + h.host.maxX) / 2, (h.host.minZ + h.host.maxZ) / 2).filter((p) => p.id === h.host.id), walls = hollowSolids(h); for (const p of walls) { p.off = true; index.add(p); }
    return { h, whole: whole as BlockPiece[], walls };
  });
  if (!all.length) return null;
  type One = (typeof all)[number];
  let one: One | null = null, open: One | null = null, inside: One | null = null, step = 0, melt = 0, back = 0, swing = 0, on = false, rings = true;
  let root: TransformNode | null = null, room: RoomView | null = null, wall: Mesh | null = null, face: Mesh[] = [], keep: Mesh[] = [], leaves: TransformNode[] = [], taken: Taken[] = [], from: AbstractMesh[] = [];
  let near: Spot | null = null, dwell = 0;
  const crowd = o.people ? folk(o.scene, o.people) : null, part = (): ReturnType<typeof dayPartOf> => dayPartOf(typeof window !== 'undefined' ? window.location.search : '', new Date());
  const spotOf = (h: Hollow): Spot => ({ id: roomDeskId(h.id), label: h.name, district: h.district, at: roomPoint(h, h.spec.desk[0], h.spec.desk[1]), radius: DESK_R, modes: [], route: '', kind: 'plaza' });
  const doorM = (e: One, x: number, z: number): number => Math.hypot(e.h.x - x, e.h.z - z);
  /** The solid block, or the walls round the room: never both, never neither. */
  const solid = (e: One | null): void => { if (open === e) return; if (open) { for (const p of open.whole) p.off = false; for (const p of open.walls) p.off = true; } open = e; if (e) { for (const p of e.whole) p.off = true; for (const p of e.walls) p.off = false; } };

  // ── the street wall, out of the big meshes and back
  const write = (m: AbstractMesh, at: number, v: Float32Array): void => { const b = (m as Mesh).getVertexBuffer(VertexBuffer.PositionKind)?.getBuffer(); if (b) o.scene.getEngine().updateDynamicVertexBuffer(b, v, at * 12, v.byteLength); };
  const giveBack = (): void => { for (const t of taken) if (!t.mesh.isDisposed()) write(t.mesh, t.at, t.was); taken = []; from = []; };
  const make = (name: string, quads: readonly FaceQuad[], mat: Material | null, uvs: boolean): Mesh | null => {
    if (!quads.length) return null;
    const pos: number[] = [], nrm: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const q of quads) { const b = pos.length / 3; for (let i = 0; i < 4; i++) { pos.push(...q.p[i]); nrm.push(...q.n); col.push(...q.c); uv.push(...q.uv[i]); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const m = new Mesh(name, o.scene), v = new VertexData(); v.positions = pos; v.normals = nrm; v.colors = col; v.indices = idx; if (uvs) v.uvs = uv; v.applyToMesh(m, false); m.material = mat; m.parent = o.parent; m.isPickable = false; m.metadata = { felNoFade: true }; return m;
  };
  /** Every quad of the big meshes that is this building's street wall (or the lit opening on it), read from what is drawn, so its colours and windows are its own. */
  const take = (h: Hollow): void => {
    for (const m of [...face, ...keep]) m.dispose(); face = []; keep = []; for (const l of leaves) { for (const c of l.getChildMeshes()) c.dispose(); l.dispose(); } leaves = [];
    giveBack();
    const b = h.host, F = streetFace(h), way = doorwayOf(h), S = h.south ? -1 : 1, span = (a: number, c: number): { x0: number; x1: number } => ({ x0: Math.min(a * S, c * S), x1: Math.max(a * S, c * S) }), r = { ...span(h.minX - HOLLOW.wall, h.maxX + HOLLOW.wall), y0: 0, y1: HOLLOW.cut }, door = { ...span(h.x - way.half, h.x + way.half), y0: 0, y1: way.top };
    const lit: number[][] = [];
    for (const name of h.south ? [...WALLS, SHOP] : WALLS) {
      const m = o.scene.getMeshByName(name) as Mesh | null, pos = m?.getVerticesData(VertexBuffer.PositionKind); if (!m || !pos) continue;
      from.push(m);
      const col = m.getVerticesData(VertexBuffer.ColorKind), uv = m.getVerticesData(VertexBuffer.UVKind), nrm = name === SHOP ? m.getVerticesData(VertexBuffer.NormalKind) : null, cut: FaceQuad[] = [], rest: FaceQuad[] = [];
      for (let v = 0; v + 3 < pos.length / 3; v += 4) {
        const z = (pos[v * 3 + 2] - F.z) * F.out, shop = name === SHOP; if (z < (shop ? -0.06 : -0.02) || z > (shop ? SHOP_M.out : 0.7)) continue;   // z: metres out from the wall
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y1 = -Infinity; for (let i = 0; i < 4; i++) { const k = (v + i) * 3; x0 = Math.min(x0, pos[k]); x1 = Math.max(x1, pos[k]); y1 = Math.max(y1, pos[k + 1]); z0 = Math.min(z0, pos[k + 2]); z1 = Math.max(z1, pos[k + 2]); }
        const c = col ? [...col.slice(v * 4, v * 4 + 4)] : [1, 1, 1, 1], flat = z1 - z0 < 1e-3, near = F.out < 0 ? F.z - z1 : z0 - F.z, far = F.out < 0 ? F.z - z0 : z1 - F.z, isWall = !shop && flat && far < 0.08 && Math.abs(x0 - b.minX) < 0.05 && Math.abs(x1 - b.maxX) < 0.05 && y1 > HOLLOW.cut;
        const isDoor = far < 0.16 && near > 0.1 && x0 > h.x - 1.6 && x1 < h.x + 1.6 && y1 < 4;   // the lit panel in the frame: the leaves take its colour
        const front = shop && !isDoor && x0 > h.x - SHOP_M.half && x1 < h.x + SHOP_M.half && far < SHOP_M.out;
        if (!isWall && !isDoor && !front) continue;
        taken.push({ mesh: m, at: v, was: Float32Array.from(pos.slice(v * 3, v * 3 + 12)) }); write(m, v, new Float32Array(12).fill(-50));
        if (isDoor) { lit.push(c); continue; }
        const q: FaceQuad = { p: [0, 1, 2, 3].map((i) => [...pos.slice((v + i) * 3, (v + i) * 3 + 3)]), n: front && nrm ? [...nrm.slice(v * 3, v * 3 + 3)] : [0, 0, F.out], c, uv: [0, 1, 2, 3].map((i) => (uv ? [...uv.slice((v + i) * 2, (v + i) * 2 + 2)] : [0, 0])) };
        if (front) { cut.push(q); continue; }
        const turn2 = (l: FaceQuad[]): FaceQuad[] => (h.south ? l.map(mirrorQuad) : l), a = cutFace(turn2([q])[0], r); rest.push(...turn2(a.rest)); for (const g of a.cut) cut.push(...turn2(cutFace(g, door).rest));
      }
      const f = make(`venue_props_hollow_face_${name}`, cut, m.material, !!uv), k = make(`venue_props_hollow_rest_${name}`, rest, m.material, !!uv); if (f) face.push(f); if (k) keep.push(k);
    }
    const c = lit[0] ?? [1, 0.9, 0.7, 1], dark = [c[0] * 0.62, c[1] * 0.62, c[2] * 0.62, 1], W = way.half - 0.02, H = way.top - 0.04;
    for (const s of [-1, 1]) {   // two leaves, hinged at the posts: lit glass in a darker frame, both faces
      const l = new TransformNode('hollow_leaf', o.scene); l.parent = o.parent; l.position.set(h.x + s * way.half, 0.02, F.z - F.out * 0.02); const qs: FaceQuad[] = [], put = (x0: number, x1: number, y0: number, y1: number, z: number, cc: number[], n: number): void => { const p = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]; qs.push({ p: n < 0 ? p : [p[1], p[0], p[3], p[2]], n: [0, 0, n], c: cc, uv: [[0, 0], [0, 0], [0, 0], [0, 0]] }); };
      const a = s < 0 ? 0 : -W, e = s < 0 ? W : 0; for (const n of [-1, 1]) { put(a, e, 0, H, 0.03 * n, dark, n); put(a + 0.14, e - 0.14, 0.9, H - 0.16, 0.036 * n, c, n); put(a + 0.14, e - 0.14, 0.16, 0.76, 0.036 * n, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 1], n); }
      const m = make('venue_props_hollow_leaf', qs, from[0]?.material ?? null, false); if (m) m.parent = l; leaves.push(l);
    }
    turn(); alpha(face, 1 - melt); showLeaves();
  };
  const turn = (): void => { const s = swing * swing * (3 - 2 * swing); leaves.forEach((l, i) => { l.rotation.y = (i ? 1 : -1) * (one?.h.south ? -1 : 1) * s * WALK.angle; }); };   // inward, each about its post
  const alpha = (list: readonly Mesh[], a: number): void => { for (const m of list) { m.setEnabled(a > 0.01); m.visibility = a > 0.99 ? 1 : a; } };
  const showLeaves = (): void => alpha(leaves.flatMap((l) => l.getChildMeshes() as Mesh[]), 1 - Math.max(melt, back));
  const ease = (v: number, to: number, dt: number, sec: number): number => (v < to ? Math.min(to, v + dt / sec) : Math.max(to, v - dt / sec));

  const drawRoom = (h: Hollow): void => {
    const q = hollowQuads(h);
    root = new TransformNode(`city_hollow_${h.id}`, o.scene); root.parent = o.parent; root.position.set(h.cx, HOLLOW.lift, h.cz); root.rotation.y = h.south ? 0 : Math.PI; root.computeWorldMatrix(true);
    room = mountRoom(o.scene, h.spec, [0, 0], { quads: q.room, parent: root });
    const g = q.wall.map((w) => ({ p: w.p.map((p) => [...p]), n: [...w.n], c: hexRgb(w.color), uv: [[0, 0], [0, 0], [0, 0], [0, 0]] }));
    wall = make('venue_props_hollow_doorwall', g, room.mesh.material, false); if (wall) { wall.parent = root; wall.setEnabled(false); } room.root.setEnabled(false);
  };
  const letGo = (): void => { crowd?.set([], ''); solid(null); giveBack(); for (const m of [...face, ...keep]) m.dispose(); face = []; keep = []; for (const l of leaves) { for (const c of l.getChildMeshes()) c.dispose(); l.dispose(); } leaves = []; wall?.dispose(); wall = null; room?.dispose(); room = null; root?.dispose(); root = null; one = null; inside = null; step = 0; melt = 0; back = 0; swing = 0; near = null; dwell = 0; };

  return {
    ids: new Set(all.map((e) => e.h.id)),
    indoors: () => inside?.h.id ?? null,
    savePos: () => (inside ? { x: inside.h.back[0], z: inside.h.back[1], yaw: Math.atan2(0, streetFace(inside.h).out) } : null),
    frame(dt, x, y, z) {
      if (rings) { rings = false; for (const e of all) { const r = o.scene.getMeshByName(`venice_ring_${e.h.id}`); if (r) r.isVisible = false; } }   // the ring said a card waits here; now it is a door
      const foot = y < ON_FOOT && !o.away(), best = all.reduce((a, e) => (doorM(e, x, z) < doorM(a, x, z) ? e : a)), d = doorM(best, x, z);
      inside = one && open === one && y < 4 && inHollow(one.h, x, z) ? one : null;
      on = !!inside || foot;
      if (one && !inside && (!on || doorM(one, x, z) > WALK.drop || (best !== one && d < WALK.ready && d < doorM(one, x, z) - 1.5))) letGo();
      if (!one && on && d < WALK.ready) one = best;
      if (!one) return;
      const h = one.h, dm = doorM(one, x, z);
      if (step < 2) { if (step === 0) drawRoom(h); else { take(h); room?.root.setEnabled(true); wall?.setEnabled(true); } step++; if (step < 2) return; }   // a piece a frame; it shows all at once
      else if (from.some((m) => m.isDisposed()) || WALLS.some((n) => !from.some((m) => m.name === n) && !!o.scene.getMeshByName(n))) take(h);   // the city made its near walls anew as you walked
      if (crowd && (inside || dm < 8)) { const p = part(); crowd.set(keeperSeats(h, p, o.people === 'mobile'), `${h.id}.${p}`); } else crowd?.set([], '');
      if (!inside) { if (dm < SOLID_IN) solid(one); else if (dm > SOLID_OUT) solid(null); }
      const eye = o.scene.activeCamera?.position, cx = eye?.x ?? x, cz = eye?.z ?? z, cam = cx > h.host.minX && cx < h.host.maxX && cz > h.host.minZ - (h.south ? 0 : 0.15) && cz < h.host.maxZ + (h.south ? 0.15 : 0) && (eye?.y ?? 0) < h.host.h;
      const m = ease(melt, inside && !(cam && (h.south ? cz < h.host.maxZ - BACKING : cz > h.host.minZ + BACKING)) ? 1 : 0, dt, WALK.melt), b = ease(back, !inside && cam ? 1 : 0, dt, WALK.melt), s = ease(swing, dm < WALK.open ? 1 : 0, dt, WALK.swing);
      if (m !== melt || b !== back) { melt = m; back = b; alpha(face, 1 - m); if (wall) alpha([wall], 1 - b); showLeaves(); }   // you are out and the camera is still in the room: neither its wall nor the closing doors stand between
      if (s !== swing) { swing = s; turn(); }
    },
    spots: () => all.map((e) => spotOf(e.h)),
    spot(x, z, dt) {
      if (!inside) { near = null; dwell = 0; return undefined; }
      const s = spotOf(inside.h);
      if (Math.hypot(x - s.at[0], z - s.at[1]) > s.radius + (near ? WALKUP_HOLD : 0)) { near = null; dwell = 0; return null; }
      if (!near && (dwell += dt) >= WALKUP_DWELL) { near = s; dwell = 0; }
      return near;
    },
    stats: () => ({ ready: one && step >= 2 ? one.h.id : null, indoors: inside?.h.id ?? null, open: open?.h.id ?? null, parts: taken.length }),
    people: () => crowd?.n() ?? 0,
    dispose() { letGo(); crowd?.dispose(); for (const e of all) for (const p of e.walls) p.off = true; },
  };
}
const hexRgb = (hex: string): number[] => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1]; };
