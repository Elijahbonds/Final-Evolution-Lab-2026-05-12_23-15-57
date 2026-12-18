// MOVEMENT DEPTH (2026-12-17): the runner's gears, air and landings, read off the posed hero.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../boneLookup';
import { buildBaseClips } from './baseClips';
import { GEAR_CLIPS } from '../runGears';
import { MOVE_AIR_CLIPS } from './moveAir';

let scene: Scene; let sk: Skeleton; const clips = new Map<string, AnimationGroup>();
const bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>();
const reset = () => { for (const g of scene.animationGroups) g.stop(); for (const [n, t] of bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); } };
beforeAll(async () => {
  scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync(process.env.FEL_HERO_GLB ?? 'public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop();
  sk = r.skeletons[0];
  for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
  for (const [name, build] of MOVE_AIR_CLIPS) { reset(); clips.set(name, build(scene, sk)!); }
  reset(); for (const g of buildBaseClips(scene, sk)) if (/^(run|walk)/.test(g.name)) clips.set(g.name.replace(/_c\d+$/, ''), g);
}, 120_000);

const pos = (n: string) => { const b = boneNode(sk, n)!; b.computeWorldMatrix(true); return b.getAbsolutePosition().clone(); };
function at(name: string, u: number): void { const g = clips.get(name)!; reset(); g.start(false, 1, g.from, g.to, false); g.goToFrame(g.from + (g.to - g.from) * u); scene.render(); }
const elbow = (s: string) => {
  const E = pos(`${s}ForeArm`), a = pos(`${s}Arm`).subtract(E).normalize(), b = pos(`${s}Hand`).subtract(E).normalize();
  return (Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(a, b)))) * 180) / Math.PI;
};
const ahead = () => Math.sign(pos('LeftToeBase').z - pos('LeftFoot').z) || 1;
const shape = (name: string, u: number) => {
  at(name, u); const f = ahead(), h = pos('Hips'), rel = (n: string) => { const p = pos(n); return { y: p.y, z: (p.z - h.z) * f, x: p.x - h.x }; };
  return { hips: h.y, lf: rel('LeftFoot'), rf: rel('RightFoot'), lh: rel('LeftHand'), rh: rel('RightHand'), head: pos('Head').y, le: elbow('Left'), re: elbow('Right') };
};
/** A gait's own ground speed (m/s): how fast the planted foot (within 3 cm of its lowest) goes back under the hips. */
function strideMps(name: string): number {
  const g = clips.get(name)!, sec = (g.to - g.from) / 30, N = 60, xs: number[] = [];
  const rows = Array.from({ length: N + 1 }, (_, i) => shape(name, i / N)); const low = Math.min(...rows.map((r) => r.lf.y));
  for (let i = 1; i <= N; i++) if (rows[i].lf.y < low + 0.03 && rows[i - 1].lf.y < low + 0.03) xs.push(((rows[i - 1].lf.z - rows[i].lf.z) * N) / sec);
  return xs.reduce((p, c) => p + c, 0) / xs.length;
}

describe('the runner\'s clips', () => {
  it('each gear covers the ground it is paced against (runGears)', () => {
    for (const g of ['jog', 'run', 'sprint'] as const) expect(strideMps(GEAR_CLIPS[g].clip) / GEAR_CLIPS[g].mps, g).toBeCloseTo(1, 1);
    expect(strideMps('run')).toBeGreaterThan(4.3); expect(strideMps('run')).toBeLessThan(5.6);   // the control: LocoBus's sweep says 4.8
  });
  it('a running arm is bent near a right angle and swings against its leg, wider the faster it goes', () => {
    const swing = (n: string) => { const r = Array.from({ length: 13 }, (_, i) => shape(n, i / 12)); for (const s of r) { expect(s.le).toBeGreaterThan(80); expect(s.le).toBeLessThan(115); } return Math.max(...r.map((s) => s.lh.z)) - Math.min(...r.map((s) => s.lh.z)); };
    expect(swing('freerun_sprint')).toBeGreaterThan(swing('freerun_jog') * 1.2);
    const s = shape('freerun_run', 0.25); expect(s.lf.z).toBeGreaterThan(s.rf.z); expect(s.rh.z).toBeGreaterThan(s.lh.z);
  });
  it('no air shape curls up: the chest stays up and the feet stay away from the hands', () => {
    for (const n of ['rise', 'leap', 'fall', 'drop', 'kick', 'twist', 'star']) for (const u of [0, 0.5]) {
      const s = shape(`freerun_${n}`, u);
      expect(s.head - s.hips, n).toBeGreaterThan(0.5);
      for (const [h, f] of [[s.lh, s.lf], [s.rh, s.rf]]) expect(Math.hypot(h.x - f.x, h.y - f.y, h.z - f.z), n).toBeGreaterThan(0.45);
    }
  });
  it('a heavy landing goes far lower than a light one, and both stand back up', () => {
    const low = (n: string) => Math.min(...[0.1, 0.2, 0.3, 0.4, 0.5].map((u) => shape(n, u).hips));
    expect(low('freerun_land_heavy')).toBeLessThan(low('freerun_land_light') - 0.25);
    for (const n of ['freerun_land_light', 'freerun_land_heavy']) expect(shape(n, 1).hips).toBeGreaterThan(0.9);
  });
});
