// lane/anim-polish — GATE 0 and the polish layer on the REAL rigs (NullEngine).
// GATE 0 (docs/AGENT-OPERATING-RULES.md: verify the rig's naming and rest state before animation work): the kit hero and a Forge rival
// pass gateContainerRig (the 22-bone unprefixed FEL spec) and carry every bone the layer drives. Then the layer on the hero: with every
// knob at 0 it writes nothing; on, the dribble hand reaches a ball within its reach as DRAWN, and after the draw every rotation it wrote
// is back (the pose the game reads between frames is the pose before the layer) and the ball has not moved.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, MeshBuilder, NullEngine, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, AssetContainer, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from './rigNormalize';
import { findBone } from './boneLookup';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { BALL_R, PALM_M, mountAnimPolish, type AnimPolishHandle } from './animPolish';

const MODELS = join(__dirname, '..', '..', '..', 'public', 'models');
const load = async (scene: Scene, rel: string): Promise<AssetContainer> =>
  LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(MODELS, rel)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
/** Every bone the layer drives. */
export const POLISH_BONES = ['Hips', 'Spine2', 'Neck', 'Head', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'];

let scene: Scene; let sk: Skeleton; let root: TransformNode; let ball: AbstractMesh; let pol: AnimPolishHandle;
const node = (name: string) => findBone(sk, name)!.getTransformNode()!;
const rots = () => sk.bones.map((b) => (b.getTransformNode()?.rotationQuaternion ?? Quaternion.Identity()).clone());
const pos = (n: TransformNode) => { n.computeWorldMatrix(true); return n.getAbsolutePosition().clone(); };
const palm = () => { const w = pos(node('RightHand')), f = pos(node('RightForeArm')); const d = w.subtract(f).normalize(); return w.add(d.scale(PALM_M)); };
let drawn: Quaternion[] | null = null; let drawnPalm: Vector3 | null = null;

beforeAll(async () => {
  const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;   // a 60 fps frame (NullEngine's is 0: a frame with no time, where the layer stands)
  scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1.5, -4), scene);
  const c = await load(scene, 'fel-hero.glb');
  expect(gateContainerRig(c, 'fel-hero.glb')).toBe(true);
  c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  sk = c.skeletons[0]; root = c.rootNodes[0] as TransformNode;
  ball = MeshBuilder.CreateSphere('ball', { diameter: BALL_R * 2 }, scene);
  scene.render();
  pol = mountAnimPolish({ scene, skeleton: sk, root, ball, onBall: () => true, dribbleHand: () => 'RightHand', role: () => 'carrier' });
  scene.onAfterRenderObservable.add(() => { drawn = rots(); drawnPalm = palm(); }, undefined, true);   // the pose AS DRAWN (before the layer puts its bones back)
}, 180000);
afterEach(() => { for (const k of ['anim.polishFootLock', 'anim.polishLook', 'anim.polishHandBall', 'anim.polishBlend']) resetFeelOverride(k); setFeelUser(false); });

describe('GATE 0 — the rigs the layer drives', () => {
  it('the kit hero and a Forge rival pass the import gate and carry every polish bone, unprefixed', async () => {
    for (const rel of ['fel-hero.glb', 'rivals/ace.glb']) {
      const s = new Scene(new NullEngine());
      const c = await load(s, rel);
      expect(gateContainerRig(c, rel)).toBe(true);
      const k = c.skeletons[0];
      for (const b of POLISH_BONES) expect(findBone(k, b), `${rel} ${b}`).toBeTruthy();
      expect(k.bones.some((b) => /mixamorig/i.test(b.name))).toBe(false);
      s.dispose();
    }
  }, 180000);
});

describe('the layer on the hero', () => {
  it('every knob at 0: nothing written, the drawn pose is the pose before', () => {
    setFeelUser(true); setFeelSession(null);
    for (const k of ['anim.polishFootLock', 'anim.polishLook', 'anim.polishHandBall', 'anim.polishBlend']) setFeelOverride(k, 0);
    // the ball right by the right palm: the hand would reach for it if the layer ran
    const p = palm(); ball.position.set(p.x, p.y - 0.05 - BALL_R, p.z);
    const before = rots(); scene.render();
    expect(drawn!.map((q, i) => q.equalsWithEpsilon(before[i], 1e-9)).every(Boolean)).toBe(true);
    expect(pol.debug.hands).toEqual([0, 0]);
  });
  it('on: the dribble hand meets the ball as drawn, every rotation is put back after the draw, the ball never moves', () => {
    const p = palm(); ball.position.set(p.x, p.y - 0.06 - BALL_R, p.z);
    const ballAt = ball.position.clone();
    let gapDrawn = Infinity;
    for (let i = 0; i < 20; i++) {
      const before = rots(); scene.render();
      const after = rots();
      expect(after.map((q, k) => q.equalsWithEpsilon(before[k], 1e-9)).every(Boolean)).toBe(true);   // put back
      gapDrawn = Vector3.Distance(drawnPalm!, ball.getAbsolutePosition()) - BALL_R;
    }
    expect(ball.position.equalsWithEpsilon(ballAt, 1e-12)).toBe(true);
    expect(gapDrawn).toBeLessThan(0.01);                          // the palm on the ball's surface as drawn (it started 6 cm off)
    expect(Vector3.Distance(palm(), ball.getAbsolutePosition()) - BALL_R).toBeGreaterThan(0.05);   // …and back where the clip had it after the draw
    expect(pol.debug.hands.some((w) => w > 0.9)).toBe(true);
  });
  it('the hand that catches the ball lets go AT ONCE: an arm the ball hangs from is never moved, the drawn ball is where the game put it (the carry off: on, the next test is the rule)', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.polishCarryOn', 0);
    expect(pol.debug.hands.some((w) => w > 0.9)).toBe(true);   // reaching from the last test
    const hand = node('RightHand'); const at = ball.getAbsolutePosition().clone();
    ball.setParent(hand);   // the catch: the ball is the hand's now (world transform kept)
    const before = rots(); scene.render();
    const arm = ['RightArm', 'RightForeArm', 'RightHand'].map((n) => sk.bones.findIndex((b) => b.getTransformNode() === node(n)));
    for (const k of arm) expect(drawn![k].equalsWithEpsilon(before[k], 1e-9)).toBe(true);
    expect(pol.debug.hands.every((w) => w === 0)).toBe(true);
    expect(Vector3.Distance(ball.getAbsolutePosition(), at)).toBeLessThan(1e-6);
    ball.setParent(null); resetFeelOverride('anim.polishCarryOn');
  });
  it('with the carry on, an arm that takes the ball in one frame is DRAWN going there: at most 10 cm behind, there in eight frames, the game\'s own pose untouched', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.polishCarryOn', 1); setFeelOverride('anim.polishBlend', 1); for (const k of ['anim.polishFootLock', 'anim.polishLook', 'anim.polishHandBall']) setFeelOverride(k, 0);
    const up = node('RightArm'), hand = node('RightHand'), rest = up.rotationQuaternion!.clone(), at = Vector3.Zero();
    let off = 0; const eye = scene.onAfterRenderObservable.add(() => { off = Vector3.Distance(pos(hand), at); }, undefined, true);
    const go = () => { root.computeWorldMatrix(true); up.computeWorldMatrix(true); node('RightForeArm').computeWorldMatrix(true); at.copyFrom(pos(hand)); scene.render(); };
    for (let i = 0; i < 12; i++) go(); expect(off).toBeLessThan(1e-4);
    ball.setParent(hand); up.rotationQuaternion = rest.multiply(Quaternion.RotationAxis(new Vector3(0, 0, 1), 0.9)); const pose = rots();
    go(); const first = off; expect(first).toBeGreaterThan(0.02); expect(first).toBeLessThan(0.11);
    rots().forEach((q, i) => expect(q.equalsWithEpsilon(pose[i], 1e-9)).toBe(true));
    for (let i = 0; i < 12; i++) go(); expect(off).toBeLessThan(0.02);
    scene.onAfterRenderObservable.remove(eye); ball.setParent(null); up.rotationQuaternion = rest; resetFeelOverride('anim.polishCarryOn');
  });
  it('the head\'s forward is readable for the probe, a unit vector', () => {
    const f = pol.headForward(new Vector3()); expect(f).not.toBeNull(); expect(f!.length()).toBeCloseTo(1, 6);
  });
});
