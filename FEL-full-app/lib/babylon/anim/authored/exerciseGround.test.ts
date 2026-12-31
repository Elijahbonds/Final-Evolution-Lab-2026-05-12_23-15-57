// lane/workout-moves (2026-12-29): what stands on the floor stands ON it, and is picked up before it travels. The crawls and the backward
// sled walks slid on the spot, and the lifters came up out of a split with both feet dragging in at once.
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

const flat = (v: Vector3) => new Vector3(v.x, 0, v.z);

describe('what stands on the floor', () => {
  it.each(['ex_bear_crawl', 'ex_leopard_crawl', 'ex_crab_walk', 'ex_sled_drag_back', 'ex_sled_overhead_back'])('%s travels out and back', (clip) => {
    const rows = film(clip, (b) => ({ hips: b('Hips').at, L: b('LeftFoot').at, R: b('RightFoot').at }));
    for (const k of ['hips', 'L', 'R'] as const) {
      expect(Math.max(...rows.map((r) => Vector3.Distance(flat(r[k]), flat(rows[0][k])))), k).toBeGreaterThan(0.2);
      expect(Vector3.Distance(flat(rows[rows.length - 1][k]), flat(rows[0][k])), `${k} home`).toBeLessThan(0.05);
    }
  });

  it.each(['ex_bb_split_clean', 'ex_bb_split_snatch', 'ex_bb_clean_jerk', 'ex_kb_split_jerk_one', 'ex_kb_split_snatch_one'])('%s: coming up out of the split, one foot is always planted', (clip) => {
    const rows = film(clip, (b) => ({ L: b('LeftFoot').at, R: b('RightFoot').at }));
    const apart = rows.map((r) => Vector3.Distance(flat(r.L), flat(r.R))), deep = Math.max(...apart), last = apart.lastIndexOf(apart.filter((d) => d > deep - 0.02).pop()!);
    const end = apart.findIndex((d, i) => i > last && d < apart[0] + 0.03);
    expect(end).toBeGreaterThan(last + 5);
    for (let i = last + 1; i <= end; i++) {
      const go = (k: 'L' | 'R') => Vector3.Distance(flat(rows[i][k]), flat(rows[i - 1][k]));
      expect(Math.min(go('L'), go('R')), `step ${i}`).toBeLessThan(0.02);
    }
  });
});
