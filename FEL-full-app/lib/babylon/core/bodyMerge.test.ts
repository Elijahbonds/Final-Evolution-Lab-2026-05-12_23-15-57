// bodyMerge (lane/hoops-perf): a body's parts drawn by a few meshes, and every part back the frame anything changes.
import { describe, expect, it } from 'vitest';
import {
  Bone, Color3, FreeCamera, HemisphericLight, Matrix, MeshBuilder, MorphTarget, MorphTargetManager, NullEngine, RenderingGroup, Scene,
  Skeleton, StandardMaterial, SubMesh, TransformNode, Vector3, VertexBuffer,
} from '@babylonjs/core';
import type { Mesh } from '@babylonjs/core';
import { BODY_INDEX_JOIN, INDEX_WIDTH_DEFINE, indexJoinPlan, sameProgramButIndexWidth, type ProgramFacts, BODY_SHADOW_JOIN, BODY_MERGE_ON, BODY_MERGE_SETTLE_FRAMES, MERGED_PREFIX, SHADOW_SUFFIX, bodyAwarePainterCompare, bodyMergeOnFor, groupKeyOf, meshesAfterMerge, mountBodyMerge, bodyMergeState, setBodyMergePace, shadowClassKey, shadowOrder, shadowRuns, type PartFacts, type ShadowMatFacts } from './bodyMerge';
import { DirectionalLight, ShadowGenerator } from '@babylonjs/core';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

function rig() {
  const engine = new NullEngine();
  // the null engine reports 16 vertex uniform vectors: too few for any skinned mesh to be "ready" (a GPU reports hundreds)
  (engine.getCaps() as { maxVertexUniformVectors: number }).maxVertexUniformVectors = 1024;
  const scene = new Scene(engine);
  scene.metadata = { felTier: 'mobile' };   // the merge's default tier
  const cam = new FreeCamera('cam', new Vector3(0, 1, -6), scene); cam.setTarget(new Vector3(0, 1, 0));
  new HemisphericLight('h', new Vector3(0, 1, 0), scene);
  const root = new TransformNode('__root___c1', scene);
  const skeleton = new Skeleton('sk', 'sk', scene);
  const hips = new Bone('Hips', skeleton, null, Matrix.Identity());
  new Bone('Spine', skeleton, hips, Matrix.Translation(0, 0.5, 0));
  const part = (name: string, y: number, color: Color3): Mesh => {
    const m = MeshBuilder.CreateBox(name, { size: 0.4 }, scene);
    m.bakeTransformIntoVertices(Matrix.Translation(0, y, 0));
    const n = m.getTotalVertices();
    m.setVerticesData(VertexBuffer.MatricesIndicesKind, new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? (y > 0.6 ? 1 : 0) : 0)), false, 4);
    m.setVerticesData(VertexBuffer.MatricesWeightsKind, new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 1 : 0)), false, 4);
    m.skeleton = skeleton; m.parent = root;
    const mat = new StandardMaterial(`${name}_mat`, scene); mat.diffuseColor = color; m.material = mat;
    return m;
  };
  const body = part('Body', 0.4, new Color3(0.8, 0.6, 0.5));
  const top = part('Kit_tops_top_tee', 0.9, new Color3(0.1, 0.2, 0.9));
  const shorts = part('Kit_shorts_shorts_baggy', 0.2, new Color3(0.1, 0.1, 0.1));
  const eyes = part('eyes', 1.4, new Color3(1, 1, 1));
  eyes.receiveShadows = true;   // a per-mesh difference: the eyes cannot share the others' mesh
  // Babylon 9 announces a new mesh on the next macrotask (EmissiveGlow notes it): yield one between frames, as a browser does
  const frames = async (n: number) => { for (let i = 0; i < n; i++) { scene.render(); await new Promise((r) => setTimeout(r, 0)); } };
  return { engine, scene, root, skeleton, body, top, shorts, eyes, frames };
}
/** The merged meshes drawing now (a group a change took apart is kept built but hidden, layerMask 0, for a reuse). */
const merged = (scene: Scene) => scene.meshes.filter((m) => m.name.startsWith(MERGED_PREFIX) && !m.isDisposed() && m.layerMask !== 0) as Mesh[];

describe('bodyMerge: the grouping (pure)', () => {
  const f: PartFacts = { skeleton: 1, kinds: 'position:3', morph: '', casters: '1', lights: '1', layers: '', receiveShadows: false, renderingGroupId: 0,
    alphaIndex: 0, layerMask: 0x0fffffff, sideOrientation: 0, overrideSide: -1, hasVertexAlpha: false, useVertexColors: true, numBoneInfluencers: 4,
    bonesOnGpu: true, culling: 0, alwaysActive: false, applyFog: true, infiniteDistance: false, billboard: 0, visibility: 1, idx32: false };
  it('parts the renderer treats alike share a key; any per-mesh difference splits them', () => {
    expect(groupKeyOf(f)).toBe(groupKeyOf({ ...f }));
    for (const [k, v] of Object.entries({ casters: '0', lights: '1,2', kinds: 'position:3,uv:2', morph: 'felShape/', receiveShadows: true, skeleton: 2, visibility: 0.5 })) {
      expect(groupKeyOf({ ...f, [k]: v } as PartFacts)).not.toBe(groupKeyOf(f));
    }
  });
  // phase1-finish (owner card v14): the sock (a 32-bit garment) joins the eyes' mesh when only the index width tells them apart
  it('the index width splits parts as before; with perf.bodyIndexJoin it does not, and nothing else stops splitting', () => {
    expect(BODY_INDEX_JOIN).toBe(1);
    expect(groupKeyOf({ ...f, idx32: true })).not.toBe(groupKeyOf(f));
    expect(groupKeyOf({ ...f, idx32: true }, true)).toBe(groupKeyOf(f, true));
    for (const [k, v] of Object.entries({ casters: '0', morph: 'felShape/', receiveShadows: true, kinds: 'position:3,uv:2' })) {
      expect(groupKeyOf({ ...f, idx32: true, [k]: v } as PartFacts, true)).not.toBe(groupKeyOf(f, true));
    }
  });
  it('groups apart only by the index width join; a lone part joins only when its copy is exact', () => {
    // a rival: the eyes and the sole (16-bit, two parts) and the sock alone (32-bit, on the body's own rig): one group
    expect(indexJoinPlan([{ strict: 'e16', loose: 'e', size: 2, exact: true }, { strict: 'e32', loose: 'e', size: 1, exact: true }, { strict: 'body', loose: 'b', size: 5, exact: true }])).toEqual([['e16', 'e32']]);
    // the player's kit body: its sock on another copy of the rig would be copied with an offset — it keeps its own mesh
    expect(indexJoinPlan([{ strict: 'e16', loose: 'e', size: 2, exact: false }, { strict: 'e32', loose: 'e', size: 1, exact: false }])).toEqual([]);
    // two groups of several parts each (both copied already) join whatever their bind space
    expect(indexJoinPlan([{ strict: 'a16', loose: 'a', size: 2, exact: false }, { strict: 'a32', loose: 'a', size: 3, exact: false }])).toEqual([['a16', 'a32']]);
    // nothing else joins
    expect(indexJoinPlan([{ strict: 'x', loose: 'x', size: 1, exact: true }, { strict: 'y', loose: 'y', size: 1, exact: true }])).toEqual([]);
  });
  it('one program but for the index width: the same sources once that #define line is dropped, nothing else', () => {
    const def = `#define ${INDEX_WIDTH_DEFINE}`;
    const base: ProgramFacts = { key: 'default+default@#define BONES\n#define NUM_BONE_INFLUENCERS 4\n', vertex: '#version 300 es\n#define BONES\nvoid main(){}', fragment: '#version 300 es\nvoid main(){}', attributes: 'position,normal', uniforms: 'world,viewProjection', samplers: 'diffuseSampler' };
    const wide: ProgramFacts = { ...base, key: `default+default@#define BONES\n${def}\n#define NUM_BONE_INFLUENCERS 4\n`, vertex: `#version 300 es\n${def}\n#define BONES\nvoid main(){}` };
    expect(sameProgramButIndexWidth(base, wide)).toBe(true);
    expect(sameProgramButIndexWidth(wide, base)).toBe(true);
    // anything else that differs refuses it: another define, another shader, the define read in the code, vertex pulling, the interface
    expect(sameProgramButIndexWidth(base, { ...wide, key: wide.key + '#define FOG\n' })).toBe(false);
    expect(sameProgramButIndexWidth(base, { ...wide, key: wide.key.replace('default+default', 'pbr+pbr') })).toBe(false);
    expect(sameProgramButIndexWidth(base, { ...wide, vertex: wide.vertex + '\n#ifdef ' + INDEX_WIDTH_DEFINE })).toBe(false);
    expect(sameProgramButIndexWidth({ ...base, key: base.key + '#define USE_VERTEX_PULLING\n' }, { ...wide, key: wide.key + '#define USE_VERTEX_PULLING\n' })).toBe(false);
    expect(sameProgramButIndexWidth(base, { ...wide, fragment: base.fragment + ' ' })).toBe(false);
    expect(sameProgramButIndexWidth(base, { ...wide, attributes: 'position' })).toBe(false);
    expect(sameProgramButIndexWidth(base, { ...wide, uniforms: 'world' })).toBe(false);
    expect(sameProgramButIndexWidth(base, { ...wide, samplers: '' })).toBe(false);
    expect(sameProgramButIndexWidth({ ...base, vertex: '' }, { ...wide, vertex: '' })).toBe(false);   // no source read: no proof
  });
  it('a body becomes one mesh per key; off, one per part (as before)', () => {
    expect(meshesAfterMerge(['a', 'a', 'b', 'a', 'c'])).toBe(3);
    expect(meshesAfterMerge(['a', 'a', 'b', 'a', 'c'], 0)).toBe(5);
    expect(BODY_MERGE_ON).toBe(1);
  });
  it('the sort reads a merged sub-mesh as its part, and every other sub-mesh exactly as PainterSortCompare', async () => {
    const { scene, body, top, eyes } = rig();
    const subs = [top, body, eyes].map((m) => m.subMeshes[0]);
    for (const a of subs) for (const b of subs) expect(Math.sign(bodyAwarePainterCompare(a, b))).toBe(Math.sign(RenderingGroup.PainterSortCompare(a, b)));
    const fake = new SubMesh(0, 0, 4, 0, 6, eyes, eyes, false, false) as SubMesh & { _felPart?: unknown };
    fake._felPart = body;
    expect(Math.sign(bodyAwarePainterCompare(fake, top.subMeshes[0]))).toBe(Math.sign(RenderingGroup.PainterSortCompare(body.subMeshes[0], top.subMeshes[0])));
    // a tie on one material (the sole shares its shoe's): two unmerged meshes keep their order (0); a merged part goes by its own id
    eyes.material = top.material;
    expect(bodyAwarePainterCompare(top.subMeshes[0], eyes.subMeshes[0])).toBe(0);
    const tie = new SubMesh(0, 0, 4, 0, 6, eyes, eyes, false, false) as SubMesh & { _felPart?: unknown };
    tie._felPart = eyes;   // eyes was made after top
    expect(Math.sign(bodyAwarePainterCompare(tie, top.subMeshes[0]))).toBe(1);
    expect(Math.sign(bodyAwarePainterCompare(top.subMeshes[0], tie))).toBe(-1);
    scene.dispose();
  });
});

describe('bodyMerge: a body in a scene', () => {
  it('merges the parts that can share a mesh once the body holds still, and draws them instead of the parts', async () => {
    const { scene, root, skeleton, body, top, shorts, eyes, frames } = rig();
    mountBodyMerge(scene, root, skeleton, 1);
    await frames(3);
    const before = scene.getActiveMeshes().length;
    expect(merged(scene)).toHaveLength(0);   // not before it has settled
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    const [m] = merged(scene);
    expect(merged(scene)).toHaveLength(1);
    expect(m.getTotalVertices()).toBe(body.getTotalVertices() + top.getTotalVertices() + shorts.getTotalVertices());
    expect(m.subMeshes).toHaveLength(3);
    expect(m.subMeshes.map((s) => s.getMaterial())).toEqual([body.material, top.material, shorts.material]);
    expect(m.skeleton).toBe(skeleton);
    expect(m.layerMask).not.toBe(0);                    // swapped in
    for (const p of [body, top, shorts]) expect(p.layerMask).toBe(0);   // the parts it draws for are out of the camera pass
    expect(eyes.layerMask).not.toBe(0);                 // the eyes (receive shadows) keep their own mesh
    expect(scene.getActiveMeshes().length).toBe(before - 2);
    // the parts are untouched: same geometry, same material, still visible and enabled
    for (const p of [body, top, shorts]) { expect(p.isVisible).toBe(true); expect(p.isEnabled()).toBe(true); expect(p.isDisposed()).toBe(false); }
    scene.dispose();
  });

  it('a change to a part puts every part back THAT frame, and the body merges again once it holds still', async () => {
    const { scene, root, skeleton, body, top, shorts, frames } = rig();
    mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    expect(merged(scene)).toHaveLength(1);
    // a kit swap: the top's material changes
    const swapMat = new StandardMaterial('jersey_new', scene); swapMat.diffuseColor = new Color3(1, 0, 0);
    top.material = swapMat;
    await frames(1);
    expect(merged(scene)).toHaveLength(0);
    for (const p of [body, top, shorts]) expect(p.layerMask).toBe(0x0fffffff);
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    const [m] = merged(scene);
    expect(m.subMeshes.map((s) => s.getMaterial())).toContain(swapMat);
    // a part hidden (a garment taken off): back to the parts, then the rest merge without it
    shorts.isVisible = false;
    await frames(1);
    expect(merged(scene)).toHaveLength(0);
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    expect(merged(scene)[0].subMeshes).toHaveLength(2);
    expect(shorts.layerMask).toBe(0x0fffffff);
    scene.dispose();
  });

  it('a part hidden and shown again: the body takes its merged mesh back up instead of building another', async () => {
    const { scene, root, skeleton, shorts, frames } = rig();
    mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    const [m] = merged(scene);
    const stats = () => (scene as unknown as { __felBodyMerge: { stats(): { builds: number; reused: number } } }).__felBodyMerge.stats();
    const built = stats().builds;
    shorts.isVisible = false; await frames(1);
    expect(merged(scene)).toHaveLength(0);
    shorts.isVisible = true; await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    expect(merged(scene)[0]).toBe(m);
    expect(stats().builds).toBe(built);
    expect(stats().reused).toBe(1);
    scene.dispose();
  });

  it('a mesh cloned from a hidden part (the sole cut from a shoe) gets the default layer mask back', async () => {
    const { scene, root, skeleton, top, frames } = rig();
    mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    expect(top.layerMask).toBe(0);
    const sole = top.clone('KitSole_x', top.parent);
    expect(sole.layerMask).toBe(0);   // Mesh.clone copies it
    scene.render();                   // the very next frame, before Babylon has even announced the new mesh
    expect(sole.layerMask).toBe(0x0fffffff);
    scene.dispose();
  });

  it('morph targets of the same names merge, and the influences follow the parts', async () => {
    const { scene, root, skeleton, body, top, shorts, frames } = rig();
    for (const p of [body, top, shorts]) {
      const mgr = new MorphTargetManager(scene);
      const t = new MorphTarget('felShape', 0.5, scene);
      const pos = p.getVerticesData(VertexBuffer.PositionKind)!.slice(); for (let i = 0; i < pos.length; i += 3) pos[i] *= 1.1;
      t.setPositions(pos); mgr.addTarget(t); p.morphTargetManager = mgr;
    }
    mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    const [m] = merged(scene);
    expect(m.morphTargetManager?.numTargets).toBe(1);
    expect(m.morphTargetManager!.getTarget(0).getPositions()!.length).toBe(m.getTotalVertices() * 3);
    expect(m.morphTargetManager!.getTarget(0).influence).toBe(0.5);
    // the creator moves the shape on every part alike: the merged mesh follows without a rebuild
    for (const p of [body, top, shorts]) p.morphTargetManager!.getTarget(0).influence = 1;
    await frames(1);
    expect(merged(scene)[0]).toBe(m);
    // one part alone moves: it can no longer share the mesh's influence, so the parts come back
    body.morphTargetManager!.getTarget(0).influence = 0.2;
    await frames(1);
    expect(merged(scene)).toHaveLength(0);
    scene.dispose();
  });

  it('off (perf.bodyMergeOn 0): nothing is merged and nothing is installed, as before', async () => {
    const { scene, root, skeleton, body, frames } = rig();
    mountBodyMerge(scene, root, skeleton, 0);
    await frames(BODY_MERGE_SETTLE_FRAMES * 3);
    expect(merged(scene)).toHaveLength(0);
    expect(body.layerMask).toBe(0x0fffffff);
    expect((scene as unknown as { __felBodyMerge?: unknown }).__felBodyMerge).toBeUndefined();
    scene.dispose();
  });

  it('the tiers: 1 = the phone only, 2 = every tier, 0 = none', async () => {
    expect([bodyMergeOnFor('mobile', 1), bodyMergeOnFor('desktop', 1), bodyMergeOnFor('high', 1), bodyMergeOnFor(undefined, 1)]).toEqual([true, false, false, false]);
    expect([bodyMergeOnFor('desktop', 2), bodyMergeOnFor('mobile', 0)]).toEqual([true, false]);
    const { scene, root, skeleton, body, frames } = rig();
    scene.metadata = { felTier: 'desktop' };
    mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    expect(merged(scene)).toHaveLength(0);
    expect(body.layerMask).toBe(0x0fffffff);
    scene.dispose();
  });

  it('disposing the handle puts every part back', async () => {
    const { scene, root, skeleton, body, top, frames } = rig();
    const h = mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    expect(body.layerMask).toBe(0);
    h.dispose();
    expect(merged(scene)).toHaveLength(0);
    for (const p of [body, top]) expect(p.layerMask).toBe(0x0fffffff);
    scene.dispose();
  });
});

// trim-3v3 (lane/trim-3v3, 2026-12-01): a merged body's parts that draw alike share a draw (perf.bodyShadowJoin)
describe('bodyMerge: parts that draw alike in the shadow map share a draw (perf.bodyShadowJoin)', () => {
  const solid: ShadowMatFacts = { test: false, blend: false, wrapper: false, clip: false, backFaceCulling: true, cullBackFaces: true, side: 0, fillMode: 0 };
  it('the shadow classes: solid parts with the same culling, side and fill are one class; alpha-tested by material; the rest alone', () => {
    expect(BODY_SHADOW_JOIN).toBe(2);
    expect(shadowClassKey(solid, 1)).toBe(shadowClassKey({ ...solid }, 2));
    for (const [k, v] of Object.entries({ backFaceCulling: false, cullBackFaces: false, side: 1, fillMode: 1 })) {
      expect(shadowClassKey({ ...solid, [k]: v } as ShadowMatFacts, 2, -1, 1), k).not.toBe(shadowClassKey(solid, 1, -1, 1));
    }
    for (const [k, v] of Object.entries({ cullBackFaces: false, side: 1, fillMode: 1 })) {   // level 2 still splits these
      expect(shadowClassKey({ ...solid, [k]: v } as ShadowMatFacts, 2, -1, 2), k).not.toBe(shadowClassKey(solid, 1, -1, 2));
    }
    for (const k of ['blend', 'wrapper', 'clip']) expect(shadowClassKey({ ...solid, [k]: true } as ShadowMatFacts, 2), k).toBe('solo:2');
    expect(shadowClassKey(null, 3)).toBe('solo:3');
    const t = { ...solid, test: true };
    expect(shadowClassKey(t, 1, 9)).toBe(shadowClassKey(t, 2, 9));          // two hair cards on one material
    expect(shadowClassKey(t, 1, 9)).not.toBe(shadowClassKey(t, 1, 10));     // another texture: another draw
    expect(shadowClassKey(t, 1, 9)).not.toBe(shadowClassKey(solid, 1, 9));
    // level 2: a solid part that culls its back faces (a shoe) joins the two-sided solids; alpha-tested parts never do
    const shoe = { ...solid, backFaceCulling: true }, skin = { ...solid, backFaceCulling: false };
    expect(shadowClassKey(shoe, 1, -1, 1)).not.toBe(shadowClassKey(skin, 2, -1, 1));
    expect(shadowClassKey(shoe, 1, -1, 2)).toBe(shadowClassKey(skin, 2, -1, 2));
    expect(shadowClassKey({ ...t, backFaceCulling: true }, 1, 9, 2)).not.toBe(shadowClassKey({ ...t, backFaceCulling: false }, 1, 9, 2));
  });
  it('the order lays each class side by side (stable: the solo parts keep their order); the runs are the draws', () => {
    // a 3v3 rival: hair (alpha-tested), skin, shoes (back faces culled), shorts, top
    const keys = ['test:7|10|0|0', '00|0|0', '10|0|0', '00|0|0', '00|0|0'];
    expect(shadowOrder(keys)).toEqual([0, 1, 3, 4, 2]);
    expect(shadowRuns(shadowOrder(keys).map((i) => keys[i]))).toEqual([[0], [1, 2, 3], [4]]);
    expect(shadowRuns(keys)).toHaveLength(4);   // as found: the skin and the top are split by the shoes
    expect(shadowOrder(['solo:5', 'a', 'solo:3', 'a'])).toEqual([0, 1, 3, 2]);
  });

  const shadowRig = () => {
    const r = rig();
    const sun = new DirectionalLight('fel_sun', new Vector3(-0.4, -1, 0.3), r.scene);
    const gen = new ShadowGenerator(256, sun);
    for (const p of [r.body, r.top, r.shorts, r.eyes]) gen.addShadowCaster(p, false);
    const list = () => gen.getShadowMap()!.renderList!;
    return { ...r, gen, list };
  };
  const standIn = (scene: Scene, m: Mesh) => scene.meshes.find((x) => x.name === `${m.name}${SHADOW_SUFFIX}`) as Mesh | undefined;

  it('on: the stand-in takes the merged mesh\'s place in the shadow map — a sub-mesh per class, its geometry, skeleton and bounds, never in the camera pass', async () => {
    resetFeelForTests();
    const { scene, root, skeleton, body, top, shorts, eyes, frames, list } = shadowRig();
    mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 14);
    const [m] = merged(scene);
    expect(m).toBeDefined();
    const s = standIn(scene, m)!;
    expect(s).toBeDefined();
    expect(list()).toContain(s);
    expect(list()).not.toContain(m);
    for (const p of [body, top, shorts]) expect(list()).not.toContain(p);
    expect(list()).toContain(eyes);                                  // a part on its own keeps its own caster
    expect(s.subMeshes).toHaveLength(1);                             // three solid parts, one class: one draw
    expect([s.subMeshes[0].indexStart, s.subMeshes[0].indexCount]).toEqual([0, m.getTotalIndices()]);
    expect(s.geometry).toBe(m.geometry);                             // no new vertex arrays
    expect(s.skeleton).toBe(skeleton);
    expect(s.getBoundingInfo()).toBe(m.getBoundingInfo());           // the light's fit reads the same bounds
    expect(s.parent).toBe(m);
    expect(s.layerMask).toBe(0);
    expect(scene.getActiveMeshes().data.slice(0, scene.getActiveMeshes().length)).not.toContain(s);
    scene.dispose();
  });

  it('level 1, two classes: the parts are laid class by class (one index range each), the camera pass keeps a sub-mesh per part', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('perf.bodyShadowJoin', 1);
    const { scene, root, skeleton, body, top, shorts, frames } = shadowRig();
    (top.material as StandardMaterial).backFaceCulling = false;   // the top draws both faces: another class
    mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 14);
    const [m] = merged(scene);
    expect(m.subMeshes.map((x) => x.getMaterial())).toEqual([body.material, shorts.material, top.material]);
    const s = standIn(scene, m)!;
    expect(s.subMeshes).toHaveLength(2);
    expect(s.subMeshes.map((x) => x.getMaterial())).toEqual([body.material, top.material]);
    expect(s.subMeshes[0].indexCount).toBe(body.getTotalIndices() + shorts.getTotalIndices());
    scene.dispose();
    resetFeelForTests();
  });

  it('level 2: a back-face-culled solid joins the two-sided ones, drawn with a two-sided part\'s material', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('perf.bodyShadowJoin', 2);
    try {
      const { scene, root, skeleton, top, frames } = shadowRig();
      (top.material as StandardMaterial).backFaceCulling = false;
      mountBodyMerge(scene, root, skeleton, 1);
      await frames(BODY_MERGE_SETTLE_FRAMES + 14);
      const [m] = merged(scene);
      const s = standIn(scene, m)!;
      expect(s.subMeshes).toHaveLength(1);
      expect(s.subMeshes[0].getMaterial()).toBe(top.material);
      expect(s.subMeshes[0].indexCount).toBe(m.getTotalIndices());
      scene.dispose();
    } finally { resetFeelForTests(); }
  });

  it('off (0): the merged mesh is the caster, a draw per part, its parts in the order found, as before; turning it on and off swaps the caster', async () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('perf.bodyShadowJoin', 0);
    try {
      const { scene, root, skeleton, body, top, shorts, frames, list } = shadowRig();
      (top.material as StandardMaterial).backFaceCulling = false;
      mountBodyMerge(scene, root, skeleton, 1);
      await frames(BODY_MERGE_SETTLE_FRAMES + 14);
      const [m] = merged(scene);
      expect(m.subMeshes.map((x) => x.getMaterial())).toEqual([body.material, top.material, shorts.material]);
      expect(list()).toContain(m);
      expect(list().some((x) => x.name.endsWith(SHADOW_SUFFIX))).toBe(false);
      (top.material as StandardMaterial).backFaceCulling = true;
      setFeelOverride('perf.bodyShadowJoin', 1);
      await frames(2);
      expect(list()).not.toContain(m);
      expect(list().some((x) => x.name.endsWith(SHADOW_SUFFIX))).toBe(true);
      setFeelOverride('perf.bodyShadowJoin', 0);
      await frames(2);
      expect(list()).toContain(m);
      expect(list().some((x) => x.name.endsWith(SHADOW_SUFFIX))).toBe(false);
      scene.dispose();
    } finally { resetFeelForTests(); }
  });

  it('a part whose class changes (turned see-through) puts the merged mesh back that frame', async () => {
    resetFeelForTests();
    const { scene, root, skeleton, top, frames, list } = shadowRig();
    mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 14);
    const [m] = merged(scene);
    expect(list()).not.toContain(m);
    (top.material as StandardMaterial).alpha = 0.5;
    await frames(1);
    expect(list()).toContain(m);
    expect(list().some((x) => x.name.endsWith(SHADOW_SUFFIX))).toBe(false);
    scene.dispose();
  });

  it('a change that unmerges the body puts every part back in the shadow map, and disposing takes the stand-in away', async () => {
    resetFeelForTests();
    const { scene, root, skeleton, body, top, shorts, frames, list } = shadowRig();
    const h = mountBodyMerge(scene, root, skeleton, 1);
    await frames(BODY_MERGE_SETTLE_FRAMES + 14);
    top.isVisible = false;   // a structural change: the body unmerges that frame
    await frames(1);
    for (const p of [body, top, shorts]) expect(list()).toContain(p);
    expect(list().some((x) => x.name.startsWith(MERGED_PREFIX))).toBe(false);
    top.isVisible = true;
    await frames(BODY_MERGE_SETTLE_FRAMES + 14);
    expect(list().some((x) => x.name.endsWith(SHADOW_SUFFIX))).toBe(true);
    h.dispose();
    for (const p of [body, top, shorts]) expect(list()).toContain(p);
    expect(list().some((x) => x.name.startsWith(MERGED_PREFIX))).toBe(false);
    expect(scene.meshes.some((x) => x.name.startsWith(MERGED_PREFIX) && !x.isDisposed())).toBe(false);
    scene.dispose();
  });

});

// lane/perf-carry (coast.townsfolkWaitMerge): a caller spacing its bodies out reads where each body's merge stands
describe('bodyMerge: bodyMergeState', () => {
  it('off for a root with no merge (or a tier without one, or once disposed); pending while settling; done once swapped in', async () => {
    const { scene, root, skeleton, frames } = rig();
    expect(bodyMergeState(scene, root)).toBe('off');
    const h = mountBodyMerge(scene, root, skeleton, 1);
    expect(bodyMergeState(scene, root)).toBe('pending');
    await frames(3);
    expect(bodyMergeState(scene, root)).toBe('pending');
    await frames(BODY_MERGE_SETTLE_FRAMES + 12);
    expect(merged(scene)).toHaveLength(1);
    expect(bodyMergeState(scene, root)).toBe('done');
    h.dispose();
    expect(bodyMergeState(scene, root)).toBe('off');
    scene.dispose();
    const d = rig();
    d.scene.metadata = { felTier: 'desktop' };
    mountBodyMerge(d.scene, d.root, d.skeleton, 1);
    expect(bodyMergeState(d.scene, d.root)).toBe('off');
    d.scene.dispose();
  });
  it('asked only every tenth frame, a body nobody sees yet is joined all the same (lane/world-on)', async () => {
    const { scene, root, skeleton, frames } = rig(); mountBodyMerge(scene, root, skeleton, 1); setBodyMergePace(scene, root, 10);
    await frames(BODY_MERGE_SETTLE_FRAMES + 26);
    expect(bodyMergeState(scene, root)).toBe('done'); expect(merged(scene)).toHaveLength(1);
    scene.dispose();
  });
});
