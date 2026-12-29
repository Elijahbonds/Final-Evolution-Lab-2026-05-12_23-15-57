// lane/motion-dunks: THE ONE-HAND HANG on the finished player, spawned as a match spawns him, over the clip the contest holds him in.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LoadAssetContainerAsync, NullEngine, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { registerAuthoredClips } from '../anim/authored';
import { CAPTURED_MOVES } from '../anim/authored/capturedMoves';
import { bareBoneName } from '../anim/boneLookup';
import { CharacterAnimator } from '../anim/CharacterAnimator';
import { readyOwnMoves } from '../anim/ownMoves';
import { gateContainerRig } from '../anim/rigNormalize';
import { BETWEEN_LEGS, wholeBody, type WholeBody } from './WholeDunk';

describe.each(['fel-hero.glb', 'players/hero-one/hero-one.glb'])('hanging by one hand: %s', (file) => {
  let scene: Scene, sk: Skeleton, body: WholeBody, flush: AnimationGroup; const at = (b: string): Vector3 => node(b).getAbsolutePosition(), node = (b: string): TransformNode => sk.bones.map((x) => x.getTransformNode()!).find((n) => bareBoneName(n.name) === b)!;
  beforeAll(async () => {
    await readyOwnMoves(true); scene = new Scene(new NullEngine()); scene.metadata = { felModeId: 'basketball_dunk' };
    const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(process.cwd(), 'public/models', file)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
    gateContainerRig(c, file); const inst = c.instantiateModelsToScene((n) => `${n}_c86`, false, { doNotInstantiate: true }); sk = inst.skeletons[0];
    const root = inst.rootNodes[0] as TransformNode; root.rotationQuaternion = null; root.rotation.set(0, Math.PI, 0); root.position.y = 1.1;
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.captureMovesOn', 2);
    const an = new CharacterAnimator(scene, []); registerAuthoredClips(an, scene, sk, undefined, (n) => n === 'dunk_flush_one' || n === BETWEEN_LEGS.clip); const g = (an as unknown as { groups: Map<string, AnimationGroup> }).groups;
    flush = g.get('dunk_flush_one')!; body = wholeBody(sk, BETWEEN_LEGS, CAPTURED_MOVES[BETWEEN_LEGS.clip], g.get(BETWEEN_LEGS.clip)!)!;
  }, 120_000);
  afterAll(() => { resetFeelOverride('anim.captureMovesOn'); scene?.dispose(); });
  const pose = (sec: number): void => { body.restore(); for (const t of flush.targetedAnimations) (t.target as unknown as Record<string, unknown>)[t.animation.targetProperty] = (t.animation.evaluate(Math.min(flush.to, flush.from + sec * t.animation.framePerSecond)) as Quaternion).clone(); const r = (n: TransformNode): void => { n.computeWorldMatrix(true); n.getChildTransformNodes(true).forEach(r); }; r(node('Hips').parent as TransformNode); };
  it.each([['Left', 'Right'], ['Right', 'Left']] as const)('by the %s hand: that shoulder is the higher one, his head is off the net, his hips hang under the grip, and he still faces the same way', (own, free) => {
    for (const up of [Vector3.Up(), new Vector3(0.2, 1, 0).normalize()]) for (const sec of [0.15, 0.3, 0.6]) {
      pose(sec); const was = at(`${own}Shoulder`).subtract(at(`${free}Shoulder`)), before = node('Hips').rotationQuaternion!.clone(); body.hang(1, own, up);
      const S = at(`${own}Arm`), F = at(`${free}Arm`), H = at('Head'), hips = at('Hips'), h = (p: Vector3) => Vector3.Dot(p.subtract(S), up), side = (p: Vector3) => p.subtract(S).subtract(up.scale(h(p))).length();
      expect(-h(F), `${sec}: the free shoulder is under the other (m)`).toBeGreaterThan(0.06); expect(-h(F)).toBeLessThan(0.27);
      expect(h(H), `${sec}: the head over that shoulder (m)`).toBeLessThan(0.09); expect(side(H)).toBeGreaterThan(0.1);
      expect(side(hips), `${sec}: the hips off the line of the grip (m)`).toBeLessThan(0.13); expect(h(hips)).toBeLessThan(-0.45);
      const now = at(`${own}Shoulder`).subtract(at(`${free}Shoulder`)); was.y = now.y = 0; expect(Vector3.Dot(was.normalize(), now.normalize())).toBeGreaterThan(0.93);
      for (const s of ['Left', 'Right']) { const d = at(`${s}Leg`).subtract(at(`${s}UpLeg`)).normalize(); expect(Math.acos(-Vector3.Dot(d, up)) * 57.3).toBeLessThan(20); }
      body.restore(); expect(Math.abs(Quaternion.Dot(before, node('Hips').rotationQuaternion!))).toBeCloseTo(1, 6);
    }
  });
  it('the head leans off a post he passes, and nothing under the neck moves', () => {
    for (const dx of [0.3, -0.3]) { pose(0.3); const H = at('Head').clone(), neck = at('Neck').clone(), arm = at('LeftHand').clone(), post = new Vector3(neck.x + dx, 0, neck.z); body.headAside(0.14, post); const gone = at('Head').subtract(H);
      expect(-gone.x * Math.sign(dx) / H.subtract(neck).length(), 'rad, away from the post').toBeGreaterThan(0.1); expect(Math.abs(gone.z)).toBeLessThan(0.01); expect(at('Neck').subtract(neck).length()).toBeLessThan(1e-6); expect(at('LeftHand').subtract(arm).length()).toBeLessThan(1e-6); }
  });
  it('nothing at 0, and no step on the way in', () => {
    pose(0.3); const a = at('LeftArm').clone(); body.hang(0, 'Left', Vector3.Up()); expect(at('LeftArm').subtract(a).length()).toBeLessThan(1e-6);
    let last = a; for (let k = 0.02; k <= 1.0001; k += 0.02) { pose(0.3); body.hang(k, 'Left', Vector3.Up()); const p = at('LeftArm').clone(); expect(p.subtract(last).length()).toBeLessThan(0.02); last = p; body.restore(); }
  });
});
