// lane/bat-elbow: the batter's hands closed on the handle (anim.batHandsOn), and a bat that comes round instead of flipping (anim.batEndOn).
import { readFileSync } from 'node:fs';
import { FreeCamera, MeshBuilder, NullEngine, Quaternion, Scene, SceneLoader, TransformNode, Vector3, VertexBuffer, type AnimationGroup, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { FEEL_KNOBS } from '../../feel-panel/knobs';
import { BAT_LEN, endPull, placeTwoHandBat, batBones } from '../modes/baseballBat';
import type { SpawnedCharacter } from '../core/CharacterLibrary';
import { BAT_SWING_SEC, batLineAt, buildBatStance, buildBatSwing } from './authored/baseball';
import { FIST_AT, GRIP_SLANT, SLIDE, gripAxes, pointsAway, slideFor, type BatHands } from './batHands';
import { boneNode } from './boneLookup';
import { gateContainerRig } from './rigNormalize';

const DEG = 180 / Math.PI, angle = (a: Vector3, b: Vector3) => Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(a, b)))) * DEG;
const set = (end: number | null, hands: number | null) => { setFeelUser(end !== null); setFeelSession(null); setFeelOverride('anim.batEndOn', end); setFeelOverride('anim.batHandsOn', hands); };

interface Frame { bat: number[]; dir: Vector3; bones: number[]; drawn: number[]; seen: ReturnType<BatHands['seen']>; turns: Quaternion[] }
interface Rig { play(clip: 'stance' | 'swing'): Frame[]; body: Mesh }
async function rig(file: string): Promise<Rig> {
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); scene.metadata = { felModeId: 'baseball' };
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public/models/${file}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, file); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const body = c.meshes.find((m) => m.name === 'Body') as Mesh, sk = body.skeleton!, all = sk.bones.map((b) => b.getTransformNode()!).filter(Boolean), bind = all.map((x) => ({ x, p: x.position.clone(), q: x.rotationQuaternion!.clone() }));
  let top = all[0]; while (top.parent) top = top.parent as TransformNode; const walk = (x: TransformNode): void => { x.computeWorldMatrix(true); for (const k of x.getChildTransformNodes(true)) walk(k); };
  const groups = { stance: buildBatStance(scene, sk)!, swing: buildBatSwing(scene, sk)! } as Record<string, AnimationGroup>, arms = ['LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand'].map((b) => boneNode(sk, b)!);
  return {
    body,
    play(clip) {
      for (const b of bind) { b.x.position.copyFrom(b.p); b.x.rotationQuaternion!.copyFrom(b.q); } walk(top);
      let sec: number | null = null; const bat = MeshBuilder.CreateCylinder('t_bat', { height: BAT_LEN }, scene); bat.rotationQuaternion = new Quaternion(); const at = new TransformNode('t_root', scene);
      const seat = (g: AnimationGroup, f: number) => { const fps = g.targetedAnimations[0].animation.framePerSecond, len = (g.to - g.from) / fps; for (const t of g.targetedAnimations) (t.target as Record<string, unknown>)[t.animation.targetProperty] = (t.animation.evaluate(g.from + Math.min(len, f / 60) * fps) as { clone(): unknown }).clone(); walk(top); };
      const obs = placeTwoHandBat(scene, at, batBones({ skeleton: sk } as unknown as SpawnedCharacter)!, bat, () => sec), out: Frame[] = [], one = (g: AnimationGroup, f: number) => {
        seat(g, f); const before = all.flatMap((x) => x.rotationQuaternion!.asArray()); scene.onBeforeRenderObservable.notifyObservers(scene); walk(top);
        const drawn = all.flatMap((x) => x.rotationQuaternion!.asArray()), turns = arms.map((x) => { const q = new Quaternion(); x.getWorldMatrix().decompose(undefined, q); return q; }), seen = (scene.metadata.batHands as BatHands | undefined)?.seen() ?? [];
        scene.onAfterRenderObservable.notifyObservers(scene); expect(all.flatMap((x) => x.rotationQuaternion!.asArray())).toEqual(before);   // whatever was drawn, the clip's own pose is back
        return { bat: [...bat.position.asArray(), ...bat.rotationQuaternion!.asArray()], dir: Vector3.Up().rotateByQuaternionToRef(bat.rotationQuaternion!, new Vector3()), bones: before, drawn, seen, turns };
      };
      one(groups.stance, 0);   // the side is read on the stance
      for (let f = 0; f <= (clip === 'swing' ? 33 : 12); f++) { sec = clip === 'swing' ? f / 60 : null; out.push(one(groups[clip], f)); }
      scene.onBeforeRenderObservable.remove(obs); (scene.metadata.batHands as BatHands | undefined)?.dispose(); delete scene.metadata.batHands; bat.dispose(); return out;
    },
  };
}

describe('the bat at the end of the swing (anim.batEndOn)', () => {
  it('ships on (owner, 2026-12-29), and off is the pull as it was', () => {
    expect(FEEL_KNOBS.find((k) => k.id === 'anim.batEndOn')?.def).toBe(1); expect(FEEL_KNOBS.find((k) => k.id === 'anim.batHandsOn')?.def).toBe(1);
    for (const sec of [null, 0, 0.13, 0.3, 0.55, 0.8]) for (const c of [-1, -0.1, 0, 0.4]) expect(endPull(sec, c, false)).toBe(1);
  });
  it('on: nothing changes in the stance nor from before contact to the follow-through', () => {
    expect(endPull(null, 0, true)).toBe(1); for (let t = 0.24; t <= 0.42; t += 0.01) expect(endPull(t, 0, true)).toBe(1); expect(endPull(0.9, 0, true)).toBeCloseTo(1, 9);
  });
  it('where the fists stand square to the authored line there is no pull left to turn over, and it goes and comes without a step', () => {
    expect(endPull(0.55, 0, true)).toBe(0); expect(endPull(0.55, 0.8, true)).toBe(1); expect(endPull(0.55, 1e-6, true)).toBeCloseTo(endPull(0.55, -1e-6, true), 9);
    for (let t = 0; t < 0.95; t += 0.001) expect(Math.abs(endPull(t + 0.001, 0, true) - endPull(t, 0, true))).toBeLessThan(0.04);
  });
});

describe('the sums of a grip', () => {
  const up = Vector3.Up(), fist = new Vector3(0.3, 1.2, 0.3), elbow = new Vector3(0, 1.1, 0);
  it('the hand points away from the elbow, square to the handle, the thumb to the barrel', () => {
    const flat = pointsAway(up, elbow, fist, null, 1), g = gripAxes(up, flat, elbow, fist);
    expect(Vector3.Dot(flat, up)).toBeCloseTo(0, 6); expect(Vector3.Dot(flat, fist.subtract(elbow))).toBeGreaterThan(0.4); expect(Vector3.Dot(g.along, g.thumb)).toBeCloseTo(0, 6);
    expect(angle(g.thumb, up)).toBeLessThanOrEqual(GRIP_SLANT.shape + GRIP_SLANT.give);
  });
  it('a forearm along the bat says nothing: the hand keeps the way it had', () => {
    const last = Vector3.Right(), flat = pointsAway(up, new Vector3(0, 0.9, 0), new Vector3(1e-4, 1.2, -2e-4), last, 0.3); expect(angle(flat, last)).toBeLessThan(1);
  });
  it('fists slide up the handle only as far as an arm needs, and never past the limit', () => {
    const sh = Vector3.Zero(); expect(slideFor(sh, new Vector3(0, -0.4, 0), up, 0.5)).toBe(0); expect(slideFor(sh, new Vector3(0, -0.55, 0), up, 0.5)).toBeCloseTo(0.05, 6); expect(slideFor(sh, new Vector3(0, -2, 0), up, 0.5)).toBe(SLIDE);
  });
});

describe.each(['candidates/fel-kit-male.glb', 'candidates/fel-kit-female.glb'])('%s', (file) => {
  let r: Rig, off: Frame[], end: Frame[], on: Frame[], still: Frame[], shape: Float32Array;
  beforeAll(async () => {
    r = await rig(file); shape = Float32Array.from(r.body.getVerticesData(VertexBuffer.PositionKind)!); set(0, 0); off = r.play('swing'); set(1, 0); end = r.play('swing'); set(1, 1); on = r.play('swing'); still = r.play('stance'); set(null, null);
  }, 60_000);
  afterAll(() => set(null, null));
  it('off: the bones and the hands are the clip\'s', () => { for (const f of [...off, ...end]) expect(f.drawn).toEqual(f.bones); expect(off.every((f) => !f.seen.length)).toBe(true); });
  it('the bat is where it is without the hands, to the bit, and through the zone where it is today', () => {
    on.forEach((f, i) => expect(f.bat).toEqual(end[i].bat)); for (let i = 15; i <= 25; i++) expect(end[i].bat).toEqual(off[i].bat);
  });
  it('the barrel crosses at the launch without a jump', () => {
    const most = (x: Frame[]) => Math.max(...x.slice(1, 15).map((f, i) => angle(f.dir, x[i].dir))); expect(most(off)).toBeGreaterThan(28); expect(most(end)).toBeLessThan(25);
  });
  it('both fists are on the handle, one above the other', () => {
    for (const f of still) for (const s of f.seen) { expect(s.off).toBeLessThan(0.003); expect(Math.abs(s.slip)).toBeLessThan(0.003); expect(s.bend).toBeLessThan(45); }
    for (const f of on) { expect(f.seen.length).toBe(2); expect(f.seen[1].off).toBeLessThan(0.003); expect(Math.abs(f.seen[1].slip)).toBeLessThan(0.003); expect(f.seen[0].off).toBeLessThan(0.012); }
    // the lead arm is straight at contact and the clip holds the bat a little further out than it reaches: his fist hangs lower for those frames, still on the handle's line
    expect(Math.min(...on.map((f) => f.seen[0].slip))).toBeGreaterThan(-0.07); expect(FIST_AT.rear - FIST_AT.lead).toBeCloseTo(0.09, 6);
  });
  it('no arm or hand turns 35 degrees in a frame', () => {
    let most = 0; for (let i = 1; i < on.length; i++) on[i].turns.forEach((q, k) => { const d = Math.abs(Quaternion.Dot(q, on[i - 1].turns[k])); most = Math.max(most, 2 * Math.acos(Math.min(1, d)) * DEG); }); expect(most).toBeLessThan(35);
  });
  it('the fingers close, and only the hands move; let go, the body is as it was', () => {
    const now = r.body.getVerticesData(VertexBuffer.PositionKind)!; let same = 0; for (let i = 0; i < now.length; i++) same = Math.max(same, Math.abs(now[i] - shape[i])); expect(same).toBeLessThan(1e-6);
  });
});

it('the authored line is not touched', () => { expect(batLineAt(BAT_SWING_SEC)[2]).toBeCloseTo(-0.923, 2); });
