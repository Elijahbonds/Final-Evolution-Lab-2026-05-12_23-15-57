// art-p1: the gaze follows the target — the eye frame read through the skin (inverse bind × the bone's node), on a NullEngine.
import { describe, expect, it } from 'vitest';
import { Bone, Matrix, MeshBuilder, NullEngine, PBRMaterial, Scene, Skeleton, TransformNode, Vector3, VertexBuffer, VertexData, Mesh } from '@babylonjs/core';
import { mountEyeLife } from './eyeLife';

function rig() {
  const s = new Scene(new NullEngine());
  const sk = new Skeleton('sk', 'sk', s);
  const hips = new Bone('Hips', sk, null, Matrix.Identity());
  const head = new Bone('Head', sk, hips, Matrix.Translation(0, 1.6, 0));
  const tn = new TransformNode('HeadNode', s); tn.position.set(0, 1.6, 0);
  head.linkTransformNode(tn);
  // two little eyeballs at ±3 cm, 1.65 m up, in mesh space (bind = world here), skinned 100 % to the Head (bone index 1)
  const P: number[] = [], I: number[] = [], N: number[] = [], UV: number[] = [];
  for (const sx of [-1, 1]) {
    const b = MeshBuilder.CreateSphere('tmp', { diameter: 0.024, segments: 4 }, s);
    const p = b.getVerticesData(VertexBuffer.PositionKind)!, n = b.getVerticesData(VertexBuffer.NormalKind)!, ind = b.getIndices()!;
    const base = P.length / 3;
    for (let i = 0; i < p.length; i += 3) { P.push(p[i] + sx * 0.03, p[i + 1] + 1.65, p[i + 2] + 0.08); N.push(n[i], n[i + 1], n[i + 2]); UV.push(0.5, 0.5); }
    for (const k of ind) I.push(k + base);
    b.dispose();
  }
  const eyes = new Mesh('eyes', s);
  const vd = new VertexData(); vd.positions = P; vd.normals = N; vd.indices = I; vd.uvs = UV;
  const nv = P.length / 3; vd.matricesIndices = new Array(nv * 4).fill(0).map((_, i) => (i % 4 === 0 ? 1 : 0)); vd.matricesWeights = new Array(nv * 4).fill(0).map((_, i) => (i % 4 === 0 ? 1 : 0));
  vd.applyToMesh(eyes); eyes.skeleton = sk; eyes.material = new PBRMaterial('eyes', s);
  sk.prepare(true); tn.computeWorldMatrix(true);
  (s.getEngine() as unknown as { getDeltaTime(): number }).getDeltaTime = () => 16;   // a NullEngine's frame takes 0 ms
  return { s, sk, eyes, tn };
}

describe('the gaze (art.eyeLife)', () => {
  it('turns toward a target to the side and above, through the head node (+x target: +u on the left island)', () => {
    const { s, sk, eyes } = rig();
    const target = new Vector3(2, 2.2, 2);
    const h = mountEyeLife(s, [eyes], sk, () => target)!;
    for (let i = 0; i < 30; i++) s.onBeforeRenderObservable.notifyObservers(s);
    expect(Math.hypot(h.at.x, h.at.y - 1.65, h.at.z - 0.08)).toBeLessThan(0.01);   // the eyes were found where they are
    expect(h.gaze.u).toBeGreaterThan(0.05);   // toward +x
    expect(h.gaze.v).toBeGreaterThan(0.02);   // up
    h.dispose();
  });
  it('with nothing to watch, small glances only', () => {
    const { s, sk, eyes } = rig();
    const h = mountEyeLife(s, [eyes], sk, () => null)!;
    for (let i = 0; i < 200; i++) s.onBeforeRenderObservable.notifyObservers(s);
    expect(Math.abs(h.gaze.u)).toBeLessThan(0.03);
    h.dispose();
  });
});
