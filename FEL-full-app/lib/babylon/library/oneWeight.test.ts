// lane/workout-moves (2026-12-29): ONE WEIGHT IN BOTH HANDS, AND A BAR THAT LIES ON THE BODY. A goblet squat's bell sits between the hands (it was not drawn at all, so
// the hands cupped nothing); a front squat's bar lies on the shoulders and a Zercher squat's in the crooks of the elbows, wherever the fists are.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Scene, SceneLoader, Vector3, type AbstractMesh, type Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../anim/boneLookup';
import { buildExerciseClip } from '../anim/authored/exercise';
import { HOLD_CLIPS, holdOf } from '../anim/authored/exerciseHold';
import { gearFor, mountHeld, type HeldHandle } from './heldGear';

let scene: Scene, sk: Skeleton, held: HeldHandle | null;
beforeAll(async () => {
  scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/candidates/fel-kit-male.glb').toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop();
  sk = r.skeletons[0]; held = mountHeld(scene, { root: scene.rootNodes[0] as never, meshes: r.meshes as AbstractMesh[], skeleton: sk });
}, 60_000);

/** where the weight is, and the joints, at a share of the loop */
function shown(clip: string, gear: 'bar' | 'dumbbells' | 'kettlebells', u: number) {
  const g = buildExerciseClip(clip, scene, sk)!; g.start(false, 1, g.from, g.to, false); g.pause(); g.goToFrame(g.from + (g.to - g.from) * u);
  held!.show(clip, gear); scene.render();
  const roots = scene.meshes.filter((m) => m.name.startsWith('held_')), at = (b: string) => { const n = boneNode(sk, b)!; n.computeWorldMatrix(true); return n.getAbsolutePosition().clone(); };
  const out = { n: roots.length, where: roots[0]?.getAbsolutePosition().clone(), at: { LH: at('LeftHand'), RH: at('RightHand'), LA: at('LeftArm'), RA: at('RightArm'), LE: at('LeftForeArm'), RE: at('RightForeArm') } };
  g.stop(); g.dispose(); held!.show(null); return out;
}
const mid = (a: Vector3, b: Vector3) => a.add(b).scale(0.5);

describe('one weight in both hands', () => {
  it.each([['ex_squat_goblet', 'kettlebells'], ['ex_halo', 'kettlebells'], ['ex_kb_swing', 'kettlebells'], ['ex_kb_high_pull', 'kettlebells'], ['ex_pullover', 'dumbbells'], ['ex_squat_sumo', 'dumbbells'], ['ex_single_db_raise', 'dumbbells']] as const)('%s: one, between the hands, all the way through', (clip, gear) => {
    for (const u of [0, 0.25, 0.5, 0.75]) {
      const s = shown(clip, gear, u);
      expect(s.n, `${u}`).toBe(1);
      expect(Vector3.Distance(s.where!, mid(s.at.LH, s.at.RH)), `${u}`).toBeLessThan(0.24);
      expect(Math.abs(Vector3.Distance(s.where!, s.at.LH) - Vector3.Distance(s.where!, s.at.RH)), `${u}`).toBeLessThan(0.06);
    }
  });
  it('is drawn only when the exercise lists it', () => { expect(gearFor('ex_squat_goblet', ['kettlebell'])).toBe('kettlebells'); expect(gearFor('ex_squat_goblet', ['landmine'])).toBeNull(); expect(gearFor('ex_squat_goblet', [])).toBeNull(); });
});

describe('a bar on the body', () => {
  it('a front squat\'s bar lies on the shoulders, a Zercher squat\'s in the crooks of the elbows', () => {
    for (const u of [0, 0.4, 0.7]) {
      const f = shown('ex_squat_front', 'bar', u); expect(Vector3.Distance(f.where!, mid(f.at.LA, f.at.RA)), `front ${u}`).toBeLessThan(0.15);
      const z = shown('ex_zercher_squat', 'bar', u); expect(Vector3.Distance(z.where!, mid(z.at.LE, z.at.RE)), `zercher ${u}`).toBeLessThan(0.14);
    }
    expect(gearFor('ex_squat_front', ['dumbbell'])).toBeNull();
  });
  it('hands left as the loop keys them are the ones that turn, cup, or do not hold', () => {
    const keyed = HOLD_CLIPS.filter((c) => holdOf(c)!.asKeyed); expect(keyed).toContain('ex_zottman'); expect(keyed).not.toContain('ex_curl');
    for (const c of HOLD_CLIPS) if (holdOf(c)!.rest || holdOf(c)!.stands) expect(holdOf(c)!.asKeyed, c).toBe(true);
  });
});
