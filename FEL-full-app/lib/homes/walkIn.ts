/**
 * HOMES AND BUILDINGS: going in and coming out as one motion (lane/homes-cities; owner 2026-12-28: "Make sure the world and its places are
 * integrated seamlessly"). The room stands in its real place, inside its own walls, so there is no other scene, no black and no jump:
 *   coming near  the room, the house's shell and the door's leaf are made ready, one a frame, well before you reach the step;
 *   at the door  the leaf swings open by itself and you see the room behind it; the doorway is a real gap in real walls;
 *   inside       the shell (outer walls, roof, what hangs on them) melts away over the camera, and the room is seen from over its walls;
 *                its windows are clear: outside is the street you came from, with its people, light and time of day;
 *   coming out   you are at the door you went in by. While the camera is still in the room behind you, the wall between lets go too.
 * Nothing about the player changes: no warp, no snap of the camera, no reset of the ride, the partner or the music.
 */
import { Mesh, TransformNode, VertexData, type Scene } from '@babylonjs/core';
import { buildHome, buildLeaf, type BuildLook, type HomeGeometry } from './build';
import { CELL, cellX, cellZ, edgePoint, floorCells, frontDoor, insideAt, type BuildDoc } from './doc';
import type { Kit } from './kitFile';
import type { Gaze } from './sides';
import { turnXZ, walkBoxes } from './plan';
import { block, type BlockPiece } from '@/lib/babylon/adventure/world/pieces';
import { storeys } from './upstairs';
import { layersView, type HomeSkin, type LayersView } from './view';

/** Made ready within `ready` m of the door (let go past `drop`); the leaf opens within `open`; the melt and the swing take so many seconds. [TUNE] */
export const WALK = { ready: 14, drop: 22, open: 2.7, melt: 0.35, swing: 0.45, angle: 1.75, lift: 0.045 } as const;
export interface Stand { x: number; z: number; t: number; /** its floor (absent: 0) */ y?: number }
/** A document's point in the city, and back. */
export const placeAt = (s: Stand, x: number, z: number): [number, number] => { const [a, b] = turnXZ(x, z, s.t); return [s.x + a, s.z + b]; };
export const placeFrom = (s: Stand, x: number, z: number): [number, number] => turnXZ(x - s.x, z - s.z, -s.t);
/** What is solid of a building you can walk into, where it stands. */
export function walkPieces(d: BuildDoc, s: Stand, id: string): BlockPiece[] {
  return walkBoxes(d).map((b) => { const [ax, az] = placeAt(s, b.minX, b.minZ), [bx, bz] = placeAt(s, b.maxX, b.maxZ); return block(`${id}.${b.id}`, Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), b.y1 - b.y0 < 0.45 ? b.y1 : Math.max(1.2, b.y1), b.y0); });
}
/** Is a point of the city on this building's ground floor? */
export function indoorsAt(d: BuildDoc, cells: ReadonlySet<string>, s: Stand, x: number, z: number): boolean { const [px, pz] = placeFrom(s, x, z); return insideAt(d, cells, px, pz, 0); }
/** The house's own outline on the ground, `m` wider (is the camera in it?). */
export function inHouse(d: BuildDoc, s: Stand, x: number, z: number, m = 0): boolean {
  const [px, pz] = placeFrom(s, x, z);
  for (const p of d.parts) if (p.p === 'floor' && p.c[1] === 0 && Math.abs(px - cellX(d, p.c[0])) < CELL / 2 + m && Math.abs(pz - cellZ(d, p.c[2])) < CELL / 2 + m) return true;
  return false;
}

/** The share of the way from you to the camera that stays out of these houses (1: all of it). The camera of a room must not look out from
 *  inside the house next door. Pure. */
export function camShare(you: readonly [number, number], cam: readonly [number, number], houses: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number }>, m = 0.35): number {
  let k = 1; const dx = cam[0] - you[0], dz = cam[1] - you[1];
  for (const h of houses) {
    let a = 0, b = 1; const cut = (p: number, d: number, lo: number, hi: number): boolean => { if (Math.abs(d) < 1e-6) return p > lo && p < hi; const u = (lo - p) / d, v = (hi - p) / d; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); return a < b; };
    if (cut(you[0], dx, h.minX - m, h.maxX + m) && cut(you[1], dz, h.minZ - m, h.maxZ + m) && b >= 0.999 && a > 0.05) k = Math.min(k, a);
  }
  return k;
}

/** Frames a room stays drawn after it could last be seen. */
const ROOM_REST_FRAMES = 4;
export interface WalkIn {
  /** On this building's floor now. */
  readonly indoors: boolean;
  /** The room and the shell are up (the building is drawn by this, not by whoever drew it before). */
  readonly ready: boolean;
  /** The document changed, or how it looks. */
  draw(d: BuildDoc, look: Pick<BuildLook, 'trophies' | 'live' | 'skip' | 'night'>, what?: 'room' | 'all'): void;
  /** `floor`: the floor you are on (upstairs.ts nextStorey; ON_ROOF: over the house, not in it). */
  frame(dt: number, x: number, z: number, camX: number, camZ: number, floor?: number): void;
  /** The eye is here for this picture (layersView look): after every camera has had its word. */
  look(x: number, y: number, z: number, gaze?: Gaze | null): void;
  tris(): number;
  dispose(): void;
}
export function mountWalkIn(o: { scene: Scene; parent: TransformNode; kit: Kit; phone: boolean; out: HomeSkin; inn(): HomeSkin; stand: Stand; name: string; doc: BuildDoc; look: Pick<BuildLook, 'trophies' | 'live' | 'skip' | 'night'>; /** The house's shell is ours (true) or whoever drew it takes it back (false). */ onReady(v: boolean): void }): WalkIn {
  const root = new TransformNode(`${o.name}_walk`, o.scene); root.parent = o.parent; root.position.set(o.stand.x, o.stand.y ?? 0, o.stand.z); root.rotation.y = (o.stand.t * Math.PI) / 2;
  root.computeWorldMatrix(true);
  let d = o.doc, look = o.look, cells = floorCells(d), door = frontDoor(d), step = 0, indoors = false, melt = 0, back = 0, swing = 0, aside = 0, rested = 0, resting = false, tall = storeys(d) > 1, high = 0, open2 = 0;
  let shell: LayersView | null = null, room: LayersView | null = null, wall: LayersView | null = null, upper: LayersView | null = null, room2: LayersView | null = null, leaf: TransformNode | null = null, leafMeshes: Mesh[] = [];
  const view = (n: string): LayersView => { const v = layersView(o.scene, n === 'shell' || n === 'upper' ? o.out : o.inn(), o.phone, `${o.name}_${n}`); v.root.parent = root; if (n !== 'shell' && n !== 'upper') v.root.position.y = WALK.lift; v.root.computeWorldMatrix(true); return v; };
  const openIds = (): ReadonlySet<string> => new Set(door ? [door.id] : []);
  const drawShell = (): void => { (shell ??= view('shell')).draw(buildHome(d, o.kit, { mode: 'yard', part: 'shell', open: openIds(), skip: look.skip, night: look.night, ...(tall ? { floors: [0, 0] as const } : {}) })); alpha(shell, 1 - melt);
    if (tall) { (upper ??= view('upper')).draw(buildHome(d, o.kit, { mode: 'yard', part: 'shell', skip: look.skip, night: look.night, floors: [1, 3] })); alpha(upper, 1 - high); } else { upper?.dispose(); upper = null; }
  };
  const drawRoom = (): void => {
    const at: BuildLook = { ...look, mode: 'inside', inPlace: true, open: openIds() };
    (room ??= view('room')).draw(buildHome(d, o.kit, { ...at, doorWall: false }), true); (wall ??= view('wall')).draw(buildHome(d, o.kit, { ...at, doorWall: true }), true); alpha(wall, 1 - back);
    if (tall) { (room2 ??= view('room2')).draw(buildHome(d, o.kit, { ...at, level: 1 }), true); alpha(room2, open2); } else { room2?.dispose(); room2 = null; }
  };
  const drawLeaf = (): void => {
    for (const m of leafMeshes) m.dispose(); leafMeshes = []; leaf?.dispose(); leaf = null;
    if (!door) return;
    const [x, z] = edgePoint(d, door.c, door.t), g = buildLeaf(o.kit, d, door), [hx, hz] = turnXZ(-0.6, 0, door.t);
    leaf = new TransformNode(`${o.name}_leaf`, o.scene); leaf.parent = root; leaf.position.set(x + hx, WALK.lift, z + hz);
    for (const k of ['solid', 'glow'] as const) { const m = meshOf(`venue_props_${o.name}_leaf_${k}`, g[k], o.scene); if (!m) continue; m.position.x = 0.6; m.material = o.out[k]; m.parent = leaf; leafMeshes.push(m); }
    turn();
  };
  const turn = (): void => { if (leaf && door) { const s = swing * swing * (3 - 2 * swing); leaf.rotation.y = (door.t * Math.PI) / 2 + s * WALK.angle; } };   // it opens inward, about its left edge
  const alpha = (v: LayersView | null, a: number): void => { if (!v) return; const on = a > 0.01; v.root.setEnabled(on); for (const m of v.root.getChildMeshes()) m.visibility = a > 0.99 ? 1 : a; };
  const ease = (v: number, to: number, dt: number, sec: number): number => (v < to ? Math.min(to, v + dt / sec) : Math.max(to, v - dt / sec));

  return {
    get indoors() { return indoors; }, get ready() { return step >= 3; },
    draw(doc, l, what = 'all') {
      const moved = doc !== d; d = doc; look = l; if (moved) { cells = floorCells(d); door = frontDoor(d); tall = storeys(d) > 1; }
      if (step > 0 && what === 'all') { drawShell(); drawLeaf(); } if (step > 1) drawRoom(); rested = 0; resting = false; room?.root.setEnabled(true);
    },
    frame(dt, x, z, camX, camZ, floor = 0) {
      indoors = floor < 4 && indoorsAt(d, cells, o.stand, x, z);
      if (step < 3) { if (step === 0) { drawShell(); drawLeaf(); shell!.root.setEnabled(false); upper?.root.setEnabled(false); leaf?.setEnabled(false); } else if (step === 1) drawRoom(); else { alpha(shell, 1); alpha(upper, 1); leaf?.setEnabled(true); } if (++step === 3) o.onReady(true); }   // a piece a frame, and nothing shows until all of it can
      const cam = inHouse(d, o.stand, camX, camZ, 0.15), [px, pz] = placeFrom(o.stand, x, z), at = door ? edgePoint(d, door.c, door.t) : [0, 0], far = Math.hypot(px - at[0], pz - at[1]);
      // upstairs the ground floor's own walls stay: only what is over you goes
      const upAt = indoors && floor > 0, h2 = ease(high, indoors || cam ? 1 : 0, dt, WALK.melt), o2 = ease(open2, upAt ? 1 : 0, dt, WALK.melt);
      if (h2 !== high) { high = h2; if (step >= 3) alpha(upper, 1 - high); }
      if (o2 !== open2) { open2 = o2; alpha(room2, open2); }
      const m = ease(melt, upAt ? 0 : indoors || cam ? 1 : 0, dt, WALK.melt), b = ease(back, !indoors && cam ? 1 : 0, dt, WALK.melt), s = ease(swing, far < WALK.open ? 1 : 0, dt, WALK.swing), a = ease(aside, indoors && !cam ? 1 : 0, dt, WALK.melt);
      if (m !== melt) { melt = m; if (step >= 3) alpha(shell, 1 - melt); }
      if (b !== back) { back = b; alpha(wall, 1 - back); }
      if (s !== swing) { swing = s; turn(); }
      // behind its shut door and its walls the room cannot be seen: it is drawn once there (so its first drawing is over with) and rests until the door moves
      const wants = indoors || cam || melt > 0 || swing > 0; rested = wants ? 0 : rested + 1; const rest = step >= 3 && rested > ROOM_REST_FRAMES;
      if (rest !== resting) { resting = rest; room?.root.setEnabled(!rest); if (rest) { wall?.root.setEnabled(false); room2?.root.setEnabled(false); } else { alpha(wall, 1 - back); alpha(room2, open2); } }
      if (a !== aside) { aside = a; for (const q of leafMeshes) { q.visibility = 1 - aside; q.setEnabled(aside < 0.99); } }   // you are in and the camera still behind you: the open door does not stand between
    },
    look(x, y, z, gaze) { shell?.look(x, y, z, gaze); upper?.look(x, y, z, gaze); },
    tris: () => (shell?.tris() ?? 0) + (room?.tris() ?? 0) + (wall?.tris() ?? 0) + (upper?.tris() ?? 0) + (room2?.tris() ?? 0),
    dispose() { if (step >= 3) o.onReady(false); shell?.dispose(); room?.dispose(); wall?.dispose(); upper?.dispose(); room2?.dispose(); for (const m of leafMeshes) m.dispose(); leaf?.dispose(); root.dispose(); },
  };
}
function meshOf(name: string, l: HomeGeometry['solid'], scene: Scene): Mesh | null {
  if (!l.idx.length) return null;
  const m = new Mesh(name, scene), v = new VertexData(); v.positions = l.pos; v.normals = l.nrm; v.uvs = l.uv; v.colors = l.col; v.indices = l.idx; v.applyToMesh(m, true); m.isPickable = false; m.metadata = { felNoFade: true };
  return m;
}
