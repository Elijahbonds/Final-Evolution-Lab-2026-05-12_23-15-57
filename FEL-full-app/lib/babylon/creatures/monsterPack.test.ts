import { describe, expect, it } from 'vitest';
import { Bone, Matrix, Mesh, NullEngine, PBRMaterial, Quaternion, Scene, Skeleton, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { PACK_MAX, mountPack, packShape, type PackBody } from './monsterPack';
import { stormWaterOn } from './stormWater';

/** A two-bone strip under a mirrored root, as a file comes in: its lower half on the first bone, its upper on the second. */
function body(s: Scene, mat: PBRMaterial, at: Vector3, bend: number): PackBody & { root: TransformNode } {
  const root = new TransformNode('r', s), file = new TransformNode('f', s); root.position.copyFrom(at); file.parent = root; file.scaling.z = -1;
  const mesh = new Mesh('m', s), v = new VertexData(), z = [0, 0, 0, 0];
  v.positions = [0, 0, 0, 1, 0, 0, 0, 1, 0.5, 1, 1, 0.5]; v.normals = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]; v.uvs = v.uvs2 = [0, 0, 1, 0, 0, 1, 1, 1]; v.uvs3 = [0, 0, 0, 1, 0, 2, 0, 3]; v.indices = [0, 1, 2, 1, 3, 2];
  v.matricesIndices = [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; v.matricesWeights = [1, ...z.slice(1), 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; v.applyToMesh(mesh); mesh.parent = file; mesh.material = mat;
  const sk = new Skeleton('k', 'k', s), a = new Bone('a', sk, null, Matrix.Identity()), b = new Bone('b', sk, a, Matrix.Translation(0, 0.5, 0)); b.setRotationQuaternion(Quaternion.RotationAxis(Vector3.Right(), bend)); mesh.skeleton = sk;
  return { root, mesh, skeleton: sk, water: stormWaterOn(mesh, mat) };
}
const stand = (m: Mesh, out: Float32Array, i: number) => { const j = m.getVerticesData(VertexBuffer.MatricesIndicesKind)![i * 4], p = Vector3.FromArray(m.getVerticesData(VertexBuffer.PositionKind)!, i * 3); return Vector3.TransformCoordinates(Vector3.TransformCoordinates(p, Matrix.FromArray(out, j * 16)), m.computeWorldMatrix(true)); };

describe('a pack of one kind is one skinned draw (phones)', () => {
  it('writes the shape once a body: bones and kinds moved along, turned round when the file is mirrored', () => {
    const one = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1], uvs: [0, 0, 1, 0, 0, 1], uvs2: [0, 0, 1, 0, 0, 1], uvs3: [0.5, 0, 0.2, 1, 0, 3], joints: [0, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0], weights: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], indices: [0, 1, 2] };
    const p = packShape(one, 3, 5, false), q = packShape(one, 2, 5, true);
    expect([...p.indices]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]); expect([...q.indices]).toEqual([0, 2, 1, 3, 5, 4]); expect([...p.joints].slice(24, 28)).toEqual([10, 11, 10, 10]);
    expect([...p.uvs3].slice(12).map((x) => +x.toFixed(2))).toEqual([0.5, 8, 0.2, 9, 0, 11]); expect(p.positions.length).toBe(27);
  });
  it('every point stands where its own body puts it; a hidden body draws nothing; its bodies stop being drawn alone', () => {
    const e = new NullEngine(); e.getCaps().textureFloat = true; e.getCaps().maxVertexTextureImageUnits = 8;
    const s = new Scene(e), mat = new PBRMaterial('p', s), B = [body(s, mat, new Vector3(3, 0, 1), 0.4), body(s, mat, new Vector3(-2, 1, 0), -0.9)];
    const pack = mountPack(s, 'pack', B[0], 2, 1, 2)!; expect(pack).not.toBeNull(); B.forEach((b) => pack.add(b)); expect(B.map((b) => b.mesh.isVisible)).toEqual([false, false]);
    s.onBeforeRenderObservable.notifyObservers(s); expect(pack.mesh.isEnabled()).toBe(true); const m = pack.mesh.skeleton!.getTransformMatrices(pack.mesh) as Float32Array;
    B.forEach((b, k) => { const own = b.skeleton.getTransformMatrices(b.mesh) as Float32Array; for (let i = 0; i < 4; i++) expect(Vector3.Distance(stand(pack.mesh, m, k * 4 + i), stand(b.mesh, own, i))).toBeLessThan(1e-5); });
    const box = pack.mesh.getBoundingInfo().boundingBox; expect([box.minimumWorld.x, box.maximumWorld.x]).toEqual([-3, 4]);
    B[1].root.setEnabled(false); s.onBeforeRenderObservable.notifyObservers(s); const h = pack.mesh.skeleton!; h.prepare(true); expect([...(h.getTransformMatrices(pack.mesh) as Float32Array)].slice(32, 64).every((x) => x === 0)).toBe(true);
    B[0].root.setEnabled(false); s.onBeforeRenderObservable.notifyObservers(s); expect(pack.mesh.isEnabled()).toBe(false);
    expect(mountPack(s, 'x', B[0], 1, 1, 2)).toBeNull(); expect(mountPack(s, 'x', B[0], PACK_MAX + 1, 1, 2)).toBeNull(); pack.dispose(); expect(mat.getScene()).toBe(s); s.dispose();
  });
});
