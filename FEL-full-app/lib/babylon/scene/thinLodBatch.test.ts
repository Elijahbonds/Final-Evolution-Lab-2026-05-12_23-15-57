// thinLodBatch (lane/trim-meshes): a LOD'd prop's copies drawn as thin instances, one active mesh per level in view.
import { describe, expect, it } from 'vitest';
import { FreeCamera, HemisphericLight, Matrix, MeshBuilder, NullEngine, Ray, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Mesh } from '@babylonjs/core';
import { THIN_BRANCH_LEFT, THIN_HIDE_MASK, THIN_LOD_ON, THIN_NORMAL_EXACT, THIN_NORMAL_RX, THIN_PREFIX, definesAlike, mountThinLod, thinLodOnFor, writeMember } from './thinLodBatch';
import { pbrVertexShader } from '@babylonjs/core/Shaders/pbr.vertex';
import { defaultVertexShader } from '@babylonjs/core/Shaders/default.vertex';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

describe('thinLodBatch: the pure parts', () => {
  it('ships on the phone tier only (1); 2 = every tier; 0 = off', () => {
    expect(THIN_LOD_ON).toBe(1);
    expect(thinLodOnFor('mobile', 1)).toBe(true);
    expect(thinLodOnFor('desktop', 1)).toBe(false);
    expect(thinLodOnFor('desktop', 2)).toBe(true);
    expect(thinLodOnFor('mobile', 0)).toBe(false);
  });
  it('a mirrored batch gets each matrix with its z column negated, and S × that is the matrix again, bit for bit', () => {
    const m = Matrix.Compose(new Vector3(1.37, 0.91, 1.13), new Vector3(0.1, 0.7, -0.3).toQuaternion(), new Vector3(12.3, 0.01, -40.7))
      .multiply(Matrix.Scaling(1, 1, -1));   // the glTF loader's handedness flip
    const out = new Float32Array(16);
    expect(writeMember(out, 0, m.asArray(), true)).toBe(true);
    expect(writeMember(out, 0, m.asArray(), true)).toBe(false);   // unchanged: no upload
    const back = Matrix.FromArray(Array.from(out)).multiply(Matrix.Scaling(1, 1, -1));   // instance × batch world (Babylon's order)
    const want = Float32Array.from(m.asArray());
    for (let i = 0; i < 16; i++) expect(Object.is(back.m[i] + 0, want[i] + 0), `m[${i}]`).toBe(true);
    const plain = new Float32Array(16); writeMember(plain, 0, m.asArray(), false);
    expect(Array.from(plain)).toEqual(Array.from(want));
  });
  it('the batch normal patch finds the thin branch once in each Babylon vertex shader a palm can use, and nothing else', () => {
    for (const src of [pbrVertexShader.shader, defaultVertexShader.shader]) {
      const rx = new RegExp(THIN_NORMAL_RX, 'g');
      expect(src.match(rx)?.length).toBe(1);
      const out = src.replace(rx, THIN_NORMAL_EXACT);
      expect(out).toContain('#if defined(INSTANCES) && defined(THIN_INSTANCES) && !defined(FEL_THIN_EXACT)');
      expect(out.length - src.length).toBe(' && !defined(FEL_THIN_EXACT)'.length);   // only the condition grew
      expect(THIN_BRANCH_LEFT.test(src)).toBe(true);
    }
  });
  it('defines alike but for instancing', () => {
    expect(definesAlike('#define A\n#define INSTANCES\n#define NUM_BONE 0\n', '#define A\n#define INSTANCES\n#define THIN_INSTANCES\n#define NUM_BONE 0\n')).toBe(true);
    expect(definesAlike('#define A\n', '#define A\n#define SHADOW0\n')).toBe(false);
  });
});

function rig(tier = 'mobile') {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.metadata = { felTier: tier };
  const cam = new FreeCamera('cam', new Vector3(0, 2, -10), scene); cam.setTarget(new Vector3(0, 2, 30)); cam.maxZ = 500;
  new HemisphericLight('h', new Vector3(0, 1, 0), scene);
  const mat = new StandardMaterial('palm_trunk', scene);
  const lod = (name: string, seg: number): Mesh => { const m = MeshBuilder.CreateCylinder(name, { height: 4, diameter: 0.5, tessellation: seg }, scene); m.material = mat; return m; };
  // a palm stands scaled taller than wide (heroPalmScale) under the glTF loader's handedness flip, as the real ones do
  const root = new TransformNode('vb_palm_0', scene); root.scaling.set(1.1, 1.3, -1.1);
  const m0 = lod('palm_lod0', 16), m1 = lod('palm_lod1', 8), m2 = lod('palm_lod2', 4);
  for (const m of [m0, m1, m2]) m.parent = root;
  m0.addLODLevel(25, m1); m0.addLODLevel(60, m2);
  // copies at 10, 30 and 80 m in front (LOD0, 1, 2), one behind the camera (culled) and one hidden
  const at = [[3, 0, 10], [-3, 0, 30], [5, 0, 80], [0, 0, -40], [8, 0, 15]];
  const copies = at.map(([x, y, z], i) => { const c = m0.createInstance(`vb_palm_${i + 1}`); c.parent = root; c.position.set(x / 1.1, y, z / -1.1); c.scaling.set(1, 1.2, 1); return c; });
  copies[4].isVisible = false;
  return { engine, scene, cam, m0, m1, m2, copies };
}
const actives = (scene: Scene): AbstractMesh[] => Array.from({ length: scene.getActiveMeshes().length }, (_, i) => scene.getActiveMeshes().data[i]);
const frames = async (scene: Scene, n: number) => { for (let i = 0; i < n; i++) { scene.render(); await new Promise((r) => setTimeout(r, 0)); } };

describe('thinLodBatch: on a scene', () => {
  it('the copies in view become one active mesh per LOD level in view, each holding exactly the copies Babylon would draw with it', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const { scene, m0, copies } = rig();
    await frames(scene, 2);
    const before = actives(scene).map((m) => m.name).sort();
    expect(before).toEqual(['palm_lod0', 'vb_palm_1', 'vb_palm_2', 'vb_palm_3']);   // the master and three copies (one culled, one hidden)
    expect(mountThinLod(scene, [m0], 'vb_palm')).toBe(6);
    await frames(scene, 3);
    const after = actives(scene);
    expect(after.every((m) => m.name.startsWith(THIN_PREFIX))).toBe(true);
    const counts = Object.fromEntries(after.map((m) => [(m.metadata as { felThinOf: string }).felThinOf, (m as Mesh).thinInstanceCount]));
    expect(counts).toEqual({ palm_lod0: 2, palm_lod1: 1, palm_lod2: 1 });   // the master and the 10 m copy; 30 m; 80 m
    // the same shader as the level's instanced draw: mirrored and non-uniformly scaled, the batch draws with NONUNIFORMSCALING too
    const st = (scene as unknown as { __felTrimMeshes: { stats(): { detail: Array<{ on: boolean; why: string }> } } }).__felTrimMeshes.stats();
    expect(st.detail[0]).toMatchObject({ on: true, why: '' });
    expect(String(after[0].subMeshes[0].materialDefines)).toContain('NONUNIFORMSCALING');
    expect(after.every((m) => (m as Mesh).getWorldMatrix().determinant() < 0)).toBe(true);
    // the copies are out of the camera's pass only; nothing else about them changed
    expect(copies.every((c) => c.layerMask === THIN_HIDE_MASK && c.isPickable)).toBe(true);
    expect(THIN_HIDE_MASK & 0x0fffffff).toBe(0);   // no camera here draws that layer
    // someone else sets a copy's layer (the body merge resets a layer-0 mesh): it keeps that layer as its own and leaves the pass again
    copies[0].layerMask = 0x0fffffff; await frames(scene, 1);
    expect(copies[0].layerMask).toBe(THIN_HIDE_MASK);
    expect(actives(scene).every((m) => m.name.startsWith(THIN_PREFIX))).toBe(true);
    // the batch answers no ray and is not pickable
    const batch = after[0] as Mesh;
    expect(batch.isPickable).toBe(false);
    expect(scene.pickWithRay(new Ray(new Vector3(0, 2, -10), new Vector3(0, 0, 1), 200), (m) => m === batch)?.hit).toBe(false);
    // the probes' handle puts the copies back the same frame, and batches them again after
    const h = (scene as unknown as { __felTrimMeshes: { set(on: boolean): void } }).__felTrimMeshes;
    h.set(false); await frames(scene, 1);
    expect(actives(scene).map((m) => m.name).sort()).toEqual(before);
    h.set(true); await frames(scene, 1);
    expect(actives(scene).every((m) => m.name.startsWith(THIN_PREFIX))).toBe(true);
  });
  it('mounting computes no world matrix: the other readers of the frame (the high view ray picks) see the scene as Babylon left it', () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const { scene, m0, m1, copies } = rig();   // never rendered: every matrix still as created
    const before = [m0, m1, ...copies].map((m) => Array.from(m.getWorldMatrix().m));
    expect(mountThinLod(scene, [m0], 'vb_palm')).toBe(6);
    expect([m0, m1, ...copies].map((m) => Array.from(m.getWorldMatrix().m))).toEqual(before);
  });
  it('a master the fade dims puts the copies back while it lasts', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const { scene, m0 } = rig();
    mountThinLod(scene, [m0], 'vb_palm');
    await frames(scene, 3);
    m0.visibility = 0.5; await frames(scene, 1);
    expect(actives(scene).some((m) => m.name.startsWith(THIN_PREFIX))).toBe(false);
    m0.visibility = 1; await frames(scene, 1);
    expect(actives(scene).every((m) => m.name.startsWith(THIN_PREFIX))).toBe(true);
  });
  it('off the phone tier, or at 0, nothing is batched', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const d = rig('desktop');
    expect(mountThinLod(d.scene, [d.m0], 'x')).toBe(0);
    setFeelOverride('perf.thinLodProps', 0);
    const r = rig();
    expect(mountThinLod(r.scene, [r.m0], 'x')).toBe(0);
    resetFeelForTests();
  });
  it('the batches die with the master', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const { scene, m0 } = rig();
    mountThinLod(scene, [m0], 'vb_palm');
    await frames(scene, 2);
    m0.dispose();
    expect(scene.meshes.some((m) => m.name.startsWith(THIN_PREFIX))).toBe(false);
  });
});
