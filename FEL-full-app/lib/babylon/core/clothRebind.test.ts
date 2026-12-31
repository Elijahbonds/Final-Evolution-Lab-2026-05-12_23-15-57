import { readFileSync } from 'node:fs';
import { AssetContainer, Bone, Matrix, Mesh, NullEngine, Scene, Skeleton, Vector3, VertexData } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { findBone } from '../anim/boneLookup';
import { applyGarmentSet, parseGarmentSet, rebind } from './kitGarmentSet';

type Glb = { nodes: { name?: string; mesh?: number; skin?: number }[]; skins: { joints: number[]; inverseBindMatrices: number }[]; accessors: { bufferView: number; byteOffset?: number }[]; bufferViews: { byteOffset?: number }[] };
/** The bones of one garment of a body file, bound as that file binds them (row vectors, as the engine has them). */
function garments(file: string, scene: Scene): Mesh[] {
  const b = readFileSync(`public/models/candidates/${file}`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()) as Glb, bin = 28 + n;
  return j.nodes.filter((q) => /^Kit_(tops|shorts)_/.test(q.name ?? '') && q.skin != null).map((q) => {
    const skin = j.skins[q.skin!], a = j.accessors[skin.inverseBindMatrices], at = bin + (j.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0), sk = new Skeleton(q.name!, q.name!, scene);
    skin.joints.forEach((joint, i) => { const ib = Matrix.FromArray(Array.from({ length: 16 }, (_, k) => b.readFloatLE(at + i * 64 + k * 4))); new Bone(j.nodes[joint].name!, sk, null, ib.invert(), null, null, i); });
    const m = new Mesh(q.name!, scene); m.skeleton = sk; const vd = new VertexData(); vd.positions = [0, 0, 0, 1, 0, 0, 0, 1, 0]; vd.indices = [0, 1, 2]; vd.applyToMesh(m); return m;
  });
}
/** Where a garment's points stand on the body as it is bound, in metres. */
const onBody = (m: Mesh): Vector3[] => { const ib = findBone(m.skeleton!, 'Hips')!.getAbsoluteInverseBindMatrix(), p = m.getVerticesData('position')!, o: Vector3[] = []; for (let i = 0; i < p.length; i += 3) o.push(Vector3.TransformCoordinates(new Vector3(p[i], p[i + 1], p[i + 2]), ib)); return o; };

describe('a set garment put on an item of another scale (kitGarmentSet.rebind)', () => {
  for (const who of ['male', 'female']) for (const tier of ['', '.mobile']) it(`${who}${tier}: every item of a slot wears the same garment at the same size and place`, () => {
    const scene = new Scene(new NullEngine()), c = new AssetContainer(scene), kit = garments(`fel-kit-${who}${tier}.glb`, scene); c.meshes.push(...kit);
    const b = readFileSync(`public/models/kits/sets/fel-kit-${who}.tailored${tier}.glb`), set = parseGarmentSet(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer).filter((g) => g.items.length > 1); expect(set).toHaveLength(2);
    applyGarmentSet(c, set);
    for (const [one, other] of [['Kit_tops_top_lab', 'Kit_tops_top_bonds'], ['Kit_shorts_shorts_court', 'Kit_shorts_shorts_glitch']]) {
      const [a, z] = [one, other].map((n) => onBody(kit.find((m) => m.name === n)!)); expect(a.length).toBe(z.length); expect(a.length).toBeGreaterThan(500);
      let most = 0; a.forEach((p, i) => { most = Math.max(most, Vector3.Distance(p, z[i])); }); expect(most, `${other} beside ${one}`).toBeLessThan(0.0005);
    }
  });
  it('the same bind is left as it is, to the number', () => { const scene = new Scene(new NullEngine()), sk = garments('fel-kit-male.mobile.glb', scene).filter((m) => /shorts/.test(m.name)).map((m) => m.skeleton!), p = Float32Array.from([1, 2, 3]); expect(rebind(p, sk[0], sk[1])).toBe(p); expect(rebind(p, sk[0], sk[0])).toBe(p); });
});
