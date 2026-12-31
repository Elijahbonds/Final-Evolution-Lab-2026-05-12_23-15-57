/**
 * LANTERNSIDE: what the Build Store's door looks like (lane/homes-cities). THE ONE FILE TO CHANGE when 3D Art's opening door lands:
 *
 *   1. put the file under public/models/ and name it in STORE_DOOR_MODEL.url;
 *   2. set `leaves` to its moving node or nodes (one door: `['Door_Main']`), or `clip` to its opening animation (a clip wins if both are there);
 *   3. give `turn` the other sign if its leaves swing the wrong way; set `scale`, `yaw` and `lift` if it was not made to the frame below.
 *
 * THE FRAME a model is made to: metres; the origin on the ground in the middle of the opening, on the wall's face; the street at -z; the
 * opening STORE_DOOR.w by STORE_DOOR.h. A leaf turns about its own origin, so its origin is its hinge.
 * A model made facing +z is turned to our streets, which are north of their doors, with `yaw: Math.PI`. Meshes named `COL_...` are its colliders:
 * they are never drawn, and the wall behind the door is solid already.
 * Until a file is named our own shop below (storeShop.ts, from the owner's picture) is the door. A file is the whole of it: a building or only a door. It also stands while the file loads, and stays if the file fails or is not what
 * its entry here says, so there is never a hole in the wall. Nothing outside this file knows which one is up.
 */
import { Mesh, StandardMaterial, TransformNode, VertexData, Color3, type AbstractMesh, type AnimationGroup, type Scene } from '@babylonjs/core';
import { STORE_CARD, STORE_DOOR } from './storeDoor';
import { SHOP, shopFaces, shopNeon, type ShopFace } from './storeShop';

export interface DoorModelSpec { url: string | null; /** the hinged nodes' names: one door, or two seen from the street left then right */ leaves: readonly string[]; /** helper meshes by the start of their name (colliders): never drawn */ hide?: string; /** its opening clip, shut at its start, open at its end */ clip: string | null; /** how far its leaves turn (rad): the other sign if they swing the wrong way (an exported model may be mirrored) */ turn: number; scale: number; yaw: number; lift: number }
export const STORE_DOOR_MODEL: DoorModelSpec = { url: null, leaves: ['leaf_l', 'leaf_r'], hide: 'COL_', clip: null, turn: 1.45, scale: 1, yaw: 0, lift: 0 };

/** A door, whoever made it. `setOpen` takes 0 shut .. 1 open. */
export interface DoorModel { readonly kind: 'stand-in' | 'file'; setOpen(k: number): void; dispose(): void }
/** What a file gives once it is in the scene. */
export interface LoadedDoor { root: TransformNode; clips: readonly AnimationGroup[]; dispose(): void }
export type DoorLoader = (scene: Scene, url: string) => Promise<LoadedDoor>;

/** How far our own door turns (rad), into the store. [TUNE] */
const SWING = 1.45;
type Box = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: string, front?: boolean];
function boxes(name: string, list: readonly Box[], scene: Scene, mat: StandardMaterial, parent: TransformNode): Mesh {
  const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [];
  for (const [x0, x1, y0, y1, z0, z1, hex, front] of list) {
    const c = Color3.FromHexString(hex), put = (p: number[][], n: number[]): void => { const b = pos.length / 3; for (const q of p) { pos.push(...q); nrm.push(...n); col.push(c.r, c.g, c.b, 1); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };   // corners as the city winds them
    put([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]); if (front) continue;   // its street face only: a shelf's sides, seen edge-on, came through the shut door's glass as thin lines. No box has a back: the camera, swung round inside the building, looked at them
    put([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]); put([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0]);
    put([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]); put([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], [0, -1, 0]);
  }
  const m = new Mesh(name, scene), v = new VertexData(); v.positions = pos; v.normals = nrm; v.colors = col; v.indices = idx; v.applyToMesh(m); m.material = mat; m.parent = parent; m.isPickable = false; m.metadata = { felNoFade: true };
  return m;
}
/** Faces that are already only the ones seen (storeShop.ts). */
function faces(name: string, list: readonly ShopFace[], scene: Scene, mat: StandardMaterial, parent: TransformNode): Mesh {
  const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [];
  for (const { p, n, hex } of list) { const c = Color3.FromHexString(hex), b = pos.length / 3; for (const q of p) { pos.push(...q); nrm.push(...n); col.push(c.r, c.g, c.b, 1); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const m = new Mesh(name, scene), v = new VertexData(); v.positions = pos; v.normals = nrm; v.colors = col; v.indices = idx; v.applyToMesh(m); m.material = mat; m.parent = parent; m.isPickable = false; m.metadata = { felNoFade: true };
  return m;
}
/** The one that stands until a file does (`stand-in` is its name in stats()): the shop made here from the owner's picture (storeShop.ts), gold posts, one
 *  glass door on its left hinge, and a lit shelf of game boxes behind it. Four draws: the shop, its neon, the doorway, the door. */
export function standInDoor(scene: Scene, parent: TransformNode): DoorModel {
  const root = new TransformNode('city_store_door', scene); root.parent = parent;
  const mat = new StandardMaterial('city_store_door_mat', scene); mat.specularColor = Color3.Black(); mat.emissiveColor = new Color3(0.34, 0.33, 0.32);
  const glow = new StandardMaterial('city_store_door_glow', scene); glow.disableLighting = true; glow.emissiveColor = Color3.White();
  const { h } = STORE_DOOR, { lit } = STORE_CARD.colors, x = SHOP.door, P = SHOP.post, D = 0.62, wood = '#4A3428', dark = '#2A2E35', gold = '#D9B21E', cube = ['#1F8FA8', '#F2C14E', '#C8553D', '#5F9150'];
  faces('build_shop', shopFaces(), scene, mat, root); faces('city_store_door_sign', shopNeon(), scene, glow, root);
  boxes('city_store_door_frame', [
    [-P, -x, 0, h, -D, 0, gold], [x, P, 0, h, -D, 0, gold], [-P, P, h - 0.22, h, -D, 0, gold], [-x, x, 0, 0.05, -D, 0, '#8A857C'],
    [-x, x, 0.05, h - 0.22, -0.16, -0.02, lit], ...[0.75, 1.5, 2.25].map((y): Box => [-x + 0.06, x - 0.06, y, y + 0.05, -0.32, -0.16, '#7B5236', true]),
    ...[0.8, 1.55, 2.3].flatMap((y, r) => [0, 1, 2, 3].map((i): Box => [-x + 0.18 + i * 0.44, -x + 0.46 + i * 0.44, y, y + 0.4, -0.3, -0.19, cube[(i + r) % 4], true])),
  ], scene, mat, root);
  const leaf = new TransformNode('city_store_door_hinge', scene); leaf.parent = root; leaf.position.set(-x, 0.05, -D + 0.09);
  const b = 2 * x - 0.02, H = h - 0.3, f = 0.15;
  boxes('city_store_door_leaf', [[0.01, f, 0, H, -0.035, 0.035, dark], [b - f, b, 0, H, -0.035, 0.035, dark], [f, b - f, 0, 0.55, -0.035, 0.035, wood], [f, b - f, H - f, H, -0.035, 0.035, dark], [f, b - f, 0.55, H - f, -0.012, 0.012, '#2F4866'], [b - 0.3, b - 0.2, 0.95, 1.55, -0.11, -0.035, gold]], scene, mat, leaf);
  return { kind: 'stand-in', setOpen(k) { leaf.rotation.y = -k * SWING; }, dispose() { for (const m of root.getChildMeshes()) m.dispose(); root.dispose(); mat.dispose(); glow.dispose(); } };
}
/** A file's door, or null when it is not what its entry says (no such clip and no such leaves). */
export function fileDoor(f: LoadedDoor, parent: TransformNode, spec: DoorModelSpec): DoorModel | null {
  const clip = spec.clip ? f.clips.find((c) => c.name === spec.clip) : undefined, leaves = spec.leaves.map((n) => f.root.getDescendants(false).find((q) => q.name === n)).filter((q): q is TransformNode => q instanceof TransformNode);
  if (!clip && (!leaves.length || leaves.length !== spec.leaves.length)) return null;
  f.root.parent = parent; f.root.position.set(0, spec.lift, 0); f.root.rotationQuaternion = null; f.root.rotation.set(0, spec.yaw, 0); f.root.scaling.scaleInPlace(spec.scale);
  for (const m of f.root.getChildMeshes(false) as AbstractMesh[]) { if (spec.hide && m.name.startsWith(spec.hide)) m.setEnabled(false); m.isPickable = false; m.metadata = { ...(m.metadata ?? {}), felNoFade: true }; }
  for (const c of f.clips) c.stop();
  const rest = leaves.map((l) => { const y = l.rotationQuaternion ? l.rotationQuaternion.toEulerAngles().y : l.rotation.y; l.rotationQuaternion = null; return y; });
  if (clip) { clip.start(false, 1, clip.from, clip.to); clip.pause(); }
  return { kind: 'file', setOpen(k) { if (clip) clip.goToFrame(clip.from + (clip.to - clip.from) * k); else leaves.forEach((l, i) => { l.rotation.y = rest[i] + (i ? 1 : -1) * k * spec.turn; }); }, dispose() { f.dispose(); } };
}
const loadGlb: DoorLoader = async (scene, url) => {
  const [{ LoadAssetContainerAsync }] = await Promise.all([import('@babylonjs/core'), import('@babylonjs/loaders/glTF')]), c = await LoadAssetContainerAsync(url, scene), root = new TransformNode('city_store_door_file', scene);
  c.addAllToScene(); for (const n of c.rootNodes) n.parent = root;
  return { root, clips: c.animationGroups, dispose() { c.dispose(); root.dispose(); } };
};
/** The door as the view uses it: the stand-in at once, and the file in its place when it is ready, as far open as the stand-in was. */
export function mountStoreDoor(scene: Scene, parent: TransformNode, spec: DoorModelSpec = STORE_DOOR_MODEL, load: DoorLoader = loadGlb): DoorModel & { ready: Promise<void> } {
  let now: DoorModel = standInDoor(scene, parent), at = 0, gone = false;
  const ready = !spec.url ? Promise.resolve() : load(scene, spec.url).then((f) => {
    if (gone || scene.isDisposed) { f.dispose(); return; }
    const d = fileDoor(f, parent, spec);
    if (!d) { f.dispose(); console.warn('[STORE DOOR] the model has neither its clip nor its leaves: the stand-in stays'); return; }
    now.dispose(); now = d; now.setOpen(at);
  }).catch((e) => { console.warn('[STORE DOOR] the model did not load: the stand-in stays', e); });
  return { get kind() { return now.kind; }, ready, setOpen(k) { at = k; now.setOpen(k); }, dispose() { gone = true; now.dispose(); } };
}
