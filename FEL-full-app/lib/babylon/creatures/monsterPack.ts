/**
 * A PACK OF ONE KIND, ONE SKINNED DRAW (lane/monster-bar; phones only, with art.monsterOne). The storm-born come in threes, and a phone's
 * Adventure row allows eight skinned meshes with the player already six of them. So on a phone the bodies of a kind are drawn as one mesh:
 * the kind's shape written once per body, each copy following its own bones in one bone texture. Nothing else changes: every body keeps
 * its own nodes, clips, eyes and place, and only stops being drawn by itself.
 *
 *   bones   body k's are at k × its count. They are filled when the pack's skeleton is asked for them: the body's own skin times its place.
 *   light   stormWater.ts reads which body a point belongs to from the point's kind (+4 a body) and takes that body's numbers.
 *   hidden  a body that is not worn, culled or gone has its bones at nothing, and so draws nothing.
 *
 * No bone texture on the device: no pack, each body draws itself as it did.
 */
import { Bone, Matrix, Mesh, Skeleton, Vector3, VertexBuffer, VertexData, type Observer, type Scene } from '@babylonjs/core';
import { stormWaterPack, type StormGlow } from './stormWater';

export interface PackBody { mesh: Mesh; skeleton: Skeleton; water: StormGlow }
export interface MonsterPack { mesh: Mesh; add(b: PackBody): void; dispose(): void }
/** The most bodies one pack holds (stormWater.ts carries as many lights). */
export const PACK_MAX = 3;

/** The shape written `n` times over, body k's bones and kind moved along; turned inside out when the file's own place mirrors it. Pure. */
export function packShape(src: { positions: ArrayLike<number>; normals: ArrayLike<number>; uvs: ArrayLike<number>; uvs2: ArrayLike<number>; uvs3: ArrayLike<number>; joints: ArrayLike<number>; weights: ArrayLike<number>; indices: ArrayLike<number> }, n: number, bones: number, mirrored: boolean) {
  const V = src.positions.length / 3, rep = (a: ArrayLike<number>, f?: (x: number, i: number, k: number) => number) => { const o = new Float32Array(a.length * n); for (let k = 0; k < n; k++) for (let i = 0; i < a.length; i++) o[k * a.length + i] = f ? f(a[i], i, k) : a[i]; return o; };
  const I = src.indices.length, indices = new Uint32Array(I * n);
  for (let k = 0; k < n; k++) for (let i = 0; i < I; i += 3) { const o = k * I + i, v = k * V; indices[o] = src.indices[i] + v; indices[o + 1] = src.indices[mirrored ? i + 2 : i + 1] + v; indices[o + 2] = src.indices[mirrored ? i + 1 : i + 2] + v; }
  return { positions: rep(src.positions), normals: rep(src.normals), uvs: rep(src.uvs), uvs2: rep(src.uvs2), uvs3: rep(src.uvs3, (x, i, k) => (i % 2 ? x + 4 * k : x)), joints: rep(src.joints, (x, _i, k) => x + bones * k), weights: rep(src.weights), indices };
}

/** A pack for up to `n` bodies like `first`, or null when this shape or this device cannot be packed. */
export function mountPack(scene: Scene, name: string, first: PackBody, n: number, side: number, up: number): MonsterPack | null {
  const src = first.mesh, get = (k: string) => src.getVerticesData(k), nb = first.skeleton.bones.length;
  const d = { positions: get(VertexBuffer.PositionKind), normals: get(VertexBuffer.NormalKind), uvs: get(VertexBuffer.UVKind), uvs2: get(VertexBuffer.UV2Kind), uvs3: get(VertexBuffer.UV3Kind), joints: get(VertexBuffer.MatricesIndicesKind), weights: get(VertexBuffer.MatricesWeightsKind), indices: src.getIndices() };
  if (n < 2 || n > PACK_MAX || !src.material || Object.values(d).some((x) => !x)) return null;
  const sk = new Skeleton(`${name}_bones`, name, scene); if (!sk.isUsingTextureForMatrices) { sk.dispose(); return null; }
  const s = packShape(d as Parameters<typeof packShape>[0], n, nb, src.computeWorldMatrix(true).determinant() < 0), mesh = new Mesh(name, scene), v = new VertexData();
  v.positions = s.positions; v.normals = s.normals; v.uvs = s.uvs; v.uvs2 = s.uvs2; v.uvs3 = s.uvs3; v.matricesIndices = s.joints; v.matricesWeights = s.weights; v.indices = s.indices; v.applyToMesh(mesh);
  for (let i = 0; i < nb * n; i++) new Bone(`b${i}`, sk, null, Matrix.Identity());
  mesh.skeleton = sk; mesh.numBoneInfluencers = src.numBoneInfluencers; mesh.material = src.material; mesh.sideOrientation = src.sideOrientation; mesh.receiveShadows = src.receiveShadows; mesh.isPickable = false; mesh.metadata = { ...(src.metadata ?? {}) };
  const bodies: PackBody[] = [], lo = new Vector3(), hi = new Vector3(), shown = (b: PackBody) => !b.mesh.isDisposed() && b.mesh.isEnabled();
  const fill = (out: Float32Array) => {
    out.fill(0);
    bodies.forEach((b, k) => {
      if (!shown(b)) return;
      b.skeleton.prepare(); const own = b.skeleton.getTransformMatrices(b.mesh), w = b.mesh.computeWorldMatrix(true);
      for (let i = 0; i < nb; i++) { Matrix.FromArrayToRef(own, i * 16, TMP); TMP.multiplyToArray(w, out, (k * nb + i) * 16); }
    });
  };
  (sk as unknown as { _computeTransformMatrices(out: Float32Array): void })._computeTransformMatrices = fill;   // where the engine would work out its own bones
  const glow = stormWaterPack(mesh, n); mesh.setEnabled(false);
  const obs: Observer<Scene> | null = scene.onBeforeRenderObservable.add(() => {
    let any = false; lo.setAll(Infinity); hi.setAll(-Infinity);
    for (const b of bodies) if (shown(b)) { const p = b.mesh.getAbsolutePosition(); any = true; lo.minimizeInPlaceFromFloats(p.x - side, p.y - 1, p.z - side); hi.maximizeInPlaceFromFloats(p.x + side, p.y + up, p.z + side); }
    if (mesh.isEnabled(false) !== any) mesh.setEnabled(any);
    if (any) { mesh.getBoundingInfo().reConstruct(lo, hi); sk._markAsDirty(); }
  });
  return {
    mesh,
    add(b) { if (bodies.length >= n) return; glow[bodies.length] = b.water; bodies.push(b); b.mesh.isVisible = false; },
    dispose() { if (obs) scene.onBeforeRenderObservable.remove(obs); mesh.material = null; mesh.dispose(); sk.dispose(); },
  };
}
const TMP = new Matrix();
