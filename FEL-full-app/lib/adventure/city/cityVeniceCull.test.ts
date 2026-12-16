// lane/city-cull: Venice's far pieces from the city — the rule, what it may touch, and that it gives back exactly what it took.
import { describe, expect, it } from 'vitest';
import { MeshBuilder, Matrix, NullEngine, Scene, TransformNode } from '@babylonjs/core';
import { CITY_VENICE_CULL, VENICE_CULL_EVERY, VENICE_CULL_HYST_M, mountVeniceCull, nearestXZ, veniceCullable, veniceCulled } from './cityVeniceCull';
import { THIN_HIDE_MASK } from '@/lib/babylon/scene/thinLodBatch';

const DEFAULT = 0x0fffffff;
const world = () => {
  const s = new Scene(new NullEngine());
  const root = new TransformNode('venice_courts', s);
  const box = (name: string, x: number, z: number, parent: TransformNode | null = root) => {
    const m = MeshBuilder.CreateBox(name, { size: 2 }, s); m.parent = parent; m.position.set(x, 1, z); m.computeWorldMatrix(true); return m;
  };
  return { s, root, box };
};

describe('city.veniceCull', () => {
  it('ships on', () => { expect(CITY_VENICE_CULL).toBe(1); });
  it('hides past the distance, and a hidden piece comes back only a little inside it', () => {
    expect(veniceCulled(361, 360, false)).toBe(true);
    expect(veniceCulled(359, 360, false)).toBe(false);
    expect(veniceCulled(355, 360, true)).toBe(true);
    expect(veniceCulled(360 - VENICE_CULL_HYST_M - 0.5, 360, true)).toBe(false);
  });
  it('takes Venice\'s pieces and its watchers, never a palm, a thin batch or a city mesh', () => {
    expect(veniceCullable('venice_hoop_court.run_Mesh_0', true)).toBe(true);
    expect(veniceCullable('__crowd_venice_run_phone_2', false)).toBe(true);
    expect(veniceCullable('vb_palm_3', true)).toBe(false);
    expect(veniceCullable('__felThin_vb_palm_palm_hero_lod2_primitive0_1', false)).toBe(false);
    expect(veniceCullable('venice_ring_com.courts', false)).toBe(false);
  });
  it('the nearest of several spheres', () => {
    expect(nearestXZ(0, 0, [10, 0, 3, 4], 1)).toBeCloseTo(4);
    expect(nearestXZ(0, 0, [], 1)).toBe(Infinity);
  });
  it('from far away it moves Venice\'s far pieces to the hidden layer, leaves the near ones, the city\'s and a palm, and gives every one back', () => {
    const { s, root, box } = world();
    const far = box('venice_hoop', 0, 0), near = box('venice_sand', 300, 0), palm = box('vb_palm_1', 0, 0), city = box('city_far_ground', 0, 0, null);
    const cull = mountVeniceCull(s, root, 360);
    cull.frame(400, 0, true);
    expect(far.layerMask).toBe(THIN_HIDE_MASK);
    expect([near.layerMask, palm.layerMask, city.layerMask]).toEqual([DEFAULT, DEFAULT, DEFAULT]);
    expect(cull.stats().hidden).toBe(1);
    cull.frame(400, 0, false);   // the player walked into the park: everything back at once
    expect(far.layerMask).toBe(DEFAULT);
    cull.frame(400, 0, true);
    expect(far.layerMask).toBe(THIN_HIDE_MASK);
    cull.dispose();
    expect(far.layerMask).toBe(DEFAULT);
  });
  it('never takes or gives back a piece someone else put on the hidden layer', () => {
    const { s, root, box } = world();
    const batched = box('venice_kit_copy', 0, 0);
    batched.layerMask = THIN_HIDE_MASK;   // a thin-LOD batch draws it
    const cull = mountVeniceCull(s, root, 360);
    cull.frame(500, 0, true);
    expect(cull.stats().hidden).toBe(0);
    cull.frame(500, 0, false);
    expect(batched.layerMask).toBe(THIN_HIDE_MASK);
  });
  it('a piece whose layer changed while it was hidden keeps the new layer when the cull lets go', () => {
    const { s, root, box } = world();
    const far = box('venice_hoop', 0, 0);
    const cull = mountVeniceCull(s, root, 360);
    cull.frame(400, 0, true);
    far.layerMask = 0x1;   // its owner moved it
    cull.frame(400, 0, false);
    expect(far.layerMask).toBe(0x1);
  });
  it('thin instances are judged by each copy\'s place, not by the shape\'s bounds at the origin', () => {
    const { s, root } = world();
    const m = MeshBuilder.CreateBox('venice_mid_planter', { size: 2 }, s); m.parent = root;
    // the null engine draws no thin instances (no instanced arrays), so the copies' buffer data is written as a GPU device would hold it
    const data = new Float32Array(32);
    Matrix.Translation(0, 0, 0).copyToArray(data, 0); Matrix.Translation(300, 0, 0).copyToArray(data, 16);
    Object.assign((m as unknown as { _thinInstanceDataStorage: object })._thinInstanceDataStorage, { instancesCount: 2, matrixData: data });
    m.computeWorldMatrix(true);
    expect(m.thinInstanceCount).toBe(2);
    const cull = mountVeniceCull(s, root, 360);
    cull.frame(400, 0, true);
    expect(m.layerMask).toBe(DEFAULT);   // one copy is 100 m away
    cull.frame(-500, 0, true);   // a fast travel: re-read at once
    expect(m.layerMask).toBe(THIN_HIDE_MASK);
  });
  it('re-reads the camera every few frames when it has not moved, at once when it jumps', () => {
    const { s, root, box } = world();
    const cull = mountVeniceCull(s, root, 360);
    cull.frame(400, 0, true);
    const late = box('venice_late_piece', 0, 0);   // the deferred dressing lands
    for (let i = 0; i < VENICE_CULL_EVERY - 1; i++) cull.frame(400, 0, true);
    expect(late.layerMask).toBe(DEFAULT);   // not looked yet
    cull.frame(400, 0, true);
    expect(late.layerMask).toBe(THIN_HIDE_MASK);
  });
});
