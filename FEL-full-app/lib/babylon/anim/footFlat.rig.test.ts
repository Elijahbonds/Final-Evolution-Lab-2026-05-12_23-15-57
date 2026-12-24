// lane/motion-bar: the shoes stop at the floor. The rule on numbers, then on both bodies with the captures the hoops modes play.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, NullEngine, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import type { Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from './rigNormalize';
import { findBone } from './boneLookup';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { mountAnimPolish } from './animPolish';
import { MOCAP_OPPONENT_CLIPS, buildMocapOpponentClip } from './authored/mocapOpponents';
import { SHOES_ON_FLOOR_ON, TOE_DROP_M, TOE_REST_M, flatWeight, footFlatTurns, shoesOnFloorOn, turnUp } from './footFlat';

const KNOB = 'anim.shoesOnFloorOn', OTHERS = ['anim.polishFootLock', 'anim.polishLook', 'anim.polishHandBall', 'anim.polishBlend'];
afterEach(() => { for (const k of [KNOB, ...OTHERS]) resetFeelOverride(k); setFeelUser(false); });
const rad = (d: number) => (d * Math.PI) / 180;

describe('the rule', () => {
  it('ships off', () => { expect(SHOES_ON_FLOOR_ON).toBe(0); expect(shoesOnFloorOn()).toBe(false); });
  it('turns up just enough, never past the angle at rest, and not at all when the end is over the floor', () => {
    expect(turnUp(0.068, rad(-70), 0.147, 0.022, rad(-18))).toBeCloseTo(rad(70) - Math.asin(0.046 / 0.147), 2);
    expect(turnUp(0.2, rad(-70), 0.147, 0.022, rad(-18))).toBe(0); expect(turnUp(0.03, rad(-20), 0.147, 0.022, rad(-18))).toBeCloseTo(rad(2), 5);
  });
  it('eases in as the toe comes down', () => { expect(flatWeight(0)).toBe(1); expect(flatWeight(0.045)).toBeCloseTo(0.5, 5); expect(flatWeight(0.09)).toBe(0); });
  it('a pointed, rolled foot at standing height ends flat; the same foot high up is left alone', () => {
    const tilt = Quaternion.RotationAxis(Vector3.Right(), rad(35)).multiply(Quaternion.RotationAxis(Vector3.Forward(), rad(20))), rest = new Vector3(0, -TOE_DROP_M, 0.139);
    const foot = rest.applyRotationQuaternion(tilt), up = Vector3.Up().applyRotationQuaternion(tilt), fwd = Vector3.Forward().applyRotationQuaternion(tilt), a = new Quaternion(), b = new Quaternion();
    expect(footFlatTurns(0.068, foot, up, fwd, a, b)).toBe(true);
    expect(0.068 + foot.applyRotationQuaternion(a).y).toBeCloseTo(TOE_REST_M, 3); const u = up.applyRotationQuaternion(a), h = foot.applyRotationQuaternion(a); expect(Math.abs(Vector3.Dot(u, new Vector3(h.z, 0, -h.x).normalize()))).toBeLessThan(0.02);
    expect(footFlatTurns(0.5, foot, up, fwd, a, b)).toBe(false);
  });
});

describe.each([['fel-hero.glb'], ['players/hero-one/hero-one.glb']])('on %s', (file) => {
  let scene: Scene; let sk: Skeleton; let root: TransformNode; let drawn: { ankle: number[]; toe: number[]; hips: number } = { ankle: [], toe: [], hips: 0 };
  const node = (n: string) => findBone(sk, n)!.getTransformNode()!; const y = (n: string) => { const x = node(n); x.computeWorldMatrix(true); return x.getAbsolutePosition().y; };
  beforeAll(async () => {
    const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
    scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1.5, -4), scene);
    const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(__dirname, '..', '..', '..', 'public', 'models', file)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
    expect(gateContainerRig(c, file)).toBe(true); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
    sk = c.skeletons[0]; root = c.rootNodes[0] as TransformNode; scene.render(); mountAnimPolish({ scene, skeleton: sk, root, ball: null });
    scene.onAfterRenderObservable.add(() => { drawn = { ankle: ['Left', 'Right'].map((s) => y(`${s}Foot`)), toe: ['Left', 'Right'].map((s) => y(`${s}ToeBase`)), hips: y('Hips') }; }, undefined, true);
  }, 180000);
  const lowest = (on: number) => {
    setFeelUser(true); setFeelSession(null); for (const k of OTHERS) setFeelOverride(k, 0); setFeelOverride(KNOB, on);
    const out: Record<string, { toe: number; ankles: number[] }> = {};
    for (const name of ['bball_mc_dribble_idle', 'bball_mc_defend_stance', 'bball_mc_run', 'bball_mc_defend_backpedal', 'bball_mc_jumpshot']) {
      const g = buildMocapOpponentClip(scene, sk, MOCAP_OPPONENT_CLIPS.find((c) => c.name === name)!)!; const r = { toe: 9, ankles: [] as number[] }; g.start(true); g.pause();
      for (let k = 0; k <= 20; k++) {
        g.goToFrame(g.from + ((g.to - g.from) * k) / 20); const before = [node('LeftFoot'), node('RightFoot'), node('LeftToeBase')].map((n) => (n.rotationQuaternion ?? Quaternion.Identity()).clone()); scene.render();
        r.toe = Math.min(r.toe, ...drawn.toe); r.ankles.push(...drawn.ankle, drawn.hips);
        [node('LeftFoot'), node('RightFoot'), node('LeftToeBase')].forEach((n, i) => expect((n.rotationQuaternion ?? Quaternion.Identity()).equalsWithEpsilon(before[i], 1e-6), 'put back after the draw').toBe(true));
      }
      g.stop(); g.dispose(); out[name] = r;
    }
    return out;
  };
  it('off, the toes of every capture are over 4 cm under the floor; on, never more than 2, and the ankles and hips have not moved', () => {
    const off = lowest(0), on = lowest(1); const cm = (v: number) => Math.round(v * 1000) / 10; console.info(file, Object.keys(off).map((k) => `${k} ${cm(off[k].toe)} -> ${cm(on[k].toe)} cm`).join(', '));
    for (const k of Object.keys(off)) { expect(off[k].toe, k).toBeLessThan(-0.04); expect(on[k].toe, k).toBeGreaterThan(-0.02); on[k].ankles.forEach((v, i) => expect(v).toBeCloseTo(off[k].ankles[i], 4)); }
  });
});
