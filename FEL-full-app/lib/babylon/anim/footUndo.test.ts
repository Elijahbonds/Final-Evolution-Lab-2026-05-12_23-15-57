// A layer's turn of a foot or a hand lasts one frame (anim/footUndo). On a clip that does not key the bone every turn stacked on the last.
import fs from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, TransformNode, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { FOOT_UNDO_ON, TURN_MAX_DEG, noteTurn } from './footUndo';
import { FootGlide } from './footGlide';
import { ProtectSink } from './ProtectSink';
import { WristLayer } from './WristLayer';
import { CharacterAnimator } from './CharacterAnimator';
import { registerAuthoredClips } from './authored/index';
import { sanitizeImportedGroups } from './importSanitizer';
import { installOpponentMotion, HERO_CAPTURE } from './opponentMotion';
import { solveArmsDown } from './restPose';
import { applyRestPoseToSkeleton } from './restPoseApply';
import { mountFootPlanting } from './FootPlanting';
import { boneNode } from './boneLookup';

let vt = 1000;
afterEach(() => { resetFeelForTests(); vi.restoreAllMocks(); });
const rx = (deg: number) => Quaternion.RotationAxis(Vector3.Right(), deg * Math.PI / 180);
const deg = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180 / Math.PI;
const off = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('anim.footUndo', 0); };

function rig(o: { keyed: boolean; layers: number[]; after?: number }) {
  const engine = new NullEngine(); const scene = new Scene(engine); new FreeCamera('c', Vector3.Zero(), scene);
  const foot = new TransformNode('foot', scene); foot.rotationQuaternion = rx(0); let frame = 0;
  scene.onAfterAnimationsObservable.add(() => {
    if (o.keyed) foot.rotationQuaternion!.copyFrom(rx(frame));   // the clip's own key: first on the pass
    for (const turn of o.layers) { const was = foot.rotationQuaternion!; foot.rotationQuaternion = was.multiply(rx(turn)); noteTurn(foot, was); }
    if (o.after) foot.rotationQuaternion = foot.rotationQuaternion!.multiply(rx(o.after));   // a later layer that notes nothing (the wrist, the posture)
  });
  const drawn: number[] = [];
  for (; frame < 60; frame++) { scene.render(); drawn.push(deg(foot.rotationQuaternion!, rx(0))); }
  scene.dispose(); engine.dispose();
  return drawn;
}

describe('footUndo', () => {
  it('ships on', () => expect(FOOT_UNDO_ON).toBe(1));
  it('a clip without keys: one layer, three, or one written over by another, every frame draws one frame of turn', () => {
    for (const d of rig({ keyed: false, layers: [4] })) expect(d).toBeCloseTo(4, 1);
    for (const d of rig({ keyed: false, layers: [4, 3, -2] })) expect(d).toBeCloseTo(5, 1);
    for (const d of rig({ keyed: false, layers: [4], after: 6 })) expect(d).toBeCloseTo(10, 1);
  });
  it('no layer, nor several together, takes the bone further than the limit from the clip', () => {
    for (const d of rig({ keyed: false, layers: [40, 40, 40] })) expect(d).toBeCloseTo(TURN_MAX_DEG, 1);
  });
  it('off, the turns stack: the fault as it was', () => {
    off();
    expect(Math.max(...rig({ keyed: false, layers: [4] }))).toBeGreaterThan(170);
  });
  it('a clip that keys the bone draws the same with it on or off', () => {
    const on = rig({ keyed: true, layers: [4, 3], after: 2 });
    off();
    expect(rig({ keyed: true, layers: [4, 3], after: 2 })).toEqual(on);
  });
});

describe('on the hero: three seconds of protect, standing', () => {
  let glb: string;
  beforeAll(() => { glb = fs.readFileSync('public/models/fel-hero.glb').toString('base64'); });
  async function protect(clip: string): Promise<{ foot: number; hand: number }> {
    vi.spyOn(performance, 'now').mockImplementation(() => vt); vi.spyOn(console, 'info').mockImplementation(() => {});
    const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
    const scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true; new FreeCamera('c', new Vector3(0, 1, -3), scene);
    const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + glb, scene, undefined, '.glb');
    for (const g of r.animationGroups) g.stop();
    const root = r.meshes[0] as unknown as TransformNode; root.rotationQuaternion = null; root.rotation = Vector3.Zero(); root.scaling.setAll(1); root.position.setAll(0);
    const sk = r.skeletons[0]; sanitizeImportedGroups(r.animationGroups);
    const an = new CharacterAnimator(scene, r.animationGroups); registerAuthoredClips(an, scene, sk);
    installOpponentMotion(an, scene, sk, undefined, HERO_CAPTURE); applyRestPoseToSkeleton(sk, solveArmsDown(sk));
    const nodes = ['LeftFoot', 'RightFoot', 'LeftHand', 'RightHand'].map((n) => boneNode(sk, n)!);
    const rest = nodes.map((n) => (n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation)).clone());
    mountFootPlanting(scene, r.meshes.find((m) => m.skeleton === sk) ?? r.meshes[0], sk, { root, intensity: 1 });
    const sink = ProtectSink.for(scene, sk, root); sink.hold(true);
    const wrist = new WristLayer(); wrist.add('Right', nodes[3], Vector3.Right());
    scene.onAfterAnimationsObservable.add(() => wrist.apply(1 / 60, { Right: 14 }, 1));
    FootGlide.for(scene, sk, root);
    an.play(clip, { loop: true });
    const worst = { foot: 0, hand: 0 };
    for (let i = 0; i < 180; i++) {
      vt += 1000 / 60; scene.render();
      nodes.forEach((n, k) => { const d = deg(n.rotationQuaternion!, rest[k]); if (k < 2) worst.foot = Math.max(worst.foot, d); else worst.hand = Math.max(worst.hand, d); });
    }
    scene.dispose(); engine.dispose();
    return worst;
  }
  for (const clip of ['bball_mc_dribble_idle', 'bball_dribble_idle_left', 'bball_mc_defend_stance']) {
    it(`${clip}: no hand and no foot turns over; off, they do`, async () => {
      const on = await protect(clip);
      off();
      const was = await protect(clip);
      if (process.env.SHOW) process.stderr.write(`${clip} on ${JSON.stringify(on)} off ${JSON.stringify(was)}\n`);
      expect(on.foot).toBeLessThan(60); expect(on.hand).toBeLessThan(65);   // the limit, and the wrist's own 14
      expect(was.foot).toBeGreaterThan(120); expect(was.hand).toBeGreaterThan(on.hand + 30);
    }, 60_000);
  }
});
