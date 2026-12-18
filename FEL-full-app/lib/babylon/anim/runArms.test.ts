// MOVEMENT DEPTH (2026-12-16, owner: "it still feels off with the arm movement, the arms look bent") — the elbows of a running
// hoops body, read off the posed hero: the clips alone, and the dribbling run with the ball carry on top, as 1v1 plays it.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, MeshBuilder, NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterAnimator } from './CharacterAnimator';
import { registerAuthoredClips } from './authored';
import { installOpponentMotion, HERO_CAPTURE } from './opponentMotion';
import { boneNode } from './boneLookup';
import { mountBallCarry } from './ballCarry';
import { attachBallToHand } from './ballRig';
import { CAPTURE_ELBOW_MIN_DEG, openedElbowDeg, openedReach, runArmPose } from './runArm';
import { rigHandOnSide } from './athleteSide';

let engine: NullEngine; let scene: Scene; let sk: Skeleton; let root: TransformNode; let an: CharacterAnimator;
beforeAll(async () => {
  engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true;
  new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const b64 = readFileSync(process.env.FEL_HERO_GLB ?? 'public/models/fel-hero.glb').toString('base64');
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + b64, scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop();
  sk = r.skeletons[0]; root = r.meshes[0] as TransformNode; root.scaling.setAll(1);
  an = new CharacterAnimator(scene, r.animationGroups);
  registerAuthoredClips(an, scene, sk);
  installOpponentMotion(an, scene, sk, undefined, HERO_CAPTURE);
}, 120_000);
afterAll(() => { scene.dispose(); engine.dispose(); });

const at = (n: string): Vector3 => { const b = boneNode(sk, n)!; b.computeWorldMatrix(true); return b.getAbsolutePosition().clone(); };
/** The elbow's inside angle (degrees; 180 = a straight arm). */
export const elbowDeg = (s: 'Left' | 'Right'): number => {
  const E = at(`${s}ForeArm`), a = at(`${s}Arm`).subtract(E).normalize(), b = at(`${s}Hand`).subtract(E).normalize();
  return (Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(a, b)))) * 180) / Math.PI;
};
const range = (xs: number[]) => ({ min: Math.min(...xs), max: Math.max(...xs) });
function clipElbows(name: string) {
  an.play('idle_stand', { loop: true, fadeSec: 0, restart: true }); scene.render();
  an.play(name, { loop: true, fadeSec: 0, restart: true }); scene.render(); scene.render();
  const L: number[] = [], R: number[] = [];
  for (let i = 0; i < Math.round((an.durationOf(name) ?? 1) * 60); i++) { scene.render(); L.push(elbowDeg('Left')); R.push(elbowDeg('Right')); }
  return { L: range(L), R: range(R) };
}
/** The off arm of a dribbler at `speed01` for three strides: the elbow, and the hand about its own shoulder (m, + = in front). */
function offArm(speed01: number) {
  an.play('idle_stand', { loop: true, fadeSec: 0, restart: true }); scene.render();
  an.play('bball_dribble_run', { loop: true, fadeSec: 0, restart: true });
  const ball = MeshBuilder.CreateSphere('ball', { diameter: 0.24 }, scene); (ball.metadata ??= {}).felPalmMirrorLeft = true;
  const right = rigHandOnSide(sk, root, 'right'); attachBallToHand(ball, sk, right);
  const off = right === 'RightHand' ? 'Left' : 'Right';
  const carry = mountBallCarry({ scene, ball, root, skeleton: sk, hoops: true });
  const deg: number[] = [], fwd: number[] = [], up: number[] = [], side: number[] = [];
  const front = at('LeftToeBase').subtract(at('LeftFoot')); front.y = 0; front.normalize();
  for (let i = 0; i < 240; i++) {
    carry.update(1 / 60, speed01, true); scene.render();
    if (i < 120) continue;
    const s = at(`${off}Arm`), h = at(`${off}Hand`).subtract(s);
    deg.push(elbowDeg(off)); fwd.push(h.z); up.push(h.y); side.push(h.x);
  }
  carry.dispose(); ball.dispose();
  return { deg: range(deg), fwd: range(fwd), up: range(up), side: range(side) };
}

describe('a running hoops body\'s elbows', () => {
  it('the recorded runs never fold an arm shut, and still swing it', () => {
    for (const n of ['run', 'bball_dribble_run', 'bball_dribble_jog', 'bball_defend_backpedal']) {
      const e = clipElbows(n);
      for (const s of ['L', 'R'] as const) {
        expect(e[s].min, `${n} ${s}`).toBeGreaterThan(CAPTURE_ELBOW_MIN_DEG - 8);   // (between two keys a rotation may dip a little under)
        expect(e[s].max, `${n} ${s}`).toBeLessThan(150);
      }
    }
    const r = clipElbows('run'); expect(Math.max(r.L.max - r.L.min, r.R.max - r.R.min)).toBeGreaterThan(5);
  });
  it('the dribbler\'s free arm swings near a right angle, ahead of and behind its own shoulder', () => {
    for (const v of [0.7, 1]) {
      const o = offArm(v);
      expect(o.deg.min, `speed ${v}`).toBeGreaterThan(80);
      expect(o.deg.max, `speed ${v}`).toBeLessThan(125);
      expect(o.fwd.max - o.fwd.min, `speed ${v}`).toBeGreaterThan(0.2);
      expect(o.up.max, `speed ${v}`).toBeLessThan(-0.15);   // the hand stays under the shoulder
    }
  });
});

describe('runArm', () => {
  it('a sprint swings wider than a jog, and the elbow is the one asked for', () => {
    const w = (i: number) => runArmPose(1, i, 0.28, 0.25).hand.z - runArmPose(-1, i, 0.28, 0.25).hand.z;
    expect(w(1)).toBeGreaterThan(w(0) * 1.2);
    for (const s of [-1, 0, 1]) { const p = runArmPose(s, 1, 0.28, 0.25); expect(Math.hypot(p.elbow.x, p.elbow.y, p.elbow.z)).toBeCloseTo(0.28); }
  });
  it('a shut elbow opens, an open one is left alone, and their order is kept', () => {
    expect(openedElbowDeg(150)).toBe(150);
    let last = 0; for (let d = 0; d <= 180; d += 5) { const o = openedElbowDeg(d); expect(o).toBeGreaterThanOrEqual(Math.max(CAPTURE_ELBOW_MIN_DEG, last)); expect(o).toBeGreaterThanOrEqual(d); last = o; }
    expect(openedReach(0.1, 0.28, 0.25)).toBeGreaterThan(0.3);
    expect(openedReach(0.5, 0.28, 0.25)).toBeCloseTo(0.5);
  });
});
