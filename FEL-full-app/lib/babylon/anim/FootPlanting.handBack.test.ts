// lane/motion-3v3: THE CUT GIVES THE FOOT BACK ONCE (knob anim.plantHandBackOn). The dribbler's plant-and-cut lock fades its pin onto the clip's ankle and then lets go; the
// foot-planting layer used to take the foot over from where the lock had TAKEN it, so a foot that had caught up with a running body jumped back to the
// cut in one frame. The rig of FootPlanting.claim.test.ts, its root running; measured is the most one leg bone turns in a frame.
import { describe, expect, it, vi } from 'vitest';
import { Bone, Matrix, MeshBuilder, NullEngine, Quaternion, Scene, Skeleton, TransformNode, Vector3 } from '@babylonjs/core';
const on: Record<string, number> = {};
vi.mock('@/lib/feel-panel/feel', () => ({ feel: (id: string, d: number) => on[id] ?? d }));
import { mountFootPlanting } from './FootPlanting';
import { readFileSync } from 'node:fs';
import { FootPlant, PLANT_LOCK_SEC, PLANT_RELEASE_FADE_SEC } from './basketballTree';
import { PLANT_HAND_BACK_ON } from './FootPlanting';

function rig() {
  const engine = new NullEngine();
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  const scene = new Scene(engine);
  const root = new TransformNode('root', scene); root.rotationQuaternion = Quaternion.Identity();
  const sk = new Skeleton('sk', 'sk', scene);
  const nodes: Record<string, TransformNode> = {};
  const clipQ: Record<string, Quaternion> = {};
  const add = (name: string, parent: TransformNode, pos: [number, number, number], q: Quaternion) => {
    const n = new TransformNode(name, scene); n.parent = parent; n.position.set(...pos); n.rotationQuaternion = q.clone(); nodes[name] = n; clipQ[name] = q.clone(); return n;
  };
  const hips = add('Hips', root, [0, 0.93, 0], Quaternion.Identity());
  for (const [sd, x] of [['Left', 0.1], ['Right', -0.1]] as const) {
    const up = add(`${sd}UpLeg`, hips, [x, -0.02, 0], Quaternion.RotationAxis(Vector3.Right(), -0.2));
    const kn = add(`${sd}Leg`, up, [0, -0.44, 0], Quaternion.RotationAxis(Vector3.Right(), 0.4));
    add(`${sd}Foot`, kn, [0, -0.42, 0], Quaternion.Identity());
  }
  let parentBone: Record<string, Bone | null> = {};
  for (const n of Object.values(nodes)) {
    const pb = parentBone[(n.parent as TransformNode).name] ?? null;
    const b = new Bone(n.name, sk, pb, Matrix.Identity()); b.linkTransformNode(n); parentBone = { ...parentBone, [n.name]: b };
  }
  const mesh = MeshBuilder.CreateBox('body', { size: 0.1 }, scene); mesh.parent = root;
  const planting = mountFootPlanting(scene, mesh, sk, { root });
  /** the clip's pose (both legs, every frame), then the after-animations pass (the layer, then a lock if one is planted) */
  const frame = (step = 0.004) => {
    root.position.z += step;   // the root skates forward under a clip whose feet stay put in its own frame
    for (const [n, q] of Object.entries(clipQ)) nodes[n].rotationQuaternion!.copyFrom(q);
    for (const n of [root, ...Object.values(nodes)]) n.computeWorldMatrix(true);
    scene.onAfterAnimationsObservable.notifyObservers(scene);
    for (const n of Object.values(nodes)) n.computeWorldMatrix(true);
  };
  const leg = (sd: 'Left' | 'Right') => [nodes[`${sd}UpLeg`], nodes[`${sd}Leg`]].map((n) => n.rotationQuaternion!.clone());
  return { scene, sk, mesh, planting, frame, leg, clipQ, dispose: () => { planting.dispose(); scene.dispose(); engine.dispose(); } };
}

const deg = (a: Quaternion, b: Quaternion): number => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180 / Math.PI;
/** The cut at `mps`, and the most a hip or knee turns in one frame around the moment the lock is over. */
function worst(mps: number, lifted: boolean, knobs: Record<string, number>, mode = 'threevthree', shipped = false): number {   // (off unless a line says on; `shipped`: as the game has it)
  for (const k of Object.keys(on)) delete on[k]; Object.assign(on, shipped ? {} : { 'anim.plantHandBackOn': 0 }, knobs);
  const r = rig(); r.scene.metadata = { ...r.scene.metadata, felModeId: mode }; for (let i = 0; i < 6; i++) r.frame(0.004);
  const lock = new FootPlant(r.sk, r.mesh as never); lock.plant(); const side = lock.debugFoot!;
  const end = Math.round((PLANT_LOCK_SEC + PLANT_RELEASE_FADE_SEC) * 60); let most = 0, was = r.leg(side);
  for (let i = 0; i < end + 12; i++) {
    if (lifted && i === 8) { r.clipQ[`${side}UpLeg`].copyFrom(Quaternion.RotationAxis(Vector3.Right(), -0.75)); r.clipQ[`${side}Leg`].copyFrom(Quaternion.RotationAxis(Vector3.Right(), 1.5)); }   // the clip takes this foot off the floor while it is locked
    lock.update(1 / 60); r.frame(mps / 60); const q = r.leg(side); if (i >= end - 2) most = Math.max(most, deg(q[0], was[0]), deg(q[1], was[1])); was = q;
  }
  lock.dispose(); r.dispose(); return most;
}
describe('the cut gives the foot back once', () => {
  it('ships on in 1v1 and 3v3 (the owner, "Yes to the picks", 2026-12-29), and no other mode has it', () => {
    expect(PLANT_HAND_BACK_ON).toBe(1); for (const m of ['onevone', 'threevthree']) expect(worst(2.5, true, {}, m, true)).toBeLessThan(17);
    for (const m of ['dunk', 'dunkduel', 'karate', 'physics_arena', 'physics_arena_3v3', 'story']) expect(worst(2.5, true, {}, m, true)).toBe(worst(2.5, true, {}, m));
  });
  for (const knee of [0, 1]) for (const mps of [1.2, 2.5, 4]) it(`${mps} m/s, knees ${knee}: a foot the clip has lifted by then snapped back 36 to 98 degrees in one frame; it goes on with the clip now`, () => {
    expect(worst(mps, true, { 'anim.polishKnee': knee })).toBeGreaterThan(35); expect(worst(mps, true, { 'anim.polishKnee': knee, 'anim.plantHandBackOn': 1 })).toBeLessThan(17);
  });
  for (const mps of [0.6, 1.2, 2.5, 4]) it(`${mps} m/s: a foot still on the floor is held from where it stands, with no snap either`, () => expect(worst(mps, false, { 'anim.plantHandBackOn': 1 })).toBeLessThan(21));
  it('the Physics Arena is frozen: the switch changes nothing there', () => { for (const m of ['physics_arena', 'physics_arena_3v3']) expect(worst(2.5, true, { 'anim.plantHandBackOn': 1 }, m)).toBe(worst(2.5, true, {}, m)); expect(worst(2.5, true, { 'anim.plantHandBackOn': 1 }, 'threevthree')).toBeLessThan(17); });
  it('the dunk contest never gets here: it builds no lock of this kind, so no value of the switch reaches its feet', () => { const src = readFileSync('lib/babylon/modes/DunkMode.ts', 'utf8'); expect(src).not.toContain('FootPlant('); expect(src).not.toMatch(/legFadedOut|claimLeg\(/); });
  it('slow, the foot down: 17 degrees in a frame, under 3 now', () => { expect(worst(0.6, false, {})).toBeGreaterThan(15); expect(worst(0.6, false, { 'anim.plantHandBackOn': 1 })).toBeLessThan(3); });
});
