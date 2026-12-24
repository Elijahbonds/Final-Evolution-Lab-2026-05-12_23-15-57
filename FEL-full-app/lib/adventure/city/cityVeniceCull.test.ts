// lane/city-cull: Venice's far pieces from the city — the rule, what it may touch, and that it gives back exactly what it took.
import { describe, expect, it } from 'vitest';
import { MeshBuilder, Matrix, NullEngine, Scene, StandardMaterial, TransformNode, Vector3, type AbstractMesh, type Mesh } from '@babylonjs/core';
import { CITY_VENICE_BATCH, CITY_VENICE_CULL, VENICE_CULL_EVERY, VENICE_CULL_HYST_M, mountVeniceCull, nearestXZ, veniceBatchKey, veniceBatchable, veniceCullable, veniceCulled, type BatchTraits } from './cityVeniceCull';
import { THIN_HIDE_MASK } from '@/lib/babylon/scene/thinLodBatch';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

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

// a copy's matrix in the twin's space, back in the world (what the GPU draws)
const copyWorld = (twin: Mesh, i: number): Matrix => {
  const data = (twin as unknown as { _thinInstanceDataStorage: { matrixData: Float32Array } })._thinInstanceDataStorage.matrixData;
  return Matrix.FromArray(data, i * 16).multiply(twin.computeWorldMatrix(true));
};
const near = (a: Matrix, b: Matrix) => a.m.every((v, k) => Math.abs(v - b.m[k]) < 1e-4);
const twinsOf = (s: Scene) => s.meshes.filter((m) => m.name.startsWith('venice_cullbatch_')) as Mesh[];
// every mesh of the scene gets the one material (Venice's meshes all have theirs; a mesh with none is never a set)
const paint = (s: Scene) => { const mat = new StandardMaterial('m', s); for (const m of s.meshes) if (!m.material && !('sourceMesh' in m && m.sourceMesh)) m.material = mat; };

describe('city.veniceBatch', () => {
  const T: BatchTraits = { geometryId: 1, materialId: 2, subMeshes: 1, wholeRange: true, skinned: false, morphed: false, billboard: 0, thin: 0,
    perInstanceBuffers: 0, observed: false, outlined: false, flipped: false, receiveShadows: true, renderingGroupId: 0, layerMask: DEFAULT,
    alphaIndex: Number.MAX_VALUE, visibility: 1, sideOverride: null, vertexAlpha: false };
  it('ships on', () => { expect(CITY_VENICE_BATCH).toBe(1); });
  it('only a whole shape with one material and nothing per mesh a thin copy would lose', () => {
    expect(veniceBatchable(T)).toBe(true);
    for (const bad of [{ skinned: true }, { morphed: true }, { billboard: 7 }, { thin: 3 }, { perInstanceBuffers: 1 }, { observed: true },
      { outlined: true }, { visibility: 0.5 }, { subMeshes: 2 }, { wholeRange: false }, { materialId: null }, { geometryId: null }]) {
      expect(veniceBatchable({ ...T, ...bad })).toBe(false);
    }
  });
  it('one set per shape, material, winding, shadows, group and layer', () => {
    expect(veniceBatchKey(T)).toBe(veniceBatchKey({ ...T }));
    for (const d of [{ geometryId: 9 }, { materialId: 9 }, { flipped: true }, { receiveShadows: false }, { renderingGroupId: 1 }, { layerMask: 1 }, { sideOverride: 1 }]) {
      expect(veniceBatchKey({ ...T, ...d })).not.toBe(veniceBatchKey(T));
    }
  });
  it('draws a master and its instances, and the clones of one scan, as one mesh each; the city ring stays the master\'s; the park gets them back', () => {
    const { s, root } = world();
    const ring = MeshBuilder.CreateTorus('venice_ring', { diameter: 5, thickness: 0.2 }, s); ring.parent = root; ring.position.set(0, 0.08, 0);
    const r1 = ring.createInstance('venice_ring_court.run'); r1.parent = root; r1.position.set(40, 0.08, 0);
    const r2 = ring.createInstance('venice_ring_pier.end'); r2.parent = root; r2.position.set(-20, 0.08, 10);
    const cityRing = ring.createInstance('venice_ring_com.courts'); cityRing.parent = null; cityRing.position.set(300, 0.08, 0);   // an instance starts under its master's parent: the city re-parents its own
    const hoop = MeshBuilder.CreateBox('venice_hoop_court.ones_Mesh_0', { size: 2 }, s); hoop.parent = root; hoop.position.set(0, 1, -10);
    const hoop2 = hoop.clone('venice_hoop_court.run_Mesh_0', root)!; hoop2.position.set(40, 1, -10);
    const lone = MeshBuilder.CreateBox('venice_story_gate', { size: 2 }, s); lone.parent = root; lone.position.set(30, 1, 30);
    for (const m of s.meshes) m.computeWorldMatrix(true);
    paint(s);
    const cull = mountVeniceCull(s, root, 360, true);
    cull.frame(200, 0, true);
    const twins = twinsOf(s);
    expect(twins.length).toBe(2);
    expect(cull.stats()).toMatchObject({ batches: 2, copies: 5 });
    for (const m of [ring, r1, r2, hoop, hoop2]) expect(m.layerMask).toBe(THIN_HIDE_MASK);
    expect([cityRing.layerMask, lone.layerMask]).toEqual([DEFAULT, DEFAULT]);
    const rt = twins.find((t) => t.name === 'venice_cullbatch_venice_ring')!;
    expect(rt.thinInstanceCount).toBe(3);
    expect(rt.isVisible).toBe(true);
    expect(rt.material).toBe(ring.material);
    expect(rt.layerMask).toBe(DEFAULT);
    expect(rt.geometry).toBe(ring.geometry);
    const want = [ring, r1, r2].map((m) => m.computeWorldMatrix(true));
    for (let i = 0; i < 3; i++) expect(near(copyWorld(rt, i), want[i])).toBe(true);
    // the twin's bounds hold every copy (the frustum test)
    const bb = rt.getBoundingInfo().boundingBox;
    expect(bb.minimumWorld.x).toBeLessThanOrEqual(-22); expect(bb.maximumWorld.x).toBeGreaterThanOrEqual(42);
    cull.frame(200, 0, false);   // into the park: Venice's own meshes, no twin
    for (const m of [ring, r1, r2, hoop, hoop2]) expect(m.layerMask).toBe(DEFAULT);
    expect(twins.every((t) => !t.isVisible)).toBe(true);
    cull.frame(200, 0, true);
    expect(cull.stats().copies).toBe(5);
    cull.dispose();
    for (const m of [ring, r1, r2, hoop, hoop2]) expect(m.layerMask).toBe(DEFAULT);
    expect(twins.every((t) => t.isDisposed())).toBe(true);
    expect(cityRing.layerMask).toBe(DEFAULT);
  });
  it('a copy past the hide distance is dropped as its piece would be, and comes back inside it', () => {
    const { s, root } = world();
    const a = MeshBuilder.CreateBox('venice_hoop_a', { size: 2 }, s); a.parent = root; a.position.set(0, 1, 0);
    const b = a.clone('venice_hoop_b', root)!; b.position.set(100, 1, 0);
    for (const m of s.meshes) m.computeWorldMatrix(true);
    paint(s);
    const cull = mountVeniceCull(s, root, 360, true);
    cull.frame(420, 0, true);   // a is 419 m off, b 319 m
    const t = twinsOf(s)[0];
    expect(t.thinInstanceCount).toBe(1);
    expect(near(copyWorld(t, 0), b.getWorldMatrix())).toBe(true);
    expect(a.layerMask).toBe(THIN_HIDE_MASK);
    cull.frame(-1000, 0, true);   // both far: the twin is not drawn
    expect(t.isVisible).toBe(false);
    cull.frame(300, 0, true);
    expect(t.thinInstanceCount).toBe(2);
    expect(t.isVisible).toBe(true);
  });
  it('a mirrored scan (a glTF root) is drawn by a mirrored twin: the copies wind as the members do', () => {
    const { s, root } = world();
    const gl = new TransformNode('__root__', s); gl.parent = root; gl.scaling = new Vector3(1, 1, -1);
    const a = MeshBuilder.CreateBox('venice_hoop_x_Mesh_0', { size: 2 }, s); a.parent = gl; a.position.set(5, 1, 3);
    const b = a.clone('venice_hoop_y_Mesh_0', gl)!; b.position.set(25, 1, 3);
    for (const m of s.meshes) m.computeWorldMatrix(true);
    paint(s);
    const cull = mountVeniceCull(s, root, 360, true);
    cull.frame(100, 0, true);
    const t = twinsOf(s)[0];
    expect(t.computeWorldMatrix(true).determinant()).toBeLessThan(0);
    for (let i = 0; i < 2; i++) {
      const data = (t as unknown as { _thinInstanceDataStorage: { matrixData: Float32Array } })._thinInstanceDataStorage.matrixData;
      expect(Matrix.FromArray(data, i * 16).determinant()).toBeGreaterThan(0);
    }
    expect(near(copyWorld(t, 0), a.getWorldMatrix())).toBe(true);
    expect(near(copyWorld(t, 1), b.getWorldMatrix())).toBe(true);
  });
  it('a member someone else hid, turned off or made see-through is not drawn by the twin, and a lone shape is never a set', () => {
    const { s, root } = world();
    const a = MeshBuilder.CreateBox('venice_k_a', { size: 2 }, s); a.parent = root;
    const b = a.clone('venice_k_b', root)!; b.position.x = 10;
    const c = a.clone('venice_k_c', root)!; c.position.x = 20;
    const d = a.clone('venice_k_d', root)!; d.position.x = 30;
    c.layerMask = THIN_HIDE_MASK;   // a thin-LOD batch's
    for (const m of s.meshes) m.computeWorldMatrix(true);
    paint(s);
    const cull = mountVeniceCull(s, root, 360, true);
    cull.frame(100, 0, true);
    const t = twinsOf(s)[0];
    expect(t.thinInstanceCount).toBe(3);   // a, b, d
    d.setEnabled(false);   // its owner turned it off
    cull.frame(100, 0, true); for (let i = 0; i < VENICE_CULL_EVERY; i++) cull.frame(100, 0, true);
    expect(t.thinInstanceCount).toBe(2);
    cull.dispose();
    expect(c.layerMask).toBe(THIN_HIDE_MASK);
    const lone: AbstractMesh = MeshBuilder.CreateBox('venice_lone', { size: 1 }, s); lone.parent = root; lone.material = a.material;
    const c2 = mountVeniceCull(s, root, 360, true);
    c2.frame(100, 0, true);
    expect(c2.stats().batches).toBe(1);   // a, b, d again; the lone box is a piece of its own
    expect(lone.layerMask).toBe(DEFAULT);
  });
  it('off (the default argument): no twin', () => {
    const { s, root } = world();
    const a = MeshBuilder.CreateBox('venice_k_a', { size: 2 }, s); a.parent = root;
    a.clone('venice_k_b', root);
    paint(s);
    const cull = mountVeniceCull(s, root, 360);
    cull.frame(100, 0, true);
    expect(twinsOf(s).length).toBe(0);
    expect(cull.stats().batches).toBe(0);
  });
  it('two sets of one shape (city.veniceSetsOwn): each is drawn at its own places, and so are the venue\'s own copies of it', () => {
    const drawnAt = (t: Mesh) => (t.geometry!.getVertexBuffer('world0') as unknown as { _buffer: unknown })._buffer === (t as unknown as { _thinInstanceDataStorage: { matrixBuffer: unknown } })._thinInstanceDataStorage.matrixBuffer;
    const run = (own: 0 | 1) => {
      setFeelUser(true); setFeelSession(null); setFeelOverride('city.veniceSetsOwn', own);
      const { s, root } = world();
      const red = new StandardMaterial('red', s), blue = new StandardMaterial('blue', s);
      const a = MeshBuilder.CreateBox('venice_k_a', { size: 2 }, s); a.parent = root; a.material = red;
      const put = (n: string, x: number, m: StandardMaterial) => { const c = a.clone(n, root)!; c.position.x = x; c.material = m; };
      put('venice_k_b', 10, red); put('venice_k_c', 20, blue); put('venice_k_d', 30, blue);
      for (const m of s.meshes) m.computeWorldMatrix(true);
      const cull = mountVeniceCull(s, root, 360, true);
      cull.frame(100, 0, true);
      setFeelUser(false);
      return twinsOf(s);
    };
    const now = run(1);
    expect(now.length).toBe(2);
    expect(now.map(drawnAt)).toEqual([true, true]);
    expect(run(0).map(drawnAt)).toEqual([false, true]);   // as it was: the last set filled wins
  });
});
