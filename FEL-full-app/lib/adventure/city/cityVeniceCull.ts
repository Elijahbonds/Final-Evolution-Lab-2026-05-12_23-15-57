/**
 * VENICE FROM THE CITY, PIECE BY PIECE (lane/city-cull, 2026-12-16; city-c4a's and city-c4b's finding: the `city` phone row read over
 * on Soundcheck Row and beside the Nexus campus, on the frames facing west). Knob `city.veniceCull` (group "City · shell"); 0 = today.
 *
 * WHY. Venice streams as one scene (CityMode: its hub's root is hidden past VENICE_HIDE_M = 360 m from its park and shown again inside
 * VENICE_SHOW_M = 320 m, city-shell's tuned numbers, unchanged here). Soundcheck Row's west end is ~285–306 m from the park, so the whole
 * of Venice was drawn there: the four hoops (78 k vertices each), the court paint, the rings, the pier, the kit, the watchers — about
 * 30 draws and 34–40 active meshes on a sideways phone frame facing west, which took the frame over the row (77 / 56 at the stop,
 * 68–69 / 57–58 beside Groove Academy, 72 / 60 beside the campus, against 76 / 56).
 *
 * WHAT. City-shell chose 360 m because through Venice's haze a thing that far is ~98 % haze colour (EXP2 at the shipped density
 * 0.0055: exp(−(0.0055 × 360)²) = 2 % of its own colour left). This applies that same distance PER PIECE, from the camera, instead
 * of to the whole of Venice from the player: from the city, a piece of Venice whose nearest point is past VENICE_HIDE_M from the camera
 * is moved to a layer no camera draws (the thin-LOD batches' hidden layer, as lane/adv-phone's far hub does: no setEnabled, so the
 * phone's cached shadow map is not re-baked, and nothing Venice's own code toggles is touched); it is drawn again once its nearest point
 * is VENICE_CULL_HYST_M inside that distance. What stays at Soundcheck is what is nearer than that: the sand, the park slab, the bike
 * path, the sea, the planter islands, the fences, posts and benches (merged meshes that reach toward you), the story gate.
 *
 * NEVER IN THE PARK. While the player is inside Venice's park nothing is hidden (Venice inside the city is Venice's frame exactly,
 * city.phoneParkQuiet's rule), and `/play/venice` never runs this (CityMode only). Venice's palms are left alone: their thin-LOD batches
 * own their layer (scene/thinLodBatch).
 *
 * ONE SHAPE, ONE MESH (knob `city.veniceBatch`, the second half; 0 = the cull alone). Commons and Highpine are nearer Venice (~180 m
 * from its park): every piece is inside the hide distance there and the frames facing Venice still read 60 / 61 active meshes. Venice
 * draws some shapes several times as separate meshes: the four hoops (one scan, cloned), the gold ring (a master and its instances),
 * the painted court (a master and three instances). From the city each such set is drawn as ONE mesh with a thin copy per member
 * (the same shape, material, place, shadows received and layer: the same picture), and the members go to the hidden layer. A copy past
 * the hide distance is dropped as its piece would be. The city's own rings (instances of Venice's ring parented to the city) are not
 * members: they stay instances of the master, which draws them while it is itself on the hidden layer. In the park the members are
 * themselves again and the batches are not drawn.
 */

import { BoundingInfo, Matrix, Mesh, Vector3, type AbstractMesh, type InstancedMesh, type Scene, type TransformNode } from '@babylonjs/core';
import { THIN_HIDE_MASK } from '@/lib/babylon/scene/thinLodBatch';
import { ownGeometry, placesOn } from '@/lib/babylon/visual/ownPlaces';
import { feel } from '@/lib/feel-panel/feel';

/** city.veniceCull: 1 = from the city, Venice's pieces past the hide distance from the camera are not drawn; 0 = the whole of Venice
 *  while its root is shown (today). Measured inside the `city` row at every place with it on (docs/FEEL-PANEL.md "city-cull"). */
export const CITY_VENICE_CULL = 1;
export const cityVeniceCullOn = (): boolean => feel('city.veniceCull', CITY_VENICE_CULL) >= 0.5;
/** A hidden piece is drawn again once its nearest point is this far inside the hide distance (m). New number, this lane: at 352 m the
 *  haze leaves 2.4 % of its colour, so the swap is never seen; it keeps a piece on the line from swapping every step. */
export const VENICE_CULL_HYST_M = 8;
/** The cull re-reads the camera this often (frames) when the camera has not moved VENICE_CULL_MOVE_M; a fast travel re-reads at once. */
export const VENICE_CULL_EVERY = 10;
export const VENICE_CULL_MOVE_M = 4;

/** city.veniceBatch: 1 = from the city, Venice's sets of one shape (hoops, rings, court paint) are drawn as one mesh each; 0 = as
 *  Venice builds them. Needs city.veniceCull (it rides the cull's look). */
export const CITY_VENICE_BATCH = 1;
export const cityVeniceBatchOn = (): boolean => feel('city.veniceBatch', CITY_VENICE_BATCH) >= 0.5;

/** city.veniceSetsOwn (lane/scenery-seat, 2026-12-24): 1 = two sets of one shape (the same scan in two materials, or a shape the venue draws as
 *  copies of its own) each keep their places; 0 = as before: the places live on the shape, so the last set filled moved the other onto its own. */
export const CITY_VENICE_SETS_OWN = 1;
export const cityVeniceSetsOwnOn = (): boolean => feel('city.veniceSetsOwn', CITY_VENICE_SETS_OWN) >= 0.5;

/** The parts of a mesh that decide whether a thin copy of another mesh draws it the same (pure data, so the rule is testable). */
export interface BatchTraits {
  geometryId: number | null; materialId: number | null; subMeshes: number; wholeRange: boolean;
  skinned: boolean; morphed: boolean; billboard: number; thin: number; perInstanceBuffers: number; observed: boolean;
  outlined: boolean; flipped: boolean; receiveShadows: boolean; renderingGroupId: number; layerMask: number; alphaIndex: number;
  visibility: number; sideOverride: number | null; vertexAlpha: boolean;
}

/** Pure: a mesh may be drawn as a thin copy (one whole shape, one material, nothing per mesh a thin copy would not carry). */
export function veniceBatchable(t: BatchTraits): boolean {
  return t.geometryId !== null && t.materialId !== null && t.subMeshes === 1 && t.wholeRange && !t.skinned && !t.morphed
    && t.billboard === 0 && t.thin === 0 && t.perInstanceBuffers === 0 && !t.observed && !t.outlined && t.visibility === 1;
}

/** Pure: meshes with the same key draw the same as thin copies of one mesh. */
export function veniceBatchKey(t: BatchTraits): string {
  return [t.geometryId, t.materialId, t.flipped ? -1 : 1, t.receiveShadows ? 1 : 0, t.renderingGroupId, t.layerMask, t.alphaIndex, t.sideOverride ?? 'm', t.vertexAlpha ? 1 : 0].join('|');
}

function traitsOf(m: AbstractMesh): BatchTraits {
  const src = ((m as InstancedMesh).sourceMesh ?? m) as Mesh;
  const g = src.geometry ?? null, mat = m.material;
  const sm = src.subMeshes ?? [];
  const ib = (src as Mesh & { instancedBuffers?: Record<string, unknown> }).instancedBuffers;
  return {
    geometryId: g ? g.uniqueId : null,
    materialId: mat && !(mat as unknown as { subMaterials?: unknown }).subMaterials ? mat.uniqueId : null,
    subMeshes: sm.length,
    wholeRange: sm.length === 1 && !!g && sm[0].indexStart === 0 && sm[0].indexCount === g.getTotalIndices() && sm[0].verticesStart === 0,
    skinned: !!m.skeleton || !!src.skeleton, morphed: !!src.morphTargetManager, billboard: m.billboardMode | src.billboardMode,
    thin: (src.thinInstanceCount ?? 0), perInstanceBuffers: ib ? Object.keys(ib).length : 0,
    observed: !!((m as Mesh).onBeforeRenderObservable?.hasObservers() || src.onBeforeRenderObservable?.hasObservers() || (m as Mesh).onAfterRenderObservable?.hasObservers()),
    outlined: m.renderOutline || m.renderOverlay || !!(m as AbstractMesh & { edgesRenderer?: unknown }).edgesRenderer,
    flipped: m.getWorldMatrix().determinant() < 0, receiveShadows: m.receiveShadows, renderingGroupId: m.renderingGroupId,
    layerMask: m.layerMask, alphaIndex: m.alphaIndex, visibility: m.visibility, sideOverride: src.overrideMaterialSideOrientation ?? null,
    vertexAlpha: src.hasVertexAlpha,
  };
}

/** Pure: the piece is hidden after this look (hysteresis: a hidden one waits until it is `hyst` inside). */
export function veniceCulled(nearM: number, hideM: number, wasHidden: boolean, hyst = VENICE_CULL_HYST_M): boolean {
  return wasHidden ? nearM > hideM - hyst : nearM > hideM;
}

/** Pure: the cull may touch this mesh — Venice's own (under its hub's root) or its watchers (the crowd is not parented to the root),
 *  never a palm or a thin-LOD batch (those own their layer). */
export function veniceCullable(name: string, underRoot: boolean): boolean {
  if (/palm|^__felThin_/i.test(name)) return false;
  return underRoot || /^__crowd_venice/.test(name);
}

/** Pure: the nearest distance on the ground from (cx, cz) to any of the spheres (centres as x, z pairs, one radius). */
export function nearestXZ(cx: number, cz: number, centres: ArrayLike<number>, r: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < centres.length; i += 2) best = Math.min(best, Math.hypot(centres[i] - cx, centres[i + 1] - cz) - r);
  return best;
}

export interface VeniceCull {
  /** Every frame from the city: the camera on the ground, and whether the cull applies (false = the player is in Venice's park). */
  frame(camX: number, camZ: number, on: boolean): void;
  /** The probe's readout: Venice's pieces seen, how many are hidden now, the batches (sets drawn as one mesh) and their copies drawn. */
  stats(): { pieces: number; hidden: number; looks: number; batches: number; copies: number };
  dispose(): void;
}

interface Batch { key: string; twin: Mesh; members: AbstractMesh[]; far: Set<AbstractMesh>; data: Float32Array; drawn: number }

/** Mount the cull for Venice's hub root (and, with `batch`, the one-mesh sets). Restores every piece it hid when off or disposed. */
export function mountVeniceCull(scene: Scene, root: TransformNode, hideM: number, batch = false): VeniceCull {
  const mine = new Map<AbstractMesh, number>();   // hidden by this cull → the layer it had
  let list: AbstractMesh[] = [], seen = -1, frames = 0, looks = 0, lastX = NaN, lastZ = NaN, on = false;
  let batches: Batch[] = [];
  const twins = new Set<AbstractMesh>();
  const under = (m: AbstractMesh): boolean => { for (let p = m.parent; p; p = p.parent) if (p === root) return true; return false; };
  const hide = (m: AbstractMesh): void => {
    if (mine.has(m) || m.layerMask === THIN_HIDE_MASK) return;   // already off (a thin-LOD batch's copy): not this cull's
    mine.set(m, m.layerMask); m.layerMask = THIN_HIDE_MASK;
  };
  const show = (m: AbstractMesh): void => {
    const k = mine.get(m);
    if (k === undefined) return;
    mine.delete(m);
    if (!m.isDisposed() && m.layerMask === THIN_HIDE_MASK) m.layerMask = k;
  };
  const drop = (b: Batch): void => { for (const m of b.members) show(m); twins.delete(b.twin); b.twin.dispose(false, false); };
  // the sets of one shape among Venice's pieces (2 or more members), each drawn by one twin under the root
  const regroup = (cands: AbstractMesh[]): void => {
    const by = new Map<string, AbstractMesh[]>();
    for (const m of cands) {
      if (m.layerMask === THIN_HIDE_MASK && !mine.has(m)) continue;   // someone else's hidden layer
      const t = traitsOf(m);
      t.layerMask = mine.get(m) ?? m.layerMask;
      if (!veniceBatchable(t)) continue;
      const k = veniceBatchKey(t);
      const g = by.get(k);
      if (g) g.push(m); else by.set(k, [m]);
    }
    const keep: Batch[] = [];
    for (const b of batches) {
      const g = by.get(b.key);
      if (g && g.length === b.members.length && g.every((m, i) => m === b.members[i]) && !b.twin.isDisposed()) { keep.push(b); by.delete(b.key); } else drop(b);
    }
    for (const [key, members] of by) {
      if (members.length < 2) continue;
      const m0 = members[0], src = ((m0 as InstancedMesh).sourceMesh ?? m0) as Mesh;
      const twin = new Mesh(`venice_cullbatch_${src.name}`, scene);
      const shared = placesOn(src.geometry!);   // another set of this shape (another material, a venue's own copies) keeps its places there
      src.geometry!.applyToMesh(twin);
      if (shared && cityVeniceSetsOwnOn()) ownGeometry(twin);
      twin.material = m0.material; twin.parent = root; twin.isPickable = false;
      // a mirrored set (a glTF scan) is drawn by a mirrored twin, so each copy is unmirrored and the faces wind as the members' do
      const rootFlip = root.getWorldMatrix().determinant() < 0, flip = m0.getWorldMatrix().determinant() < 0;
      twin.scaling.z = rootFlip !== flip ? -1 : 1;
      twin.receiveShadows = m0.receiveShadows; twin.renderingGroupId = m0.renderingGroupId; twin.alphaIndex = m0.alphaIndex;
      twin.layerMask = mine.get(m0) ?? m0.layerMask; twin.hasVertexAlpha = src.hasVertexAlpha;
      twin.overrideMaterialSideOrientation = src.overrideMaterialSideOrientation ?? null;
      twin.doNotSyncBoundingInfo = true; twin.isVisible = false;
      const data = new Float32Array(16 * members.length);
      twin.thinInstanceSetBuffer('matrix', data, 16, false);
      twins.add(twin);
      keep.push({ key, twin, members, far: new Set(), data, drawn: 0 });
    }
    batches = keep;
  };
  const rescan = (): void => {
    const all = scene.meshes.filter((m) => !twins.has(m) && veniceCullable(m.name, under(m)));
    if (batch) {
      regroup(all.filter((m) => under(m)));
      const inSet = new Set<AbstractMesh>();
      for (const b of batches) for (const m of b.members) inSet.add(m);
      list = all.filter((m) => !inSet.has(m));
    } else list = all;
    seen = scene.meshes.length;
  };
  const xz: number[] = [];
  const near = (m: AbstractMesh, cx: number, cz: number): number => {
    const s = m.getBoundingInfo().boundingSphere;
    const thin = (m as Mesh).thinInstanceCount ?? 0;
    if (!(thin > 0)) return Math.hypot(s.centerWorld.x - cx, s.centerWorld.z - cz) - s.radiusWorld;
    // thin instances: each copy's place (a batch's bounds may be its one shape at the origin), with the bounds' radius (conservative).
    // The copies' matrices as drawn (the instance buffer's data; Babylon's own list of them is cached once and needs the GPU buffer)
    const store = (m as unknown as { _thinInstanceDataStorage?: { matrixData?: Float32Array | null; instancesCount?: number } })._thinInstanceDataStorage;
    const data = store?.matrixData, w = m.getWorldMatrix().m;
    if (!data || !(store!.instancesCount! > 0)) return Math.hypot(s.centerWorld.x - cx, s.centerWorld.z - cz) - s.radiusWorld;
    xz.length = 0;
    for (let i = 0; i < store!.instancesCount!; i++) {
      const lx = data[i * 16 + 12], ly = data[i * 16 + 13], lz = data[i * 16 + 14];
      xz.push(lx * w[0] + ly * w[4] + lz * w[8] + w[12], lx * w[2] + ly * w[6] + lz * w[10] + w[14]);
    }
    return nearestXZ(cx, cz, xz, s.radiusWorld);
  };
  const inv = new Matrix(), rel = new Matrix(), lo = new Vector3(), hi = new Vector3(), p = new Vector3();
  // a batch's copies for this look: each member drawn now and inside the hide distance, at its own place, in the twin's space
  const fill = (b: Batch, cx: number, cz: number): void => {
    if (b.twin.isDisposed()) return;   // the root went with it: the next rescan drops the set
    b.twin.computeWorldMatrix(true).invertToRef(inv);
    lo.setAll(Infinity); hi.setAll(-Infinity);
    let n = 0, changed = false;
    for (const m of b.members) {
      if (m.isDisposed()) continue;
      hide(m);   // drawn by the twin from here (or, past the hide distance, by nothing)
      if (!mine.has(m) || !m.isEnabled() || !m.isVisible || m.visibility <= 0) continue;
      const s = m.getBoundingInfo().boundingSphere;
      const far = veniceCulled(Math.hypot(s.centerWorld.x - cx, s.centerWorld.z - cz) - s.radiusWorld, hideM, b.far.has(m));
      if (far) { b.far.add(m); continue; }
      b.far.delete(m);
      m.computeWorldMatrix().multiplyToRef(inv, rel);
      for (let k = 0; k < 16; k++) { const v = rel.m[k]; if (b.data[n * 16 + k] !== v) { b.data[n * 16 + k] = v; changed = true; } }
      for (const c of m.getBoundingInfo().boundingBox.vectorsWorld) { Vector3.TransformCoordinatesToRef(c, inv, p); lo.minimizeInPlace(p); hi.maximizeInPlace(p); }
      n++;
    }
    if (n !== b.drawn) { b.twin.thinInstanceCount = n; b.drawn = n; changed = true; }
    if (changed && n > 0) { b.twin.thinInstanceBufferUpdated('matrix'); b.twin.setBoundingInfo(new BoundingInfo(lo, hi)); }
    b.twin.isVisible = n > 0;
  };
  const park = (): void => {
    for (const m of [...mine.keys()]) show(m);
    for (const b of batches) { b.twin.isVisible = false; b.far.clear(); }
  };
  return {
    frame(camX, camZ, nowOn) {
      if (!nowOn) { if (on || mine.size) park(); on = false; lastX = NaN; return; }
      const moved = !(Math.hypot(camX - lastX, camZ - lastZ) < VENICE_CULL_MOVE_M);
      if (on && !moved && ++frames % VENICE_CULL_EVERY !== 0) return;
      on = true; lastX = camX; lastZ = camZ; looks++;
      if (scene.meshes.length !== seen || looks % 30 === 0) rescan();   // the deferred dressing, the life and the watchers land later
      for (const m of list) {
        if (m.isDisposed()) { mine.delete(m); continue; }
        if (veniceCulled(near(m, camX, camZ), hideM, mine.has(m))) hide(m); else show(m);
      }
      for (const b of batches) fill(b, camX, camZ);
    },
    stats: () => ({ pieces: list.length, hidden: mine.size, looks, batches: batches.length, copies: batches.reduce((a, b) => a + (b.twin.isVisible ? b.drawn : 0), 0) }),
    dispose() { park(); for (const b of batches) drop(b); batches = []; list = []; },
  };
}
