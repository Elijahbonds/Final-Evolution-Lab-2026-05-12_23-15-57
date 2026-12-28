// ANIM-WIRING (2026-12-28): the hand lets go of the deck over LET_GO_SEC, not in one frame (snowboard: the left arm turned 151 degrees at
// every landing out of a held grab). The real layer on the real hero, the deck under his feet, headless.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, MeshBuilder, NullEngine, Quaternion, Scene, SceneLoader, Vector3, type Skeleton, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { BoardTrickLayer, LET_GO_SEC } from './BoardTrickLayer';
import { SNOW_TRICKS } from '../core/BoardTricks';
import { boneNode } from './boneLookup';

let scene: Scene, sk: Skeleton, root: TransformNode;
beforeAll(async () => {
  const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
  sk = r.skeletons[0]; root = r.meshes[0];
}, 60_000);
describe('BoardTrickLayer: the grab ends', () => {
  it('a landing in the middle of a held grab eases both arms back, and ends exactly on the clip', () => {
    const board = MeshBuilder.CreateBox('deck', { width: 0.26, height: 0.03, depth: 0.9 }, scene);
    const layer = new BoardTrickLayer(scene, sk, root, board);
    const arms = ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm'].map((n) => boneNode(sk, n) as TransformNode);
    const clip = arms.map((n) => (n.rotationQuaternion ??= n.rotation.toQuaternion()).clone());
    const turn = (a: Quaternion, b: Quaternion) => (2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180) / Math.PI;
    let last = clip.map((q) => q.clone()), worst = 0;
    const frame = (airborne: boolean) => {
      layer.begin(); layer.apply(1 / 60, airborne); arms.forEach((n, i) => n.rotationQuaternion!.copyFrom(clip[i]));   // the clip writes its pose, as every frame
      scene.onAfterAnimationsObservable.notifyObservers(scene);
      worst = Math.max(...arms.map((n, i) => turn(n.rotationQuaternion!, last[i]))); last = arms.map((n) => n.rotationQuaternion!.clone());
    };
    layer.start(SNOW_TRICKS.find((t) => t.kind === 'air' && t.grab !== 'none')!);
    for (let i = 0; i < 30; i++) frame(true);
    const far = Math.max(...arms.map((n, i) => turn(n.rotationQuaternion!, clip[i]))); expect(far).toBeGreaterThan(40);   // the control: the grab moved an arm
    let step = 0; for (let i = 0; i < Math.ceil(LET_GO_SEC * 60) + 2; i++) { frame(false); step = Math.max(step, worst); }
    expect(step).toBeLessThan(far * 0.35);
    arms.forEach((n, i) => expect(turn(n.rotationQuaternion!, clip[i])).toBeLessThan(0.5));
    layer.dispose();
  });
});
