// thinLodBatch (lane/trim-meshes): a LOD'd prop's copies drawn as thin instances, one active mesh per level in view.
import { describe, expect, it } from 'vitest';
import { Color3, FreeCamera, HemisphericLight, Matrix, MeshBuilder, NullEngine, Ray, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Mesh } from '@babylonjs/core';
import { THIN_BRANCH_LEFT, THIN_HIDE_MASK, THIN_LOD_ON, THIN_NORMAL_EXACT, THIN_NORMAL_RX, THIN_PREFIX, definesAlike, materialsAlike, mountThinGroup, mountThinJoin, mountThinLod, plainLookOf, setThinLodTag, thinLodOnFor, unmountThinLod, writeMember } from './thinLodBatch';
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

// trim-threepoint (2026-12-03): 3-Point's five rack stands (separate plain boxes of one size and material) and its rack balls' leather
// (instances of a HIDDEN template mesh, rebuilt when the money rules restyle them)
function stands(tier = 'mobile') {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.metadata = { felTier: tier };
  const cam = new FreeCamera('cam', new Vector3(0, 2, -10), scene); cam.setTarget(new Vector3(0, 0, 10)); cam.maxZ = 500;
  new HemisphericLight('h', new Vector3(0, 1, 0), scene);
  const mat = new StandardMaterial('rackMat', scene);
  const boxes = [0, 1, 2, 3, 4].map((i) => { const b = MeshBuilder.CreateBox(`rack_${i}`, { width: 0.9, height: 0.12, depth: 0.34 }, scene); b.material = mat; b.position.set(i * 2 - 4, 0.62, 6); return b; });
  return { scene, mat, boxes };
}

describe('thinLodBatch: plain copies (trim-threepoint)', () => {
  it('five boxes of one size and look become one active mesh holding each box at its own matrix, and come back on the probe handle', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const { scene, boxes } = stands();
    await frames(scene, 2);
    expect(actives(scene).map((m) => m.name).sort()).toEqual(['rack_0', 'rack_1', 'rack_2', 'rack_3', 'rack_4']);
    expect(mountThinGroup(scene, boxes, 'tp_rack_stands')).toBe(5);
    await frames(scene, 3);
    const after = actives(scene);
    expect(after.length).toBe(1);
    expect(after[0].name.startsWith(THIN_PREFIX)).toBe(true);
    expect((after[0] as Mesh).thinInstanceCount).toBe(5);
    const buf = (after[0] as unknown as { _thinInstanceDataStorage: { matrixData: Float32Array } })._thinInstanceDataStorage.matrixData;
    boxes.forEach((b, i) => expect(Array.from(buf.slice(i * 16, i * 16 + 16))).toEqual(Array.from(Float32Array.from(b.getWorldMatrix().m))));
    expect(String(after[0].subMeshes[0].materialDefines)).toContain('FEL_THIN_EXACT');
    // held off by its tag: the boxes draw themselves the same frame; then batched again
    setThinLodTag(scene, 'tp_rack_stands', false); await frames(scene, 1);
    expect(actives(scene).map((m) => m.name).sort()).toEqual(['rack_0', 'rack_1', 'rack_2', 'rack_3', 'rack_4']);
    setThinLodTag(scene, 'tp_rack_stands', true); await frames(scene, 1);
    expect(actives(scene).length).toBe(1);
    // a box hidden is not in the batch (as it would not be drawn)
    boxes[2].setEnabled(false); await frames(scene, 1);
    expect((actives(scene)[0] as Mesh).thinInstanceCount).toBe(4);
    // a copy whose look changes puts every copy back
    boxes[3].receiveShadows = true; await frames(scene, 1);
    expect(actives(scene).map((m) => m.name).sort()).toEqual(['rack_0', 'rack_1', 'rack_3', 'rack_4']);
  });
  it('refuses copies that would not draw the same: another material, other vertex data, another look', () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const a = stands();
    a.boxes[1].material = new StandardMaterial('other', a.scene);
    expect(mountThinGroup(a.scene, a.boxes, 't')).toBe(0);
    const b = stands();
    const odd = MeshBuilder.CreateBox('rack_odd', { width: 1, height: 0.12, depth: 0.34 }, b.scene); odd.material = b.mat;
    expect(mountThinGroup(b.scene, [...b.boxes, odd], 't')).toBe(0);
    const c = stands();
    c.boxes[4].hasVertexAlpha = true;
    expect(plainLookOf(c.boxes[4])).not.toBe(plainLookOf(c.boxes[0]));
    expect(mountThinGroup(c.scene, c.boxes, 't')).toBe(0);
    const d = stands('desktop');
    expect(mountThinGroup(d.scene, d.boxes, 't')).toBe(0);
  });
  it('a hidden template\'s instances (the rack balls\' leather) batch, and unmount by tag puts them back before a rebuild', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const { scene, mat } = stands();
    const tpl = MeshBuilder.CreateSphere('ball_template', { diameter: 0.24, segments: 8 }, scene); tpl.material = mat; tpl.isVisible = false;
    const balls = [0, 1, 2, 3].map((i) => { const c = tpl.createInstance(`rack_0_ball_${i}_skin_0`); c.position.set(i * 0.21 - 0.3, 0.8, 6); return c; });
    await frames(scene, 2);
    expect(actives(scene).filter((m) => m.name.includes('_skin_')).length).toBe(4);
    expect(mountThinLod(scene, [tpl], 'tp_rack_balls')).toBe(5);
    await frames(scene, 3);
    const thin = actives(scene).filter((m) => m.name.startsWith(THIN_PREFIX));
    expect(thin.length).toBe(1);
    expect((thin[0] as Mesh).thinInstanceCount).toBe(4);   // the hidden template is not one of them
    expect(actives(scene).some((m) => m.name.includes('_skin_'))).toBe(false);
    unmountThinLod(scene, 'tp_rack_balls'); await frames(scene, 1);
    expect(scene.meshes.some((m) => m.name.startsWith(THIN_PREFIX))).toBe(false);
    expect(balls.every((b) => b.layerMask !== THIN_HIDE_MASK)).toBe(true);
    expect(actives(scene).filter((m) => m.name.includes('_skin_')).length).toBe(4);
  });
  it('two looks of one geometry (a template and its money clone) each draw their own copies', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const { scene, mat } = stands();
    const tpl = MeshBuilder.CreateSphere('ball_template', { diameter: 0.24, segments: 8 }, scene); tpl.material = mat; tpl.isVisible = false;
    const money = tpl.clone('ball_template_look1'); money.material = new StandardMaterial('money', scene); money.isVisible = false;
    expect(money.geometry).toBe(tpl.geometry);   // a clone shares its geometry
    const plain = [0, 1, 2, 3].map((i) => { const c = tpl.createInstance(`b${i}`); c.position.set(i * 0.21 - 0.3, 0.8, 6); return c; });
    const gold = money.createInstance('b4'); gold.position.set(0.6, 0.8, 6);
    expect(mountThinLod(scene, [tpl, money], 'tp_rack_balls')).toBe(7);
    await frames(scene, 3);
    const thin = actives(scene).filter((m) => m.name.startsWith(THIN_PREFIX)) as Mesh[];
    expect(thin.map((m) => m.thinInstanceCount).sort()).toEqual([1, 4]);
    expect(thin[0].geometry).not.toBe(thin[1].geometry);
    // what each batch DRAWS: the geometry's world0 attribute is the batch's own matrix buffer (on one shared geometry the second
    // batch's buffer replaced the first's, and the plain look drew the money balls' matrices)
    for (const m of thin) {
      const own = (m as unknown as { _thinInstanceDataStorage: { matrixBuffer: unknown } })._thinInstanceDataStorage.matrixBuffer;
      expect((m.getVertexBuffer('world0') as unknown as { _buffer: unknown })._buffer === own, m.name).toBe(true);
    }
    const at = (m: Mesh, i: number) => { const d = (m as unknown as { _thinInstanceDataStorage: { matrixData: Float32Array } })._thinInstanceDataStorage.matrixData; return [d[i * 16 + 12], d[i * 16 + 14]]; };
    const p4 = thin.find((m) => m.thinInstanceCount === 4)!, p1 = thin.find((m) => m.thinInstanceCount === 1)!;
    expect([0, 1, 2, 3].map((i) => at(p4, i)[0]).map((x) => +x.toFixed(2))).toEqual(plain.map((c) => +c.position.x.toFixed(2)));
    expect(+at(p1, 0)[0].toFixed(2)).toBe(0.6);
    expect(p4.getVerticesData('position')).toEqual(tpl.getVerticesData('position'));   // the copy holds the same vertex data
  });
});

// phase1-finish (owner card v14): 3-Point's two lamp posts (plain meshes, each its own material of the same values) and two boats
// (thin-instanced masters of two models with the same hull) each drawn as one batch
describe('thinLodBatch: alike set pieces (phase1-finish)', () => {
  it('materials alike value for value; any value apart is not', () => {
    const scene = new Scene(new NullEngine());
    const a = new StandardMaterial('lampPost', scene), b = new StandardMaterial('lampPost', scene);
    a.diffuseColor = new Color3(0.2, 0.2, 0.3); b.diffuseColor = new Color3(0.2, 0.2, 0.3);
    expect(materialsAlike(a, a)).toBe(true);
    expect(materialsAlike(a, b)).toBe(true);
    b.diffuseColor = new Color3(0.2, 0.2, 0.31);
    expect(materialsAlike(a, b)).toBe(false);
    b.diffuseColor = new Color3(0.2, 0.2, 0.3); b.backFaceCulling = false;
    expect(materialsAlike(a, b)).toBe(false);
    expect(materialsAlike(a, null)).toBe(false);
  });
  it('plain copies on materials alike batch only when asked (alikeMaterials), and a copy\'s material swapped later puts them back', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const s1 = stands();
    s1.boxes[1].material = s1.mat.clone('rackMat_2');
    expect(mountThinGroup(s1.scene, s1.boxes, 't')).toBe(0);   // as before: one material object or nothing
    const s2 = stands();
    s2.boxes.forEach((b, i) => { if (i) b.material = s2.mat.clone(`rackMat_${i}`); });
    expect(mountThinGroup(s2.scene, s2.boxes, 't', { alikeMaterials: true })).toBe(5);
    await frames(s2.scene, 3);
    expect(actives(s2.scene).length).toBe(1);
    expect(actives(s2.scene)[0].material).toBe(s2.mat);   // drawn with the master's
    const odd = new StandardMaterial('odd', s2.scene); odd.diffuseColor = new Color3(1, 0, 0);
    s2.boxes[3].material = odd; await frames(s2.scene, 1);
    expect(actives(s2.scene).map((m) => m.name).sort()).toEqual(['rack_0', 'rack_1', 'rack_2', 'rack_3', 'rack_4']);
    const s3 = stands();
    const red = s3.mat.clone('red') as StandardMaterial; red.diffuseColor = new Color3(1, 0, 0); s3.boxes[2].material = red;
    expect(mountThinGroup(s3.scene, s3.boxes, 't', { alikeMaterials: true })).toBe(0);   // a value apart: refused
  });
  function boats() {
    const { scene, mat } = stands();
    for (const b of scene.meshes.slice()) b.dispose();
    const hull = (name: string, m: StandardMaterial, at: number[][]) => {
      const h = MeshBuilder.CreateBox(name, { width: 2, height: 0.5, depth: 0.8 }, scene); h.material = m;
      const buf = new Float32Array(at.length * 16); at.forEach(([x, z], i) => Matrix.Translation(x, 0, z).copyToArray(buf, i * 16));
      h.thinInstanceSetBuffer('matrix', buf, 16, true);
      return h;
    };
    const a = hull('sail_hull', mat, [[-6, 20]]), b = hull('sail_hull', mat.clone('Hull_1') as StandardMaterial, [[6, 30]]);
    return { scene, a, b };
  }
  it('two thin-instanced masters of one shape and look draw as one batch holding both buffers, bit for bit, and come back on the tag', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const { scene, a, b } = boats();
    await frames(scene, 2);
    expect(actives(scene).length).toBe(2);
    expect(mountThinJoin(scene, [a, b], 'tp_set_boats')).toBe(2);
    await frames(scene, 3);
    const after = actives(scene);
    expect(after.length).toBe(1);
    expect(after[0].name.startsWith(THIN_PREFIX)).toBe(true);
    const batch = after[0] as Mesh;
    expect(batch.thinInstanceCount).toBe(2);
    const d = (m: Mesh) => (m as unknown as { _thinInstanceDataStorage: { matrixData: Float32Array } })._thinInstanceDataStorage.matrixData;
    expect(Array.from(d(batch).slice(0, 16))).toEqual(Array.from(d(a).slice(0, 16)));
    expect(Array.from(d(batch).slice(16, 32))).toEqual(Array.from(d(b).slice(0, 16)));
    expect(batch.material).toBe(a.material);
    expect(batch.geometry).not.toBe(a.geometry);   // its own buffer
    expect(a.layerMask).toBe(THIN_HIDE_MASK); expect(b.layerMask).toBe(THIN_HIDE_MASK);
    setThinLodTag(scene, 'tp_set_boats', false); await frames(scene, 1);
    expect(actives(scene).map((m) => m.name)).toEqual(['sail_hull', 'sail_hull']);
    setThinLodTag(scene, 'tp_set_boats', true); await frames(scene, 1);
    expect(actives(scene).length).toBe(1);
    // a master hidden: the batch is still drawn while the other would be (its copies clipped by the GPU, the same pixels)
    b.isVisible = false; await frames(scene, 1);
    expect(actives(scene).length).toBe(1);
    // a master's buffer replaced: every master draws itself again
    a.thinInstanceSetBuffer('matrix', Float32Array.from(Matrix.Translation(-7, 0, 20).asArray()), 16, true); await frames(scene, 1);
    expect(actives(scene).map((m) => m.name)).toEqual(['sail_hull']);   // a (b is hidden)
    unmountThinLod(scene, 'tp_set_boats'); await frames(scene, 1);
    expect(scene.meshes.some((m) => m.name.startsWith(THIN_PREFIX))).toBe(false);
  });
  it('refuses masters that would not draw the same: another shape, a material apart, another world', () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const x = boats();
    const odd = MeshBuilder.CreateBox('sail_hull', { width: 2.1, height: 0.5, depth: 0.8 }, x.scene); odd.material = x.a.material;
    odd.thinInstanceSetBuffer('matrix', Float32Array.from(Matrix.Identity().asArray()), 16, true);
    expect(mountThinJoin(x.scene, [x.a, odd], 't')).toBe(0);
    const y = boats();
    (y.b.material as StandardMaterial).diffuseColor = new Color3(0, 0, 1);
    expect(mountThinJoin(y.scene, [y.a, y.b], 't')).toBe(0);
    const z = boats();
    z.b.position.x = 0.5; z.b.computeWorldMatrix(true);
    expect(mountThinJoin(z.scene, [z.a, z.b], 't')).toBe(0);
    const w = boats(); w.scene.metadata = { felTier: 'desktop' };
    expect(mountThinJoin(w.scene, [w.a, w.b], 't')).toBe(0);
  });
});

