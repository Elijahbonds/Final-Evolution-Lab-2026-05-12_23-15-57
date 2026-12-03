// skinnedBodies (lane/skinned-count, owner 2026-12-03: "Fix the counter to count people"): the mobileBudget `skinnedBodies` metric
// counts PEOPLE. Real Babylon objects on a NullEngine: Skeletons whose bones are linked to TransformNodes the way a GLB's are, and
// garments dressed the two ways a body carries them in a game: a second glTF skin over the same joints (the eyes, the body and
// hair), and a kit pack's own clone of the rig whose bones read the body's nodes (core/kit.ts attachKitPack).
import { afterEach, describe, expect, it } from 'vitest';
import { BakedVertexAnimationManager, Bone, Matrix, MeshBuilder, NullEngine, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import type { Mesh } from '@babylonjs/core';
import { countSkinnedBodies, skinnedBodyGroups, SKINNED_BODIES_JS, SKINNED_BODY_GROUPS_JS } from './skinnedBodies';

const JOINTS = ['Hips', 'Spine', 'Head', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg'];

let scene: Scene;
afterEach(() => { scene?.dispose(); });
const stage = () => { scene = new Scene(new NullEngine()); return scene; };

/** A skeleton over `nodes` (one bone per joint, each linked to its node, as the glTF loader links a skin's joints). */
function rigOver(s: Scene, name: string, nodes: TransformNode[]): Skeleton {
  const sk = new Skeleton(name, name, s);
  let parent: Bone | null = null;
  nodes.forEach((n, i) => { const b: Bone = new Bone(JOINTS[i], sk, i === 0 ? null : parent, Matrix.Identity()); b.linkTransformNode(n); if (i === 0) parent = b; });
  return sk;
}
const skinned = (s: Scene, name: string, sk: Skeleton): Mesh => { const m = MeshBuilder.CreateBox(name, { size: 0.3 }, s); m.skeleton = sk; return m; };

/** A person: their joint nodes, the body (with hair) on the body skin, the eyes on a second skin over the same joints (glTF), and
 *  three kit-pack garments, each on its own CLONE of the rig re-linked to the body's nodes (attachKitPack). */
function dressedPlayer(s: Scene, id: string) {
  const root = new TransformNode(`${id}_root`, s);
  const nodes = JOINTS.map((j) => { const n = new TransformNode(`${id}_${j}`, s); n.parent = root; return n; });
  const body = rigOver(s, `${id}_body_sk`, nodes);
  const meshes = [skinned(s, `${id}_Body`, body), skinned(s, `${id}_Hair`, body)];
  const eyes = rigOver(s, `${id}_eyes_sk`, nodes);
  meshes.push(skinned(s, `${id}_Eyes`, eyes));
  for (const slot of ['tops', 'shorts', 'shoes']) {
    const pack = body.clone(`${id}_${slot}_pk`);   // a clone links nothing: kit.ts re-links each bone to the body's node
    pack.bones.forEach((b, i) => b.linkTransformNode(nodes[i]));
    meshes.push(skinned(s, `Kit_${slot}_x_pk_${id}`, pack));
  }
  return { root, nodes, body, eyes, meshes };
}
/** The old rigs' reading: skeleton objects a visible, enabled mesh is skinned by. */
const oldCount = (s: Scene) => s.skeletons.filter((sk) => s.meshes.some((m) => m.skeleton === sk && m.isEnabled() && m.isVisible)).length;

describe('skinnedBodies: people, not skeletons', () => {
  it('an empty scene skins 0 bodies', () => {
    const s = stage();
    expect(countSkinnedBodies(s)).toBe(0);
    MeshBuilder.CreateBox('crate', {}, s);   // meshes without a skeleton are not bodies
    expect(countSkinnedBodies(s)).toBe(0);
  });

  it('one dressed player = 1 (the old counter read 5 on the same scene: body, eyes and three kit packs)', () => {
    const s = stage();
    dressedPlayer(s, 'p1');
    expect(oldCount(s)).toBe(5);
    expect(countSkinnedBodies(s)).toBe(1);
  });

  it('two players = 2', () => {
    const s = stage();
    dressedPlayer(s, 'p1'); dressedPlayer(s, 'p2');
    expect(oldCount(s)).toBe(10);
    expect(countSkinnedBodies(s)).toBe(2);
    expect(skinnedBodyGroups(s).map((g) => g.map((k) => k.name).sort())).toEqual([
      ['p1_body_sk', 'p1_eyes_sk', 'p1_shoes_pk', 'p1_shorts_pk', 'p1_tops_pk'],
      ['p2_body_sk', 'p2_eyes_sk', 'p2_shoes_pk', 'p2_shorts_pk', 'p2_tops_pk'],
    ]);
  });

  it('outfit pieces on cloned skeletons are still 1 body, even with the body mesh itself hidden', () => {
    const s = stage();
    const p = dressedPlayer(s, 'p1');
    p.meshes[0].isVisible = false; p.meshes[1].isVisible = false;   // a body masked under its clothes: the garments still skin it
    expect(countSkinnedBodies(s)).toBe(1);
  });

  it('a body nobody draws is not counted: every mesh disabled or invisible (the old rule, unchanged)', () => {
    const s = stage();
    const a = dressedPlayer(s, 'p1'); dressedPlayer(s, 'p2');
    for (const m of a.meshes) m.setEnabled(false);
    expect(countSkinnedBodies(s)).toBe(1);
    for (const m of a.meshes) { m.setEnabled(true); m.isVisible = false; }
    expect(countSkinnedBodies(s)).toBe(1);
    expect(oldCount(s)).toBe(5);
  });

  it('many meshes on ONE shared skeleton are one body (as before)', () => {
    const s = stage();
    const nodes = JOINTS.map((j) => new TransformNode(j, s));
    const sk = rigOver(s, 'crowd_sk', nodes);
    for (let i = 0; i < 4; i++) skinned(s, `fan${i}`, sk);
    expect(oldCount(s)).toBe(1);
    expect(countSkinnedBodies(s)).toBe(1);
  });

  it('skeletons that drive no transform node stay one body each (the old reading)', () => {
    const s = stage();
    for (let k = 0; k < 3; k++) {
      const sk = new Skeleton(`m${k}`, `m${k}`, s);
      new Bone('Hips', sk, null, Matrix.Identity());
      skinned(s, `matrix_body${k}`, sk);
    }
    expect(countSkinnedBodies(s)).toBe(3);
  });

  it('rigs joined through a chain are one body (a garment linked to the eyes skin\'s nodes, the eyes to the body\'s)', () => {
    const s = stage();
    const nodes = JOINTS.map((j) => new TransformNode(j, s));
    const extra = new TransformNode('EyeL', s);
    const body = rigOver(s, 'body', nodes.slice(0, 3));
    const eyes = rigOver(s, 'eyes', [nodes[2], extra]);        // shares Head with the body
    const lash = rigOver(s, 'lash', [extra]);                   // shares only EyeL with the eyes
    skinned(s, 'b', body); skinned(s, 'e', eyes); skinned(s, 'l', lash);
    expect(countSkinnedBodies(s)).toBe(1);
  });

  it('a baked crowd (thin-instanced fans drawn through a vertex-animation texture) is not a body; the player beside it is', () => {
    const s = stage();
    dressedPlayer(s, 'p1');
    // visual/crowd: one carrier skeleton per crowd figure, its template mesh disabled, every block of fans a clone wearing the baked
    // manager (the hub's three watcher figures read as 3 more "bodies" on the old counter)
    for (let f = 0; f < 3; f++) {
      const nodes = JOINTS.map((j) => new TransformNode(`crowd${f}_${j}`, s));
      const sk = rigOver(s, 'skeleton0', nodes);
      const tpl = skinned(s, `__crowd_body_${f}_Body`, sk); tpl.setEnabled(false);
      const block = skinned(s, `__crowd_venice_run_phone_${f}`, sk);
      block.bakedVertexAnimationManager = new BakedVertexAnimationManager(s);
      block.thinInstanceAdd(Matrix.Identity()); block.thinInstanceAdd(Matrix.Translation(1, 0, 0));
    }
    expect(oldCount(s)).toBe(8);
    expect(countSkinnedBodies(s)).toBe(1);
  });

  it('the page form (SKINNED_BODIES_JS, evaluated from its source as the probes do) reads the same', () => {
    const s = stage();
    dressedPlayer(s, 'p1'); dressedPlayer(s, 'p2');
    expect(SKINNED_BODIES_JS).not.toMatch(/__name\(/);   // tsx's keepNames wrapper must not reach the page
    const count = new Function(`return ${SKINNED_BODIES_JS};`)() as (sc: Scene) => number;
    const groups = new Function(`return ${SKINNED_BODY_GROUPS_JS};`)() as (sc: Scene) => Skeleton[][];
    expect(count(s)).toBe(2);
    expect(groups(s).length).toBe(2);
    expect(count(stage())).toBe(0);
  });
});
