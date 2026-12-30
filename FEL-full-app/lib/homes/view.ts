/**
 * HOMES AND BUILDINGS, drawn (lane/homes-cities): the kit and its sheet loaded once a page, and a home as at most three meshes
 * (build.ts), rebuilt whole when it changes. Names start with `venue_props_` on a phone, so the light rig casts no shadow map from them
 * there (scene/LightRig NEVER_CAST; the soft patches of the shade mesh stand in); on a computer the house casts and receives.
 */
import { Camera, Color3, Constants, Matrix, Mesh, StandardMaterial, Texture, TransformNode, Vector3, VertexData, type Scene } from '@babylonjs/core';
import { Layer, buildHome, type BuildLook, type HomeGeometry } from './build';
import type { BuildDoc } from './doc';
import { readKit, type Kit } from './kitFile';
import { lighterKit } from './lighter';
import { Row, awayFrom, boundsOf, gazeHalf, patches, sided, type Bounds, type Gaze } from './sides';

const DIR = '/models/homes/';
const kits = new Map<string, Promise<Kit>>();
function load(file: string): Promise<Kit> {
  let k = kits.get(file);
  if (!k) {
    k = fetch(file).then((r) => { if (!r.ok) throw new Error(`homes kit: ${r.status}`); return r.arrayBuffer(); }).then(readKit);
    kits.set(file, k);
    k.catch(() => kits.delete(file));   // a failed load is asked for again next time
  }
  return k;
}
/** The kit for a tier: the phone's is a third of the triangles. `city`: with the city's own pieces (shop fronts, signs, counters). */
export async function loadHomeKit(phone: boolean, city = false): Promise<Kit> {
  const t = phone ? '-phone' : '', [a, b] = await Promise.all([load(`${DIR}kit${t}.glb`), city ? load(`${DIR}city${t}.glb`) : null]);
  return b ? new Map([...a, ...b]) : a;
}

function toMesh(name: string, l: Layer, scene: Scene): Mesh | null {
  if (!l.idx.length) return null;
  const m = new Mesh(name, scene), v = new VertexData();
  v.positions = l.pos; v.normals = l.nrm; v.uvs = l.uv; v.colors = l.col; v.indices = l.idx;
  v.applyToMesh(m, true);
  m.isPickable = false;
  m.metadata = { felNoFade: true };   // one mesh is a whole room or a whole street: never faded whole for a wall between you and the camera (walkIn.ts opens it)
  return m;
}

export interface HomeSkin { solid: StandardMaterial; glow: StandardMaterial; shade: StandardMaterial; dispose(): void }
/** The three materials every home and building of a page shares. `inside`: the room carries its own (baked) light. */
export function homeSkin(scene: Scene, phone: boolean, inside: boolean): HomeSkin {
  // one channel (grey): a quarter of the memory of a colour picture, 1.4 MB on a phone with its smaller copies
  const sheet = new Texture(`${DIR}sheet${phone ? '-phone' : ''}.webp`, scene, { noMipmap: false, invertY: true, samplingMode: Texture.TRILINEAR_SAMPLINGMODE, format: Constants.TEXTUREFORMAT_LUMINANCE });
  sheet.wrapU = Texture.WRAP_ADDRESSMODE; sheet.wrapV = Texture.CLAMP_ADDRESSMODE; sheet.anisotropicFilteringLevel = phone ? 2 : 8;
  const mk = (n: string) => { const m = new StandardMaterial(`homes_${n}_${inside ? 'in' : 'out'}`, scene); m.specularColor = Color3.Black(); return m; };
  const solid = mk('solid'), glow = mk('glow'), shade = mk('shade');
  solid.diffuseTexture = sheet; solid.emissiveColor = inside ? new Color3(0.62, 0.6, 0.57) : new Color3(0.32, 0.31, 0.33);   // a street's shaded side still shows its paint [TUNE]
  if (!inside) solid.diffuseColor = new Color3(0.82, 0.82, 0.82);
  if (inside) solid.diffuseColor = new Color3(0.42, 0.42, 0.42);
  glow.disableLighting = true; glow.emissiveColor = Color3.White(); glow.backFaceCulling = true;
  shade.disableLighting = true; shade.emissiveColor = Color3.White(); shade.alphaMode = Constants.ALPHA_COMBINE; shade.disableDepthWrite = true; shade.backFaceCulling = false;
  return { solid, glow, shade, dispose() { sheet.dispose(); solid.dispose(); glow.dispose(); shade.dispose(); } };
}

/** Where the camera looks as it stands now (its picture is drawn after this): from its turn, so that nothing is worked out twice in a frame. */
export function gazeOf(c: Camera): Gaze {
  const t = Math.tan(c.fov / 2), wide = c.getEngine().getAspectRatio(c), flat = c.fovMode === Camera.FOVMODE_HORIZONTAL_FIXED, q = c as Camera & { rotation?: Vector3; rotationQuaternion?: unknown };
  let yaw: number, pitch: number;
  if (q.rotation && !q.rotationQuaternion && !c.parent) { yaw = q.rotation.y; pitch = q.rotation.x; } else { const v = c.getViewMatrix(true).m; yaw = Math.atan2(v[2], v[10]); pitch = Math.asin(Math.max(-1, Math.min(1, v[6]))); }
  return { yaw, half: gazeHalf(pitch, flat ? t / wide : t, flat ? t : t * wide) };
}
/** A yard or a house is drawn in patches this wide (m), those in the picture. [TUNE] */
const PATCH_M = 8;
/** On a phone the soft shade under a home's things is not drawn further off than this (m). [TUNE] */
const SHADE_M = 45;
/** A lighter look of the same thing for further off (lighter.ts): `ready()` does a little of the work and says when `make()` may be asked. */
export interface Lights { past: readonly number[]; looks: ReadonlyArray<{ ready(): boolean; make(): Layer }> }
export interface LayersView {
  root: TransformNode; tris(): number;
  draw(g: HomeGeometry, inside?: boolean, lights?: Lights): void;
  /** On a phone: the eye is here now, so only what faces it is drawn (sides.ts). Never called: everything is, as before. */
  look(x: number, y: number, z: number, gaze?: Gaze | null): void;
  /** one of its three put away or back, until the next draw */
  show(what: 'solid' | 'glow' | 'shade', on: boolean): void; dispose(): void;
}
/** At most three meshes from ready layers: draw() replaces what was there. */
export function layersView(scene: Scene, skin: HomeSkin, phone: boolean, name: string): LayersView {
  const root = new TransformNode(`${name}_root`, scene), eye = new Vector3(), dir = new Vector3(), inv = new Matrix();
  let now: Mesh[] = [], tris = 0, solid: Mesh | null = null, own: Layer | null = null, looks: Array<Map<string, Layer>> = [], at: Bounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }, lights: Lights | null = null, row: Row | null = null, soft = true;
  const clear = (): void => { for (const m of now) m.dispose(); now = []; solid = null; own = null; looks = []; lights = null; row = null; soft = true; };
  const add = (k: 'solid' | 'glow' | 'shade', l: Layer, inside: boolean): Mesh | null => {
    const m = toMesh(`${k === 'solid' && !phone && !inside ? '' : 'venue_props_'}${name}_${k}`, l, scene);
    if (!m) return null;
    m.material = skin[k]; m.parent = root; if (k === 'shade') m.hasVertexAlpha = true;
    if (k === 'solid' && !phone && !inside) m.receiveShadows = true;
    m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
    now.push(m); return m;
  };
  return {
    root, tris: () => (solid && row ? tris - (own?.tris ?? 0) + (solid.isVisible ? solid.getTotalIndices() / 3 : 0) : tris),
    draw(g, inside = false, l) {
      clear();
      tris = g.solid.tris + g.glow.tris + g.shade.tris;
      for (const k of ['solid', 'glow', 'shade'] as const) { const m = add(k, g[k], inside); if (k === 'solid' && m && phone && !inside) { solid = m; own = g.solid; lights = l ?? null; } }
    },
    look(x, y, z, gaze = null) {
      if (!solid || !own) return;
      if (!row) root.computeWorldMatrix(true).invertToRef(inv);   // it stands where it was drawn
      Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, inv, eye);
      const next = lights?.looks[looks.length - 1]; if (row) { const on = awayFrom(at, eye.x, eye.z) < SHADE_M; if (on !== soft) { soft = on; for (const m of now) if (m.name.endsWith('_shade')) m.isVisible = on; } }
      let fresh = !row;
      if (!looks.length) { looks = [patches(own, PATCH_M)]; at = boundsOf(own); } else if (next && awayFrom(at, eye.x, eye.z) > lights!.past[0] - 8 && next.ready()) { looks = [...looks, patches(next.make(), PATCH_M, [...looks[0].keys()])]; fresh = true; }
      if (fresh) {
        row = new Row([...looks[0]].map(([k, L]) => ({ looks: looks.map((q) => sided(q.get(k)!)), at: boundsOf(L) })), { sides: true, past: lights?.past ?? [] });
        const seen = solid.visibility; now = now.filter((m) => m !== solid); solid.dispose(); solid = add('solid', Object.assign(new Layer(), { pos: row.all.pos, nrm: row.all.nrm, uv: row.all.uv, col: row.all.col, idx: [0, 0, 0] }), false)!; solid.visibility = seen;
      }
      if (gaze) { Vector3.TransformNormalFromFloatsToRef(Math.sin(gaze.yaw), 0, Math.cos(gaze.yaw), inv, dir); gaze = { yaw: Math.atan2(dir.x, dir.z), half: gaze.half }; }
      const idx = row!.look(eye.x, eye.y, eye.z, gaze); if (!idx) return;
      solid.isVisible = idx.length > 0; if (idx.length) solid.setIndices(idx, row!.all.pos.length / 3, true);
    },
    show(what, v) { for (const m of now) if (m.name.endsWith(`_${what}`)) m.isVisible = v; },
    dispose() { clear(); root.dispose(); },
  };
}
export interface RowView { tris(): number; /** the eye is here now */ look(x: number, y: number, z: number, gaze: Gaze | null): void; dispose(): void }
/** A row of buildings' solid part as one mesh that is given only the triangles worth drawing from where you are (sides.ts). */
export function rowView(scene: Scene, skin: HomeSkin, phone: boolean, name: string, parent: TransformNode, row: Row, x: number, y: number, z: number, kind: 'solid' | 'glow' = 'solid'): RowView {
  const m = new Mesh(`${phone ? 'venue_props_' : ''}${name}_${kind}`, scene), v = new VertexData(), a = row.all;
  v.positions = a.pos; v.normals = a.nrm; v.uvs = a.uv; v.colors = a.col; v.indices = row.look(x, y, z)!;
  v.applyToMesh(m, true);
  m.isPickable = false; m.metadata = { felNoFade: true }; m.material = skin[kind]; m.parent = parent; if (!phone && kind === 'solid') m.receiveShadows = true;
  m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
  return { tris: () => (m.isVisible ? m.getTotalIndices() / 3 : 0), look(ex, ey, ez, gaze) { const idx = row.look(ex, ey, ez, gaze); if (!idx) return; m.isVisible = idx.length > 0; if (idx.length) m.setIndices(idx, a.pos.length / 3, true); }, dispose() { m.dispose(); } };
}
/** Past each of these from its walls (m) a phone draws a building with the next lighter copy of the kit, and how light those are. [TUNE] */
export const PHONE_PAST_M = [26, 55] as const, PHONE_LIGHTER = [{ cell: 0.12, drop: 0.25 }, { cell: 0.3, drop: 0.9, thin: 0.11 }] as const;
const lighterOf = new WeakMap<Kit, Array<ReturnType<typeof lighterKit>>>();
export function phoneKits(kit: Kit): Array<ReturnType<typeof lighterKit>> { let l = lighterOf.get(kit); if (!l) lighterOf.set(kit, (l = PHONE_LIGHTER.map((o) => lighterKit(kit, o)))); return l; }
export interface HomeView { root: TransformNode; tris(): number; draw(d: BuildDoc, look: BuildLook): void; look(x: number, y: number, z: number, gaze?: Gaze | null): void; dispose(): void }
/** A place a home can be drawn at. */
export function homeView(scene: Scene, kit: Kit, skin: HomeSkin, phone: boolean, name: string): HomeView {
  const v = layersView(scene, skin, phone, name);
  return { root: v.root, tris: v.tris, draw: (d, look) => v.draw(buildHome(d, kit, look), look.mode === 'inside', phone && look.mode === 'yard' ? { past: PHONE_PAST_M, looks: phoneKits(kit).map((k) => ({ ready: () => !k.next(), make: () => buildHome(d, k, look).solid })) } : undefined), look: v.look, dispose: v.dispose };
}

export interface HeldView { root: TransformNode; draw(g: HomeGeometry): void; clear(): void; dispose(): void }
/** What is in your hand while you build: on its own node, so it moves without being rebuilt. */
export function heldView(scene: Scene, skin: HomeSkin, parent: TransformNode): HeldView {
  const root = new TransformNode('home_held_root', scene); root.parent = parent;
  let now: Mesh[] = [];
  const clear = (): void => { for (const m of now) m.dispose(); now = []; };
  return {
    root, clear,
    draw(g) { clear(); for (const k of ['solid', 'glow'] as const) { const m = toMesh(`venue_props_home_held_${k}`, g[k], scene); if (m) { m.material = skin[k]; m.parent = root; now.push(m); } } },
    dispose() { clear(); root.dispose(); },
  };
}

export interface MarkerView { set(m: { x: number; z: number; w: number; d: number; y: number; ok: boolean } | null): void; dispose(): void }
/** The marker on the floor: a frame round the place, green where it fits; red, with a cross through it, where it does not. */
export function markerView(scene: Scene, parent: TransformNode): MarkerView {
  const mat = new StandardMaterial('home_marker_mat', scene); mat.disableLighting = true; mat.emissiveColor = Color3.White(); mat.specularColor = Color3.Black(); mat.backFaceCulling = false;
  let mesh: Mesh | null = null, key = '';
  return {
    set(m) {
      const k = m ? [m.w, m.d, m.ok].join() : '';
      if (k !== key) {
        mesh?.dispose(); mesh = null; key = k;
        if (m) {
          const l = { pos: [] as number[], nrm: [] as number[], col: [] as number[], idx: [] as number[] }, c = m.ok ? [0.29, 0.87, 0.5] : [0.97, 0.36, 0.33], w = m.w / 2 + 0.08, d = m.d / 2 + 0.08, t = 0.07;
          const quad = (p: Array<[number, number]>, a: number) => { const b = l.pos.length / 3; for (const [x, z] of p) { l.pos.push(x, 0, z); l.nrm.push(0, 1, 0); l.col.push(c[0], c[1], c[2], a); } l.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
          const bar = (x0: number, z0: number, x1: number, z1: number, a: number) => { const n = Math.hypot(x1 - x0, z1 - z0) || 1, ox = (-(z1 - z0) / n) * t, oz = ((x1 - x0) / n) * t; quad([[x0 - ox, z0 - oz], [x1 - ox, z1 - oz], [x1 + ox, z1 + oz], [x0 + ox, z0 + oz]], a); };
          quad([[-w, -d], [w, -d], [w, d], [-w, d]], 0.24);
          bar(-w, -d, w, -d, 1); bar(w, -d, w, d, 1); bar(w, d, -w, d, 1); bar(-w, d, -w, -d, 1);
          if (!m.ok) { bar(-w, -d, w, d, 1); bar(w, -d, -w, d, 1); }
          const v = new VertexData(); v.positions = l.pos; v.normals = l.nrm; v.colors = l.col; v.indices = l.idx;
          mesh = new Mesh('venue_props_home_marker', scene); v.applyToMesh(mesh); mesh.hasVertexAlpha = true; mesh.material = mat; mesh.parent = parent; mesh.isPickable = false; mesh.renderingGroupId = 0;
        }
      }
      if (mesh && m) mesh.position.set(m.x, m.y + 0.09, m.z);
    },
    dispose() { mesh?.dispose(); mat.dispose(); },
  };
}
