import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { type AbstractMesh, FreeCamera, Matrix, NullEngine, Quaternion, Scene, SceneLoader, type TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '@/lib/babylon/anim/boneLookup';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { mountCleanRigging, TOES_UP_MAX, toesUp } from '@/lib/babylon/core/cleanRigging';
import { HERO_FLOOR, heroFloorOn } from '@/lib/babylon/core/cleanRiggingSwitch';

/** The lowest corner of the skin and the clothes, as the bones carry them now. */
function lowest(meshes: readonly AbstractMesh[]): number {
  let y = 9; const v = new Vector3();
  for (const m of meshes) { const sk = m.skeleton, p = m.getTotalVertices() ? m.getVerticesData(VertexBuffer.PositionKind) : null; if (!sk || !p) continue;
    for (const b of sk.bones) b.getTransformNode()?.computeWorldMatrix(true); sk.prepare(true);
    const j = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!, w = m.getVerticesData(VertexBuffer.MatricesWeightsKind)!, M = sk.getTransformMatrices(m), W = m.computeWorldMatrix(true), one = new Matrix();
    for (let i = 0; i < p.length / 3; i++) { const o = new Vector3(); for (let k = 0; k < 4; k++) if (w[i * 4 + k]) { Matrix.FromArrayToRef(M, j[i * 4 + k] * 16, one); o.addInPlace(Vector3.TransformCoordinates(v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), one).scale(w[i * 4 + k])); } y = Math.min(y, Vector3.TransformCoordinates(o, W).y); } }
  return y;
}
async function body(url: string) {
  const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
  c.addAllToScene(); c.animationGroups.forEach((g) => g.stop()); const skeleton = c.skeletons[0], root = c.rootNodes[0] as TransformNode;
  const bind = skeleton.bones.map((b) => b.getTransformNode()!).map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion!.clone() }));
  return { scene, skeleton, root, meshes: c.meshes, node: (n: string) => boneNode(skeleton, n)!, rest: () => { for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion!.copyFrom(q); } for (const { n } of bind) n.computeWorldMatrix(true); }, end: () => { scene.dispose(); engine.dispose(); } };
}

describe('one floor for every body (lane/feet-floor)', () => {
  afterEach(() => resetFeelForTests());

  it('ships on, and only a finished body has it', () => {
    setFeelUser(true); setFeelSession(null); expect(HERO_FLOOR).toBe(1); expect(heroFloorOn()).toBe(true); expect(FEEL_KNOB_BY_ID.get('art.heroFloor')!.def).toBe(1); setFeelOverride('art.heroFloor', 0); expect(heroFloorOn()).toBe(false);
    const src = readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8');
    expect(src).toMatch(/cleanRig = finished\s*\? \(heroFloorOn\(\) \? mountCleanRigging\([^)]*\{ twist: false, soles: true \}\) : null\)/);
  });

  it('a toe under the floor turns the foot up as far as the floor asks, never past level and never past the most', () => {
    expect(toesUp(0.2, -0.05, -0.06, 0.5)).toBe(0);   // over the floor already
    const t = toesUp(0.2, -0.12, -0.07, 1); expect(t).toBeGreaterThan(0); expect(Math.hypot(0.2, 0.12) * Math.sin(Math.atan2(-0.12, 0.2) + t)).toBeCloseTo(-0.07, 6);
    expect(toesUp(0.2, -0.12, -0.07, 0.1)).toBe(0.1); expect(toesUp(0.2, -0.12, -0.07, 0)).toBe(0); expect(toesUp(0.1, -0.3, 0, 2)).toBe(TOES_UP_MAX); expect(toesUp(0, 0, 0, 1)).toBe(0);
  });

  it.each(['/models/players/hero-one/hero-one.mobile.glb', '/models/players/cast-one/cast-one.mobile.glb'])('%s: lifted when it is spawned, put back on 0 by the mode, it still stands on its soles', async (url) => {
    const b = await body(url), { root, scene, skeleton, meshes, node } = b;
    expect(lowest(meshes)).toBeCloseTo(-0.028, 2);   // the shoes are made under the body's own ground
    root.position.y += 0.028; const h = mountCleanRigging(scene, root, meshes, skeleton, 0, { twist: false, soles: true })!; root.position.y = 0; b.rest();
    h.step(); expect(lowest(meshes)).toBeCloseTo(0, 2);
    // the stance of the dribble: both feet point down
    const ankle = node('LeftFoot'), flat = ankle.getAbsolutePosition().y, toes = node('LeftToeBase').getAbsolutePosition().y - flat;
    const point = (): void => { b.rest(); for (const n of ['LeftFoot', 'RightFoot']) { const f = node(n), q = f.rotationQuaternion!.clone(); let best = 0, low = 9;
      for (const s of [1, -1]) { f.rotationQuaternion = q.multiply(Quaternion.RotationAxis(new Vector3(1, 0, 0), s * 0.4)); f.computeWorldMatrix(true); const t = node(n.replace('Foot', 'ToeBase')); t.computeWorldMatrix(true); if (t.getAbsolutePosition().y < low) { low = t.getAbsolutePosition().y; best = s; } }
      f.rotationQuaternion = q.multiply(Quaternion.RotationAxis(new Vector3(1, 0, 0), best * 0.4)); f.computeWorldMatrix(true); } };
    point(); const deep = lowest(meshes); expect(deep).toBeLessThan(-0.06); h.step();
    expect(lowest(meshes)).toBeGreaterThan(-0.012); expect(lowest(meshes)).toBeLessThan(0.012);
    expect(node('LeftFoot').getAbsolutePosition().y - flat).toBeLessThan(0.02);                              // the foot came up at the toes: the body was not lifted onto them
    expect(node('LeftToeBase').getAbsolutePosition().y - node('LeftFoot').getAbsolutePosition().y - toes).toBeGreaterThan(-0.02);
    // in the air: nothing
    b.rest(); root.position.y = 0.5; h.step(); expect(h.lastLiftM).toBe(0); h.dispose(); b.end();
  }, 60_000);

  it("today's body: its sole is read where the body stands, not 28 mm too thick, and the floor stays where it is when the mode puts the body back on it", async () => {
    const b = await body('/models/candidates/fel-kit-male.mobile.glb'), { root, scene, skeleton } = b, meshes = b.meshes.filter((m) => /^(Body$|Body_|Kit_shoes_shoes_flight)/.test(m.name));
    lowest(meshes); root.position.y += 0.028; const h = mountCleanRigging(scene, root, meshes, skeleton, 0)!; root.position.y = 0; b.rest();
    expect(h.soleOffsetM).toBeLessThan(0.055); h.step(); expect(lowest(meshes)).toBeCloseTo(0, 2); h.dispose(); b.end();
  }, 60_000);
});
