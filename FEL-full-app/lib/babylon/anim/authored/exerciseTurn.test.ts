// The shuttle and the slide-run-slide run ACROSS the room (exerciseFamilies12.ts runAcross): the arms turn with the body, so there too the arm in front is
// the one across from the leg in front, on the line the body runs along.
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

const RUNS = ['ex_shuttle_5105', 'ex_slide_run_slide'];
type Row = Record<'Hips' | 'LeftHand' | 'RightHand' | 'LeftFoot' | 'RightFoot' | 'LeftUpLeg' | 'RightUpLeg', Vector3>;
function read(clip: string): Row[] {
  const bind = sk.bones.map((b) => b.getTransformNode()).filter((n) => !!n).map((n) => ({ n: n!, p: n!.position.clone(), q: (n!.rotationQuaternion ?? Quaternion.Identity()).clone() }));
  const g = buildExerciseClip(clip, scene, sk)!; g.start(false, 1, g.from, g.to, false); g.pause();   // (left playing, a stalled machine moves the pose on past the frame asked for)
  const out: Row[] = [];
  for (let f = g.from; f <= g.to; f++) {
    g.goToFrame(f); scene.render();
    out.push(Object.fromEntries((['Hips', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftUpLeg', 'RightUpLeg'] as const).map((b) => { const n = boneNode(sk, b)!; n.computeWorldMatrix(true); return [b, n.getAbsolutePosition().clone()]; })) as Row);
  }
  g.stop(); g.dispose(); for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion = q; }
  return out;
}

describe('running across the room', () => {
  it.each(RUNS)('%s: whenever the feet are a step apart, the hand in front is across from the foot in front', (clip) => {
    const rows = read(clip);
    let run = 0; const wrong: number[] = [];
    // side-on to the camera: the hips' own line across the body runs along z
    const faces = (f: number): boolean => { const h = rows[f].LeftUpLeg.subtract(rows[f].RightUpLeg); return Math.abs(h.z) > 0.85 * Math.hypot(h.x, h.z); };
    rows.forEach((r, f) => {
      const next = rows[Math.min(rows.length - 1, f + 1)], prev = rows[Math.max(0, f - 1)];
      const v = (next.Hips.x - prev.Hips.x) * 15, d = Math.sign(v), forward = Math.abs(v), feet = (r.LeftFoot.x - r.RightFoot.x) * d, hands = (r.LeftHand.x - r.RightHand.x) * d;
      if (!faces(f) || forward < 1 || Math.abs(feet) < 0.2 || Math.abs(hands) < 0.12) return;   // running, a step, the arms apart
      run++; if (Math.sign(feet) === Math.sign(hands)) wrong.push(f);
    });
    expect(run, 'the loop runs').toBeGreaterThan(4);
    expect(wrong).toEqual([]);
  });
});
