// lane/builder-bar: what is worn on limbs, head and neck, cut from the two finished bodies' own skin.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader, type AbstractMesh, type Mesh, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { bareBoneName } from '../anim/boneLookup';
import { gateContainerRig } from '../anim/rigNormalize';
import { clothFieldOf, type ClothBodyField } from '../creator/clothes/bodyField';
import { headFieldOf, type HeadField } from '../creator/hair/headField';
import { nearest } from '../creator/hair/headSkin';
import { hoodOpen } from '../creator/hair/styles';
import { absRest } from '../creator/paint/surfaceMap';
import { ACCESSORY_IDS, type AccessoryId } from './accessories';
import { chainOf, clothOf, cutsOf, wearOnSkin } from './finishedAcc';
import { skinOf } from './heroOneDress';
import { ownMaterials } from './mirrorLook';

const B: Record<string, { F: ClothBodyField; H: HeadField; J: Record<string, [number, number, number]>; root: TransformNode; ref: Mesh; scene: Scene; under: Uint8Array }> = {}, COL = { accent: [1, 0, 0], dark: [0, 0, 0], white: [1, 1, 1] } as const, out = new Float64Array(2);
beforeAll(async () => {
  for (const f of ['hero-one', 'cast-one']) {
    const scene = new Scene(new NullEngine()), c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public/models/players/${f}/${f}.mobile.glb`).toString('base64'), scene, undefined, '.glb'); gateContainerRig(c, f);
    const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[]; ownMaterials(root, meshes); const R = skinOf({ root, skeleton: inst.skeletons[0], meshes } as never, scene)!, ref = R.body, under = new Uint8Array(R.atom.length), J: Record<string, [number, number, number]> = {};
    for (const b of ref.skeleton!.bones) { const t = absRest(b).getTranslation(); J[bareBoneName(b.name)] = [t.x, t.y, t.z]; } B[f] = { F: clothFieldOf(ref)!, H: headFieldOf(ref)!, J, root, ref, scene, under }; for (const p of R.parts) if (p.under) under.fill(1, p.start, p.start + p.count);
  }
}, 120_000);
describe.each(['hero-one', 'cast-one'])('worn on %s', (f) => {
  it('the layer under the hijab covers the ears, the corner of the jaw and the neck, leaves the face free, and goes no further under the jersey than a finger’s breadth', () => {
    const { F, H, J, under } = B[f], g = clothOf(F, cutsOf(F, H, J, ['scarf'], 'Right', under), { ...COL, scarf: [0, 0, 1] })!, at = (P: ArrayLike<number>, v: number): number[] => { const p = [0, 1, 2].map((j) => P[v * 3 + j] - H.c[j]); return [H.X, H.Y, H.Z].map((A) => p[0] * A[0] + p[1] * A[1] + p[2] * A[2]); };
    const cloth = Array.from({ length: g.P.length / 3 }, (_, v) => at(g.P, v)), to = (q: number[], S: number[][]): number => Math.sqrt(S.reduce((d, c) => Math.min(d, (c[0] - q[0]) ** 2 + (c[1] - q[1]) ** 2 + (c[2] - q[2]) ** 2), 9)), bare: number[][] = [], L = H.L; let n = 0;
    for (let v = 0; v < F.n; v++) { const q = at(F.P, v); if (F.handW[v] > 0.05 || under[v]) continue; bare.push(q); if (Math.abs(q[0]) > 0.1 || q[1] > L.ear.top || q[1] < L.chin.y - 0.1 || (q[1] > L.chin.y - 0.03 && Math.abs(Math.atan2(q[0], q[2])) < hoodOpen(L, q[1]) + 0.25)) continue; n++; expect(to(q, cloth)).toBeLessThan(0.0035); }
    expect(n).toBeGreaterThan(300); for (const c of cloth) { if (c[1] > L.chin.y + 0.014) expect(Math.abs(Math.atan2(c[0], c[2]))).toBeGreaterThan(hoodOpen(L, c[1]) - 0.02); expect(to(c, bare)).toBeLessThan(0.017); }
    expect(g.C[2]).toBeGreaterThan(g.C[0]); expect(g.I.length / 3).toBeLessThan(5000);
  });
  it.each(ACCESSORY_IDS.filter((a) => a !== 'chain'))('%s lies on the skin, a few millimetres off it at most, and moves with it', (id) => {
    const { F, H, J } = B[f], g = clothOf(F, cutsOf(F, H, J, [id], 'Right'), COL)!; expect(g, id).not.toBeNull(); expect(g.I.length / 3).toBeGreaterThan(20); expect(g.I.length / 3).toBeLessThan(6000);
    for (let v = 0; v < g.P.length / 3; v++) { if (v % 5) continue; let d = 9; for (let t = 0; t < F.ind.length; t += 3) d = Math.min(d, nearest(F.P, F.ind[t] * 3, F.ind[t + 1] * 3, F.ind[t + 2] * 3, g.P[v * 3], g.P[v * 3 + 1], g.P[v * 3 + 2], out)); expect(Math.sqrt(d)).toBeLessThan(0.006); }
    for (let v = 0; v < g.W.length; v += 4) expect(g.W[v] + g.W[v + 1] + g.W[v + 2] + g.W[v + 3]).toBeCloseTo(1, 2);
  });
  it('a sleeve goes past the elbow in one piece; the band is above the eyes and clear of the ears', () => {
    const { F, H, J } = B[f], s = clothOf(F, cutsOf(F, H, J, ['armsleeve'], 'Right'), COL)!, x = Array.from({ length: s.P.length / 3 }, (_, v) => Math.abs(s.P[v * 3])), e = Math.abs(J.RightForeArm[0]); expect(Math.min(...x)).toBeLessThan(e - 0.1); expect(Math.max(...x)).toBeGreaterThan(e + 0.1);
    const h = clothOf(F, cutsOf(F, H, J, ['headband'], 'Right'), COL)!; for (let v = 0; v < h.P.length / 3; v++) { const p = [0, 1, 2].map((j) => h.P[v * 3 + j] - H.c[j]), y = p[0] * H.Y[0] + p[1] * H.Y[1] + p[2] * H.Y[2], z = p[0] * H.Z[0] + p[1] * H.Z[1] + p[2] * H.Z[2]; const side = Math.abs(p[0] * H.X[0] + p[1] * H.X[1] + p[2] * H.X[2]); if (z > 0 && side < 0.045) expect(y).toBeGreaterThan(H.L.brow); }   // (over the brows; at the temples it dips toward the ears)
  });
  it('the chain closes round the neck', () => { const { F, H } = B[f], g = chainOf(F, H, false); expect(g.P.every(Number.isFinite)).toBe(true); expect(g.I.length / 3).toBe(2400); for (let v = 0; v < g.W.length; v += 4) expect(g.W[v] + g.W[v + 1] + g.W[v + 2] + g.W[v + 3]).toBeCloseTo(1, 3); });
  it('a band goes round the face the player made', () => {
    const { root, ref, scene } = B[f], wide = (): Mesh => { const m = ref.clone('w', null)!; m.makeGeometryUnique(); const P = Float32Array.from(ref.getVerticesData('position')!); for (let i = 0; i < P.length; i += 3) P[i] *= 1.05; m.setVerticesData('position', P); return m; }, span = (m: Mesh): number => { const P = m.getVerticesData('position')!; let a = 9, b = -9; for (let i = 0; i < P.length; i += 3) { a = Math.min(a, P[i]); b = Math.max(b, P[i]); } return b - a; };
    const n = scene.meshes.length, a = span(wearOnSkin(root, ref, ['headband'], '#FF0000', true, scene)[0]), b = span(wearOnSkin(root, ref, ['headband'], '#FF0000', true, scene, 'Right', { key: 'w', make: wide })[0]); expect(b).toBeGreaterThan(a * 1.03); wearOnSkin(root, ref, [], '#FF0000', true, scene); expect(scene.meshes.length).toBe(n);
  });
  it('on, the same again, changed, and off', () => {
    const { root, ref, scene } = B[f], n = scene.meshes.length, all = [...ACCESSORY_IDS] as AccessoryId[]; expect(wearOnSkin(root, ref, all, '#FF0000', true, scene).length).toBe(2); expect(wearOnSkin(root, ref, all, '#FF0000', true, scene).length).toBe(0); expect(scene.meshes.length).toBe(n + 2);
    expect(wearOnSkin(root, ref, ['headband'], '#00FF00', true, scene).length).toBe(1); expect(scene.meshes.length).toBe(n + 1); wearOnSkin(root, ref, [], '#00FF00', true, scene); expect(scene.meshes.length).toBe(n);
  });
});
