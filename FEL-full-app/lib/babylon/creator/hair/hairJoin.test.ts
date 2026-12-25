// The finished bodies' hanging hair (lane/builder-bar, 2026-12-25): it leaves the head without a step, and it is never lifted to grey.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader, Vector3, VertexBuffer, type AbstractMesh, type Mesh, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../../anim/boneLookup';
import { gateContainerRig } from '../../anim/rigNormalize';
import { finishedRef } from '../../core/finishedRef';
import { ownMaterials } from '../../core/mirrorLook';
import { liftBlackMaterials } from '../../scene/LightRig';
import { pinnedWeights, stepSwing } from '../parts/swing';
import { hairMeshesOf, hairSwingRigOf, syncHair } from './renderHair';

const LOOK = { beard: null, acc: [], colour: '#0B0B0B', colour2: null, tone: 'tips', accColour: '#C0A040', beardColour: '#0B0B0B', skin: '#8A5A3C' };
async function head(file: string) {
  const scene = new Scene(new NullEngine()); (scene.metadata ??= {}).felTier = 'desktop';
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public/models/players/${file}/${file}.glb`).toString('base64'), scene, undefined, '.glb'); gateContainerRig(c, file);
  const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[]; ownMaterials(root, meshes);
  return { scene, root, skeleton: inst.skeletons[0], body: finishedRef(root, meshes, scene)!.body };
}
/** Where a skinned vertex is in the world. */
function at(m: Mesh, v: number): Vector3 {
  const P = m.getVerticesData(VertexBuffer.PositionKind)!, J = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!, W = m.getVerticesData(VertexBuffer.MatricesWeightsKind)!, T = m.skeleton!.getTransformMatrices(m), q = [0, 0, 0];
  for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) { const o = J[v * 4 + j] * 16; q[k] += W[v * 4 + j] * (P[v * 3] * T[o + k] + P[v * 3 + 1] * T[o + 4 + k] + P[v * 3 + 2] * T[o + 8 + k] + T[o + 12 + k]); }
  return Vector3.TransformCoordinates(new Vector3(q[0], q[1], q[2]), m.computeWorldMatrix(true));
}

describe('hair that hangs', () => {
  for (const file of ['hero-one', 'cast-one']) it(`${file}: with the head turned and nodded, the hanging half starts where the half on the head ends`, async () => {
    const h = await head(file);
    for (const style of ['Locs', 'Box Braids', 'Twists', 'Straight', 'Wavy', 'Long Layered']) {
      syncHair({ root: h.root, skeleton: h.skeleton, meshes: [h.body] }, { ...LOOK, style } as never, { fit: h.body, from: h.body });
      const [still, sway] = hairMeshesOf(h.root), rig = hairSwingRigOf(h.root)!; expect(sway, style).toBeTruthy();
      // the top of each hanging lock and the nearest place on the half above it: how far apart they are may not change when the head turns
      h.skeleton.prepare(true); rig.skeleton.prepare(true); const up = Array.from({ length: still.getTotalVertices() }, (_, v) => at(still, v)), low = Array.from({ length: sway.getTotalVertices() }, (_, v) => at(sway, v)), top = Math.max(...low.map((p) => p.y)), held: number[] = [], pairs: [number, number, number][] = [];
      low.forEach((p, v) => { if (p.y < top - 0.01) return; held.push(v); let u = 0, d = 9; up.forEach((q, i) => { const x = Vector3.Distance(p, q); if (x < d) { d = x; u = i; } }); if (d < 0.012) pairs.push([v, u, d]); });
      const rest = held.map((v) => at(sway, v)), turned = new Map<TransformNode, unknown>();
      for (const [b, yaw, nod] of [['Neck', 0.25, 0.15], ['Head', 0.45, 0.2]] as const) { const n = boneNode(h.skeleton, b)!; turned.set(n, n.rotationQuaternion!.clone()); n.rotate(Vector3.Up(), yaw, 1); n.computeWorldMatrix(true); n.rotate(Vector3.Right(), nod, 1); }
      h.root.computeWorldMatrix(true); for (const n of h.root.getDescendants(false)) (n as TransformNode).computeWorldMatrix?.(true);
      for (let i = 0; i < 240; i++) stepSwing(rig, 1 / 60); h.skeleton.prepare(true); rig.skeleton.prepare(true);
      // it did move with the head, and where both halves have the same place they still do
      expect(Math.max(...held.map((v, i) => Vector3.Distance(at(sway, v), rest[i]))), `${style} moved`).toBeGreaterThan(0.01);
      expect(pairs.length, `${style} joins`).toBeGreaterThan(4);
      const step = (): number => Math.max(...pairs.map(([v, u, d]) => Math.abs(Vector3.Distance(at(sway, v), at(still, u)) - d))); expect(step(), `${style}: the step`).toBeLessThan(0.0025);
      // (the control: hung on its chain alone, as it was, the same turn pulls it off by a centimetre)
      const J = sway.getVerticesData(VertexBuffer.MatricesIndicesKind)!, W = Float32Array.from(sway.getVerticesData(VertexBuffer.MatricesWeightsKind)!), roots = rig.chains.map((c) => c.bones[0].getIndex()), J2 = Float32Array.from(J); if (style === 'Locs') { for (const [v] of pairs) { const p = at(sway, v); let best = 0, d = 9; rig.chains.forEach((c, i) => { const q = Vector3.TransformCoordinates(c.bones[0].getAbsoluteMatrix().getTranslation(), sway.computeWorldMatrix(true)), x = Vector3.Distance(p, q); if (x < d) { d = x; best = i; } }); J2.set([roots[best], 0, 0, 0], v * 4); W.set([1, 0, 0, 0], v * 4); } sway.setVerticesData(VertexBuffer.MatricesIndicesKind, J2); sway.setVerticesData(VertexBuffer.MatricesWeightsKind, W); expect(step(), 'the old way').toBeGreaterThan(0.006); }
      for (const [n, q] of turned) n.rotationQuaternion = q as never; for (const n of h.root.getDescendants(false)) (n as TransformNode).computeWorldMatrix?.(true);
    }
    h.scene.dispose();
  }, 120_000);

  it('its colour is its own: the rig that lifts black materials leaves it', async () => {
    const h = await head('cast-one');
    syncHair({ root: h.root, skeleton: h.skeleton, meshes: [h.body] }, { ...LOOK, style: 'Buzz' } as never, { fit: h.body, from: h.body }); liftBlackMaterials(h.scene);
    const e = (hairMeshesOf(h.root)[0].material as unknown as { emissiveColor: { r: number; g: number; b: number } }).emissiveColor; expect(Math.max(e.r, e.g, e.b)).toBeLessThan(0.002);
    h.scene.dispose();
  }, 60_000);

  it('a vertex keeps at most four bones, whole', () => {
    const w = pinnedWeights({ indices: [5, 6, 0, 0], weights: [0.7, 0.3, 0, 0] }, [0.2, 0.2, 0.1], 0, 3);
    expect(w.weights.reduce((a, b) => a + b)).toBeCloseTo(1, 6); expect(w.indices.slice(0, 4)).toContain(5);
    expect(pinnedWeights({ indices: [5, 6, 0, 0], weights: [0.7, 0.3, 0, 0] }, [1, 0, 0], 0, 3)).toEqual({ indices: [0, 0, 0, 0], weights: [1, 0, 0, 0] });
  });
});

describe('hair painted on the scalp', () => {
  it('is solid under the cut, soft at the hairline, bare on the face, and every loose or coily cut has it', async () => {
    const { angOf, headFieldOf } = await import('./headField'), { scalpPicture } = await import('./scalpPaint'), { HeadKit } = await import('./headKit'), h = await head('hero-one'), H = headFieldOf(h.body)!, kit = new HeadKit(H);
    for (const style of ['Afro', 'Buzz', 'Swept', 'Ponytail', 'Bun', 'Bob', 'Afro Puffs', 'Locs', 'Straight', 'High-Top Fade', 'Waves', 'Cropped']) {
      const got = syncHair({ root: h.root, skeleton: h.skeleton, meshes: [h.body] }, { ...LOOK, style } as never, { fit: h.body, from: h.body })!; expect(got.skin, style).toBeTruthy();
      const at = (p: [number, number, number]): number => { const [a, b] = angOf(...p); return got.skin!(a, b, p); }, down = Array.from({ length: 60 }, (_, i) => { return at(kit.surf(0, ((80 - i * 2) * Math.PI) / 180) as [number, number, number]); });
      expect(Math.max(...down.slice(0, 8)), `${style} crown`).toBeGreaterThan(0.6); expect(down[59], `${style} chin`).toBe(0);
      expect(down.some((x) => x > 0.08 && x < 0.75), `${style}: a soft edge`).toBe(true);
    }
    // a flat card of skin: laid out where its uv says, grown past its edges, nothing elsewhere
    const pic = scalpPicture(() => 1, { P: [0, 0.1, 0, 0.1, 0.1, 0, 0, 0.1, 0.1], UV: [0.25, 0.25, 0.75, 0.25, 0.25, 0.75], I: [0, 1, 2] }, 32); expect(pic[10 * 32 + 10]).toBe(255); expect(pic[8 * 32 + 6]).toBe(255); expect(pic[2 * 32 + 2]).toBe(0);
    h.scene.dispose();
  }, 60_000);
});
