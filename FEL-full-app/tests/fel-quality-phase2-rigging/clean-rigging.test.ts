import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Bone,
  Color3,
  DirectionalLight,
  FreeCamera,
  Matrix,
  Mesh,
  NullEngine,
  PBRMaterial,
  Quaternion,
  Scene,
  SceneLoader,
  Skeleton,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '@/lib/babylon/anim/boneLookup';
import { resetFeelForTests, setFeelOverride } from '@/lib/feel-panel/feel';
import { expectShipped, onlyPhase2 } from '../quality/phase2Switches';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { cleanRiggingOn } from '@/lib/babylon/core/cleanRiggingSwitch';
import {
  BALL_RADIUS_M,
  HIPS_LIFT_M,
  kneeShareM,
  clampJointTwist, twistOf,
  computeFloorDipLift,
  decomposeSwingTwist,
  handBallPenetrationM,
  JOINT_TWIST_LIMITS_RAD,
  mountCleanRigging,
} from '@/lib/babylon/core/cleanRigging';
import { palmOffsetOf } from '@/lib/babylon/anim/ballRig';
import { mountStylizedShading } from '@/lib/babylon/core/stylizedShading';

function makeRigFixture(scene: Scene) {
  const root = new TransformNode('rig_root', scene);
  const skeleton = new Skeleton('rig_skel', 'rig_skel', scene);

  const hipsNode = new TransformNode('Hips', scene);
  hipsNode.parent = root;
  hipsNode.position.set(0, 0.95, 0);
  const hipsBone = new Bone('Hips', skeleton, null, Matrix.Identity());
  hipsBone.linkTransformNode(hipsNode);

  const leftFootNode = new TransformNode('LeftFoot', scene);
  leftFootNode.parent = hipsNode;
  leftFootNode.position.set(-0.12, -0.905, 0);
  const leftFootBone = new Bone('LeftFoot', skeleton, hipsBone, Matrix.Identity());
  leftFootBone.linkTransformNode(leftFootNode);

  const rightFootNode = new TransformNode('RightFoot', scene);
  rightFootNode.parent = hipsNode;
  rightFootNode.position.set(0.12, -0.905, 0);
  const rightFootBone = new Bone('RightFoot', skeleton, hipsBone, Matrix.Identity());
  rightFootBone.linkTransformNode(rightFootNode);

  const leftForeArmNode = new TransformNode('LeftForeArm', scene);
  leftForeArmNode.parent = hipsNode;
  leftForeArmNode.position.set(-0.35, 0.35, 0);
  leftForeArmNode.rotationQuaternion = Quaternion.Identity();
  const leftForeArmBone = new Bone('LeftForeArm', skeleton, hipsBone, Matrix.Identity());
  leftForeArmBone.linkTransformNode(leftForeArmNode);

  const leftHandNode = new TransformNode('LeftHand', scene);
  leftHandNode.parent = leftForeArmNode;
  leftHandNode.position.set(-0.26, 0, 0);
  const leftHandBone = new Bone('LeftHand', skeleton, leftForeArmBone, Matrix.Identity());
  leftHandBone.linkTransformNode(leftHandNode);

  const leftLegNode = new TransformNode('LeftLeg', scene);
  leftLegNode.parent = hipsNode;
  leftLegNode.position.set(-0.12, -0.45, 0);
  leftLegNode.rotationQuaternion = Quaternion.Identity();
  const leftLegBone = new Bone('LeftLeg', skeleton, hipsBone, Matrix.Identity());
  leftLegBone.linkTransformNode(leftLegNode);

  return { root, skeleton, hipsNode, leftFootNode, rightFootNode, leftForeArmNode, leftLegNode };
}

describe('Quality Phase 2 #12 — clean rigging, ball-in-hand, floor-dip clamp & Cyber L-1', () => {
  beforeEach(() => {
    onlyPhase2();
  });

  afterEach(() => {
    resetFeelForTests();
  });

  it('ships ui.cleanRigging and the switches before it as the owner turned them on (2026-12-26), with plain player copy', () => {
    expectShipped('ui.cleanRigging', 'ui.stylizedShading', 'ui.clothingFabric', 'ui.heightSilhouette');
    expect(cleanRiggingOn()).toBe(false);

    const knob = FEEL_KNOB_BY_ID.get('ui.cleanRigging');
    expect(knob).toBeDefined();
    expect(knob?.min).toBe(0);
    expect(knob?.max).toBe(1);
    const copy = `${knob?.label ?? ''} ${knob?.hint ?? ''}`;
    expect(copy).not.toMatch(/\b(inch|inches|nike|adidas|nba|2k|blender|mixamo|meshy|babylon)\b/i);

    setFeelOverride('ui.cleanRigging', 1);
    expect(cleanRiggingOn()).toBe(true);
  });

  it('eliminates ~9.6 cm left-hand basketball penetration when ui.cleanRigging is ON while keeping OFF unchanged', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const ball = new Mesh('bball', scene);
    // Measured live LeftHand forearm-side wrist reference point (+0.11, -0.02, -0.05 in LeftHand space).
    const leftWristRef = { x: 0.11, y: -0.02, z: -0.05 };

    // OFF: non-dunk ball without felPalmMirrorLeft uses unmirrored right-hand offset (+0.12, -0.04, -0.08),
    // placing the ball center right inside the left wrist (~9.6 cm penetration).
    const offLeft = palmOffsetOf(ball, 'LeftHand');
    expect(offLeft.x).toBeGreaterThan(0);
    const penOff = handBallPenetrationM(leftWristRef, offLeft, BALL_RADIUS_M);
    expect(penOff).toBeGreaterThan(0.09); // ~0.096 m penetration

    // ON: LeftHand automatically mirrors to (-0.12, -0.04, -0.08) so penetration drops to 0.0 m.
    setFeelOverride('ui.cleanRigging', 1);
    const onLeft = palmOffsetOf(ball, 'LeftHand');
    expect(onLeft.x).toBeLessThan(0);
    const penOn = handBallPenetrationM(leftWristRef, onLeft, BALL_RADIUS_M);
    expect(penOn).toBe(0);

    // RightHand stays untouched.
    const onRight = palmOffsetOf(ball, 'RightHand');
    expect(onRight.x).toBeGreaterThan(0);

    scene.dispose();
    engine.dispose();
  });

  it('clamps standing, locomotion, and landing floor dips to y >= 0 without breaking jump airtime or root.position', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const rig = makeRigFixture(scene);

    // Pure math checks
    expect(computeFloorDipLift(0.013, 0.045, 0)).toBeCloseTo(0.032, 4); // standing dip -> 3.2 cm lift
    expect(computeFloorDipLift(-0.013, 0.045, 0)).toBeCloseTo(0.058, 4); // run dip -> 5.8 cm lift
    expect(computeFloorDipLift(0.465, 0.045, 0)).toBe(0); // jump airtime -> 0 lift

    // OFF: zero-touch no-op
    expect(mountCleanRigging(scene, rig.root, [], rig.skeleton, 0)).toBeNull();

    // ON: mounts and clamps per frame
    setFeelOverride('ui.cleanRigging', 1);
    const handle = mountCleanRigging(scene, rig.root, [], rig.skeleton, 0);
    expect(handle).not.toBeNull();

    // Standing dip: foot drops 3.5 cm below floor
    rig.hipsNode.position.y = 0.915;
    handle!.step();
    expect(handle!.lastLiftM).toBeCloseTo(0.035, 3);
    expect(rig.root.position.y).toBe(0); // root untouched
    rig.leftFootNode.computeWorldMatrix(true);
    expect(rig.leftFootNode.getAbsolutePosition().y - handle!.soleOffsetM).toBeGreaterThanOrEqual(-1e-4);

    // Run/sprint dip: foot drops 6.0 cm below floor
    rig.hipsNode.position.y = 0.89;
    handle!.step();
    expect(handle!.lastLiftM).toBeCloseTo(0.06, 3);
    expect(rig.root.position.y).toBe(0);
    rig.leftFootNode.computeWorldMatrix(true);
    expect(rig.leftFootNode.getAbsolutePosition().y - handle!.soleOffsetM).toBeGreaterThanOrEqual(-1e-4);

    // Jump airtime: body 45 cm in air -> zero clamp, airtime preserved
    rig.hipsNode.position.y = 1.40;
    handle!.step();
    expect(handle!.lastLiftM).toBe(0);
    expect(rig.hipsNode.position.y).toBe(1.40);

    handle!.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('guards joint volume against candy-wrapper twists while preserving athletic swing range', () => {
    const axis = new Vector3(-1, 0, 0);
    const swingOnly = Quaternion.RotationAxis(new Vector3(0, 1, 0), 0.7); // ~40° swing
    const extremeTwist = Quaternion.RotationAxis(axis, (135 * Math.PI) / 180); // 135° forearm twist
    const combined = swingOnly.multiply(extremeTwist).normalize();

    const out = clampJointTwist(combined, axis, JOINT_TWIST_LIMITS_RAD.LeftForeArm);
    expect(out.clamped).toBe(true);
    expect(Math.abs(out.clampedTwistRad)).toBeCloseTo(JOINT_TWIST_LIMITS_RAD.LeftForeArm, 3);

    // Swing orientation preserved!
    const { swing: afterSwing } = decomposeSwingTwist(out.result, axis);
    expect(Math.abs(Quaternion.Dot(swingOnly, afterSwing))).toBeGreaterThan(0.999);

    // Mild twist inside anatomical limit passes through untouched.
    const mild = swingOnly.multiply(Quaternion.RotationAxis(axis, (20 * Math.PI) / 180)).normalize();
    const mildOut = clampJointTwist(mild, axis, JOINT_TWIST_LIMITS_RAD.LeftForeArm);
    expect(mildOut.clamped).toBe(false);

    // Live rig step clamps extreme forearm & knee twists on the skeleton nodes.
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const rig = makeRigFixture(scene);
    setFeelOverride('ui.cleanRigging', 1);
    const handle = mountCleanRigging(scene, rig.root, [], rig.skeleton, 0)!;
    rig.leftForeArmNode.rotationQuaternion = combined.clone();
    rig.leftLegNode.rotationQuaternion = Quaternion.RotationAxis(new Vector3(0, 1, 0), (85 * Math.PI) / 180);
    handle.step();
    expect(handle.lastClampedJoints).toBe(2);
    handle.dispose();
    scene.dispose();
    engine.dispose();
  });

  // lane/art-on: lifting a landing out of the floor took the crouch away (12 cm of dip drew as 0.6): past 6 cm the knees take it
  it('reads a twist without garbage exactly as the clamp does', () => {
    for (let i = 0; i < 400; i++) {
      const r = (k: number) => Math.sin(i * 12.9898 + k * 78.233) * 3, unrest = Quaternion.RotationYawPitchRoll(r(1), r(2), r(3)), q = Quaternion.RotationYawPitchRoll(r(4), r(5), r(6)), axis = new Vector3(r(7), r(8), r(9)).normalize();
      expect(twistOf(unrest, q, axis)).toBeCloseTo(clampJointTwist(unrest.multiply(q), axis, 1).rawTwistRad, 6);
    }
  });

  it('a body that goes down through the floor bends its knees: the hips rise 6 cm at most, the feet stand on the floor and the hands go up with the hips', async () => {
    expect([0.03, HIPS_LIFT_M, 0.12, 0.25].map((l) => +kneeShareM(l, 0.95).toFixed(3))).toEqual([0, 0, 0.06, 0.19]);
    expect([0.6, 0.525, 0.45, 0.2].map((h) => +kneeShareM(0.16, h).toFixed(3))).toEqual([0.1, 0.05, 0, 0]);   // a fall is lifted whole
    const engine = new NullEngine(), scene = new Scene(engine);
    const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync('public/models/candidates/fel-kit-male.mobile.glb').toString('base64'), scene, undefined, '.glb');
    c.addAllToScene(); c.animationGroups.forEach((g) => g.stop()); const skeleton = c.skeletons[0], root = c.rootNodes[0] as TransformNode;
    setFeelOverride('ui.cleanRigging', 1);
    const at = (n: string) => { for (const b of skeleton.bones) b.getTransformNode()?.computeWorldMatrix(true); return boneNode(skeleton, n)!.getAbsolutePosition().clone(); };
    const h = mountCleanRigging(scene, root, c.meshes.filter((m) => /^(Body|Kit_shoes)/.test(m.name)), skeleton, 0)!, hips = boneNode(skeleton, 'Hips')!, put = (y: number) => { const p = hips.getAbsolutePosition(); hips.setAbsolutePosition(new Vector3(p.x, y, p.z)); };
    h.step(); const stand = at('Hips').y, hand = at('LeftHand').y, thigh = boneNode(skeleton, 'LeftUpLeg')!.rotationQuaternion!.clone();
    for (const _ of [1, 2, 3]) {   // the same clip frame three times: nothing adds up (no clip here writes the legs)
      put(stand - 0.12); const low = at('LeftFoot').y; h.step();
      expect(h.lastLiftM).toBeGreaterThan(0.1);
      expect(stand - at('Hips').y).toBeCloseTo(0.12 - HIPS_LIFT_M, 2);
      expect(Math.min(...['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map((n) => at(n).y)) - h.soleOffsetM).toBeCloseTo(0, 2); expect(at('LeftFoot').y).toBeGreaterThan(low);
      expect(at('LeftHand').y).toBeCloseTo(hand - 0.12 + HIPS_LIFT_M, 2);   // the hips' 6 cm over the clip, not the whole 12
    }
    put(stand); h.step();
    expect(Math.abs(Quaternion.Dot(boneNode(skeleton, 'LeftUpLeg')!.rotationQuaternion!, thigh))).toBeGreaterThan(0.99999);   // standing again: straight legs, as the pose has them
    h.dispose(); scene.dispose(); engine.dispose();
  }, 60_000);

  it('a layer after it that levels the feet does not leave them hanging over the floor', async () => {
    const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene); engine.getDeltaTime = () => 16;
    const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync('public/models/candidates/fel-kit-male.mobile.glb').toString('base64'), scene, undefined, '.glb');
    c.addAllToScene(); c.animationGroups.forEach((g) => g.stop()); const skeleton = c.skeletons[0], root = c.rootNodes[0] as TransformNode, node = (n: string) => boneNode(skeleton, n)!;
    setFeelOverride('ui.cleanRigging', 1);
    const hips = node('Hips'), bind = skeleton.bones.map((b) => b.getTransformNode()!).map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion!.clone() }));
    const all = () => { for (const { n } of bind) n.computeWorldMatrix(true); }, low = () => { all(); return Math.min(...['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map((n) => node(n).getAbsolutePosition().y)); };
    let up = 0;   // the clip: the body 12 cm down
    scene.onAfterAnimationsObservable.add(() => { for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion!.copyFrom(q); } all(); hips.setAbsolutePosition(hips.getAbsolutePosition().add(new Vector3(0, -0.12, 0))); all(); });
    const h = mountCleanRigging(scene, root, c.meshes.filter((m) => /^(Body|Kit_shoes)/.test(m.name)), skeleton, 0)!;
    scene.onAfterAnimationsObservable.add(() => { if (!up) return; all(); for (const n of ['LeftFoot', 'RightFoot']) { const p = node(n).getAbsolutePosition(); node(n).setAbsolutePosition(new Vector3(p.x, p.y + up, p.z)); } });   // both feet 3 cm up, toes and all
    for (let i = 0; i < 5; i++) scene.render();
    expect(low()).toBeCloseTo(h.soleOffsetM, 3); expect(h.laterM).toBeCloseTo(0, 4);
    up = 0.03; scene.render(); expect(low()).toBeGreaterThan(h.soleOffsetM + 0.02);   // the first frame still hangs
    for (let i = 0; i < 90; i++) scene.render();
    expect(low()).toBeCloseTo(h.soleOffsetM, 3); expect(h.laterM).toBeCloseTo(0.03, 3);
    root.position.y += 0.5; for (let i = 0; i < 5; i++) scene.render(); expect(h.lastLiftM).toBe(0); expect(h.laterM).toBeCloseTo(0.03, 3);   // in the air: nothing is lifted, nothing is learnt
    h.dispose(); expect(scene.onBeforeRenderObservable.hasObservers()).toBe(false); scene.dispose(); engine.dispose();
  }, 60_000);

  // lane/art-on (2026-12-26): the limit was counted from zero, and these bodies rest their thighs 168 to 177 degrees round their own length:
  // every thigh was unwound on every frame and the legs folded the wrong way, on everybody on court.
  it.each(['/models/candidates/fel-kit-male.mobile.glb', '/models/rivals/echo.glb', '/models/coach/fel-elijah-coach.prep2.mobile.glb'])('%s: a resting body stays as it rests, and only a twist past the limit FROM REST is taken back', async (url) => {
    const engine = new NullEngine(), scene = new Scene(engine);
    const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync('public' + url).toString('base64'), scene, undefined, '.glb');
    const spawned = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), skeleton = spawned.skeletons[0], root = spawned.rootNodes[0] as TransformNode;
    spawned.animationGroups.forEach((g) => g.stop());
    setFeelOverride('ui.cleanRigging', 1);
    const thigh = boneNode(skeleton, 'LeftUpLeg')!, rest = thigh.rotationQuaternion!.clone(), axis = boneNode(skeleton, 'LeftLeg')!.position.clone().normalize();
    thigh.rotationQuaternion = rest.multiply(Quaternion.RotationAxis(axis, 0.3));   // a clip is already turning the thigh when the guard is mounted
    const handle = mountCleanRigging(scene, root, [], skeleton, -10)!;
    thigh.rotationQuaternion = rest.clone(); handle.step();
    expect(handle.lastClampedJoints).toBe(0);
    expect(Math.abs(Quaternion.Dot(thigh.rotationQuaternion!, rest))).toBeGreaterThan(0.999999);
    thigh.rotationQuaternion = rest.multiply(Quaternion.RotationAxis(axis, (70 * Math.PI) / 180)); handle.step();
    expect(handle.lastClampedJoints).toBe(1);
    expect(Math.abs(Quaternion.Dot(thigh.rotationQuaternion!, rest.multiply(Quaternion.RotationAxis(axis, JOINT_TWIST_LIMITS_RAD.LeftUpLeg))))).toBeGreaterThan(0.99999);
    // standing half a metre lower than it was spawned, its feet are on that floor: nothing lifts the hips
    const low = mountCleanRigging(scene, root, [], skeleton, 0)!, y = root.position.y; low.step(); const there = low.lastLiftM, hipsY = boneNode(skeleton, 'Hips')!.position.y; low.step();
    expect([low.lastLiftM, boneNode(skeleton, 'Hips')!.position.y].map((v) => v.toFixed(5))).toEqual([there, hipsY].map((v) => v.toFixed(5)));   // the same pose again: the same lift, not a second one
    root.position.y -= 0.5; root.computeWorldMatrix(true); low.step();
    expect(low.lastLiftM).toBeCloseTo(there, 4); low.dispose(); root.position.y = y;
    // the forearm's surplus goes to the wrist, and the upper arm is left alone: neither hand moves or turns
    thigh.rotationQuaternion = rest.clone();   // (the thigh of the step before would be held again)
    const place = (n: string) => { const t = boneNode(skeleton, n)!; for (const b of skeleton.bones) b.getTransformNode()?.computeWorldMatrix(true); return t.getWorldMatrix().asArray().slice(); };
    const arm = boneNode(skeleton, 'LeftArm')!, fore = boneNode(skeleton, 'LeftForeArm')!, along = boneNode(skeleton, 'LeftHand')!.position.clone().normalize();
    arm.rotationQuaternion = arm.rotationQuaternion!.multiply(Quaternion.RotationAxis(fore.position.clone().normalize(), 2)); fore.rotationQuaternion = fore.rotationQuaternion!.multiply(Quaternion.RotationAxis(along, 2));
    const hand = place('LeftHand'), upper = arm.rotationQuaternion.clone(); handle.step();
    expect(handle.lastClampedJoints).toBe(1); expect(arm.rotationQuaternion.equalsWithEpsilon(upper, 1e-9)).toBe(true);
    place('LeftHand').forEach((v, i) => expect(v).toBeCloseTo(hand[i], 4));
    // a clip that writes the forearm on every frame and never the wrist (the jab): the hand does not turn on from frame to frame
    const turned = fore.rotationQuaternion.multiply(Quaternion.RotationAxis(along, 1));
    fore.rotationQuaternion.copyFrom(turned); handle.step(); const second = place('LeftHand');
    for (let i = 0; i < 20; i++) { fore.rotationQuaternion.copyFrom(turned); handle.step(); }
    expect(handle.lastClampedJoints).toBe(1); place('LeftHand').forEach((v, i) => expect(v).toBeCloseTo(second[i], 4));
    handle.dispose(); scene.dispose(); engine.dispose();
  }, 60_000);

  it('Cyber L-1: ref-counts shared PBR materials in stylizedShading so disposing one body never restores values under another live body', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const key = new DirectionalLight('sun', new Vector3(-0.4, -0.8, -0.4), scene);
    key.diffuse = new Color3(1.0, 0.85, 0.65);

    const sharedMat = new PBRMaterial('Shared_Jersey_Mat', scene);
    sharedMat.roughness = 0.35;
    sharedMat.metallic = 0.2;
    sharedMat.clearCoat.isEnabled = true;

    const meshA = new Mesh('Kit_tops_tee', scene);
    meshA.material = sharedMat;
    const meshB = new Mesh('Kit_tops_tee', scene);
    meshB.material = sharedMat;

    setFeelOverride('ui.stylizedShading', 1);
    const h1 = mountStylizedShading(scene, [meshA], '/models/candidates/fel-kit-male.glb')!;
    const h2 = mountStylizedShading(scene, [meshB], '/models/candidates/fel-kit-male.glb')!;
    expect(sharedMat.roughness).toBeGreaterThanOrEqual(0.82);
    expect(sharedMat.clearCoat.isEnabled).toBe(false);

    // Disposing first handle (even twice for idempotency) keeps tuned values alive for h2.
    h1.dispose();
    h1.dispose();
    expect(sharedMat.roughness).toBeGreaterThanOrEqual(0.82);
    expect(sharedMat.clearCoat.isEnabled).toBe(false);
    expect(h2.plugins[0].isEnabled).toBe(true);

    // Disposing last live handle restores original PBR state cleanly.
    h2.dispose();
    expect(sharedMat.roughness).toBe(0.35);
    expect(sharedMat.metallic).toBe(0.2);
    expect(sharedMat.clearCoat.isEnabled).toBe(true);

    scene.dispose();
    engine.dispose();
  });
});
