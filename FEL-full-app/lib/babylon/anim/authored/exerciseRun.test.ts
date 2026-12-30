// The running steps of the sprint start and the two stops (exerciseSignature.ts stepDown / stepOff): the arm in front is the one across from the leg in
// front, and the foot that pushes stays on its spot until it leaves the floor.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../boneLookup';
import { buildExerciseClip } from './exercise';

let scene: Scene, sk: Skeleton;
beforeAll(async () => {
  scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop();
  sk = r.skeletons[0];
}, 60_000);

const RUNS = ['ex_two_point_start', 'ex_decel_stick', 'ex_jump_stop'];
type Row = Record<'Hips' | 'LeftHand' | 'RightHand' | 'LeftFoot' | 'RightFoot', Vector3>;
function read(clip: string): Row[] {
  const bind = sk.bones.map((b) => b.getTransformNode()).filter((n) => !!n).map((n) => ({ n: n!, p: n!.position.clone(), q: (n!.rotationQuaternion ?? Quaternion.Identity()).clone() }));
  const g = buildExerciseClip(clip, scene, sk)!; g.start(false, 1, g.from, g.to, false); g.pause();   // (left playing, a stalled machine moves the pose on past the frame asked for)
  const out: Row[] = [];
  for (let f = g.from; f <= g.to; f++) {
    g.goToFrame(f); scene.render();
    out.push(Object.fromEntries((['Hips', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'] as const).map((b) => { const n = boneNode(sk, b)!; n.computeWorldMatrix(true); return [b, n.getAbsolutePosition().clone()]; })) as Row);
  }
  g.stop(); g.dispose(); for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion = q; }
  return out;
}

describe('the running steps', () => {
  it.each(RUNS)('%s: whenever the feet are a long step apart, the hand in front is across from the foot in front', (clip) => {
    const rows = read(clip);
    let run = 0; const wrong: number[] = [];
    rows.forEach((r, f) => {
      const next = rows[Math.min(rows.length - 1, f + 1)], prev = rows[Math.max(0, f - 1)];
      const forward = (next.Hips.z - prev.Hips.z) * 15, feet = r.LeftFoot.z - r.RightFoot.z, hands = r.LeftHand.z - r.RightHand.z;
      if (forward < 1 || Math.abs(feet) < 0.35 || Math.abs(hands) < 0.12) return;   // running, a long step, the arms apart
      run++; if (Math.sign(feet) === Math.sign(hands)) wrong.push(f);
    });
    expect(run, 'the loop runs').toBeGreaterThan(3);
    expect(wrong).toEqual([]);
  });
});
