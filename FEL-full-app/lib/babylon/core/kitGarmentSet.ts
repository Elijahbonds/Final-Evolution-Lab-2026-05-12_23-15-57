// kitGarmentSet — the Blender-made garments, put into a kit body when it loads (lane/kit-mac-jobs, owner 2026-11-18: "The clothes
// are the biggest eye sore immediately" … "make the clothes appear to be skin tight and not baggy, or more natural").
//
// Two jobs from the owner's art list, built headless from the CC0 MakeHuman garments (docs/SHORTS-BUILD-STEPS.md,
// docs/JERSEY-BUILD-STEPS.md; scripts/avatar/mpfb/onepiece-shorts.py, jersey.py, then fit-outfit.py and kit-fit/graft.ts):
//   · the ONE-PIECE SHORT: one piece of cloth with a real crotch, fitted close to the legs and seat, in place of today's three
//     pieces (a band and two leg tubes that each reach 10 cm into the other leg) — knob `kit.onePieceShorts`;
//   · the NEW JERSEYS: `top_basketball` (the court modes' default top while on) and `top_football` (carried by the body, so the
//     Meshy football pack is no longer fetched) — knob `kit.newJerseys`.
//
// THE FILES. Each is a small "garment set" GLB per body (public/models/kits/sets/), written by graft.ts in the kit body's OWN bind
// space: each mesh's positions and normals are already in the space of the body garment named by its `felKitGarment.target`,
// and its joints are indices into that set's skin, whose joint NAMES map onto the body's bones. No body file changes.
//
// THE SWAP happens once per loaded container (CharacterLibrary.loadContainer), before any spawn is cloned from it, so applyKit,
// the body mask, the paint, the tint and the body merge all see the new garments as if the body file had always carried them:
//   · `replace`: the named items' meshes (e.g. shorts_court and shorts_glitch) take the set's geometry; same mesh, same material;
//   · `add`: a new mesh `Kit_<slot>_<item>` on the target garment's skeleton and parent, wearing a copy of its material renamed
//     `<jersey|shorts>.<item>` (the Closet's tint lands by that prefix).
// With both knobs at 0 nothing is fetched and nothing changes. A set that fails to load leaves the body exactly as it was.
import { Mesh, PBRMaterial, Texture, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import type { AssetContainer, Skeleton } from '@babylonjs/core';
import { findBone } from '../anim/boneLookup';
import { feel } from '@/lib/feel-panel/feel';
import { KIT_BODY_MOBILE_URL, KIT_BODY_PHONE_KTX2_URL, KIT_BODY_URL, type BodyType } from './heroBody';
import { isFrozenArena, isLockedMode, sceneModeId } from '../scene/lookPolicy';
import { runningMode } from './runningMode';
import { lodSourceOf } from './lodSpec';
import { kitOfFaceMorphCopy } from './faceMorphSwitch';
import { heightSilhouetteOn, kitOfSilhouetteCopy } from './heightSilhouetteSwitch';
import { isStandardFrame, playContextOf } from './playFrame';
import { sourceOfFabricCopy, withoutFabric } from './clothingFabricSwitch';
import { withoutAnatomicalSculpt } from './anatomicalSculptSwitch';
import { NEW_JERSEYS } from './sportKitDefaults';
import { applyInseamShade, joiningShare } from './inseamShade';
import { printSafe } from './jerseyDecals';
import { lastTierDecision } from '../scene/graphicsSetting';
import { UNSEWN_MODES, clothGiOn, clothTailoredOn, dressTailored, farSetUrl, giSetUrl, rivalGiUrl, rivalSetUrl, tailoredSetUrl, uniformSetUrl } from './clothTailored';   // lane/cloth-bar: art.clothTailored

/** Knob `kit.onePieceShorts`: 1 = the one-piece short on the kit bodies; 0 = today's three-piece short (default). */
export const ONE_PIECE_SHORTS = 1;   // owner 2026-11-18 pick (3) from the contact sheet (was 0)

export type GarmentSetKind = 'shorts' | 'jerseys';
export const KIT_GARMENT_SETS: Readonly<Record<GarmentSetKind, Readonly<Record<BodyType, string>>>> = {
  shorts: { male: '/models/kits/sets/fel-kit-male.shorts1p.glb', female: '/models/kits/sets/fel-kit-female.shorts1p.glb' },
  jerseys: { male: '/models/kits/sets/fel-kit-male.jerseys.glb', female: '/models/kits/sets/fel-kit-female.jerseys.glb' },
};

/** Which kit body a file is (desktop or phone), or null for any other file. Pure. */
export function kitBodyOf(url: string): BodyType | null {
  url = withoutFabric(withoutAnatomicalSculpt(url));   // Quality Phase 2 clothing fabric: a fabric copy wears its body's garment sets
  url = kitOfSilhouetteCopy(url) ?? url;   // Quality Phase 2 height silhouette: a silhouette copy wears its body's garment sets
  url = lodSourceOf(url);   // art-pipeline: a kit body's LOD file (`.lodN.glb`) wears its body's garment sets
  url = kitOfFaceMorphCopy(url) ?? url;   // Quality Phase 2 face morphs: a kit body's face-morph copy wears its body's garment sets
  for (const sex of ['male', 'female'] as const) if (url === KIT_BODY_URL[sex] || url === KIT_BODY_MOBILE_URL[sex] || url === KIT_BODY_PHONE_KTX2_URL[sex]) return sex;   // (owner-picks-1208: + the KTX2 phone file)
  return null;
}

/** The knobs as they stand now (feel panel overrides only where the panel is open; else the shipped defaults). */
export function garmentSetKnobs(): Record<GarmentSetKind, boolean> {
  return { shorts: feel('kit.onePieceShorts', ONE_PIECE_SHORTS) >= 1, jerseys: feel('kit.newJerseys', NEW_JERSEYS) >= 1 };
}

/** The set files a body file takes under these knobs (none for a non-kit body, or with both knobs off). Pure. */
export function garmentSetsFor(url: string, knobs: Record<GarmentSetKind, boolean>): string[] {
  const sex = kitBodyOf(url);
  if (!sex) return [];
  const sets = (['shorts', 'jerseys'] as const).filter((k) => knobs[k]).map((k) => KIT_GARMENT_SETS[k][sex]);
  const sil = heightSilhouetteOn() && kitOfSilhouetteCopy(url) ? sets.map((u) => u.replace(/\.glb$/, '.silhouette.glb')) : sets;
  // Quality Phase 2 clothing fabric: a fabric body copy takes the fabric copies of its garment sets.
  if (sourceOfFabricCopy(url)) return sil.map((u) => u.replace(/\.glb$/, '.fabric.glb'));
  return sil;
}

export interface SetFabricMaps {
  color: { bytes: Uint8Array; mime: string } | null;
  normal: { bytes: Uint8Array; mime: string } | null;
  orm: { bytes: Uint8Array; mime: string } | null;
  /** lane/cloth-bar: how the folds of two other poses differ from the standing ones (clothFolds.ts); computers only */
  folds?: { bytes: Uint8Array; mime: string } | null;
}

export interface SetGarment {
  name: string; target: string; mode: 'replace' | 'add'; slot: string; items: string[]; material: string;
  positions: Float32Array; normals: Float32Array; uv: Float32Array | null; uv2: Float32Array | null;
  /** joint indices into `jointNames`, 4 a vertex */
  joints: Float32Array; weights: Float32Array; jointNames: string[]; indices: Uint32Array;
  /** Quality Phase 2 clothing fabric: the set garment's own fabric maps, when the set file carries them. */
  fabric?: SetFabricMaps;
  /** lane/cloth-bar: made by the tailor (scripts/avatar/tailor): worn as it is, no lift or flare; `side` = its chart's side in metres. */
  /** `inner`: that many triangles at the end of the list are the turned-in insides of its edges. */
  tailored?: { side: number; tris: number; inner: number; cloth: 'jersey' | 'tee' | 'shorts' | 'joggers' | 'sweat'; tuck?: [number, number]; dyed?: boolean; gi?: boolean; /** its shoulder was set with the arms out (armsOut.ts) */ armsOut?: boolean;
    /** a rival's garment is the kit body's, carried over: its folds are that set's pictures [file, garment] */ share?: [string, string] };
}

/** What a normalised whole number is a share of, by its type. */
const NORM: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const NCOMP: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
/** Parse a garment-set GLB (graft.ts's output). Pure: bytes in, arrays out. Throws on anything that is not one. */
export function parseGarmentSet(buf: ArrayBuffer): SetGarment[] {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  const jl = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const binOff = 20 + jl + 8, binLen = dv.getUint32(20 + jl, true);
  const read = (i: number): Float32Array => {
    const a = json.accessors[i], n = NCOMP[a.type], bv = json.bufferViews[a.bufferView];
    const base = binOff + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), size = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 || a.componentType === 5122 ? 2 : 1;
    const stride = bv.byteStride ?? n * size, out = new Float32Array(a.count * n);
    if (base + (a.count - 1) * stride + n * size > binOff + binLen) throw new Error('accessor past the end');
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
      const o = base + k * stride + c * size;
      out[k * n + c] = a.componentType === 5126 ? dv.getFloat32(o, true) : a.componentType === 5125 ? dv.getUint32(o, true) : a.componentType === 5123 ? dv.getUint16(o, true) : a.componentType === 5122 ? dv.getInt16(o, true) : a.componentType === 5120 ? dv.getInt8(o) : dv.getUint8(o);
      if (a.normalized) out[k * n + c] /= NORM[a.componentType] ?? 1;
      if (a.extras?.felBox) out[k * n + c] = a.extras.felBox[0][c] + a.extras.felBox[1] * out[k * n + c];   // lane/cloth-bar: a far shirt's points as shares of its own box (far.py)
    }
    return out;
  };
  const out: SetGarment[] = [];
  (json.nodes as { mesh?: number; skin?: number }[]).forEach((node) => {
    if (node.mesh == null || node.skin == null) return;
    const mesh = json.meshes[node.mesh], g = mesh.extras?.felKitGarment, p = mesh.primitives[0];
    if (!g || !p) return;
    const mat = p.material != null ? json.materials?.[p.material] : null;
    const img = (texIdx: number | undefined) => {
      if (texIdx == null) return null;
      const tex = json.textures?.[texIdx];
      const src = tex?.extensions?.EXT_texture_webp?.source ?? tex?.source;
      const im = src != null ? json.images?.[src] : null;
      if (!im || im.bufferView == null) return null;
      const bv = json.bufferViews[im.bufferView];
      const start = binOff + (bv.byteOffset ?? 0);
      return { bytes: new Uint8Array(buf, start, bv.byteLength).slice(), mime: im.mimeType ?? 'image/png' };
    };
    const pbr = mat?.pbrMetallicRoughness;
    const color = img(pbr?.baseColorTexture?.index);
    const normal = img(mat?.normalTexture?.index);
    const orm = img(pbr?.metallicRoughnessTexture?.index);
    const folds = img(mat?.extras?.felFolds);
    const fabric = color || normal || orm ? { color, normal, orm, ...(folds ? { folds } : {}) } : undefined;
    out.push({
      ...(fabric ? { fabric } : {}), ...(g.tailored ? { tailored: g.tailored } : {}),
      name: mesh.name, target: g.target, mode: g.mode, slot: g.slot, items: g.items ?? [], material: g.material,
      positions: read(p.attributes.POSITION), normals: read(p.attributes.NORMAL),
      uv: p.attributes.TEXCOORD_0 != null ? read(p.attributes.TEXCOORD_0) : null, uv2: p.attributes.TEXCOORD_1 != null ? read(p.attributes.TEXCOORD_1) : null,
      joints: read(p.attributes.JOINTS_0), weights: read(p.attributes.WEIGHTS_0),
      jointNames: (json.skins[node.skin].joints as number[]).map((j) => json.nodes[j].name as string),
      indices: Uint32Array.from(read(p.indices)),
    });
  });
  return out;
}

/** The matrix slot each bone name skins through on `sk` (the slot joint indices address: Bone._index, else its place). */
function boneSlots(sk: Skeleton): Map<string, number> {
  const m = new Map<string, number>();
  sk.bones.forEach((b, i) => { const k = (b as unknown as { _index?: number })._index; m.set(b.name, k != null && k >= 0 ? k : i); });
  return m;
}
function vertexData(g: SetGarment, sk: Skeleton): VertexData | null {
  const slots = boneSlots(sk);
  const map = g.jointNames.map((n) => slots.get(n) ?? -1);
  if (map.some((i) => i < 0)) return null;
  const vd = new VertexData();
  // kit-numbers: a top with decal UVs takes them print-safe (jerseyDecals.printSafe: a few blended faces get parked copies)
  if (g.slot === 'tops' && g.uv2) g = { ...g, ...printSafe({ positions: g.positions, normals: g.normals, uv: g.uv, uv2: g.uv2, joints: g.joints, weights: g.weights, indices: g.indices }) };
  vd.positions = g.positions; vd.normals = g.normals; vd.indices = g.indices;
  if (g.uv) vd.uvs = g.uv;
  if (g.uv2) vd.uvs2 = g.uv2;
  vd.matricesIndices = g.joints.map((j) => map[j] ?? 0); vd.matricesWeights = g.weights;
  return vd;
}
/**
 * lane/cloth-bar (2026-12-29): a set's garment is stored in the bind space of ONE mesh of the body (its `target`), and another item of the slot may be stored at another scale: `top_bonds` has 4.0 units a metre where
 * `top_lab`, which the T-shirt was measured for, has 3.0 (3.5 and 2.2 on the woman). Put on as it was, the T-shirt came out a quarter too small in every mode that wears `top_bonds`: the city, tennis, golf, track. Its points
 * are taken through the one bind into the other, so the bones carry them to the same place on the body. The same bind, or a body without the bones: as they are.
 */
export function rebind(positions: Float32Array, from: Skeleton, to: Skeleton): Float32Array {
  const a = findBone(from, 'Hips'), b = findBone(to, 'Hips'); if (!a || !b || from === to) return positions;
  const m = a.getAbsoluteInverseBindMatrix().multiply(b.getAbsoluteInverseBindMatrix().clone().invert()), e = m.asArray();
  if (e.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-4)) return positions;
  const out = new Float32Array(positions.length), p = new Vector3();
  for (let i = 0; i < positions.length; i += 3) { Vector3.TransformCoordinatesFromFloatsToRef(positions[i], positions[i + 1], positions[i + 2], m, p); out[i] = p.x; out[i + 1] = p.y; out[i + 2] = p.z; }
  return out;
}
const KIND_OF = /^Kit_(tops|shorts|shoes)_([A-Za-z0-9_-]+)$/;

/** Put a parsed set into a loaded kit-body container. Returns what changed (names), for the console and the tests. */
export function applyGarmentSet(container: AssetContainer, set: readonly SetGarment[]): { replaced: string[]; added: string[] } {
  const done = { replaced: [] as string[], added: [] as string[] };
  for (const g of set) {
    const target = container.meshes.find((m) => m.name === g.target) as Mesh | undefined;
    if (!target?.skeleton || !(target instanceof Mesh)) continue;
    if (g.mode === 'replace') {
      const seen = new Set<unknown>();
      for (const m of container.meshes) {
        const k = KIND_OF.exec(m.name);
        if (!k || k[1] !== g.slot || !g.items.includes(k[2]) || !(m instanceof Mesh) || !m.skeleton) continue;
        const vd = vertexData(g, m.skeleton); if (!vd) continue;
        if (g.tailored && m !== target) vd.positions = rebind(vd.positions as Float32Array, target.skeleton, m.skeleton);
        const geo = m.geometry;
        if (geo && seen.has(geo)) { m.refreshBoundingInfo(); done.replaced.push(m.name); continue; }
        if (geo) {
          seen.add(geo);
          for (const kind of geo.getVerticesDataKinds()) if (![VertexBuffer.PositionKind, VertexBuffer.NormalKind, VertexBuffer.MatricesIndicesKind, VertexBuffer.MatricesWeightsKind].includes(kind)) geo.removeVerticesData(kind);
        }
        vd.applyToMesh(m, false);
        m.metadata = { ...(m.metadata ?? {}), felKitGarmentSet: g.name };   // kit-tight: its own lift / flare share (fitTight.liftScaleOf)
        for (const user of geo?.meshes ?? [m]) { (user as Mesh).subMeshes = []; (user as Mesh)._createGlobalSubMesh(true); user.refreshBoundingInfo(); }
        done.replaced.push(m.name);
      }
      // kit-tight: the one-piece short's darker inseam panel (inseamShade.ts, kit.inseamShade; 0 = none)
      if (g.slot === 'shorts' && !g.tailored) {
        const shorts = container.meshes.filter((m) => m instanceof Mesh && done.replaced.includes(m.name)) as Mesh[];
        try { applyInseamShade(shorts, g.uv, g.indices, joiningShare(g.joints, g.weights, g.jointNames, g.positions), container.scene); } catch (e) { console.warn(`[FEL-KIT] inseam shade skipped: ${String((e as Error)?.message ?? e).slice(0, 120)}`); }
      }
    } else if (!container.meshes.some((m) => m.name === g.name)) {
      const scene = container.scene;
      const vd = vertexData(g, target.skeleton); if (!vd) continue;
      const m = new Mesh(g.name, scene);
      scene.removeMesh(m); container.meshes.push(m);
      vd.applyToMesh(m, false);
      if (m.geometry) { scene.removeGeometry(m.geometry); container.geometries.push(m.geometry); }
      m.parent = target.parent;
      m.position.copyFrom(target.position); m.scaling.copyFrom(target.scaling);
      if (target.rotationQuaternion) m.rotationQuaternion = target.rotationQuaternion.clone(); else m.rotation.copyFrom(target.rotation);
      m.skeleton = target.skeleton; m.numBoneInfluencers = target.numBoneInfluencers;
      m.receiveShadows = target.receiveShadows; m.renderingGroupId = target.renderingGroupId; m.layerMask = target.layerMask; m.isPickable = target.isPickable;
      m.isVisible = false;   // applyKit decides
      // lane/one-look-b (2026-12-24): the loader turns every mesh of a file to the scene's handedness; a mesh made here has to be turned
      // the same way. Without it the added jerseys were lit inside out since 2026-11-18: dark in the sun, and burnt to white with the sun
      // behind them. The Physics Arena is frozen and keeps the picture it had.
      if (!isFrozenArena(sceneModeId(scene))) m.sideOrientation = target.sideOrientation;
      const mat = target.material?.clone(g.material);
      if (mat) { scene.removeMaterial(mat); container.materials.push(mat); m.material = mat; }
      m.metadata = { felKitGarmentSet: g.name };
      done.added.push(g.name);
    }
  }
  return done;
}

const fabricTex = new WeakMap<object, Map<string, Texture>>();
const fabricBlobUrls = new WeakMap<object, string[]>();
function fabricTexture(scene: AssetContainer['scene'], map: { bytes: Uint8Array; mime: string }, key: string): Texture {
  let cache = fabricTex.get(scene);
  if (!cache) { cache = new Map(); fabricTex.set(scene, cache); }
  let t = cache.get(key);
  if (!t) {
    const url = URL.createObjectURL(new Blob([map.bytes as BlobPart], { type: map.mime }));
    let urls = fabricBlobUrls.get(scene);
    if (!urls) {
      urls = [];
      fabricBlobUrls.set(scene, urls);
      scene.onDisposeObservable?.addOnce(() => {
        const list = fabricBlobUrls.get(scene);
        if (!list) return;
        for (const u of list) { try { URL.revokeObjectURL(u); } catch { /* noop */ } }
        list.length = 0;
        fabricBlobUrls.delete(scene);
        fabricTex.delete(scene);
      });
    }
    urls.push(url);
    t = new Texture(url, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
    cache.set(key, t);
  }
  return t;
}

/** Quality Phase 2 clothing fabric: put a fabric set garment's own maps on the body's garment material. */
export function applySetFabric(container: AssetContainer, g: SetGarment, names: readonly string[], setUrl: string): void {
  const f = g.fabric;
  if (!f || !sourceOfFabricCopy(setUrl)) return;
  const scene = container.scene;
  for (const name of names) {
    const m = container.meshes.find((x) => x.name === name) as Mesh | undefined;
    const mat = m?.material;
    if (!m || !(mat instanceof PBRMaterial)) continue;
    const key = `${setUrl}|${g.name}`;
    if (f.color) {
      const t = fabricTexture(scene, f.color, key + '|c');
      t.gammaSpace = true;
      mat.albedoTexture = t;
      mat.useAlphaFromAlbedoTexture = false;
    }
    if (f.normal) {
      const t = fabricTexture(scene, f.normal, key + '|n');
      t.gammaSpace = false;
      mat.bumpTexture = t;
      mat.invertNormalMapX = false;
      mat.invertNormalMapY = false;
    }
    if (f.orm) {
      const t = fabricTexture(scene, f.orm, key + '|o');
      t.gammaSpace = false;
      mat.metallicTexture = t;
      mat.useRoughnessFromMetallicTextureGreen = true;
      mat.useMetallnessFromMetallicTextureBlue = true;
      mat.useAmbientOcclusionFromMetallicTextureRed = true;
      mat.metallic = 1;
      mat.roughness = 1;
    }
    mat.backFaceCulling = false;
    m.metadata = { ...(m.metadata ?? {}), felClothingFabric: true };
  }
}

/** lane/cloth-bar: the tailor's set comes after the others and takes over the garments it has (none with art.clothTailored at 0). */
/** No sewn clothes at all in this mode: a locked one, or one whose stance tears them (clothTailored.ts UNSEWN_MODES). */
export const noSewnIn = (modeId: string | null | undefined): boolean => isLockedMode(modeId) || (!!modeId && UNSEWN_MODES.has(modeId));
const tailoredFor = (url: string): string[] => { const u = clothTailoredOn() ? tailoredSetUrl(url, kitBodyOf(url)) ?? rivalSetUrl(url, lastTierDecision()?.tier === 'mobile') : null; return u ? [u] : []; };
/** lane/cloth-bar: and what one mode alone wears: football and baseball their shirts, the karate match its gi (art.clothGi; a rival's takes the place of the clothes above). `sets` is what tailoredFor gave, nothing in a
 *  locked mode, and then nothing is added. */
export function withModeSets(sets: readonly string[], url: string, modeId: string | null | undefined): string[] {
  if (noSewnIn(modeId) || !clothTailoredOn()) return [...sets];
  const gi = clothGiOn(modeId), rival = gi ? rivalGiUrl(url, lastTierDecision()?.tier === 'mobile') : null, own = uniformSetUrl(url, kitBodyOf(url), modeId) ?? (gi ? giSetUrl(url, kitBodyOf(url)) : null);
  const far = farSetUrl(url, modeId);
  return [...sets.filter((u) => !rival || !u.includes('/rivals/')), ...(rival ? [rival] : []), ...(own ? [own] : []), ...(far ? [far] : [])];
}
const setCache = new Map<string, Promise<SetGarment[] | null>>();
function fetchSet(url: string): Promise<SetGarment[] | null> {
  let p = setCache.get(url);
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((b) => { mark('fel-kit:set-parse', url); const set = parseGarmentSet(b); mark('fel-kit:set-parsed', url); return set; })
      .catch((e: unknown) => { console.warn(`[FEL-KIT] garment set ${url} did not load: ${String((e as Error)?.message ?? e).slice(0, 120)}`); setCache.delete(url); return null; });
    setCache.set(url, p);
  }
  return p;
}

/** One user-timing mark (a trace shows where the garment work lands against a tap). Never throws. */
function mark(name: string, detail: string): void { try { performance.mark(name, { detail }); } catch { /* no User Timing */ } }
/** Give the browser the main thread back (an input, a frame) before the next piece of garment work: an idle callback where there
 *  is one (100 ms at most), else the next task. kit-tight, 2026-11-18: the /creator tap measured 240 ms against the release's
 *  168 (median of 3, budget 200) with the garment sets on; nothing here may sit in one long task in front of a tap. */
export function yieldToBrowser(): Promise<void> {
  return new Promise((r) => {
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (typeof ric === 'function') ric(() => r(), { timeout: 100 }); else setTimeout(r, 0);
  });
}

/** Start fetching (and parsing) the sets a body file takes, before the body itself is loaded, so they arrive with it instead of
 *  after it. CharacterLibrary.loadContainer calls this first. Never throws. */
export function prefetchGarmentSets(url: string, knobs = garmentSetKnobs()): void {
  try { for (const u of [...garmentSetsFor(url, knobs), ...(noSewnIn(runningMode()) ? [] : tailoredFor(url))]) void fetchSet(u); } catch { /* the load below fetches again */ }
}

/** CharacterLibrary.loadContainer's hook: the sets this body takes under the knobs, applied to the container. Never throws.
 *  Each garment goes in on its own turn of the browser (yieldToBrowser), so no input waits behind the whole swap. */
export async function loadGarmentSets(container: AssetContainer, url: string, knobs = garmentSetKnobs()): Promise<void> {
  const urls = withModeSets([...garmentSetsFor(url, knobs), ...(noSewnIn(sceneModeId(container.scene)) ? [] : tailoredFor(url))], url, sceneModeId(container.scene));
  for (const u of urls) {
    const set = await fetchSet(u);
    if (!set) continue;
    for (const g of set) if (g.tailored?.share && g.fabric && !g.fabric.normal) { const from = (await fetchSet(g.tailored.share[0]))?.find((q) => q.name === g.tailored!.share![1])?.fabric; if (from) g.fabric = { ...g.fabric, normal: from.normal, ...(from.folds ? { folds: from.folds } : {}) }; }   // lane/cloth-bar
    const r = { replaced: [] as string[], added: [] as string[] };
    for (const g of set) {
      await yieldToBrowser();
      mark('fel-kit:set-apply', `${u.split('/').pop()} ${g.name}`);
      try {
        const one = applyGarmentSet(container, [g]);
        if (g.tailored) dressTailored(container, g, [...one.replaced, ...one.added], u);
        else if (g.fabric) applySetFabric(container, g, [...one.replaced, ...one.added], u);
        r.replaced.push(...one.replaced); r.added.push(...one.added);
      } catch (e) { console.warn(`[FEL-KIT] garment set ${u} skipped ${g.name}: ${String((e as Error)?.message ?? e).slice(0, 120)}`); }
      mark('fel-kit:set-applied', `${u.split('/').pop()} ${g.name}`);
    }
    console.info(`[FEL-KIT] garment set ${u.split('/').pop()}: replaced ${r.replaced.join(', ') || '-'}; added ${r.added.join(', ') || '-'}`);
  }
}
