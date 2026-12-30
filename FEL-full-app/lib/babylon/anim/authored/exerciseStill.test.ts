// lane/workout-moves (2026-12-29): A LIFT MOVES. The form and motion checks read slides, sinks and jumps, and a body that stands dead still has none: the yoke
// carry never took a step (the bar pose's hand bones replaced the leg bones) and the two seated bar wrist curls held their wrists straight, and both checks
// called them clean. The carries must walk, and a wrist curl must bend the wrist. (Every loop at once: scripts/probes/workout-moves/still.ts.)
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3, type Skeleton } from '@babylonjs/core';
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

function film<T>(clip: string, look: (bone: (name: string) => { at: Vector3; turn: Quaternion }) => T): T[] {
  const g = buildExerciseClip(clip, scene, sk)!; g.start(false, 1, g.from, g.to, false); g.pause();   // (paused: left playing, a busy machine moves the pose on past the frame asked for)
  const out: T[] = [];
  for (let f = g.from; f <= g.to; f += 2) {
    g.goToFrame(f); scene.render();
    out.push(look((name) => { const n = boneNode(sk, name)!; n.computeWorldMatrix(true); return { at: n.getAbsolutePosition().clone(), turn: n.rotationQuaternion!.clone() }; }));
  }
  g.stop(); g.dispose(); return out;
}

describe('a lift moves', () => {
  it.each(['ex_carry', 'ex_carry_rack', 'ex_carry_overhead', 'ex_carry_suitcase', 'ex_carry_goblet', 'ex_carry_hug', 'ex_carry_yoke'])('%s walks: both feet travel, each one lifted, never both at once', (clip) => {
    const rows = film(clip, (b) => ({ hips: b('Hips').at, L: b('LeftFoot').at, R: b('RightFoot').at }));
    const far = (k: 'hips' | 'L' | 'R') => Math.max(...rows.map((r) => Vector3.Distance(new Vector3(r[k].x, 0, r[k].z), new Vector3(rows[0][k].x, 0, rows[0][k].z))));
    for (const k of ['hips', 'L', 'R'] as const) expect(far(k), k).toBeGreaterThan(0.8);
    const up = (k: 'L' | 'R', i: number) => rows[i][k].y - rows[0][k].y > 0.04;
    expect(rows.some((_, i) => up('L', i)) && rows.some((_, i) => up('R', i))).toBe(true);
    expect(rows.filter((_, i) => up('L', i) && up('R', i)).length).toBe(0);
  });

  it.each(['ex_wrist_curl', 'ex_wrist_curl_down', 'ex_wrist_curl_one', 'ex_wrist_curl_one_down', 'ex_wrist_curl_bench', 'ex_wrist_curl_bench_down', 'ex_wrist_curl_behind'])('%s bends the wrist at least 60 degrees', (clip) => {
    const rows = film(clip, (b) => b('RightHand').turn), deg = (a: Quaternion, b: Quaternion) => (2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180) / Math.PI;
    expect(Math.max(...rows.map((q) => deg(q, rows[0])))).toBeGreaterThan(60);
  });
});
