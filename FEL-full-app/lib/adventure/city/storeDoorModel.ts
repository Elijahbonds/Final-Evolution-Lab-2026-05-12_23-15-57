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
 * Until a file is named the stand-in below is the door. It also stands while the file loads, and stays if the file fails or is not what
 * its entry here says, so there is never a hole in the wall. Nothing outside this file knows which one is up.
 */
import { Mesh, StandardMaterial, TransformNode, VertexData, Color3, type AbstractMesh, type AnimationGroup, type Scene } from '@babylonjs/core';
import { STORE_CARD, STORE_DOOR } from './storeDoor';

export interface DoorModelSpec { url: string | null; /** the hinged nodes' names: one door, or two seen from the street left then right */ leaves: readonly string[]; /** helper meshes by the start of their name (colliders): never drawn */ hide?: string; /** its opening clip, shut at its start, open at its end */ clip: string | null; /** how far its leaves turn (rad): the other sign if they swing the wrong way (an exported model may be mirrored) */ turn: number; scale: number; yaw: number; lift: number }
export const STORE_DOOR_MODEL: DoorModelSpec = { url: null, leaves: ['leaf_l', 'leaf_r'], hide: 'COL_', clip: null, turn: 1.45, scale: 1, yaw: 0, lift: 0 };

/** A door, whoever made it. `setOpen` takes 0 shut .. 1 open. */
export interface DoorModel { readonly kind: 'stand-in' | 'file'; setOpen(k: number): void; dispose(): void }
/** What a file gives once it is in the scene. */
export interface LoadedDoor { root: TransformNode; clips: readonly AnimationGroup[]; dispose(): void }
export type DoorLoader = (scene: Scene, url: string) => Promise<LoadedDoor>;

/** How far the stand-in's leaves turn (rad), into the store. [TUNE] */
const SWING = 1.45;
type Box = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: string];
function boxes(name: string, list: readonly Box[], scene: Scene, mat: StandardMaterial, parent: TransformNode): Mesh {
  const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [];
  for (const [x0, x1, y0, y1, z0, z1, hex] of list) {
    const c = Color3.FromHexString(hex), put = (p: number[][], n: number[]): void => { const b = pos.length / 3; for (const q of p) { pos.push(...q); nrm.push(...n); col.push(c.r, c.g, c.b, 1); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };   // corners as the city winds them
    put([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]); put([[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], [0, 0, 1]);
    put([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]); put([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0]);
    put([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]); put([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], [0, -1, 0]);
  }
  const m = new Mesh(name, scene), v = new VertexData(); v.positions = pos; v.normals = nrm; v.colors = col; v.indices = idx; v.applyToMesh(m); m.material = mat; m.parent = parent; m.isPickable = false; m.metadata = { felNoFade: true };
  return m;
}
/** The stand-in: posts and a lintel, two glass doors, and a lit shelf of game boxes behind them. Three draws. The lit wall stands
 *  proud of the building's own windows, which are drawn on its face. */
export function standInDoor(scene: Scene, parent: TransformNode): DoorModel {
  const root = new TransformNode('city_store_door', scene); root.parent = parent;
  const mat = new StandardMaterial('city_store_door_mat', scene); mat.specularColor = Color3.Black(); mat.emissiveColor = new Color3(0.34, 0.33, 0.32);
  const { w, h } = STORE_DOOR, { frame, awning, lit } = STORE_CARD.colors, x = w / 2, D = 0.62, cube = ['#1F8FA8', '#F2C14E', '#C8553D', '#5F9150'];
  boxes('city_store_door_frame', [
    [-x - 0.34, -x, 0, h, -D, 0, frame], [x, x + 0.34, 0, h, -D, 0, frame], [-x - 0.5, x + 0.5, h, h + 0.55, -D - 0.08, 0, awning], [-x, x, 0, 0.05, -D, 0, '#8A857C'],
    [-x, x, 0.05, h, -0.16, -0.02, lit], ...[0.75, 1.5, 2.25].map((y): Box => [-x + 0.1, x - 0.1, y, y + 0.05, -0.32, -0.16, '#7B5236']),
    ...[0.8, 1.55, 2.3].flatMap((y, r) => [0, 1, 2, 3, 4].map((i): Box => [-x + 0.24 + i * 0.44, -x + 0.5 + i * 0.44, y, y + 0.4, -0.3, -0.19, cube[(i + r) % 4]])),
    ...[[-0.42, 0.1], [0.02, 0.1], [-0.2, 0.28]].map(([a, y], i): Box => [a, a + 0.38, h + y, h + y + 0.16, -D - 0.13, -D - 0.08, cube[i]]),   // building blocks: a picture, no word
  ], scene, mat, root);
  const leaves = ([-1, 1] as const).map((s) => {
    const n = new TransformNode(`city_store_door_leaf${s}`, scene); n.parent = root; n.position.set(s * x, 0.05, -D + 0.09);
    const a = s < 0 ? 0 : -x + 0.01, b = s < 0 ? x - 0.01 : 0, H = h - 0.07, f = 0.13;
    boxes(`city_store_door_glass${s}`, [[a, a + f, 0, H, -0.035, 0.035, frame], [b - f, b, 0, H, -0.035, 0.035, frame], [a + f, b - f, 0, 0.5, -0.035, 0.035, frame], [a + f, b - f, H - f, H, -0.035, 0.035, frame], [a + f, b - f, 0.5, H - f, -0.012, 0.012, '#9CCBD6'], [s < 0 ? b - 0.26 : a + 0.2, s < 0 ? b - 0.2 : a + 0.26, 0.95, 1.5, -0.08, -0.035, '#E3B341']], scene, mat, n);
    return n;
  });
  return { kind: 'stand-in', setOpen(k) { leaves[0].rotation.y = -k * SWING; leaves[1].rotation.y = k * SWING; }, dispose() { for (const m of root.getChildMeshes()) m.dispose(); root.dispose(); mat.dispose(); } };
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
