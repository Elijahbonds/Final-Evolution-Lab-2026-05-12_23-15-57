// staticSetMerge — a venue's still scenery drawn by a few meshes (lane/football-perf, 2026-12-23; the football phone row).
//
// WHY. Football's phone frame drew its set as one mesh per piece per material: the painted walls, the turf, the two stands, the built
// structures (visual/venueStructureBuild: a mesh a colour, a mesh a board), the kit models (visual/VenueProps: a thin-instanced master a
// model part) and the mode's own walls, ramps and benches. Sideways that was about 67 of 117 active meshes against a row of 62, and the
// racing kit's grey, red and road are a material PER FILE, value for value the same, so the same look was drawn once a model.
//
// WHAT. The pieces a mode hands over are baked, in world space, into as few meshes as the renderer allows (one per `groupKey`: what the
// renderer decides per MESH) with one sub-mesh per LOOK (its material through a MultiMaterial; materials that are value for value the
// same share one). A look is one draw, as a thin-instanced master was; a sub-mesh keeps its own bounds, so a look nothing of which is in
// view is still not drawn.
//
// IT MUST LOOK IDENTICAL — HOW THAT IS HELD:
//   * THE PIECES ARE NOT DISPOSED OR CHANGED. They only leave the camera's pass (thinLodBatch's THIN_HIDE_MASK layer) and stay in the
//     shadow map exactly as they were (an explicit render list does not read the layer): the same shadows, the same bakes.
//   * SAME VERTICES: each is baked with the matrix it was drawn at, its normals with the transform its shader used (a thin instance's or a
//     plain mesh's: bakeInto), and its winding turned only where Babylon turned the faces (the mesh's own world mirrored).
//   * SAME SHADER, MEASURED: a merged mesh is swapped in only when every sub-mesh has the lights and the defines its pieces draw with, but
//     for how a copy gets there (DEFINES_FREE). Anything else and the pieces keep drawing.
//   * ONLY SOLID, STILL, PLAIN PIECES (whyNotStill): anything see-through, skinned, morphing, billboarded, inked or drawn with a hook of
//     its own is left alone.
//   * ANY CHANGE PUTS THE PIECES BACK that frame (a fade, a hide, a material, a move, a disposal), and they merge again if it is undone.
//   * NOTHING ELSE SEES THE MERGED MESH: its name starts `__`, it casts nothing, answers no ray, and opts out of the occluder fade.
import { Matrix, Mesh, MultiMaterial, PickingInfo, SubMesh, VertexBuffer, VertexData } from '@babylonjs/core';
import type { AbstractMesh, Light, Material, Observer, PBRMaterial, Scene } from '@babylonjs/core';
import { THIN_HIDE_MASK, plainLookOf } from './thinLodBatch';

export const SET_PREFIX = '__felSet_';
/** Frames a merged set waits for its shaders before it gives up (the pieces keep drawing). */
export const SET_READY_FRAMES = 600;
/** Babylon's default layer mask (nothing in this app sets another on scenery). */
const DEFAULT_LAYER = 0x0fffffff;

type ThinStore = { matrixData?: Float32Array | null; instancesCount?: number; matrixBuffer?: { isUpdatable?(): boolean } | null };
type UserStore = { data?: Record<string, Float32Array> } | undefined;
const thinOf = (m: Mesh): ThinStore | undefined => (m as unknown as { _thinInstanceDataStorage?: ThinStore })._thinInstanceDataStorage;
const userOf = (m: Mesh): Record<string, Float32Array> => (m as unknown as { _userThinInstanceBuffersStorage?: UserStore })._userThinInstanceBuffersStorage?.data ?? {};
/** The vertex kinds that are the SHAPE (a thin instance's own buffers live on the same geometry). */
const shapeKind = (k: string): boolean => !/^(world\d|previousWorld\d|instanceColor)$/.test(k);
const LIGHT_KIND = 'instanceColor';

/** Why this mesh cannot be part of a merged set ('' = it can). */
export function whyNotStill(m: AbstractMesh, underHidden = false): string {
  if (!(m instanceof Mesh) || m.getClassName() !== 'Mesh') return 'not a plain mesh';
  if (m.isDisposed() || !m.geometry || !m.subMeshes || m.subMeshes.length !== 1 || !m.getIndices()?.length) return 'no geometry';
  if (m.name.startsWith('__')) return 'a batch already';
  if (m.skeleton || m.morphTargetManager || m.bakedVertexAnimationManager || m.getLODLevels().length || m.instances.length) return 'not modelled';
  if (m.billboardMode !== 0 || m.infiniteDistance) return 'follows the camera';
  if (!m.isEnabled(!underHidden) || !m.isVisible || m.visibility !== 1) return 'not shown';   // underHidden (field-perf): a hidden PARENT is no reason, its zone waits with it
  if (m.layerMask !== DEFAULT_LAYER || m.renderingGroupId !== 0 || m.renderOutline || m.renderOverlay) return 'its own pass';
  if (m.onBeforeRenderObservable.hasObservers() || m.onBeforeDrawObservable.hasObservers()) return 'a draw hook';
  const mat = m.material;
  if (!mat || mat instanceof MultiMaterial) return 'material';
  if (mat.needAlphaBlendingForMesh(m)) return 'see-through';
  if (m.hasThinInstances) {
    const t = thinOf(m);
    if (!t?.matrixData || !m.thinInstanceCount || t.matrixBuffer?.isUpdatable?.()) return 'moving copies';
    if (Object.keys(userOf(m)).some((k) => k !== LIGHT_KIND)) return 'copy data';
  }
  return '';
}

/**
 * field-perf: WHOSE COPIES A THIN-INSTANCED PIECE REALLY DRAWS. A kit model's tinted master is a clone of the plain one and shares its
 * geometry, and Babylon keeps the copies' matrices ON the geometry: of two masters on one geometry the last to upload wins, and the other
 * draws at ITS places (VenueProps' tinted and plain rocks, on desktop as on a phone). Baking such a piece from its own list would show
 * copies the player has never seen. Returns the mesh whose list is on the geometry, or null when it is this piece's own.
 */
export function copiesOwner(m: Mesh): Mesh | null | 'unknown' {
  const on = (m.geometry?.getVertexBuffer('world0') as unknown as { _buffer?: unknown } | null | undefined)?._buffer;
  if (!m.hasThinInstances || !on || thinOf(m)?.matrixBuffer === on) return null;
  const all = (m.geometry as unknown as { _meshes?: Mesh[] })._meshes ?? [];
  return all.find((x) => x !== m && x.hasThinInstances && thinOf(x)?.matrixBuffer === on) ?? 'unknown';
}

const MAT_NAMES = new Set(['name', 'id', 'uniqueId', 'metadata', 'reservedDataStore', 'customType', 'tags']);
/** What a material draws, as a string: equal strings draw the same. Its class, its serialized values but its names, its textures by the
 *  GPU texture itself (a painted texture has no file to compare), and its plugins. A material that cannot be read is its own look. */
export function lookKey(m: Material, butColour = false): string {
  try {
    const o = (m as unknown as { serialize(): Record<string, unknown> }).serialize();
    if (butColour) delete o.albedo;
    const strip = (v: unknown): unknown => {
      if (Array.isArray(v)) return v.map(strip);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => !MAT_NAMES.has(k) && k !== 'url' && k !== 'base64String').sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, strip(x)]));
      return v;
    };
    const tex = m.getActiveTextures().map((t) => t.getInternalTexture()?.uniqueId ?? `t${t.uniqueId}`);
    const plugins = ((m as unknown as { pluginManager?: { _plugins?: Array<{ name: string }> } }).pluginManager?._plugins ?? []).map((p) => p.name);
    return JSON.stringify([m.getClassName(), strip(o), tex, plugins]);
  } catch { return `own:${m.uniqueId}`; }
}

/** The kinds a piece bakes to: its shape's, and a colour where its copies carry their own light (instanceColor becomes the vertex colour). */
function kindsOf(m: Mesh): string[] {
  const k = m.getVerticesDataKinds().filter(shapeKind);
  if (userOf(m)[LIGHT_KIND] && !k.includes(VertexBuffer.ColorKind)) k.push(VertexBuffer.ColorKind);
  return k.sort();
}
/** What the renderer decides per mesh: pieces share a merged mesh only when it is equal. */
export function groupKey(m: Mesh): string {
  const lk = plainLookOf(m).split('|');
  lk[0] = ''; lk[15] = '';   // the material (a sub-mesh's own) and the non-uniform scaling state (baked into the normals)
  return `${kindsOf(m).join()}|${m.lightSources.map((l) => l.uniqueId).join()}|${lk.join('|')}`;
}

export interface Baked { data: Record<string, number[]>; indices: number[]; vertices: number }
/** Bake every copy of `m` into `out`, in world space. `at0` (field-perf): the copies' matrices it really draws with, when they are another's (copiesOwner). */
export function bakeInto(m: Mesh, out: Baked, at0: Float32Array | null = null): void {
  const world = m.computeWorldMatrix(true), mirrored = world.determinant() < 0;
  const thin = m.hasThinInstances ? at0 ?? thinOf(m)!.matrixData! : null, n = thin ? m.thinInstanceCount : 1;
  const sub = m.subMeshes[0], idx = m.getIndices()!, total = m.getTotalVertices(), lights = userOf(m)[LIGHT_KIND];
  const at = Matrix.Identity();
  for (let c = 0; c < n; c++) {
    if (thin) Matrix.FromArrayToRef(thin, c * 16, at); else at.copyFrom(Matrix.IdentityReadOnly);
    const M = (thin ? at.multiply(world) : world).m;
    // the normals' transform the shader took: a thin instance's axes each over its squared length; a plain mesh's inverse-transpose
    // (its cofactors: the length is normalised away, the sign is the determinant's)
    let N: number[];
    if (thin) {
      const l = [0, 1, 2].map((r) => M[r * 4] ** 2 + M[r * 4 + 1] ** 2 + M[r * 4 + 2] ** 2 || 1);
      N = [0, 1, 2].flatMap((r) => [M[r * 4] / l[r], M[r * 4 + 1] / l[r], M[r * 4 + 2] / l[r]]);
    } else {
      const s = mirrored ? -1 : 1;
      N = [M[5] * M[10] - M[6] * M[9], M[6] * M[8] - M[4] * M[10], M[4] * M[9] - M[5] * M[8], M[2] * M[9] - M[1] * M[10], M[0] * M[10] - M[2] * M[8], M[1] * M[8] - M[0] * M[9],
        M[1] * M[6] - M[2] * M[5], M[2] * M[4] - M[0] * M[6], M[0] * M[5] - M[1] * M[4]].map((v) => v * s);
    }
    for (const kind of kindsOf(m)) {
      const src = m.getVerticesData(kind), dst = (out.data[kind] ??= []);
      if (kind === VertexBuffer.PositionKind) {
        for (let i = 0; i < total; i++) { const x = src![i * 3], y = src![i * 3 + 1], z = src![i * 3 + 2]; for (let k = 0; k < 3; k++) dst.push(x * M[k] + y * M[4 + k] + z * M[8 + k] + M[12 + k]); }
      } else if (kind === VertexBuffer.NormalKind || kind === VertexBuffer.TangentKind) {
        const st = kind === VertexBuffer.NormalKind ? 3 : 4, R = st === 3 ? N : [M[0], M[1], M[2], M[4], M[5], M[6], M[8], M[9], M[10]];
        for (let i = 0; i < total; i++) {
          const x = src![i * st], y = src![i * st + 1], z = src![i * st + 2];
          const v = [0, 1, 2].map((k) => x * R[k] + y * R[3 + k] + z * R[6 + k]), len = Math.hypot(v[0], v[1], v[2]) || 1;
          dst.push(v[0] / len, v[1] / len, v[2] / len); if (st === 4) dst.push(src![i * 4 + 3]);
        }
      } else if (kind === VertexBuffer.ColorKind) {
        const st = src ? src.length / total : 0;
        for (let i = 0; i < total; i++) for (let k = 0; k < 4; k++) dst.push((src && k < st ? src[i * st + k] : 1) * (lights ? lights[c * 4 + k] : 1));
      } else for (let i = 0; i < src!.length; i++) dst.push(src![i]);
    }
    for (let i = sub.indexStart; i < sub.indexStart + sub.indexCount; i += 3) {
      const a = idx[i] + out.vertices, b = idx[i + 1] + out.vertices, d = idx[i + 2] + out.vertices;
      if (mirrored) out.indices.push(a, d, b); else out.indices.push(a, b, d);
    }
    out.vertices += total;
  }
}

/** How a copy reaches the shader, not what it draws: the only define lines a merged sub-mesh may differ by. */
const DEFINES_FREE = /^#define (?:(?:THIN_)?INSTANCES|INSTANCESCOLOR|VERTEXCOLOR|NONUNIFORMSCALING|FEL_THIN_EXACT|VERTEX_PULLING_INDEX_BUFFER_32BITS)\b/;
export function definesDiffer(a: string, b: string): string {
  const set = (s: string) => new Set(s.split('\n').map((l) => l.trim()).filter((l) => l && !DEFINES_FREE.test(l)));
  const A = set(a), B = set(b);
  return [...[...A].filter((x) => !B.has(x)).map((x) => `-${x}`), ...[...B].filter((x) => !A.has(x)).map((x) => `+${x}`)].join(' ').slice(0, 200);
}
const definesOf = (s: SubMesh | undefined): string | null => (s?.materialDefines as { toString(): string } | null | undefined)?.toString() ?? null;
const sameLights = (a: readonly Light[], b: readonly Light[]): boolean => a.length === b.length && a.every((l, i) => l === b[i]);

interface Piece { mesh: Mesh; sub: number; material: Material | null; thin: Float32Array | null; count: number; flag: number; world: Float32Array; layerMask: number; }
interface Batch { merged: Mesh; multi: MultiMaterial; pieces: Piece[]; tints: Tint[]; ready: boolean; on: boolean; gone: boolean; waited: number; why: string }

export interface StaticSetHandle {
  /** Bake what `collect` returns now that is not merged yet. Returns the pieces taken. */
  add(): number;
  /** Probes: hold the merge off (the pieces draw themselves) or let it draw again. */
  hold(off: boolean): void;
  stats(): { batches: number; on: number; pieces: number; looks: number; why: string[]; left: string[] };
  dispose(): void;
}

function pieceChanged(p: Piece): string {
  const m = p.mesh;
  if (m.isDisposed()) return 'disposed';
  if (m.material !== p.material) return `material (${m.name})`;
  if (!m.isEnabled() || !m.isVisible || m.visibility !== 1) return `not shown (${m.name})`;
  if (m.renderOutline || m.renderOverlay) return `inked (${m.name})`;
  if (p.thin && (thinOf(m)?.matrixData !== p.thin || m.thinInstanceCount !== p.count)) return `copies (${m.name})`;
  const w = m.getWorldMatrix();
  if (w.updateFlag !== p.flag) {
    for (let i = 0; i < 16; i++) if (Math.abs(w.m[i] - p.world[i]) > 1e-4) return `moved (${m.name})`;
    p.flag = w.updateFlag;
  }
  return '';
}

/** field-perf: `zone` names the part of the set a piece is shown and hidden with (the quiz keeps several venues and shows one). Pieces of
 *  different zones never share a merged mesh, and a zone whose parent is hidden is merged ahead of its first showing. */
export interface StaticSetOpts {
  zone?: (m: AbstractMesh) => string;
  /** Draw the looks in the order the pieces were drawn (by material, Babylon's painter order): it decides where two pieces lie at one depth. */
  painterOrder?: boolean;
  /** Pieces whose paint may ride in the vertices: looks alike in all but a flat albedo are one draw. The first paint stays the material and the
   *  others are a ratio to it (the shader multiplies the two before anything else reads them). */
  tint?: (m: Mesh) => boolean;
}
/** A flat paint that can be a ratio, or be the one the ratios are to: PBR, no albedo map, no channel at (or near) zero. */
function flatPaint(m: Mesh): PBRMaterial | null {
  const p = m.material as PBRMaterial, c = p?.albedoColor;
  return p?.getClassName() === 'PBRMaterial' && !p.albedoTexture && m.useVertexColors && !m.hasVertexAlpha && Math.min(c.r, c.g, c.b) > 1e-3 ? p : null;
}
interface Tint { m: PBRMaterial; lead: PBRMaterial; at: number[]; leadAt: number[] }
const rgb = (p: PBRMaterial): number[] => [p.albedoColor.r, p.albedoColor.g, p.albedoColor.b];
const same3 = (a: number[], b: number[]): boolean => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** A paint changed in place since the bake: the vertices hold the old one. */
const repainted = (t: Tint): boolean => !same3(rgb(t.m), t.at) || !same3(rgb(t.lead), t.leadAt) || !t.m.emissiveColor.equals(t.lead.emissiveColor)
  || t.m.roughness !== t.lead.roughness || t.m.metallic !== t.lead.metallic || t.m.environmentIntensity !== t.lead.environmentIntensity || t.m.directIntensity !== t.lead.directIntensity;

/** Mount the merge for a mode's still set. `collect` lists the candidates (asked again on every add(): the kit lands late). */
export function mountStaticSet(scene: Scene, tag: string, collect: () => Iterable<AbstractMesh>, opts: StaticSetOpts = {}): StaticSetHandle {
  const places = new Map<AbstractMesh, Mesh>();   // a piece → the piece whose copies' places it draws at (copiesOwner)
  const batches: Batch[] = [], taken = new Set<AbstractMesh>(), refused = new Set<AbstractMesh>(), left = new Map<string, string>();
  let held = false, serial = 0;

  const back = (b: Batch, why: string): void => {
    b.on = false; b.why = why;
    for (const p of b.pieces) if (!p.mesh.isDisposed() && p.mesh.layerMask === THIN_HIDE_MASK) p.mesh.layerMask = p.layerMask;
    if (!b.merged.isDisposed()) b.merged.layerMask = THIN_HIDE_MASK;
  };
  const drop = (b: Batch, why: string): void => {
    if (b.gone) return;
    back(b, why); b.gone = true;
    if (!b.merged.isDisposed()) b.merged.dispose(false, false);
    b.multi.dispose(false, false, false);
  };
  /** '' when every sub-mesh draws its pieces' look: shaders in, the same lights, the same defines. A piece that does not match goes to `odd`. */
  const notReady = (b: Batch, odd: Set<Mesh>): string => {
    if (!b.merged.isReady(true)) return 'shaders';
    let why = '';
    for (const p of b.pieces) {
      if (!p.mesh.isReady(true)) return 'shaders';
      if (!sameLights(p.mesh.lightSources, b.merged.lightSources)) { odd.add(p.mesh); why ||= `lights differ (${p.mesh.name})`; continue; }
      const a = definesOf(p.mesh.subMeshes[0]), d = definesOf(b.merged.subMeshes[p.sub]);
      if (!a || !d) return 'shaders';
      const diff = definesDiffer(a, d);
      if (diff) { odd.add(p.mesh); why ||= `defines differ (${p.mesh.name}): ${diff}`; }
    }
    return why;
  };

  const build = (list: Mesh[]): void => {
    const looks = new Map<string, Mesh[]>();
    if (opts.painterOrder) list = [...list].sort((a, b) => a.material!.uniqueId - b.material!.uniqueId);
    for (const m of list) { const k = opts.tint?.(m) && flatPaint(m) ? `tint:${lookKey(m.material!, true)}` : lookKey(m.material!); (looks.get(k) ?? looks.set(k, []).get(k)!).push(m); }
    const out: Baked = { data: {}, indices: [], vertices: 0 }, pieces: Piece[] = [], cuts: Array<[number, number, number, number]> = [], mats: Material[] = [], tints: Tint[] = [], paint: Array<[number, number, number[]]> = [];
    for (const ms of looks.values()) {
      const v0 = out.vertices, i0 = out.indices.length;
      for (const m of ms) {
        const o = places.get(m), from = out.vertices;
        bakeInto(m, out, o ? thinOf(o)!.matrixData! : null);
        if (m.material !== ms[0].material && opts.tint?.(m) && flatPaint(m)) {
          const t: Tint = { m: m.material as PBRMaterial, lead: ms[0].material as PBRMaterial, at: rgb(m.material as PBRMaterial), leadAt: rgb(ms[0].material as PBRMaterial) };
          if (!same3(t.at, t.leadAt)) { tints.push(t); paint.push([from, out.vertices, t.at.map((c, i) => c / t.leadAt[i])]); }
        }
        const w = m.getWorldMatrix();
        pieces.push({ mesh: m, sub: mats.length, material: m.material, thin: m.hasThinInstances ? thinOf(m)!.matrixData! : null, count: m.thinInstanceCount, flag: w.updateFlag, world: Float32Array.from(w.m), layerMask: m.layerMask });
      }
      cuts.push([v0, out.vertices - v0, i0, out.indices.length - i0]); mats.push(ms[0].material!);
    }
    if (paint.length) {
      const col = (out.data[VertexBuffer.ColorKind] ??= new Array<number>(out.vertices * 4).fill(1));
      for (const [a, z, k] of paint) for (let v = a; v < z; v++) for (let c = 0; c < 3; c++) col[v * 4 + c] *= k[c];
    }
    const first = list[0], merged = new Mesh(`${SET_PREFIX}${tag}_${serial++}`, scene);
    const vd = new VertexData(); for (const [k, v] of Object.entries(out.data)) vd.set(new Float32Array(v), k);
    vd.indices = out.vertices > 65535 ? new Uint32Array(out.indices) : new Uint16Array(out.indices);
    vd.applyToMesh(merged, false);
    const multi = new MultiMaterial(`${merged.name}_mm`, scene); multi.subMaterials = mats;
    merged.material = multi;
    merged.subMeshes = [];
    cuts.forEach(([v0, vn, i0, n], k) => { new SubMesh(k, v0, vn, i0, n, merged); });
    merged.sideOrientation = first.sideOrientation; merged.receiveShadows = first.receiveShadows; merged.applyFog = first.applyFog;
    merged.useVertexColors = first.useVertexColors; merged.hasVertexAlpha = first.hasVertexAlpha; merged.alphaIndex = first.alphaIndex;
    merged.cullingStrategy = first.cullingStrategy; merged.alwaysSelectAsActiveMesh = first.alwaysSelectAsActiveMesh;
    merged.isPickable = false; merged.checkCollisions = false; merged.metadata = { felNoFade: true, felStaticSet: tag };
    (merged as unknown as { intersects: () => PickingInfo }).intersects = () => new PickingInfo();
    merged.layerMask = THIN_HIDE_MASK;   // not drawn until swapped in
    merged.freezeWorldMatrix();
    // a light that names its meshes reaches the merged mesh as it reaches its pieces (the group shares its lights: groupKey)
    for (const l of scene.lights) for (const lst of [l.includedOnlyMeshes, l.excludedMeshes]) if (lst?.includes(first) && !lst.includes(merged)) lst.push(merged);
    batches.push({ merged, multi, pieces, tints, ready: false, on: false, gone: false, waited: 0, why: 'warming' });
  };

  const tick = scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
    for (const b of [...batches]) {
      if (b.gone) continue;
      let why = held ? 'held' : '';
      if (!why) for (const p of b.pieces) if ((why = pieceChanged(p))) break;
      if (!why && b.tints.some(repainted)) why = 'repainted';
      if (why === 'disposed') { drop(b, why); for (const p of b.pieces) taken.delete(p.mesh); continue; }   // (field-perf: the pieces left may merge again on the next add)
      if (why) {
        if (b.on || b.why !== why) back(b, why);
        if (opts.zone && !b.ready && why.startsWith('not shown') && notReady(b, new Set()) === '') b.ready = true;   // field-perf: a hidden zone is checked ahead, so it swaps in with its first frame
        continue;
      }
      if (!b.ready) {
        const odd = new Set<Mesh>(), nr = notReady(b, odd);
        if (nr) {
          b.why = nr;
          if (nr !== 'shaders' || ++b.waited > SET_READY_FRAMES) {
            console.info(`[FEL-SET] ${b.merged.name}: ${odd.size || 'all'} pieces keep drawing (${nr})`); drop(b, nr);
            const rest = b.pieces.map((p) => p.mesh).filter((m) => !odd.has(m));   // the others merge without the odd ones
            for (const m of odd) { taken.delete(m); left.set(m.name, nr); refused.add(m); }
            if (nr !== 'shaders' && rest.length > 1) build(rest);
          }
          continue;
        }
        b.ready = true;
      }
      if (!b.on) { b.on = true; b.why = ''; b.merged.layerMask = DEFAULT_LAYER; }
      for (const p of b.pieces) if (p.mesh.layerMask !== THIN_HIDE_MASK) { p.layerMask = p.mesh.layerMask; p.mesh.layerMask = THIN_HIDE_MASK; }
    }
  }) as Observer<Scene>;

  return {
    add() {
      const groups = new Map<string, Mesh[]>(), list0 = [...new Set(collect())].filter((m) => !taken.has(m) && !refused.has(m));
      const fit = new Map(list0.map((m) => [m, whyNotStill(m, !!opts.zone)]));
      for (const m of list0) {   // a piece drawn at another's places is baked there, with that one, or both keep drawing
        const o = fit.get(m) ? null : copiesOwner(m as Mesh);
        if (!o) continue;
        const lit = (x: Mesh): boolean => !!userOf(x)[LIGHT_KIND];   // (a copy's own light sits on the geometry too: not followed)
        if (o !== 'unknown' && fit.get(o) === '' && (m as Mesh).thinInstanceCount <= o.thinInstanceCount && !lit(m as Mesh) && !lit(o)) places.set(m, o);
        else { fit.set(m, `at the places of ${o === 'unknown' ? 'another piece' : o.name}`); if (o !== 'unknown' && fit.get(o) === '') fit.set(o, `its places are ${m.name}'s too`); }
      }
      for (const m of list0) {
        const why = fit.get(m);
        if (why) { left.set(m.name, why); continue; }
        const k = groupKey(m as Mesh) + (opts.zone ? `|${opts.zone(m)}` : ''); (groups.get(k) ?? groups.set(k, []).get(k)!).push(m as Mesh);
      }
      let n = 0;
      for (const list of groups.values()) {
        if (list.length < 2) { left.set(list[0].name, 'alone'); continue; }
        build(list); n += list.length; for (const m of list) { taken.add(m); left.delete(m.name); }
      }
      if (n) console.info(`[FEL-SET] ${tag}: ${n} still pieces merged into ${batches.filter((b) => !b.gone).length} meshes, ${batches.reduce((s, b) => s + (b.gone ? 0 : b.multi.subMaterials.length), 0)} looks`);
      return n;
    },
    hold(off) { held = off; },
    stats: () => ({ batches: batches.filter((b) => !b.gone).length, on: batches.filter((b) => b.on).length, pieces: taken.size, looks: batches.reduce((s, b) => s + (b.gone ? 0 : b.multi.subMaterials.length), 0),
      why: batches.map((b) => `${b.merged.name}:${b.pieces.length}:${b.on ? 'on' : b.why}`), left: [...left].map(([k, v]) => `${k}: ${v}`) }),
    dispose() {
      scene.onBeforeActiveMeshesEvaluationObservable.remove(tick);
      for (const b of batches) drop(b, 'unmounted');
      batches.length = 0; taken.clear();
    },
  };
}
