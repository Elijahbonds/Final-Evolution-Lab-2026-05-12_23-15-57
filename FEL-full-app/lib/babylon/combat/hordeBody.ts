// THE HORDE'S BAKED BODY (lane/fight-b, 2026-12-23; the owner: "finish everything that's specced"). An agent of The Hundred is a full
// roster body: skin, hair, eyes, top, shorts, shoes, soles and dealt accessories, each its own mesh and material, so on a phone it cost
// 13-15 draws in the picture (each part, and its ink twice) and up to five in the shadow map. Ten of them are the whole of the horde's
// overrun of its phone row (docs/FEEL-PANEL.md "fight-perf"). This draws a body as ONE mesh on the SAME skeleton with one material
// shared by every baked body:
//
//   geometry   every shown part's vertices, joined, in the skin's bind space, with the bone weights they had. A part on its own twin of
//              the skeleton (bodyMerge.twinOffset) is moved into the body's; a rigid accessory rides the one bone it hangs from. A shape
//              (morph targets) is baked at its present weights. The skin the kit's mask hides stays hidden: only drawn triangles come.
//   colour     each vertex carries its part's own colour: the material's colour times its map, read at the vertex. The maps are compressed
//              (KTX2) or on the GPU only, so each is drawn once into a small target and read back (Babylon GetTextureDataAsync), one read
//              per map for the scene. A print or a face is as sharp as the mesh is dense, which at the horde's distances is a few pixels.
//   ink, edge  the mesh is a skinned child of the body's root like the parts it stands for, so the ink line, the arrival edge (ChiRim) and
//              the light rigs find it by their own rules; its line follows the skin part's, frame by frame.
//   shadow     it casts in the parts' place, one draw, as a mover.
//
// The parts are never disposed: hidden from the camera (layerMask 0, bodyMerge's way) and out of the shadow map, so a body can go back to
// them (`fullNear`) in one frame, on the same skeleton and pose. Nothing here reads or writes a fight number, a hitbox, a clock or a clip.
// Phone tier only, behind perf.hordeBakedBody (0 = nothing is built).
import {
  BoundingInfo, Color3, Matrix, Mesh, PBRMaterial, Vector3, VertexBuffer, VertexData,
  type AbstractMesh, type BaseTexture, type Nullable, type Scene, type Skeleton, type TransformNode,
} from '@babylonjs/core';
import { GetTextureDataAsync } from '@babylonjs/core/Misc/textureTools';
import { twinOffset } from '../core/bodyMerge';

/** A map is read back at this many pixels a side (TUNED, new): finer than the bodies' vertices, and small enough to read in one go. */
export const BAKE_MAP_PX = 256;
/** The parts' state is looked at every frame for this many frames after a body is dressed (its garments are fitted in them), then every
 *  WATCH_EVERY frames. */
export const WATCH_FRAMES = 240;
export const WATCH_EVERY = 12;

export interface BakedChar { root: TransformNode; skeleton: Skeleton; meshes: AbstractMesh[] }
type ShadowGen = { addShadowCaster(m: AbstractMesh, kids?: boolean): unknown; removeShadowCaster(m: AbstractMesh, kids?: boolean): unknown; getShadowMap?(): { renderList: AbstractMesh[] | null } | null };
type AnyMat = { uniqueId: number; name: string; alpha: number; albedoColor?: Color3; diffuseColor?: Color3; emissiveColor?: Color3; albedoTexture?: BaseTexture | null; diffuseTexture?: BaseTexture | null; metadata?: unknown };

/** Pure: sRGB 0..1 → linear, as the shader's toLinearSpace. */
export const toLinear = (c: number): number => Math.pow(Math.max(0, c), 2.2);

/** A map's pixels as linear colour, bilinear at (u, v) with repeat. Pure. `srgb`: the bytes are sRGB (else already linear). */
export function sampleMap(px: ArrayLike<number>, w: number, h: number, u: number, v: number, srgb: boolean, out: [number, number, number]): void {
  const x = (u - Math.floor(u)) * w - 0.5, y = (v - Math.floor(v)) * h - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  let r = 0, g = 0, b = 0;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const k = ((((y0 + j) % h) + h) % h * w + (((x0 + i) % w) + w) % w) * 4, t = (i ? fx : 1 - fx) * (j ? fy : 1 - fy);
    r += px[k] * t; g += px[k + 1] * t; b += px[k + 2] * t;
  }
  out[0] = r / 255; out[1] = g / 255; out[2] = b / 255;
  if (srgb) { out[0] = toLinear(out[0]); out[1] = toLinear(out[1]); out[2] = toLinear(out[2]); }
}

/** One part's place in the baked mesh: which of its vertices came, and where they start. */
interface Range { part: Mesh; at: number; src: Uint32Array }
export interface BakedGeometry { data: VertexData; ranges: Range[]; indices32: boolean }

/** Is this a piece of the body the bake stands for? Skinned parts and the accessories hung from its bones; nothing else under the root. */
export function isBodyPart(m: AbstractMesh): m is Mesh {
  if (!(m instanceof Mesh) || (m.metadata as { felHordeBody?: boolean; felMergedBody?: boolean } | null)?.felHordeBody || (m.metadata as { felMergedBody?: boolean } | null)?.felMergedBody) return false;
  return !!m.skeleton || m.name.startsWith('acc_');
}
/** Does the body draw this part now (its own switches, never the layer mask, which is ours)? */
const shown = (m: Mesh): boolean => !m.isDisposed() && m.isEnabled() && m.isVisible && m.visibility > 0 && m.getTotalVertices() > 0 && m.getTotalIndices() > 0;
/** A see-through card (the brows, the lashes): it has no solid colour to carry, and is a pixel at the horde's distances. */
const solid = (m: Mesh): boolean => !(m.metadata as { felNoInk?: boolean } | null)?.felNoInk && !(m.material as { needAlphaBlending?(): boolean } | null)?.needAlphaBlending?.();

/** The bone whose node this mesh hangs from (at any depth), or -1. */
function boneAbove(m: AbstractMesh, sk: Skeleton): number {
  for (let n = m.parent; n; n = n.parent) { const i = sk.bones.findIndex((b) => b.getTransformNode() === n); if (i >= 0) return i; }
  return -1;
}

/**
 * Join a body's shown parts into one skinned mesh's data in `body`'s bind space (`body` is the biggest skinned part on `sk`). Null when
 * nothing can be joined. The colour buffer comes back white: paint() fills it.
 */
export function joinBody(parts: readonly Mesh[], body: Mesh, sk: Skeleton): BakedGeometry | null {
  body.computeWorldMatrix(true); sk.prepare(true);
  const F = sk.getTransformMatrices(body);
  const picked: { m: Mesh; x: Matrix | null; bone: number; used: Uint32Array; to: Int32Array; idx: ArrayLike<number>; flip: boolean }[] = [];
  let verts = 0, tris = 0;
  for (const m of parts) {
    const idx = m.getIndices(); if (!idx || !m.getVerticesData(VertexBuffer.PositionKind)) continue;
    let x: Matrix | null = null, bone = -1;
    if (m.skeleton) {
      x = twinOffset(m.skeleton, sk); if (!x) continue;
      if (x.isIdentity()) x = null;
    } else {
      bone = boneAbove(m, sk); if (bone < 0) continue;
      const bind = Matrix.FromArray(F, bone * 16).multiply(body.getWorldMatrix());   // the bone's bind space → the world, now
      x = m.computeWorldMatrix(true).multiply(Matrix.Invert(bind));
    }
    const to = new Int32Array(m.getTotalVertices()).fill(-1); const used: number[] = [];
    const sm = m.subMeshes?.length === 1 ? m.subMeshes[0] : null, i0 = sm ? sm.indexStart : 0, i1 = sm ? sm.indexStart + sm.indexCount : idx.length;
    for (let i = i0; i < i1; i++) if (to[idx[i]] < 0) { to[idx[i]] = used.length; used.push(idx[i]); }
    if (!used.length) continue;
    picked.push({ m, x, bone, used: Uint32Array.from(used), to, idx: i0 === 0 && i1 === idx.length ? idx : Array.prototype.slice.call(idx, i0, i1), flip: !!x && x.determinant() < 0 });
    verts += used.length; tris += i1 - i0;
  }
  if (!picked.length) return null;
  const P = new Float32Array(verts * 3), N = new Float32Array(verts * 3), MI = new Float32Array(verts * 4), MW = new Float32Array(verts * 4), C = new Float32Array(verts * 4).fill(1);
  const I = verts > 65535 ? new Uint32Array(tris) : new Uint16Array(tris);
  const ranges: Range[] = []; const p = new Vector3(), n = new Vector3(), q = new Vector3();
  let at = 0, it = 0;
  for (const { m, x, bone, used, to, idx, flip } of picked) {
    const sp = m.getVerticesData(VertexBuffer.PositionKind)!, sn = m.getVerticesData(VertexBuffer.NormalKind);
    const mi = bone < 0 ? m.getVerticesData(VertexBuffer.MatricesIndicesKind)! : null, mw = bone < 0 ? m.getVerticesData(VertexBuffer.MatricesWeightsKind)! : null;
    const shapes: { d: ArrayLike<number>; dn: ArrayLike<number> | null; w: number }[] = [];
    const mtm = m.morphTargetManager;
    if (mtm) for (let k = 0; k < mtm.numTargets; k++) { const t = mtm.getTarget(k), d = t.getPositions(); if (d && Math.abs(t.influence) > 1e-4) shapes.push({ d, dn: t.getNormals(), w: t.influence }); }
    for (let k = 0; k < used.length; k++) {
      const v = used[k], o = at + k;
      p.set(sp[v * 3], sp[v * 3 + 1], sp[v * 3 + 2]); if (sn) n.set(sn[v * 3], sn[v * 3 + 1], sn[v * 3 + 2]); else n.set(0, 1, 0);
      for (const s of shapes) {
        p.x += (s.d[v * 3] - sp[v * 3]) * s.w; p.y += (s.d[v * 3 + 1] - sp[v * 3 + 1]) * s.w; p.z += (s.d[v * 3 + 2] - sp[v * 3 + 2]) * s.w;
        if (s.dn && sn) { n.x += (s.dn[v * 3] - sn[v * 3]) * s.w; n.y += (s.dn[v * 3 + 1] - sn[v * 3 + 1]) * s.w; n.z += (s.dn[v * 3 + 2] - sn[v * 3 + 2]) * s.w; }
      }
      if (x) { Vector3.TransformCoordinatesToRef(p, x, q); p.copyFrom(q); Vector3.TransformNormalToRef(n, x, q); n.copyFrom(q); }
      n.normalize();
      P[o * 3] = p.x; P[o * 3 + 1] = p.y; P[o * 3 + 2] = p.z; N[o * 3] = n.x; N[o * 3 + 1] = n.y; N[o * 3 + 2] = n.z;
      if (mi && mw) for (let c = 0; c < 4; c++) { MI[o * 4 + c] = mi[v * 4 + c]; MW[o * 4 + c] = mw[v * 4 + c]; }
      else { MI[o * 4] = bone; MW[o * 4] = 1; }
    }
    for (let i = 0; i < idx.length; i += 3) { I[it++] = at + to[idx[i]]; I[it++] = at + to[idx[i + (flip ? 2 : 1)]]; I[it++] = at + to[idx[i + (flip ? 1 : 2)]]; }
    ranges.push({ part: m, at, src: used }); at += used.length;
  }
  const data = new VertexData(); data.positions = P; data.normals = N; data.matricesIndices = MI; data.matricesWeights = MW; data.colors = C; data.indices = I as unknown as number[];
  return { data, ranges, indices32: verts > 65535 };
}

interface MapPixels { px: Uint8Array; srgb: boolean }
/** The scene's read-back maps (by GPU texture: ten bodies on six files share theirs). */
class MapReader {
  private done = new Map<number, MapPixels | null>();
  private asked = new Set<number>();
  /** Bumped whenever a map lands, so a body painted without it is painted again. */
  version = 0;
  get(t: BaseTexture | null | undefined): MapPixels | null | undefined {
    if (!t) return null;
    const it = t.getInternalTexture(); if (!it) return undefined;
    const id = it.uniqueId, have = this.done.get(id); if (have !== undefined) return have;
    if (!this.asked.has(id)) {
      this.asked.add(id);
      GetTextureDataAsync(t, BAKE_MAP_PX, BAKE_MAP_PX).then((px) => {
        this.done.set(id, { px, srgb: !(it as { _useSRGBBuffer?: boolean })._useSRGBBuffer }); this.version++;
      }, (e) => { this.done.set(id, null); this.version++; console.warn(`[FEL-HORDE] a map could not be read, its part keeps a flat colour: ${String((e as Error)?.message ?? e).slice(0, 120)}`); });
    }
    return undefined;
  }
}

/** While its map is on its way (a few frames, the body still materialising) a part wears this in its map's place: mid, not white. */
const WAIT_TINT = 0.35;
/** The light rig gives every material a glow of 6% of its own colour. One material cannot carry each part's, and white's 6% greyed the dark kits
 *  (measured: a brown shirt's blue 6 read 38), so the bake glows not at all and each part's own glow goes into its colour, at this share [new number]. */
const FLOOR_SHARE = 0.5;
/** Paint each part's colour into the baked colours. Returns true when every map it needs has been read. */
export function paint(geo: BakedGeometry, colors: Float32Array, maps: { get(t: BaseTexture | null | undefined): MapPixels | null | undefined }): boolean {
  let whole = true; const c: [number, number, number] = [1, 1, 1];
  for (const r of geo.ranges) {
    const mat = r.part.material as unknown as AnyMat | null; const base = mat?.albedoColor ?? mat?.diffuseColor ?? null;
    const br = base ? base.r : 0.5, bg = base ? base.g : 0.5, bb = base ? base.b : 0.5;
    const tex = mat?.albedoTexture ?? mat?.diffuseTexture ?? null; const e = mat?.emissiveColor, er = e ? e.r * FLOOR_SHARE : 0, eg = e ? e.g * FLOOR_SHARE : 0, eb = e ? e.b * FLOOR_SHARE : 0;
    const map = maps.get(tex); if (map === undefined) whole = false;
    const uv = map && tex ? r.part.getVerticesData(tex.coordinatesIndex === 1 ? VertexBuffer.UV2Kind : VertexBuffer.UVKind) : null;
    const tm = map && tex && uv ? tex.getTextureMatrix()?.m ?? null : null;
    const own = r.part.useVertexColors ? r.part.getVerticesData(VertexBuffer.ColorKind) : null; const os = own ? r.part.getVertexBuffer(VertexBuffer.ColorKind)!.getSize() : 4;
    c[0] = c[1] = c[2] = map === undefined ? WAIT_TINT : 1;
    for (let k = 0; k < r.src.length; k++) {
      const v = r.src[k], o = (r.at + k) * 4;
      if (map && uv) {
        const u0 = uv[v * 2], v0 = uv[v * 2 + 1];
        sampleMap(map.px, BAKE_MAP_PX, BAKE_MAP_PX, tm ? u0 * tm[0] + v0 * tm[4] + tm[8] : u0, tm ? u0 * tm[1] + v0 * tm[5] + tm[9] : v0, map.srgb, c);
      }
      colors[o] = er + c[0] * br * (own ? own[v * os] : 1); colors[o + 1] = eg + c[1] * bg * (own ? own[v * os + 1] : 1); colors[o + 2] = eb + c[2] * bb * (own ? own[v * os + 2] : 1); colors[o + 3] = 1;
    }
  }
  return whole;
}

export interface HordeBakeStats { bodies: number; baked: number; full: number; builds: number; paints: number; verts: number; buildMs: number }
export interface HordeBodies {
  /** Draw this body baked from now on. `cast` false: it never casts (the ring's onlookers on a phone). Call it before the body is shown. */
  add(char: BakedChar, o?: { cast?: boolean }): void;
  /** The body changed clothes (a reused rig): painted again now. */
  dress(char: BakedChar): void;
  stats(): HordeBakeStats;
  /** For the probes: force every body to its parts (true), to the bake (false), or back to the rule (null). */
  force(full: boolean | null): void;
  dispose(): void;
}
interface Agent {
  char: BakedChar; body: Mesh; parts: Mesh[]; masks: Map<Mesh, number>; geo: BakedGeometry | null; mesh: Mesh | null; colors: Float32Array;
  cast: boolean; full: boolean; whole: boolean; mapsAt: number; sigG: number; sigM: number; age: number;
}

const shadowGen = (scene: Scene): ShadowGen | null => ((scene.getLightByName('fel_sun') as unknown as { getShadowGenerator?(): ShadowGen | null } | null)?.getShadowGenerator?.() ?? null);
let seq = 0;
const ids = new WeakMap<object, number>(); let nextId = 1;
/** An object's own number (a buffer's array, so a replaced one is seen; bodyMerge's way). */
const idOf = (x: unknown): number => { if (!x || typeof x !== 'object') return 0; let i = ids.get(x); if (!i) { i = nextId++; ids.set(x, i); } return i; };

/** `fullNear`: how many of the bodies nearest `focus` keep their parts (0: every body is baked). Read once a frame. */
export function mountHordeBodies(scene: Scene, o: { focus?: () => { x: number; z: number } | null; fullNear?: () => number } = {}): HordeBodies {
  const agents: Agent[] = []; const maps = new MapReader();
  let mat: PBRMaterial | null = null, builds = 0, paints = 0, buildMs = 0, frame = 0, forced: boolean | null = null;

  /** The one material: a matt cloth-and-skin surface, white, so the vertex colours are the colours. Its light set-up is the skin part's. */
  const material = (like: Mesh): PBRMaterial => {
    if (mat) return mat;
    const m = new PBRMaterial('horde_baked', scene), src = like.material as PBRMaterial | null;
    m.albedoColor = Color3.White(); m.metallic = 0; m.roughness = 0.8; m.specularIntensity = 0.7;   // [new] between the skin's 0.58 and the cloth's 0.9
    m.emissiveColor = new Color3(1e-4, 1e-4, 1e-4);   // not 0: the light rig lifts a black glow to 6% of white (paint, FLOOR_SHARE)
    m.backFaceCulling = false; m.twoSidedLighting = true;   // the garments are open shells
    if (src instanceof PBRMaterial) { m.maxSimultaneousLights = src.maxSimultaneousLights; m.environmentIntensity = src.environmentIntensity; m.directIntensity = src.directIntensity; m.usePhysicalLightFalloff = src.usePhysicalLightFalloff; }
    m.metadata = { felShaded: true };   // the ink pass leaves its roughness alone (AnimeInk.inkCharacter)
    return (mat = m);
  };
  const partsOf = (char: BakedChar): Mesh[] => char.root.getChildMeshes(false).filter(isBodyPart);

  // what the parts are now: their shapes (geometry, indices, shown, morph weights) and their materials
  const sigs = (a: Agent): [number, number] => {
    let g = a.parts.length, m = 7;
    for (const p of a.parts) {
      if (p.isDisposed()) { g = (Math.imul(g, 31) + 5) | 0; continue; }
      const vb = p.getVertexBuffer(VertexBuffer.PositionKind);
      g = (Math.imul(g, 31) + idOf(vb?.getData()) * 5 + (shown(p) ? 1 : 0) + p.getTotalIndices() * 3 + idOf(p.geometry) * 7 + idOf(p.geometry?.getIndexBuffer()) * 13) | 0;
      const mtm = p.morphTargetManager; if (mtm) for (let k = 0; k < mtm.numTargets; k++) g = (Math.imul(g, 31) + Math.round(mtm.getTarget(k).influence * 1000)) | 0;
      m = (Math.imul(m, 31) + (p.material?.uniqueId ?? 0)) | 0;
    }
    return [g, m];
  };
  const build = (a: Agent): void => {
    const t0 = performance.now();
    a.geo = joinBody(a.parts.filter((p) => shown(p) && solid(p)), a.body, a.char.skeleton);
    if (!a.geo) return;
    a.colors = a.geo.data.colors as Float32Array;
    let mesh = a.mesh;
    if (!mesh) {
      mesh = a.mesh = new Mesh(`horde_body_${++seq}`, scene);
      mesh.metadata = { felHordeBody: true };
      mesh.isPickable = false;
      mesh.parent = a.body.parent; mesh.position.copyFrom(a.body.position); mesh.scaling.copyFrom(a.body.scaling);
      if (a.body.rotationQuaternion) mesh.rotationQuaternion = a.body.rotationQuaternion.clone(); else mesh.rotation.copyFrom(a.body.rotation);
      mesh.skeleton = a.char.skeleton; mesh.numBoneInfluencers = 4; mesh.computeBonesUsingShaders = a.body.computeBonesUsingShaders;
      mesh.receiveShadows = a.body.receiveShadows; mesh.material = material(a.body); mesh.useVertexColors = true; mesh.hasVertexAlpha = false;
      mesh.sideOrientation = a.body.sideOrientation; mesh.alwaysSelectAsActiveMesh = a.body.alwaysSelectAsActiveMesh;
      mesh.renderOutline = a.body.renderOutline; mesh.outlineWidth = a.body.outlineWidth; mesh.outlineColor = a.body.outlineColor.clone();
      mesh.layerMask = 0;
    }
    a.whole = paint(a.geo, a.colors, maps); a.mapsAt = maps.version;
    a.geo.data.applyToMesh(mesh, true);
    // the bounds the parts were culled by: the union of theirs (bind space, as each skinned part's own)
    const lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity);
    for (const r of a.geo.ranges) if (r.part.skeleton) { const b = r.part.getBoundingInfo(); lo.minimizeInPlace(b.minimum); hi.maximizeInPlace(b.maximum); }
    mesh.setBoundingInfo(new BoundingInfo(lo, hi)); mesh.computeWorldMatrix(true);
    builds++; buildMs += performance.now() - t0;
  };
  const repaint = (a: Agent): void => {
    if (!a.geo || !a.mesh) return;
    a.whole = paint(a.geo, a.colors, maps); a.mapsAt = maps.version;
    a.mesh.updateVerticesData(VertexBuffer.ColorKind, a.colors); paints++;
  };
  /** Which of the two is drawn: the parts hidden and out of the map with the bake in their place, or the other way round. */
  const wear = (a: Agent, gen: ShadowGen | null): void => {
    const list = gen?.getShadowMap?.()?.renderList ?? null;
    if (!a.mesh) return;
    for (const p of a.parts) {
      if (p.isDisposed()) continue;
      if (a.full) { const was = a.masks.get(p); if (was !== undefined) { p.layerMask = was; a.masks.delete(p); if (a.cast && p.skeleton && casts(p)) gen?.addShadowCaster(p, false); } }
      else {
        if (p.layerMask !== 0) { a.masks.set(p, p.layerMask); p.layerMask = 0; }
        else if (!a.masks.has(p)) a.masks.set(p, 0x0FFFFFFF);
        if (gen && p.skeleton && inMap(gen, list, p)) gen.removeShadowCaster(p, false);
      }
    }
    a.mesh.layerMask = a.full ? 0 : 0x0FFFFFFF;
    if (gen) { if (!a.full && a.cast) gen.addShadowCaster(a.mesh, false); else gen.removeShadowCaster(a.mesh, false); }
  };
  const casts = (p: Mesh): boolean => !/^(eyes(_|$)|KitSole_)/.test(p.name) && !/\.sock_/.test(p.material?.name ?? '');   // phoneCasters' rule
  const inMap = (_g: ShadowGen, list: AbstractMesh[] | null, p: Mesh): boolean => !list || list.indexOf(p) >= 0;

  const nearest = (n: number): void => {
    const at = o.focus?.() ?? null;
    if (forced !== null) { for (const a of agents) a.full = forced; return; }
    if (n <= 0 || !at) { for (const a of agents) a.full = false; return; }
    const by = agents.filter((a) => a.cast && a.char.root.isEnabled())
      .map((a) => ({ a, d: Math.hypot(a.char.root.position.x - at.x, a.char.root.position.z - at.z) - (a.full ? 0.6 : 0) }))   // [new] 0.6 m of hold, so two bodies side by side do not trade every frame
      .sort((x, y) => x.d - y.d);
    const keep = new Set(by.slice(0, n).map((x) => x.a));
    for (const a of agents) a.full = keep.has(a);
  };

  const step = (): void => {
    frame++;
    if (!agents.length) return;
    nearest(Math.round(o.fullNear?.() ?? 0));
    const gen = shadowGen(scene);
    for (let i = agents.length - 1; i >= 0; i--) {
      const a = agents[i];
      if (a.char.root.isDisposed() || a.body.isDisposed()) { a.mesh?.dispose(); agents.splice(i, 1); continue; }
      if (!a.char.root.isEnabled()) continue;   // parked
      // every part switched off by its owner (the battle royale's far stand-in): the bake goes with them, kept for their return
      if (!a.parts.some((p) => !p.isDisposed() && shown(p))) { if (a.mesh) { a.mesh.isVisible = false; if (gen) gen.removeShadowCaster(a.mesh, false); } continue; }
      if (a.mesh) a.mesh.isVisible = true;
      a.age++;
      if (a.age < WATCH_FRAMES || (frame + i) % WATCH_EVERY === 0) {
        // the shoe's late fold waits for its own first draw (garmentFixes), which a hidden part never has: it is told once a frame
        for (const p of a.parts) if (!a.full && !p.isDisposed() && p.name.startsWith('Kit_shoes_') && p.onBeforeRenderObservable.hasObservers()) p.onBeforeRenderObservable.notifyObservers(p);
        const now = partsOf(a.char); if (now.length !== a.parts.length || now.some((p, k) => p !== a.parts[k])) a.parts = now;
        const [g, m] = sigs(a);
        if (g !== a.sigG) { a.sigG = g; a.sigM = m; build(a); }
        else if (m !== a.sigM) { a.sigM = m; repaint(a); }
      }
      if (!a.whole && a.mapsAt !== maps.version) repaint(a);
      wear(a, gen);
      if (a.mesh && !a.full) { const b = a.body; a.mesh.renderOutline = b.renderOutline; a.mesh.outlineWidth = b.outlineWidth; a.mesh.outlineColor.copyFrom(b.outlineColor); }
    }
  };
  const obs = scene.onBeforeActiveMeshesEvaluationObservable.add(step);
  const handle: HordeBodies = {
    add(char, opt = {}) {
      if (agents.some((a) => a.char === char)) return;
      const parts = partsOf(char), skinned = parts.filter((p) => p.skeleton === char.skeleton);
      if (!skinned.length) return;   // nothing to stand for: the body draws as it was
      const body = skinned.find((p) => /^Body(_c\d+)?$/.test(p.name)) ?? skinned.reduce((x, p) => (p.getTotalVertices() > x.getTotalVertices() ? p : x), skinned[0]);
      const a: Agent = { char, body, parts, masks: new Map(), geo: null, mesh: null, colors: new Float32Array(0), cast: opt.cast !== false, full: false, whole: false, mapsAt: -1, sigG: 0, sigM: 0, age: 0 };
      [a.sigG, a.sigM] = sigs(a);
      build(a); if (!a.mesh) return;
      agents.push(a); wear(a, shadowGen(scene));
    },
    dress(char) { const a = agents.find((x) => x.char === char); if (!a) return; a.age = 0; const [, m] = sigs(a); if (m !== a.sigM) { a.sigM = m; repaint(a); } },
    stats() { return { bodies: agents.length, baked: agents.filter((a) => !a.full).length, full: agents.filter((a) => a.full).length, builds, paints, verts: agents.reduce((n, a) => n + (a.mesh?.getTotalVertices() ?? 0), 0), buildMs: Math.round(buildMs * 10) / 10 }; },
    force(full) { forced = full; },
    dispose() {
      scene.onBeforeActiveMeshesEvaluationObservable.remove(obs);
      for (const a of agents) a.mesh?.dispose();
      agents.length = 0; mat?.dispose(); mat = null;
      const md = scene.metadata as { felHordeBodies?: HordeBodies } | null; if (md?.felHordeBodies === handle) delete md.felHordeBodies;
    },
  };
  ((scene.metadata ??= {}) as { felHordeBodies?: Nullable<HordeBodies> }).felHordeBodies = handle;   // the probes' seam (felCombatFx's shape)
  return handle;
}
