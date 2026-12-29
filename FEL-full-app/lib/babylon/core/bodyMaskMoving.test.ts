// The skin under the tailor's clothes is measured a frame before the clothes in a paced scene (the Dunk Contest, the Coast). A player who moved in between
// kept all his skin, and it came through the shorts (scripts/probes/clothes-check, 2026-12-29).
import { describe, expect, it } from 'vitest';
import { Bone, CreateCylinder, Matrix, NullEngine, Scene, Skeleton, TransformNode, type Mesh } from '@babylonjs/core';
import { maskBodySteps } from './bodyMask';

/** A thigh and a trouser leg round it on one bone; `sewn` marks the cloth as the tailor's. */
function rig(sewn: boolean) {
  const scene = new Scene(new NullEngine()), hips = new TransformNode('Hips', scene), sk = new Skeleton('sk', 'sk', scene);
  new Bone('Hips', sk, null, Matrix.Identity()).linkTransformNode(hips);
  const tube = (name: string, height: number, diameter: number): Mesh => {
    const m = CreateCylinder(name, { height, diameter, tessellation: 32, subdivisions: 40, cap: 0, updatable: true }, scene), n = m.getTotalVertices();
    m.setVerticesData('matricesIndices', new Float32Array(n * 4), true); m.setVerticesData('matricesWeights', Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), true); m.skeleton = sk; return m;
  };
  const body = tube('Body', 1.8, 0.2), cloth = tube('Kit_shorts_shorts_court', 1, 0.23); if (sewn) cloth.metadata = { felTailored: { side: 1, inner: 0 } };
  const fit = (step: number): number => { const it = maskBodySteps(body, [body, cloth]); it.next(); hips.position.x += step; hips.computeWorldMatrix(true); sk.prepare(true); let r = it.next(); while (!r.done) r = it.next(); return r.value ? r.value.trisBefore - r.value.trisAfter : -1; };
  return { fit };
}
describe('the skin under the sewn clothes of a player who moves while he is fitted', () => {
  it('is hidden as it is on one who stands', () => {
    const still = rig(true).fit(0); expect(still).toBeGreaterThan(300);
    expect(rig(true).fit(1)).toBe(still);
  });
  it('other clothes are measured as before: a locked mode wears no others', () => { expect(rig(false).fit(0)).toBeGreaterThan(300); expect(rig(false).fit(1)).toBe(0); });
});
