// lane/bat-elbow (2026-12-29): the batter's elbows come out of his chest and nothing he holds moves. On the real bodies, him and her, every frame of the stance and the swing.
import { readFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3, type AnimationGroup, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FEEL_KNOBS } from '../../../feel-panel/knobs';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../feel-panel/feel';
import { BAT_PALM_M } from '../../modes/baseballBat';
import { boneNode } from '../boneLookup';
import { scopeAllows, scopeForMode } from '../clipScope';
import { gateContainerRig } from '../rigNormalize';
import { buildBatStance, buildBatSwing, buildPitchOver, buildPitchSide } from './baseball';
import { BAT_ELBOW_ON, BAT_FIST_M, STANCE_LEAD, SWING_LEAD, SWING_REAR, turnAt } from './batArms';

const S2 = ['Left', 'Right'] as const, DEG = 180 / Math.PI;
const put = (on: 0 | 1 | null): void => { setFeelUser(on !== null); setFeelSession(null); setFeelOverride('anim.batElbowOn', on); };
afterAll(() => put(null));

interface Shot { fist: Vector3[]; wrist: Vector3[]; elbow: Vector3[]; way: number[][]; arm: Quaternion[] }
async function body(file: string) {
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); scene.metadata = { felModeId: 'derby' };
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public/models/candidates/${file}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, file); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0], n = (b: string) => boneNode(sk, b)!, bind = sk.bones.map((b) => b.getTransformNode()!).filter(Boolean).map((x) => ({ x, p: x.position.clone(), q: x.rotationQuaternion!.clone() }));
  let top = n('Hips') as TransformNode; while (top.parent) top = top.parent as TransformNode;
  const walk = (x: TransformNode): void => { x.computeWorldMatrix(true); for (const k of x.getChildTransformNodes(true)) walk(k); }, at = (b: string) => n(b).getAbsolutePosition().clone(), rest = () => { for (const b of bind) { b.x.position.copyFrom(b.p); b.x.rotationQuaternion!.copyFrom(b.q); } };
  walk(top); const inv = n('Spine2').getWorldMatrix().clone().invert(), right = at('RightArm').subtract(at('LeftArm')); right.y = 0; right.normalize(); const toe = at('LeftToeBase').subtract(at('LeftFoot')); let front = Vector3.Cross(right, Vector3.Up()).normalize(); if (Vector3.Dot(front, toe) < 0) front = front.scale(-1);
  const axes = [right, front].map((v) => Vector3.TransformNormal(v, inv));
  const build = (make: typeof buildBatStance, on: 0 | 1) => { put(on); rest(); walk(top); return make(scene, sk) as AnimationGroup; };
  const play = (g: AnimationGroup, sec: number): Shot => {
    rest(); const fps = g.targetedAnimations[0].animation.framePerSecond; for (const t of g.targetedAnimations) (t.target as Record<string, unknown>)[t.animation.targetProperty] = (t.animation.evaluate(g.from + Math.min(g.to - g.from, sec * fps)) as { clone(): unknown }).clone(); walk(top);
    const m = n('Spine2').getWorldMatrix(), ax = axes.map((v) => Vector3.TransformNormal(v, m).normalize());
    return {
      fist: S2.map((s) => { const w = at(`${s}Hand`); return w.add(w.subtract(at(`${s}ForeArm`)).normalize().scaleInPlace(BAT_PALM_M)); }), wrist: S2.map((s) => at(`${s}Hand`)), elbow: S2.map((s) => at(`${s}ForeArm`)),
      way: S2.map((s) => { const d = at(`${s}ForeArm`).subtract(at(`${s}Arm`)).normalize(); return [Vector3.Dot(d, ax[0]) * (s === 'Left' ? 1 : -1), Vector3.Dot(d, ax[1])]; }), arm: S2.map((s) => n(`${s}Arm`).rotationQuaternion!.clone()),
    };
  };
  return { build, play };
}
const keysOf = (g: AnimationGroup) => g.targetedAnimations.map((t) => [(t.target as TransformNode).name, t.animation.targetProperty, t.animation.getKeys().map((k) => [k.frame, ...(k.value as Quaternion).asArray()])] as const);

describe('the batter\'s elbows (anim.batElbowOn)', () => {
  it('ships on (owner, 2026-12-29), has its one row on the panel, and takes the same palm as the bat', () => {
    expect(BAT_ELBOW_ON).toBe(1); const r = FEEL_KNOBS.filter((k) => k.id === 'anim.batElbowOn'); expect(r).toHaveLength(1); expect(r[0].def).toBe(1); expect(BAT_FIST_M).toBe(BAT_PALM_M);
  });
  it('the swing starts from the stance\'s own elbow, and the turn never passes its own points', () => {
    expect(SWING_LEAD[0][1]).toBe(STANCE_LEAD[0][1]); expect(SWING_REAR[0][1]).toBe(0);
    for (const t of [SWING_LEAD, SWING_REAR]) { for (const [s, d] of t) expect(turnAt(t, s)).toBeCloseTo(d, 9); const lo = Math.min(...t.map((x) => x[1])), hi = Math.max(...t.map((x) => x[1])); for (let s = -0.1; s < 0.7; s += 0.003) { expect(turnAt(t, s)).toBeGreaterThanOrEqual(lo - 1e-9); expect(turnAt(t, s)).toBeLessThanOrEqual(hi + 1e-9); } }
  });
  it('no locked mode plays a batting clip', () => { for (const m of ['dunk', 'dunkduel', 'karate', 'physics_arena', 'physics_arena_3v3']) expect(scopeAllows(scopeForMode(m), 'baseball_stance'), m).toBe(false); });

  for (const file of ['fel-kit-male.glb', 'fel-kit-female.glb']) describe(file, () => {
    let b: Awaited<ReturnType<typeof body>>; beforeAll(async () => { b = await body(file); }, 60000);
    for (const [name, make, sec] of [['stance', buildBatStance, 1.2], ['swing', buildBatSwing, 0.55]] as const) it(`${name}: both fists to a hundredth of a millimetre where they were, only the upper arms' own tracks written`, () => {
      const off = b.build(make, 0), on = b.build(make, 1), a = keysOf(off), c = keysOf(on); expect(on.from).toBe(off.from); expect(on.to).toBe(off.to); expect(c.map((x) => x.slice(0, 2))).toEqual(a.map((x) => x.slice(0, 2)));
      const changed = a.filter((x, i) => JSON.stringify(x[2]) !== JSON.stringify(c[i][2])).map((x) => x[0].replace(/^mixamorig:?/, '')); expect(changed.sort()).toEqual(name === 'stance' ? ['LeftArm'] : ['LeftArm', 'RightArm']);
      let far = 0; for (let f = 0; f <= Math.round(sec * 60); f++) { const p = b.play(off, f / 60), q = b.play(on, f / 60); S2.forEach((_, i) => { far = Math.max(far, Vector3.Distance(p.fist[i], q.fist[i])); }); } expect(far).toBeLessThan(1e-5);
    });
    it('the stance: the lead arm goes forward, not through the chest (was 0.85 across and 0.02 forward); the rear arm is not touched', () => {
      const off = b.play(b.build(buildBatStance, 0), 0.6), on = b.play(b.build(buildBatStance, 1), 0.6);
      expect(off.way[0][0]).toBeGreaterThan(0.8); expect(off.way[0][1]).toBeLessThan(0.1); expect(on.way[0][0]).toBeLessThan(0.2); expect(on.way[0][1]).toBeGreaterThan(0.9); expect(on.arm[1].asArray()).toEqual(off.arm[1].asArray());
    });
    it('the swing: no arm turns faster than a real one can (30 degrees a drawn frame), and the contact is the same', () => {
      const g = b.build(buildBatSwing, 1); let last: Quaternion[] | null = null, top = 0; for (let f = 0; f <= 33; f++) { const s = b.play(g, f / 60); if (last) s.arm.forEach((q, i) => { top = Math.max(top, 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(q, last![i])))) * DEG); }); last = s.arm; } expect(top).toBeLessThan(30);
    });
    it('off, and in both pitches at either setting, nothing changes', () => {
      put(null); const plain = keysOf(b.build(buildBatSwing, 0)); expect(keysOf(b.build(buildBatSwing, 0))).toEqual(plain); for (const make of [buildPitchOver, buildPitchSide]) expect(keysOf(b.build(make, 1))).toEqual(keysOf(b.build(make, 0)));
    });
  });
});
