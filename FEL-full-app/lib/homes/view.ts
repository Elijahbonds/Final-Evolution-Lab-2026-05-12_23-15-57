/**
 * HOMES AND BUILDINGS, drawn (lane/homes-cities): the kit and its sheet loaded once a page, and a home as at most three meshes
 * (build.ts), rebuilt whole when it changes. Names start with `venue_props_` on a phone, so the light rig casts no shadow map from them
 * there (scene/LightRig NEVER_CAST; the soft patches of the shade mesh stand in); on a computer the house casts and receives.
 */
import { Color3, Constants, Mesh, StandardMaterial, Texture, TransformNode, VertexData, type Scene } from '@babylonjs/core';
import { buildHome, type BuildLook, type HomeGeometry, type Layer } from './build';
import type { BuildDoc } from './doc';
import { readKit, type Kit } from './kitFile';
import type { Gaze, Row } from './sides';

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

export interface LayersView { root: TransformNode; tris(): number; draw(g: HomeGeometry, inside?: boolean): void; /** one of its three put away or back, until the next draw */ show(what: 'solid' | 'glow' | 'shade', on: boolean): void; dispose(): void }
/** At most three meshes from ready layers: draw() replaces what was there. */
export function layersView(scene: Scene, skin: HomeSkin, phone: boolean, name: string): LayersView {
  const root = new TransformNode(`${name}_root`, scene);
  let now: Mesh[] = [], tris = 0;
  const clear = (): void => { for (const m of now) m.dispose(); now = []; };
  return {
    root, tris: () => tris,
    draw(g, inside = false) {
      clear();
      tris = g.solid.tris + g.glow.tris + g.shade.tris;
      for (const k of ['solid', 'glow', 'shade'] as const) {
        const m = toMesh(`${k === 'solid' && !phone && !inside ? '' : 'venue_props_'}${name}_${k}`, g[k], scene);
        if (!m) continue;
        m.material = skin[k]; m.parent = root; if (k === 'shade') m.hasVertexAlpha = true;
        if (k === 'solid' && !phone && !inside) m.receiveShadows = true;
        m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
        now.push(m);
      }
    },
    show(what, v) { for (const m of now) if (m.name.endsWith(`_${what}`)) m.isVisible = v; },
    dispose() { clear(); root.dispose(); },
  };
}
export interface RowView { tris(): number; /** the eye is here now */ look(x: number, y: number, z: number, gaze: Gaze | null): void; dispose(): void }
/** A row of buildings' solid part as one mesh that is given only the triangles worth drawing from where you are (sides.ts). */
export function rowView(scene: Scene, skin: HomeSkin, phone: boolean, name: string, parent: TransformNode, row: Row, x: number, y: number, z: number): RowView {
  const m = new Mesh(`${phone ? 'venue_props_' : ''}${name}_solid`, scene), v = new VertexData(), a = row.all;
  v.positions = a.pos; v.normals = a.nrm; v.uvs = a.uv; v.colors = a.col; v.indices = row.look(x, y, z)!;
  v.applyToMesh(m, true);
  m.isPickable = false; m.metadata = { felNoFade: true }; m.material = skin.solid; m.parent = parent; if (!phone) m.receiveShadows = true;
  m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true;
  return { tris: () => (m.isVisible ? m.getTotalIndices() / 3 : 0), look(ex, ey, ez, gaze) { const idx = row.look(ex, ey, ez, gaze); if (!idx) return; m.isVisible = idx.length > 0; if (idx.length) m.setIndices(idx, a.pos.length / 3, true); }, dispose() { m.dispose(); } };
}
export interface HomeView { root: TransformNode; tris(): number; draw(d: BuildDoc, look: BuildLook): void; dispose(): void }
/** A place a home can be drawn at. */
export function homeView(scene: Scene, kit: Kit, skin: HomeSkin, phone: boolean, name: string): HomeView {
  const v = layersView(scene, skin, phone, name);
  return { root: v.root, tris: v.tris, draw: (d, look) => v.draw(buildHome(d, kit, look), look.mode === 'inside'), dispose: v.dispose };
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
