// thinLodBatch — a LOD'd prop and all its instances drawn as thin instances: one active mesh per LOD level in view, not one per copy
// (lane/trim-meshes, 2026-12-02; owner: the hoops 3v3's phone row, "Trim it back under 98", no visible change).
//
// WHY. The Venice baked palm (nexus/veniceBoardwalk.mountVeniceDunkDressing) is one master per part (trunk, fronds) with two LOD levels,
// and every other palm on the beach is an InstancedMesh of it: 34 palms, 68 copies. Babylon batches an instance's DRAW with its LOD
// level's (one draw per level in view), but every copy in view is still its own ACTIVE MESH: the frustum pass, the active list, the
// activation and the dispatch, per copy. On the 3v3's phone worst frame that was 30 of the 106 active meshes upright and 44 of the 129
// sideways — the largest single source, over the row's 98 on its own.
//
// WHAT. Per master and LOD level, one batch mesh (the level's geometry and material, shared, nothing copied) draws as thin instances
// exactly the copies Babylon would have drawn with that level this frame. Just before the camera picks its active meshes
// (onBeforeActiveMeshesEvaluationObservable: the camera has moved and the frustum is this frame's), each copy is judged the way
// Scene._evaluateActiveMeshes judges it — enabled, not zero-scaled, its LOD (getLOD, the same call), visible, its layer, in the frustum
// (the copy's own isInFrustum, the same culling) — and its world matrix goes into its level's buffer, master first, then the instances
// in scene order (the order Mesh._updateInstancedBuffers writes them). The copies themselves are only taken out of the camera's pass
// (layerMask THIN_HIDE_MASK, a layer no camera here draws: an explicit render list — the shadow map — does not read the layer, so every
// caster stays in the shadow map as it was. Not 0: the body merge gives a mesh it finds at layer 0 the default layer back, taking it for
// a clone of a hidden body part — measured in the Dunk, where meshes come and go, it put the palms back while their batches drew too.
// A copy whose layer someone else changes keeps that layer as its own, and is taken out of the camera's pass again.)
//
// IT MUST LOOK IDENTICAL — HOW THAT IS HELD:
//   * SAME MATRICES, BIT FOR BIT. A thin instance is drawn at batchWorld × instanceMatrix. Babylon draws a mirrored level (the glTF
//     loader's handedness flip: determinant < 0) with its faces flipped, read off the level mesh's determinant — so the batch's world is
//     the mirror S = diag(1, 1, -1) when its level's determinant is negative (identity when not), and each copy's matrix goes in with its
//     z column negated: S × (M with z negated) = M exactly (a sign flip and adds of zero, no rounding). The face culling and two-sided
//     lighting read the same sign, so the same faces are drawn the same way round.
//   * SAME SHADER: the batch shares the level's material and copies what the renderer reads per mesh (receive shadows, side
//     orientation, vertex colour and alpha, fog, render group, alpha index, outline, overlay, visibility, layer, and the non-uniform
//     scaling that picks the normals' inverse-transpose: a scaled palm's, not the batch's mirror). It is swapped in only once its
//     shaders are ready, its lights are its level's (same lights, same order) and its material defines are the level's instanced
//     draw's (prepared for the check, not drawn) but for THIN_INSTANCES. Anything else and the copies keep drawing.
//   * SAME NORMALS: Babylon's vertex shaders light a THIN instance with their own normal transform (each axis divided by its squared
//     length) where a plain instance gets the inverse-transpose (NONUNIFORMSCALING). The two agree only for a matrix whose axes are
//     square to each other, and a palm's are not (its frond's own turn under the palm's taller-than-wide scale): measured, the batched
//     fronds lit up to 115/255 apart. So the palm's materials carry a plugin (FelThinExactNormals) that, for the batches alone (a
//     define only they set), takes the plain-instance branch instead; for every other mesh the shader is the same text after the
//     preprocessor. A batch whose compiled vertex shader still has the thin branch is never swapped in.
//   * SAME DRAWS: a level with no copy in view hides its batch (no draw, no active mesh) — one draw per level in view, as before.
//   * ANYTHING ELSE PUTS THE COPIES BACK: a master whose visibility is not what it was (the occluder fade dims a master, not an
//     instance), a level mesh that changed, a copy disposed, a camera with a frozen active list — the copies draw themselves again that
//     frame. An instance the fade hides (isVisible) is simply not in the batch, as it would not be drawn.
//   * NOTHING ELSE SEES THE BATCH: its name starts `__` (the light rig's caster classifier skips it), it casts nothing, it is not
//     pickable and answers no ray (intersects is a miss: the camera's high-view clearance and the occluder fade pick with predicates
//     that ignore isPickable), it opts out of the fade, and its bounds are its master's own world box (any scan by bounds — the high
//     view's prop boxes, the occluder's dense-prop boxes, the world's extents — meets a second copy of a box it already met).
//
// `perf.thinLodProps` (1 = the phone tier, SHIPPED; 2 = every tier; 0 = every copy its own active mesh, as before).
import { asleepIn } from '../core/placeSleep';
import { BoundingInfo, Matrix, MaterialPluginBase, PickingInfo, Vector3 } from '@babylonjs/core';
import { Mesh } from '@babylonjs/core';
import type { AbstractMesh, Camera, Light, Material, MaterialDefines, Node, Nullable, Observer, Plane, Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';

/** perf.thinLodProps: 1 = on the PHONE tier a LOD'd prop's copies draw as thin instances, one active mesh per level in view (new);
 *  2 = every tier; 0 = every copy its own active mesh, as before. */
export const THIN_LOD_ON = 1;
/** Pure: is the batching on for a scene of this tier, at this knob value? */
export function thinLodOnFor(tier: string | undefined, on: number): boolean { return on >= 1.5 || (on >= 0.5 && tier === 'mobile'); }
/** A batch mesh's name starts `__` so the light rig's caster classifier, which skips `__` names, never sees it. */
export const THIN_PREFIX = '__felThin_';
/** The layer the copies are moved to while their batches draw: outside every camera's mask here (Babylon's default 0x0FFFFFFF; nothing
 *  in this app sets another), and not 0 (bodyMerge resets a mesh at 0 to the default). */
export const THIN_HIDE_MASK = 0x20000000;
/** Frames a group waits for its batches' shaders before it gives up (the copies keep drawing). */
export const THIN_READY_FRAMES = 600;

/** Pure: write a world matrix into a thin-instance buffer at `at` (floats), its z column negated when the batch draws mirrored (so the
 *  batch's world S × this = the matrix exactly). Returns whether any float changed. */
export function writeMember(out: Float32Array, at: number, world: ArrayLike<number>, mirrored: boolean): boolean {
  let changed = false;
  for (let i = 0; i < 16; i++) {
    const v = mirrored && (i & 3) === 2 ? -world[i] : world[i];
    if (out[at + i] !== v) { out[at + i] = v; changed = true; }
  }
  return changed;
}

/** Pure: the material defines of two draws, alike but for instancing (INSTANCES and THIN_INSTANCES are how the copies get there,
 *  FEL_THIN_EXACT is the batch's own normal branch, below). */
export function definesAlike(a: string, b: string): boolean {
  const strip = (s: string) => s.split('\n').filter((l) => !/^#define (?:(?:THIN_)?INSTANCES|FEL_THIN_EXACT)\s*$/.test(l.trim())).join('\n');
  return strip(a) === strip(b);
}

/** The thin-instance normal branch of Babylon's pbr / default vertex shaders (GLSL), and what a batch gets instead: the same `#if`, not
 *  taken where FEL_THIN_EXACT is defined, so the `#else` (the plain instance's NONUNIFORMSCALING inverse-transpose) runs. */
export const THIN_NORMAL_RX = '#if defined\\(INSTANCES\\) && defined\\(THIN_INSTANCES\\)(\\s*\\n\\s*vNormalW=normalUpdated\\/vec3)';
export const THIN_NORMAL_EXACT = '#if defined(INSTANCES) && defined(THIN_INSTANCES) && !defined(FEL_THIN_EXACT)$1';
/** A vertex shader that still divides by the axes' squared lengths (the thin branch, unless the patched condition guards it). */
export const THIN_BRANCH_LEFT = /vNormalW\s*=\s*normalUpdated\s*\/\s*vec3\s*\(\s*dot/;
const PLUGIN = 'FelThinExactNormals';
type Defines = MaterialDefines & Record<string, unknown>;
/** For a batch (metadata.felThinOf) the plain-instance normal branch; every other mesh on the material: unchanged after the preprocessor. */
class FelThinExactNormals extends MaterialPluginBase {
  constructor(material: Material) { super(material, PLUGIN, 200, { FEL_THIN_EXACT: false }, true, true); }
  override getClassName(): string { return PLUGIN; }
  override isCompatible(shaderLanguage: number): boolean { return shaderLanguage === 0; }   // ShaderLanguage.GLSL (WGSL: no plugin, no swap)
  override prepareDefines(defines: Defines, _scene: Scene, mesh: AbstractMesh): void {
    defines.FEL_THIN_EXACT = !!(mesh?.metadata as { felThinOf?: string } | null)?.felThinOf;
  }
  override getCustomCode(shaderType: string): Nullable<{ [pointName: string]: string }> {
    return shaderType === 'vertex' ? { [`!${THIN_NORMAL_RX}`]: THIN_NORMAL_EXACT } : null;
  }
}
function exactNormalsOn(mat: Material): void {
  const pm = (mat as unknown as { pluginManager?: { getPlugin(n: string): unknown } }).pluginManager;
  if (pm?.getPlugin(PLUGIN)) return;
  new FelThinExactNormals(mat);
}

type Member = { mesh: AbstractMesh; layerMask: number };
type Level = { mesh: Mesh; batch: Mesh; data: Float32Array; count: number; mirrored: boolean };
type Group = {
  master: Mesh; members: Member[]; candidates: Member[]; levels: Level[];
  /** the mount's tag (trim-threepoint: a tag's groups can be held off, or unmounted, on their own) */
  tag: string;
  /** trim-threepoint: the copies are separate plain meshes drawing the master's vertex data (mountThinGroup), not its instances */
  plain: boolean;
  /** phase1-finish: a plain copy may wear its own material when it is the master's value for value (materialsAlike); the material
   *  each copy wore when mounted (another one later puts every copy back) */
  mats: Map<AbstractMesh, Material | null> | null;
  /** shaders ready and checked (once); on = the batches draw in the copies' place this frame; gaveUp = for good (the copies draw) */
  ready: boolean; on: boolean; gaveUp: boolean; waited: number; why: string; masterVisibility: number; disposed: Nullable<Observer<unknown>>;
};
type Reg = { groups: Group[]; joins: Join[]; enabled: boolean; offTags: Set<string>; obs: Nullable<Observer<Scene>>; frames: number; swaps: number; backs: number; relayers: number };
const regs = new WeakMap<Scene, Reg>();
/** trim-threepoint: the live batch drawing each geometry. A thin-instance buffer lives on the GEOMETRY (Mesh.setVerticesBuffer), so two
 *  batches on one geometry would draw one buffer — measured: 3-Point's two ball looks (a template and its money clone share their
 *  geometry) and the plain look's batch drew the money balls' matrices, the plain balls gone. A second batch gets its own copy of the
 *  vertex data (the same values: Geometry.copy). */
const thinGeomOwner = new WeakMap<object, Mesh>();

const det = (m: AbstractMesh): number => (m as unknown as { _getWorldMatrixDeterminant(): number })._getWorldMatrixDeterminant();

function regOf(scene: Scene): Reg {
  let reg = regs.get(scene);
  if (reg) return reg;
  const r: Reg = { groups: [], joins: [], enabled: true, offTags: new Set(), obs: null, frames: 0, swaps: 0, backs: 0, relayers: 0 };
  reg = r;
  regs.set(scene, r);
  r.obs = scene.onBeforeActiveMeshesEvaluationObservable.add(() => tick(scene, r));
  // the probes' handle: set(false) puts every copy back (the same frame), set(true) batches them again from the next evaluation
  (scene as unknown as { __felTrimMeshes?: unknown }).__felTrimMeshes = {
    set(on: boolean) { r.enabled = on; if (!on) { for (const g of r.groups) back(g, 'probe'); for (const j of r.joins) joinBack(j, 'probe'); } },
    stats: () => ({ joins: r.joins.map((j) => ({ tag: j.tag, masters: j.masters.map((m) => m.name), on: j.on, ready: j.ready, gaveUp: j.gaveUp, why: j.why, drawn: j.batch.isVisible ? j.batch.thinInstanceCount : 0 })), groups: r.groups.length, on: r.groups.filter((g) => g.on).length, swaps: r.swaps, backs: r.backs, relayers: r.relayers, frames: r.frames,
      detail: r.groups.map((g) => ({ tag: g.tag, master: g.master.name, masterId: g.master.uniqueId, on: g.on, ready: g.ready, gaveUp: g.gaveUp, why: g.why, members: g.members.length, dets: g.levels.map((l) => det(l.mesh)), counts: g.levels.map((l) => (l.batch.isVisible ? l.count : 0)) })) }),
  };
  scene.onDisposeObservable.addOnce(() => { regs.delete(scene); });
  return r;
}

/** Batch a LOD'd master and its instances (see the header). A no-op off the knob's tier, or for a master that does not qualify. Returns
 *  the number of copies batched (0 = none). */
export function mountThinLod(scene: Scene, masters: readonly Mesh[], tag: string): number {
  const tier = (scene.metadata as { felTier?: string } | null)?.felTier;
  if (!thinLodOnFor(tier, feel('perf.thinLodProps', THIN_LOD_ON))) return 0;
  if ((scene as unknown as { _selectionOctree?: unknown })._selectionOctree) return 0;   // an octree picks the candidates: not modelled
  let n = 0;
  for (const master of masters) n += mountOne(scene, master, tag);
  if (n) console.info(`[FEL-THIN] ${tag}: ${n} copies of ${masters.length} LOD'd meshes drawn as thin instances, one active mesh per level in view`);
  return n;
}

/**
 * trim-threepoint (lane/trim-threepoint, 2026-12-03; owner: 3-Point's phone row, "Trim it back under the limits", no visible change): the
 * same batching for set pieces that are separate PLAIN meshes of one shape and one look (3-Point's five rack stands: five boxes of the
 * same size and material, five active meshes). `meshes[0]` is the master (the first the scene meets); every other must draw exactly what
 * the master would at its matrix: the same material, the same vertex data (compared value for value), one sub-mesh over all of it, no
 * detail levels, no skeleton, morph targets, thin instances or billboard, and the same per-mesh look (`plainLookOf`). A plain mesh's own
 * draw is the master palm's draw above (the plain branch of the normals, the same matrix), so the same picture holds the same way. A copy
 * whose look changes later puts every copy back. Same knob and tier as mountThinLod. Returns the copies batched (0 = none).
 */
export function mountThinGroup(scene: Scene, meshes: readonly Mesh[], tag: string, opts: { alikeMaterials?: boolean } = {}): number {
  const tier = (scene.metadata as { felTier?: string } | null)?.felTier;
  if (!thinLodOnFor(tier, feel('perf.thinLodProps', THIN_LOD_ON))) return 0;
  if ((scene as unknown as { _selectionOctree?: unknown })._selectionOctree) return 0;
  const master = meshes[0];
  if (!master || meshes.length < 2 || master.getLODLevels().length) return 0;
  const alike = !!opts.alikeMaterials;
  for (const m of meshes) if (m !== master && plainAlike(master, m, alike)) return 0;
  const n = mountOne(scene, master, tag, meshes, alike);
  if (n) console.info(`[FEL-THIN] ${tag}: ${n} plain copies of ${master.name} drawn as thin instances, one active mesh`);
  return n;
}

/** trim-threepoint: unmount every group mounted under `tag` (its copies draw themselves again, its batches are disposed). A mode calls
 *  it before it rebuilds what it batched (3-Point's rack balls are rebuilt when the money rules restyle them). */
export function unmountThinLod(scene: Scene, tag: string): void {
  const reg = regs.get(scene);
  if (!reg) return;
  for (const g of reg.groups.filter((x) => x.tag === tag)) { if (g.disposed) g.master.onDisposeObservable.remove(g.disposed as unknown as Observer<Node>); unmount(scene, g); }
  for (const j of reg.joins.filter((x) => x.tag === tag)) joinUnmount(scene, j);
}

/** trim-threepoint: hold a tag's groups off (their copies draw themselves, the same frame) or let them batch again — the probes' A/B. */
export function setThinLodTag(scene: Scene, tag: string, on: boolean): void {
  const reg = regs.get(scene);
  if (!reg) return;
  if (on) reg.offTags.delete(tag); else { reg.offTags.add(tag); for (const g of reg.groups) if (g.tag === tag) back(g, 'probe'); for (const j of reg.joins) if (j.tag === tag) joinBack(j, 'probe'); }
}

/** What the renderer reads per mesh, as one string: two plain meshes with the same string (and the same material and vertex data) draw
 *  the same way at the same matrix. */
export function plainLookOf(m: Mesh): string {
  const nus = (m as unknown as { nonUniformScaling: boolean }).nonUniformScaling;
  return [m.material?.uniqueId ?? -1, m.sideOrientation, m.receiveShadows, m.hasVertexAlpha, m.useVertexColors, m.applyFog, m.renderingGroupId, m.alphaIndex,
    m.visibility, m.renderOutline, m.outlineWidth, m.outlineColor.toHexString(), m.renderOverlay, m.overlayAlpha, m.overlayColor.toHexString(), nus,
    m.billboardMode, m.infiniteDistance, m.alwaysSelectAsActiveMesh, m.cullingStrategy, m.numBoneInfluencers].join('|');
}

/** phase1-finish: what the renderer reads per mesh but the material (plainLookOf without its first field). */
function lookButMaterial(m: Mesh): string { const k = plainLookOf(m); return k.slice(k.indexOf('|') + 1); }
/** Material fields that name or number a material, not what it draws (dropped before two materials are compared). */
const MAT_IDENTITY = new Set(['name', 'id', 'uniqueId', 'metadata', 'reservedDataStore', 'plugins', 'customType']);
/** phase1-finish: two materials that draw the same, value for value: the same class, and the same serialized values but for their
 *  names and ids (what Babylon would save to rebuild either; a texture is compared by what it names). One material: alike. */
export function materialsAlike(a: Material | null, b: Material | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.getClassName() !== b.getClassName()) return false;
  const strip = (m: Material): string => {
    let o: Record<string, unknown>;
    try { o = (m as unknown as { serialize(): Record<string, unknown> }).serialize(); } catch { return `?${m.uniqueId}`; }
    return JSON.stringify(Object.keys(o).filter((k) => !MAT_IDENTITY.has(k)).sort().map((k) => [k, o[k]]));
  };
  return strip(a) === strip(b);
}

/** Pure-ish: why `m` cannot be drawn as a copy of `master` ('' = it can). `alikeMaterials` (phase1-finish): its own material is
 *  accepted when it is the master's value for value (the batch draws it with the master's). */
function plainAlike(master: Mesh, m: Mesh, alikeMaterials = false, known?: Map<AbstractMesh, Material | null> | null): string {
  if (!(m instanceof Mesh) || m.getClassName() !== 'Mesh') return 'not a plain mesh';
  if (m.isDisposed() || !m.geometry || m.skeleton || m.morphTargetManager || m.hasThinInstances || m.getLODLevels().length) return 'not modelled';
  // (a material judged alike when mounted is not judged again: the master's then carries the batch's normals plugin)
  if (!m.material || (m.material !== master.material && !(alikeMaterials && (known?.get(m) === m.material || materialsAlike(master.material, m.material))))) return 'material';
  if (m.subMeshes?.length !== 1 || master.subMeshes?.length !== 1) return 'sub-meshes';
  const a = master.subMeshes[0], b = m.subMeshes[0];
  if (a.verticesStart !== b.verticesStart || a.verticesCount !== b.verticesCount || a.indexStart !== b.indexStart || a.indexCount !== b.indexCount) return 'sub-mesh range';
  if (alikeMaterials ? lookButMaterial(m) !== lookButMaterial(master) : plainLookOf(m) !== plainLookOf(master)) return 'look';
  if (m.layerMask !== master.layerMask && m.layerMask !== THIN_HIDE_MASK) return 'layer';
  if (m.geometry !== master.geometry) {
    // (the batch's own thin-instance buffers, world0-3, live on the geometry it shares with the master: not the shape)
    const shape = (k: string): boolean => !/^(world\d|previousWorld\d|instanceColor)$/.test(k);
    const ka = master.getVerticesDataKinds().filter(shape).sort(), kb = m.getVerticesDataKinds().filter(shape).sort();
    if (ka.join() !== kb.join()) return 'vertex kinds';
    for (const k of ka) if (!sameArray(master.getVerticesData(k), m.getVerticesData(k))) return `vertex data (${k})`;
    if (!sameArray(master.getIndices(), m.getIndices())) return 'indices';
  }
  return '';
}
function sameArray(a: ArrayLike<number> | null, b: ArrayLike<number> | null): boolean {
  if (!a || !b || a.length !== b.length) return a === b;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function mountOne(scene: Scene, master: Mesh, tag: string, plainCopies?: readonly Mesh[], alikeMaterials = false): number {
  if (master.isDisposed() || !master.geometry || master.skeleton || master.morphTargetManager || master.hasThinInstances) return 0;
  const lodMeshes: Mesh[] = [master, ...master.getLODLevels().map((l) => l.mesh as Mesh | null).filter((m): m is Mesh => !!m)];
  if (master.getLODLevels().some((l) => !l.mesh)) return 0;   // a culling level (null mesh): not modelled
  for (const m of lodMeshes) if (!m.geometry || m.subMeshes?.length !== 1 || m.skeleton || m.morphTargetManager || !m.material || m.billboardMode !== 0) return 0;
  // the copies, in the order Babylon meets them (the scene's mesh order). NOTHING is computed here: a world matrix forced before the
  // scene's own first evaluation would move what the frame's other readers see (the high view's ray picks the palms: measured, a mount
  // that forced the copies' matrices moved the 3v3's opening camera). Which copies qualify, which levels draw mirrored and the bounds
  // are settled while the shaders warm, from the state Babylon itself left (settle).
  const order = new Map<AbstractMesh, number>(); scene.meshes.forEach((m, i) => order.set(m, i));
  const inst = (plainCopies ? plainCopies.filter((m) => m !== master) : master.instances).filter((i) => !i.isDisposed() && order.has(i)).sort((a, b) => order.get(a)! - order.get(b)!);
  if (plainCopies && (!order.has(master) || inst.some((m) => order.get(m)! < order.get(master)!))) return 0;   // the master must be the first Babylon meets
  for (const i of inst) if (Object.keys((i as unknown as { instancedBuffers?: object }).instancedBuffers ?? {}).length) return 0;   // per-copy attributes: not modelled
  const candidates: Member[] = [{ mesh: master, layerMask: master.layerMask }, ...inst.map((i) => ({ mesh: i as AbstractMesh, layerMask: i.layerMask }))];
  if (candidates.length < 2) return 0;
  if ((scene.getEngine() as unknown as { isWebGPU?: boolean }).isWebGPU) return 0;   // the plugin is GLSL
  for (const m of lodMeshes) exactNormalsOn(m.material!);
  const levels: Level[] = lodMeshes.map((src, k) => {
    const b = new Mesh(`${THIN_PREFIX}${tag}_${src.name}_${k}`, scene);
    src.geometry!.applyToMesh(b);
    const owner = thinGeomOwner.get(src.geometry!);
    if (owner && !owner.isDisposed()) b.makeGeometryUnique(); else thinGeomOwner.set(src.geometry!, b);
    b.isPickable = false; b.checkCollisions = false; b.alwaysSelectAsActiveMesh = true; b.doNotSyncBoundingInfo = true;
    b.metadata = { felNoFade: true, felThinOf: src.name };
    (b as unknown as { intersects: () => PickingInfo }).intersects = () => new PickingInfo();
    b.freezeWorldMatrix();
    copyLook(src, b); b.layerMask = master.layerMask;
    const data = new Float32Array(candidates.length * 16);
    candidates.forEach((mm, i) => data.set(mm.mesh.getWorldMatrix().asArray(), i * 16));   // (as they stand: only for the warm-up compile)
    b.thinInstanceSetBuffer('matrix', data, 16, false);
    b.thinInstanceCount = candidates.length;   // every copy while the shaders warm (an empty batch would compile the plain variant)
    b.isVisible = false;
    return { mesh: src, batch: b, data, count: candidates.length, mirrored: false };
  });
  const members = candidates;
  const mats = alikeMaterials ? new Map<AbstractMesh, Material | null>(candidates.map((c) => [c.mesh, c.mesh.material])) : null;
  const g: Group = { master, members, candidates, levels, tag, plain: !!plainCopies, mats, ready: false, on: false, gaveUp: false, waited: 0, why: 'warming', masterVisibility: master.visibility, disposed: null };
  g.disposed = master.onDisposeObservable.add(() => unmount(scene, g)) as unknown as Observer<unknown>;
  regOf(scene).groups.push(g);
  return members.length;
}

/** What the renderer reads per mesh, from a level mesh onto its batch. Returns whether anything was different. */
function copyLook(src: Mesh, b: Mesh): boolean {
  let d = false;
  const set = <K extends keyof Mesh>(k: K, v: Mesh[K]): void => { if (b[k] !== v) { b[k] = v; d = true; } };
  set('material', src.material); set('sideOrientation', src.sideOrientation); set('receiveShadows', src.receiveShadows);
  set('hasVertexAlpha', src.hasVertexAlpha); set('useVertexColors', src.useVertexColors); set('applyFog', src.applyFog);
  set('renderingGroupId', src.renderingGroupId); set('alphaIndex', src.alphaIndex); set('visibility', src.visibility);
  set('renderOutline', src.renderOutline); set('outlineWidth', src.outlineWidth); set('renderOverlay', src.renderOverlay); set('overlayAlpha', src.overlayAlpha);
  if (!b.outlineColor.equals(src.outlineColor)) { b.outlineColor.copyFrom(src.outlineColor); d = true; }
  if (!b.overlayColor.equals(src.overlayColor)) { b.overlayColor.copyFrom(src.overlayColor); d = true; }
  // the normals' inverse-transpose (NONUNIFORMSCALING) is chosen by the drawing mesh's scaling: the level's, not the batch's mirror
  const nus = (src as unknown as { nonUniformScaling: boolean }).nonUniformScaling;
  const bb = b as unknown as { nonUniformScaling: boolean; _updateNonUniformScalingState(v: boolean): boolean };
  if (bb.nonUniformScaling !== nus) { bb._updateNonUniformScalingState(nus); d = true; }
  return d;
}

function unmount(scene: Scene, g: Group): void {
  const reg = regs.get(scene);
  back(g, 'disposed');
  for (const l of g.levels) if (!l.batch.isDisposed()) l.batch.dispose(false, false);
  if (reg) { reg.groups = reg.groups.filter((x) => x !== g); if (!reg.groups.length && !reg.joins.length && reg.obs) { scene.onBeforeActiveMeshesEvaluationObservable.remove(reg.obs); reg.obs = null; regs.delete(scene); } }
}

/** The copies draw themselves again (this frame, if called before the evaluation). */
function back(g: Group, why: string): void {
  if (g.on) { const reg = regs.get(g.master.getScene()); if (reg) reg.backs++; }
  g.on = false; g.why = why;
  for (const m of g.candidates) if (!m.mesh.isDisposed()) m.mesh.layerMask = m.layerMask;
  for (const l of g.levels) if (!l.batch.isDisposed()) l.batch.isVisible = false;
}

function lightsAlike(a: readonly Light[], b: readonly Light[]): boolean { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
function diffDefines(a: string, b: string): string { const A = new Set(a.split('\n')), B = new Set(b.split('\n')); return [...[...A].filter((x) => !B.has(x)).map((x) => `-${x}`), ...[...B].filter((x) => !A.has(x)).map((x) => `+${x}`)].join(' ').slice(0, 200); }
function definesOf(m: Mesh): string | null { const d = m.subMeshes?.[0]?.materialDefines as { toString(): string } | null | undefined; return d ? d.toString() : null; }

/** From the state Babylon left (never computed here): which levels draw mirrored (the batch's world follows, and its scaling state
 *  is taken from the level again after), the batches' bounds (the master's own world box), and which copies qualify (a copy Babylon
 *  would draw as a regular mesh — a mirrored instance of an unmirrored level, or the other way — stays as it is). */
function settle(g: Group): void {
  const bb = g.master.getBoundingInfo().boundingBox, lo = bb.minimumWorld, hi = bb.maximumWorld;
  for (const l of g.levels) {
    const m = det(l.mesh) < 0, b = l.batch;
    if (m !== l.mirrored) { l.mirrored = m; b.unfreezeWorldMatrix(); b.scaling.set(1, 1, m ? -1 : 1); b.freezeWorldMatrix(); copyLook(l.mesh, b); }
    const lz = m ? -hi.z : lo.z, hz = m ? -lo.z : hi.z;
    b.setBoundingInfo(new BoundingInfo(new Vector3(lo.x, lo.y, lz), new Vector3(hi.x, hi.y, hz), b.getWorldMatrix()));
  }
  g.members = g.candidates.filter((c) => c.mesh === g.master || g.levels.every((l) => (det(l.mesh) >= 0) === (det(c.mesh) >= 0)));
}

/** Ready to draw in the copies' place: shaders compiled, the same lights, the same defines as the level's instanced draw. '' = yes. */
function notReady(g: Group): string {
  settle(g);
  if (g.members.length < 2) return 'no copies';
  // a plain copy is judged again once Babylon has computed it (its scaling state is read off its world matrix)
  if (g.plain) for (const m of g.candidates) { const why = m.mesh === g.master ? '' : plainAlike(g.master, m.mesh as Mesh, !!g.mats, g.mats); if (why) return `copy unlike the master (${m.mesh.name}: ${why})`; }
  for (const l of g.levels) {
    // the level's instanced draw prepared (its defines, its shader: what it draws the copies with) — through its material, not
    // Mesh.isReady, which would compute a level mesh's world matrix — and the batch's thin one
    const mat = l.mesh.material as Material & { _storeEffectOnSubMeshes: boolean; isReadyForSubMesh(m: AbstractMesh, s: unknown, i?: boolean): boolean };
    // (a plain group's copies draw as plain meshes: their own draw is the non-instanced one; definesAlike ignores the INSTANCES lines)
    const levelReady = mat._storeEffectOnSubMeshes ? mat.isReadyForSubMesh(l.mesh, l.mesh.subMeshes[0], !g.plain) : mat.isReady(l.mesh, !g.plain);
    if (!levelReady || copyLook(l.mesh, l.batch) || !l.batch.isReady(true)) return 'shaders';
    if (!lightsAlike(l.batch.lightSources, l.mesh.lightSources)) return `lights differ (${l.mesh.name})`;
    const a = definesOf(l.mesh), b = definesOf(l.batch);
    if (!a || !b) return 'shaders';
    if (!definesAlike(a, b)) return `defines differ (${l.mesh.name}): ${diffDefines(a, b)}`;
    if (!/#define FEL_THIN_EXACT/.test(b)) return `no exact normals (${l.mesh.name})`;
    const vs = (l.batch.subMeshes[0].effect as unknown as { vertexSourceCode?: string } | null)?.vertexSourceCode ?? '';
    if (!vs) return 'shaders';
    // the thin branch gone after the preprocessor, or (an engine that keeps the directives) guarded by the patched condition
    if (THIN_BRANCH_LEFT.test(vs) && !vs.includes('!defined(FEL_THIN_EXACT)')) return `thin normals left in the shader (${l.mesh.name})`;
  }
  return '';
}

/** Something the batch does not model has changed: the copies must draw themselves. '' = nothing. */
function changed(g: Group): string {
  if (g.master.isDisposed()) return 'disposed';
  if (g.master.visibility !== g.masterVisibility) return 'master visibility';
  for (const l of g.levels) {
    if (l.mesh.isDisposed() || l.batch.isDisposed()) return 'disposed';
    if (g.ready && (det(l.mesh) < 0) !== l.mirrored) return `level turned (${l.mesh.name})`;
  }
  for (const m of g.candidates) if (m.mesh.isDisposed()) return 'copy disposed';
  if (g.plain && g.mats) {
    const k = lookButMaterial(g.master);
    for (const m of g.candidates) if (m.mesh.material !== g.mats.get(m.mesh) || (m.mesh !== g.master && lookButMaterial(m.mesh as Mesh) !== k)) return 'copy look';
  } else if (g.plain) { const k = plainLookOf(g.master); for (const m of g.candidates) if (m.mesh !== g.master && plainLookOf(m.mesh as Mesh) !== k) return 'copy look'; }
  return '';
}

function tick(scene: Scene, reg: Reg): void {
  const cam = scene.activeCamera;
  if (!cam) return;
  reg.frames++;
  const planes = scene.frustumPlanes as Plane[];
  const skipClip = (scene as unknown as { _skipFrustumClipping?: boolean })._skipFrustumClipping === true;
  for (const j of reg.joins) joinTick(reg, j, cam, planes, skipClip);
  const rest = asleepIn(scene);
  for (const g of reg.groups) {
    if (g.gaveUp) continue;
    if (rest.size && rest.has(g.master) && g.levels.every((l) => !l.batch.isVisible)) continue;   // its place is asleep, and none of it is drawn (core/placeSleep)
    if (!reg.enabled || reg.offTags.has(g.tag)) { if (g.on) back(g, 'probe'); continue; }
    // something the batch does not model: the copies draw themselves while it lasts (a disposed copy: for good)
    const why = changed(g);
    if (why) { if (g.on || g.why !== why) back(g, why); if (why.includes('disposed')) g.gaveUp = true; continue; }
    // a level mesh whose look changed (a material swapped, shadows received later): the batch takes it on, and warms again first
    let relook = false;
    for (const l of g.levels) if (copyLook(l.mesh, l.batch)) relook = true;
    if (relook) { g.ready = false; g.waited = 0; back(g, 'relook'); }
    if (!g.ready) {
      const nr = notReady(g);
      if (nr) {
        g.why = nr;
        if ((nr !== 'shaders' && nr !== 'no copies') || ++g.waited > THIN_READY_FRAMES) { g.gaveUp = true; back(g, nr); console.info(`[FEL-THIN] ${g.master.name}: the copies keep drawing (${nr})`); }
        continue;
      }
      g.ready = true;
    }
    if (!g.on) { g.on = true; g.why = ''; reg.swaps++; for (const m of g.members) m.mesh.layerMask = THIN_HIDE_MASK; }
    // a copy whose layer someone else set since: that is its layer now (the batch honours it), and it leaves the camera's pass again
    else for (const m of g.members) if (m.mesh.layerMask !== THIN_HIDE_MASK) { m.layerMask = m.mesh.layerMask; m.mesh.layerMask = THIN_HIDE_MASK; reg.relayers++; }
    pick(scene, cam, planes, skipClip, g);
  }
}

/** This frame's copies per level, judged as Scene._evaluateActiveMeshes judges them, into the levels' buffers. */
function pick(scene: Scene, cam: Camera, planes: Plane[], skipClip: boolean, g: Group): void {
  const sel = (scene as unknown as { customLODSelector?: (m: AbstractMesh, c: Camera) => Nullable<AbstractMesh> }).customLODSelector;
  for (const l of g.levels) l.count = 0;
  let dirty = 0;
  for (const mm of g.members) {
    const m = mm.mesh;
    if (!m.isEnabled() || m.scaling.hasAZeroComponent) continue;
    m.computeWorldMatrix();
    const lod0 = sel ? sel(m, cam) : m.getLOD(cam);
    if (!lod0) continue;
    const lod = g.plain && lod0 === m ? g.master : lod0;   // a plain copy (no detail levels) draws the master's vertex data
    if (!m.isVisible || !(m.visibility > 0) || (mm.layerMask & cam.layerMask) === 0) continue;
    if (!(skipClip || m.alwaysSelectAsActiveMesh || m.isInFrustum(planes))) continue;
    let l: Level | undefined;
    for (const x of g.levels) if (x.mesh === lod) { l = x; break; }
    if (!l) { g.gaveUp = true; back(g, `unknown level ${lod.name}`); return; }
    if (writeMember(l.data, l.count * 16, (m.getWorldMatrix() as Matrix).asArray(), l.mirrored)) dirty |= 1 << g.levels.indexOf(l);
    l.count++;
  }
  g.levels.forEach((l, k) => {
    const b = l.batch;
    if (b.thinInstanceCount !== l.count && l.count > 0) { b.thinInstanceCount = l.count; dirty |= 1 << k; }
    if (l.count > 0 && dirty & (1 << k)) b.thinInstanceBufferUpdated('matrix');
    b.isVisible = l.count > 0;
  });
}

// ── phase1-finish (lane/phase1-finish, 2026-12-04; owner card v14: 3-Point sideways, "Do the two safe cuts") ─────────────────────────
// THIN-INSTANCED MASTERS JOINED. The venue props are thin instances already (VenueProps: one master per model part, its placements in
// its matrix buffer, the master parked at identity). Two MODELS whose part is the same shape and look (3-Point's two boats in view,
// sail_billboard_0 and _1: the same hull, the same mast; their sails differ) are still two masters, two active meshes. Here one batch
// mesh (its own copy of the first master's vertex data, compared value for value with every other master's; the first master's
// material, every other master's the same value for value) draws every master's matrices, the masters in the order given and each
// master's in its own order. A thin instance is drawn at the drawing mesh's world × its matrix, and every master's world is the
// same (identity, compared bit for bit), so each copy is drawn at the matrix it was drawn at. The masters leave the camera's pass
// (THIN_HIDE_MASK) and stay in the shadow maps as they were. The batch is shown exactly when Babylon would draw any master (each
// judged as Scene._evaluateActiveMeshes judges it: enabled, visible, its layer, in the frustum by its own bounds); a master out of
// view while the other is in sends its copies to the GPU, which clips them: the same pixels. Anything that changes a master (its
// buffer, its count, its material, its look, its world, shown or not) puts every master back that frame.
type Join = {
  tag: string; masters: Mesh[]; masks: number[]; mats: Array<Material | null>; bufs: Array<Float32Array | null>; counts: number[];
  batch: Mesh; ready: boolean; on: boolean; gaveUp: boolean; waited: number; why: string;
};
function thinData(m: Mesh): Float32Array | null { return (m as unknown as { _thinInstanceDataStorage?: { matrixData?: Float32Array | null } })._thinInstanceDataStorage?.matrixData ?? null; }
function hasUserThinBuffers(m: Mesh): boolean { const u = (m as unknown as { _userThinInstanceBuffersStorage?: { data?: object } })._userThinInstanceBuffersStorage; return !!u && Object.keys(u.data ?? {}).length > 0; }
function sameWorldBits(a: AbstractMesh, b: AbstractMesh): boolean { const x = a.getWorldMatrix().m, y = b.getWorldMatrix().m; for (let i = 0; i < 16; i++) if (x[i] !== y[i]) return false; return true; }
/** Pure-ish: why thin-instanced `m` cannot be drawn by `first`'s batch ('' = it can). */
function joinAlike(first: Mesh, m: Mesh): string {
  if (!(m instanceof Mesh) || m.getClassName() !== 'Mesh' || m.isDisposed() || !m.geometry) return 'not a plain mesh';
  if (!m.hasThinInstances || m.thinInstanceCount < 1 || !thinData(m) || hasUserThinBuffers(m)) return 'not thin-instanced';
  if (m.skeleton || m.morphTargetManager || m.getLODLevels().length || m.subMeshes?.length !== 1 || m.billboardMode !== 0) return 'not modelled';
  if (m === first) return '';
  if (!materialsAlike(first.material, m.material) || !m.material) return 'material';
  if (lookButMaterial(m) !== lookButMaterial(first)) return 'look';
  if (!sameWorldBits(first, m) || det(m) < 0) return 'world';
  const a = first.subMeshes[0], b = m.subMeshes[0];
  if (a.verticesStart !== b.verticesStart || a.verticesCount !== b.verticesCount || a.indexStart !== b.indexStart || a.indexCount !== b.indexCount) return 'sub-mesh range';
  if (m.geometry !== first.geometry) {
    const shape = (k: string): boolean => !/^(world\d|previousWorld\d|instanceColor)$/.test(k);
    const ka = first.getVerticesDataKinds().filter(shape).sort(), kb = m.getVerticesDataKinds().filter(shape).sort();
    if (ka.join() !== kb.join()) return 'vertex kinds';
    for (const k of ka) if (!sameArray(first.getVerticesData(k), m.getVerticesData(k))) return `vertex data (${k})`;
    if (!sameArray(first.getIndices(), m.getIndices())) return 'indices';
  }
  return '';
}

/** Draw thin-instanced masters of one shape and look as one batch (see above). Same knob and tier as mountThinLod. Returns the masters
 *  joined (0 = none: fewer than two, or one is not alike — logged). */
export function mountThinJoin(scene: Scene, masters: readonly Mesh[], tag: string): number {
  const tier = (scene.metadata as { felTier?: string } | null)?.felTier;
  if (!thinLodOnFor(tier, feel('perf.thinLodProps', THIN_LOD_ON))) return 0;
  if ((scene as unknown as { _selectionOctree?: unknown })._selectionOctree) return 0;
  const first = masters[0];
  if (!first || masters.length < 2) return 0;
  for (const m of masters) { const why = joinAlike(first, m); if (why) { console.info(`[FEL-THIN] ${tag}: ${m.name} not joined (${why})`); return 0; } }
  const b = new Mesh(`${THIN_PREFIX}${tag}_${first.name}`, scene);
  first.geometry!.applyToMesh(b);
  b.makeGeometryUnique();   // the thin-instance buffer lives on the geometry: the batch's own copy (the same values)
  for (const k of b.getVerticesDataKinds()) if (/^(world\d|previousWorld\d|instanceColor)$/.test(k)) b.removeVerticesData(k);
  b.isPickable = false; b.checkCollisions = false; b.alwaysSelectAsActiveMesh = true; b.doNotSyncBoundingInfo = true;
  b.metadata = { felNoFade: true, felThinOf: first.name, felThinJoin: true };
  (b as unknown as { intersects: () => PickingInfo }).intersects = () => new PickingInfo();
  b.parent = first.parent; b.position.copyFrom(first.position); b.rotationQuaternion = first.rotationQuaternion?.clone() ?? null; b.rotation.copyFrom(first.rotation); b.scaling.copyFrom(first.scaling);
  copyLook(first, b); b.layerMask = first.layerMask;
  const total = masters.reduce((n, m) => n + m.thinInstanceCount, 0);
  const data = new Float32Array(total * 16);
  let at = 0;
  for (const m of masters) { const d = thinData(m)!; data.set(d.subarray(0, m.thinInstanceCount * 16), at); at += m.thinInstanceCount * 16; }
  b.thinInstanceSetBuffer('matrix', data, 16, true);
  b.isVisible = false;
  const j: Join = { tag, masters: [...masters], masks: masters.map((m) => m.layerMask), mats: masters.map((m) => m.material), bufs: masters.map((m) => thinData(m)),
    counts: masters.map((m) => m.thinInstanceCount), batch: b, ready: false, on: false, gaveUp: false, waited: 0, why: 'warming' };
  regOf(scene).joins.push(j);
  console.info(`[FEL-THIN] ${tag}: ${masters.length} thin-instanced masters of ${first.name} (${total} copies) joined into one batch`);
  return masters.length;
}
function joinBack(j: Join, why: string): void {
  if (j.on) { const reg = regs.get(j.batch.getScene()); if (reg) reg.backs++; }
  j.on = false; j.why = why;
  j.masters.forEach((m, i) => { if (!m.isDisposed() && m.layerMask === THIN_HIDE_MASK) m.layerMask = j.masks[i]; });
  if (!j.batch.isDisposed()) j.batch.isVisible = false;
}
function joinUnmount(scene: Scene, j: Join): void {
  joinBack(j, 'unmounted');
  if (!j.batch.isDisposed()) j.batch.dispose(false, false);
  const reg = regs.get(scene);
  if (reg) { reg.joins = reg.joins.filter((x) => x !== j); if (!reg.groups.length && !reg.joins.length && reg.obs) { scene.onBeforeActiveMeshesEvaluationObservable.remove(reg.obs); reg.obs = null; regs.delete(scene); } }
}
/** What a join does not model has changed ('' = nothing). */
function joinChanged(j: Join): string {
  const first = j.masters[0];
  for (let i = 0; i < j.masters.length; i++) {
    const m = j.masters[i];
    if (m.isDisposed()) return 'disposed';
    if (m.material !== j.mats[i] || thinData(m) !== j.bufs[i] || m.thinInstanceCount !== j.counts[i]) return `master changed (${m.name})`;
    if (i > 0 && (lookButMaterial(m) !== lookButMaterial(first) || !sameWorldBits(first, m))) return `master look (${m.name})`;
  }
  return '';
}
function joinTick(reg: Reg, j: Join, cam: Camera, planes: Plane[], skipClip: boolean): void {
  if (j.gaveUp) return;
  if (!reg.enabled || reg.offTags.has(j.tag)) { if (j.on) joinBack(j, 'probe'); return; }
  const why = joinChanged(j);
  if (why) {
    j.gaveUp = true; joinBack(j, why); console.info(`[FEL-THIN] ${j.tag}: the masters draw themselves again (${why})`);
    if (why === 'disposed') joinUnmount(j.batch.getScene(), j);   // the venue went: the batch goes with it
    return;
  }
  if (!j.ready) {
    // the batch's shader ready, the same lights as the first master's, and its defines the first master's exactly (both thin draws)
    const first = j.masters[0];
    copyLook(first, j.batch);
    const r = j.batch.isReady(true) && first.isReady(true);
    const a = definesOf(first), d = definesOf(j.batch);
    if (!r || !a || !d) { if (++j.waited > THIN_READY_FRAMES) { j.gaveUp = true; joinBack(j, 'shaders'); } return; }
    if (!lightsAlike(j.batch.lightSources, first.lightSources)) { j.gaveUp = true; joinBack(j, 'lights differ'); return; }
    if (a !== d) { j.gaveUp = true; joinBack(j, `defines differ: ${diffDefines(a, d)}`); console.info(`[FEL-THIN] ${j.tag}: not joined (defines differ)`); return; }
    j.ready = true;
  }
  // shown when Babylon would draw any master this frame
  let any = false;
  j.masters.forEach((m, i) => {
    if (m.layerMask !== THIN_HIDE_MASK) j.masks[i] = m.layerMask;   // a layer someone else set since is the master's own
    if (!m.isEnabled() || !m.isVisible || !(m.visibility > 0) || (j.masks[i] & cam.layerMask) === 0 || m.scaling.hasAZeroComponent) return;
    if (skipClip || m.alwaysSelectAsActiveMesh || m.isInFrustum(planes)) any = true;
  });
  if (!j.on) { j.on = true; j.why = ''; reg.swaps++; }
  for (const m of j.masters) m.layerMask = THIN_HIDE_MASK;
  j.batch.isVisible = any;
}
