// A TAILORED OUTFIT ON A BODY (2026-12-26, docs/OUTFITS.md §6). The Babylon half of lib/outfits/tailored.ts: the outfit's file
// (cut in Blender by scripts/avatar/outfits/build.py, one per kit body) drawn as ONE skinned mesh with ONE material on the body's
// own skeleton, in place of the outfit's code-built stand-in. Like renderClothes: never in spawn.meshes, never pickable, nothing it
// does moves a bone, disposed with the body's root.
//
// THE FILE is an ordinary skinned GLB (the intake contract, scripts/art/outfitCheck.ts): Kit_<slot>_<id> meshes on the body's 22
// joints, sharing one base / normal / ORM atlas. It is read here directly (the garment-set reader's way), not through the glTF
// loader: the game wants one mesh on the BODY's skeleton, not a second skeleton to keep in step.
// THE COLOURS. The base map is neutral cloth; TEXCOORD_1.x of each vertex names its colour class (lib/outfits/tailored.ts
// TAILORED_CHANNELS) and the player's colour for it is a vertex colour, so a colour change rewrites one buffer.
// THE SKIN UNDER IT is not drawn: the file says where the outfit's open edges are (below the collar, inside the glove's knuckle
// line), measured in the body's rest space, so the rule holds on the phone body's coarser mesh too.
// THE FILE ARRIVES LATER. Until it has, and if it never does, the code-built pieces are drawn exactly as before.
import { BoundingInfo, Mesh, PBRMaterial, Texture, VertexBuffer, VertexData } from '@babylonjs/core';
import type { AbstractMesh, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import type { CreatorDoc } from '../../../creator/look/doc';
import { TAILORED_CHANNELS, tailoredLook, type RGB3, type TailoredLook } from '../../../outfits/tailored';
import { closetTailoredOn } from '../../../outfits/switches';
import type { OutfitBodyKind } from '../../../outfits/types';
/** The tailored cloth's depth bias: constant units only (see the material below). */
export const TAILORED_Z_UNITS = -2;
import { geometryKey, restSkin } from '../paint/surfaceMap';
import { bodyMeshOf } from '../shape/renderShape';
import { clothFieldOf } from './bodyField';

export interface TailoredFile {
  id: string;
  /** rest space, metres */
  positions: Float32Array; normals: Float32Array; uv: Float32Array;
  /** per vertex: an index into TAILORED_CHANNELS */
  channel: Uint8Array;
  joints: Float32Array; weights: Float32Array; jointNames: string[]; indices: Uint32Array;
  /** the skin is not drawn below neckY (or out past neckX, where the arms are) and inside |x| < handX (rest space, metres) */
  hide: { neckY: number; neckX: number; handX: number };
  images: Record<'base' | 'normal' | 'orm', { mime: string; bytes: Uint8Array }>;
}

const NCOMP: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
/** Read a tailored outfit file. Pure: bytes in, arrays out. Throws on anything that is not one. */
export function parseTailored(buf: ArrayBuffer): TailoredFile {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  const jl = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const binOff = 20 + jl + 8, binLen = dv.getUint32(20 + jl, true);
  const info = json.scenes?.[json.scene ?? 0]?.extras?.felOutfit as { id: string; hide: { neckY: number; neckX: number; handX: number }; channels: string[]; local: { scale: number; offset: number[] } } | undefined;
  if (!info?.hide || !info.local) throw new Error('not a tailored outfit (no felOutfit)');
  const read = (i: number): Float32Array => {
    const a = json.accessors[i], n = NCOMP[a.type], bv = json.bufferViews[a.bufferView];
    const base = binOff + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), size = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1;
    const stride = bv.byteStride ?? n * size, out = new Float32Array(a.count * n);
    if (base + (a.count - 1) * stride + n * size > binOff + binLen) throw new Error('accessor past the end');
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
      const o = base + k * stride + c * size;
      out[k * n + c] = a.componentType === 5126 ? dv.getFloat32(o, true) : a.componentType === 5125 ? dv.getUint32(o, true) : a.componentType === 5123 ? dv.getUint16(o, true) : dv.getUint8(o);
    }
    return out;
  };
  const parts: { P: Float32Array; N: Float32Array; UV: Float32Array; C: Float32Array; J: Float32Array; W: Float32Array; I: Float32Array }[] = [];
  let jointNames: string[] = [];
  for (const node of json.nodes as { mesh?: number; skin?: number }[]) {
    if (node.mesh == null || node.skin == null) continue;
    jointNames = (json.skins[node.skin].joints as number[]).map((j) => json.nodes[j].name as string);
    for (const p of json.meshes[node.mesh].primitives) {
      const at = p.attributes;
      parts.push({ P: read(at.POSITION), N: read(at.NORMAL), UV: read(at.TEXCOORD_0), C: read(at.TEXCOORD_1), J: read(at.JOINTS_0), W: read(at.WEIGHTS_0), I: read(p.indices) });
    }
  }
  if (!parts.length) throw new Error('no skinned mesh');
  const nv = parts.reduce((s, p) => s + p.P.length / 3, 0), ni = parts.reduce((s, p) => s + p.I.length, 0);
  const out: TailoredFile = {
    id: info.id, positions: new Float32Array(nv * 3), normals: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), channel: new Uint8Array(nv),
    joints: new Float32Array(nv * 4), weights: new Float32Array(nv * 4), jointNames, indices: new Uint32Array(ni), hide: info.hide, images: {} as TailoredFile['images'],
  };
  // the file's own channel order -> ours (a file with a name we do not know draws it `fixed`)
  const chan = info.channels.map((c) => Math.max(0, (TAILORED_CHANNELS as readonly string[]).indexOf(c) < 0 ? TAILORED_CHANNELS.indexOf('fixed') : (TAILORED_CHANNELS as readonly string[]).indexOf(c)));
  const s = info.local.scale, o = info.local.offset;
  let v0 = 0, i0 = 0;
  for (const p of parts) {
    const n = p.P.length / 3;
    for (let k = 0; k < n; k++) {
      for (let c = 0; c < 3; c++) out.positions[(v0 + k) * 3 + c] = p.P[k * 3 + c] * s + o[c];
      out.channel[v0 + k] = chan[Math.min(chan.length - 1, Math.max(0, Math.floor(p.C[k * 2] * chan.length)))];
    }
    out.normals.set(p.N, v0 * 3); out.uv.set(p.UV, v0 * 2); out.joints.set(p.J, v0 * 4); out.weights.set(p.W, v0 * 4);
    for (let k = 0; k < p.I.length; k++) out.indices[i0 + k] = p.I[k] + v0;
    v0 += n; i0 += p.I.length;
  }
  const tex = json.textures as { name?: string; source: number }[];
  for (const t of tex) {
    const img = json.images[t.source], bv = json.bufferViews[img.bufferView];
    const key = (t.name ?? img.name) as 'base' | 'normal' | 'orm';
    out.images[key] = { mime: img.mimeType, bytes: new Uint8Array(buf, binOff + (bv.byteOffset ?? 0), bv.byteLength) };
  }
  for (const k of ['base', 'normal', 'orm'] as const) if (!out.images[k]) throw new Error(`no ${k} map`);
  return out;
}

/** Which skin vertices the outfit covers (1 = not drawn), from the body's own rest positions. Pure. */
export function tailoredHide(rest: ArrayLike<number>, hide: { neckY: number; neckX: number; handX: number }): Uint8Array {
  const n = Math.floor(rest.length / 3), out = new Uint8Array(n);
  for (let v = 0; v < n; v++) { const ax = Math.abs(rest[v * 3]); out[v] = (rest[v * 3 + 1] < hide.neckY || ax > hide.neckX) && ax < hide.handX ? 1 : 0; }
  return out;
}

/** The vertex colours for a palette: RGBA per vertex. Pure. */
export function tailoredColours(channel: Uint8Array, colours: TailoredLook['colours']): Float32Array {
  const pal: RGB3[] = TAILORED_CHANNELS.map((c) => colours[c]);
  const out = new Float32Array(channel.length * 4);
  for (let v = 0; v < channel.length; v++) { const c = pal[channel[v]] ?? [1, 1, 1]; out[v * 4] = c[0]; out[v * 4 + 1] = c[1]; out[v * 4 + 2] = c[2]; out[v * 4 + 3] = 1; }
  return out;
}

// ── files: fetched and parsed once per URL; a failed file is not asked for again until the page reloads ──
type Loaded = { file: TailoredFile | null; done: boolean; waiters: Set<() => void> };
const files = new Map<string, Loaded>();
/** Tests and probes: hand a parsed file in for a URL (no fetch), or forget everything. */
export function primeTailored(url: string, file: TailoredFile | null): void { files.set(url, { file, done: true, waiters: new Set() }); }
export function resetTailored(): void { files.clear(); hides.clear(); }
function fileFor(url: string, onReady: () => void): TailoredFile | null {
  let l = files.get(url);
  if (!l) {
    l = { file: null, done: false, waiters: new Set() };
    files.set(url, l);
    const entry = l;
    const finish = (f: TailoredFile | null): void => { entry.file = f; entry.done = true; const w = [...entry.waiters]; entry.waiters.clear(); if (f) for (const cb of w) { try { cb(); } catch { /* a body that has gone */ } } };
    if (typeof fetch !== 'function') finish(null);
    else fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`)))).then((b) => finish(parseTailored(b)))
      .catch((e: unknown) => { console.warn(`[FEL-OUTFIT] tailored file ${url} did not load, the built set stays: ${String((e as Error)?.message ?? e).slice(0, 120)}`); finish(null); });
  }
  if (!l.done) l.waiters.add(onReady);
  return l.file;
}

const hides = new Map<string, Uint8Array>();
function hideFor(body: Mesh, url: string, file: TailoredFile): Uint8Array | null {
  const key = `${geometryKey(body)}|${url}`;
  let h = hides.get(key);
  if (!h) { const skin = restSkin(body); if (!skin) return null; h = tailoredHide(skin.P, file.hide); hides.set(key, h); }
  return h;
}

interface State { mesh: Mesh | null; mat: PBRMaterial | null; url: string; colourKey: string; hooked: boolean; textures: Texture[] }
const states = new WeakMap<TransformNode, State>();
/** The tailored mesh on a body (null when it wears none). */
export function tailoredMeshOf(root: TransformNode): Mesh | null { const m = states.get(root)?.mesh ?? null; return m && !m.isDisposed() ? m : null; }
export const isTailoredMesh = (m: { metadata?: unknown } | null | undefined): boolean => !!(m?.metadata as { felTailored?: boolean } | null | undefined)?.felTailored;

function release(st: State): void {
  try { st.mesh?.dispose(false, false); } catch { /* gone with the scene */ }
  try { st.mat?.dispose(false, false); } catch { /* gone with the scene */ }
  for (const t of st.textures) { try { t.dispose(); } catch { /* gone */ } }
  st.mesh = null; st.mat = null; st.textures = []; st.url = ''; st.colourKey = '';
}
function boneSlots(sk: Skeleton): Map<string, number> {
  const m = new Map<string, number>();
  sk.bones.forEach((b, i) => { const k = (b as unknown as { _index?: number })._index; m.set(b.name.replace(/^mixamorig:/, '').replace(/_[a-z]{1,2}\d+$/, ''), k != null && k >= 0 ? k : i); });
  return m;
}
function texture(scene: Scene, img: { mime: string; bytes: Uint8Array }, linear: boolean): Texture {
  const url = URL.createObjectURL(new Blob([img.bytes as unknown as BlobPart], { type: img.mime }));
  const done = (): void => { try { URL.revokeObjectURL(url); } catch { /* nothing to free */ } };
  const t = new Texture(url, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE, done, done, undefined, undefined, undefined, img.mime);
  t.gammaSpace = !linear; t.anisotropicFilteringLevel = 4;
  return t;
}

export interface TailoredPlan { look: TailoredLook; file: TailoredFile; hide: Uint8Array; body: Mesh; url: string }
/**
 * What the body should wear of a tailored outfit RIGHT NOW: null while it wears none, the knob is off, the body cannot take one, or
 * the file has not arrived (then `onReady` is called once when it has, so the caller applies the look again).
 */
export function planTailored(
  spawn: { root: TransformNode; skeleton?: Skeleton | null; meshes?: readonly AbstractMesh[] }, doc: CreatorDoc | null, bodyKind: OutfitBodyKind | null, onReady: () => void,
): TailoredPlan | null {
  if (!bodyKind || !doc?.clothes?.length || spawn.root.isDisposed() || !closetTailoredOn()) return null;
  const look = tailoredLook(doc, bodyKind);
  if (!look) return null;
  const meshes = (spawn.meshes ?? spawn.root.getChildMeshes()).filter((m) => !m.isDisposed());
  const body = bodyMeshOf(meshes);
  if (!body?.skeleton) return null;
  const url = (spawn.root.getScene()?.metadata as { felTier?: string } | undefined)?.felTier === 'mobile' ? look.mobileUrl : look.url;
  const file = fileFor(url, onReady);
  if (!file) return null;
  const slots = boneSlots(body.skeleton);
  if (file.jointNames.some((n) => !slots.has(n))) return null;      // not the 22-bone kit rig
  const hide = hideFor(body, url, file);
  return hide ? { look, file, hide, body, url } : null;
}

/** Draw the plan on the body (or take the tailored mesh off with null). Idempotent; a colour change rewrites one buffer. */
export function syncTailored(spawn: { root: TransformNode; skeleton?: Skeleton | null; meshes?: readonly AbstractMesh[] }, plan: TailoredPlan | null): Mesh | null {
  const root = spawn.root;
  let st = states.get(root);
  if (!plan) { if (st?.mesh) { release(st); root.metadata = { ...(root.metadata ?? {}), felTailored: null }; } return null; }
  const { file, body, look, url } = plan;
  const field = clothFieldOf(body);
  if (!field || !body.skeleton) { if (st?.mesh) release(st); return null; }
  if (!st) { st = { mesh: null, mat: null, url: '', colourKey: '', hooked: false, textures: [] }; states.set(root, st); }
  if (!st.hooked) { st.hooked = true; const s = st; root.onDisposeObservable.addOnce(() => { release(s); states.delete(root); }); }
  const scene = root.getScene();
  const colourKey = JSON.stringify(look.colours);
  if (st.url !== url || !st.mesh || st.mesh.isDisposed()) {
    release(st);
    const mat = new PBRMaterial(`tailored_${root.name}`, scene);
    const base = texture(scene, file.images.base, false), normal = texture(scene, file.images.normal, true), orm = texture(scene, file.images.orm, true);
    mat.albedoTexture = base; mat.bumpTexture = normal; mat.metallicTexture = orm;
    mat.metallic = 1; mat.roughness = 1;
    mat.useRoughnessFromMetallicTextureAlpha = false; mat.useRoughnessFromMetallicTextureGreen = true; mat.useMetallnessFromMetallicTextureBlue = true; mat.useAmbientOcclusionFromMetallicTextureRed = true;
    mat.invertNormalMapX = !scene.useRightHandedSystem; mat.invertNormalMapY = scene.useRightHandedSystem;   // the glTF loader's rule for a file's normal map
    mat.backFaceCulling = false; mat.twoSidedLighting = true;
    // NOT the kit garments' slope-scaled bias (garmentFixes GARMENT_Z_OFFSET as `zOffset`): this cloth is two-sided and has real
    // thickness, and a slope-scaled offset pulls a steep face further forward than a flat one, so the INSIDE of every cuff, hem
    // and fold won the depth test over the outside next to it and drew as black cracked strokes (measured on the Closet stage,
    // which has no ink: strokes with zOffset -4, none with 0). A constant bias does the same job against the skin at a hem.
    mat.zOffset = 0; mat.zOffsetUnits = TAILORED_Z_UNITS;
    mat.metadata = { felTailored: true };
    const mesh = new Mesh(`Tailored_${root.name}`, scene);
    const vd = new VertexData();
    const s = field.local.scale, o = field.local.offset, P = file.positions;
    const pos = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) { pos[i] = (P[i] - o[0]) / s; pos[i + 1] = (P[i + 1] - o[1]) / s; pos[i + 2] = (P[i + 2] - o[2]) / s; }
    const slots = boneSlots(body.skeleton), map = file.jointNames.map((n) => slots.get(n) ?? 0);
    vd.positions = pos; vd.normals = file.normals; vd.uvs = file.uv; vd.indices = file.indices;
    vd.matricesIndices = file.joints.map((j) => map[j] ?? 0); vd.matricesWeights = file.weights;
    vd.applyToMesh(mesh, false);
    mesh.setVerticesData(VertexBuffer.ColorKind, tailoredColours(file.channel, look.colours), true, 4);
    mesh.useVertexColors = true; mesh.hasVertexAlpha = false;
    mesh.skeleton = body.skeleton; mesh.numBoneInfluencers = 4;
    mesh.sideOrientation = body.sideOrientation;   // the body's winding (renderClothes says why)
    mesh.parent = body.parent;
    mesh.position.copyFrom(body.position);
    mesh.rotationQuaternion = body.rotationQuaternion?.clone() ?? null;
    mesh.rotation.copyFrom(body.rotation);
    mesh.scaling.copyFrom(body.scaling);
    mesh.isPickable = false; mesh.checkCollisions = false;
    mesh.receiveShadows = body.receiveShadows; mesh.renderingGroupId = body.renderingGroupId; mesh.layerMask = body.layerMask;
    mesh.material = mat;
    mesh.metadata = { felTailored: true, felNoShapeCache: true };
    const bi = body.getBoundingInfo();
    mesh.setBoundingInfo(new BoundingInfo(bi.minimum.clone(), bi.maximum.clone(), mesh.computeWorldMatrix(true)));
    st.mesh = mesh; st.mat = mat; st.textures = [base, normal, orm]; st.url = url; st.colourKey = colourKey;
  } else if (st.colourKey !== colourKey) {
    st.mesh.updateVerticesData(VertexBuffer.ColorKind, tailoredColours(file.channel, look.colours));
    st.colourKey = colourKey;
  }
  root.metadata = { ...(root.metadata ?? {}), felTailored: { id: file.id, tris: file.indices.length / 3, verts: file.positions.length / 3 } };
  return st.mesh;
}
