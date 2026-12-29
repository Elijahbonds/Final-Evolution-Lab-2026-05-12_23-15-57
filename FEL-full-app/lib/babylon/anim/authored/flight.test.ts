// lane/travel (2026-12-28): the flying body's shapes, read off the posed hero (moveAir.test.ts's own bench).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../boneLookup';
import { FLIGHT_CLIPS } from './flight';

let scene: Scene; let sk: Skeleton; const clips = new Map<string, AnimationGroup>();
const bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>();
const reset = () => { for (const g of scene.animationGroups) g.stop(); for (const [n, t] of bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); } };
beforeAll(async () => {
  scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync(process.env.FEL_HERO_GLB ?? 'public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop();
  sk = r.skeletons[0];
  for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
  scene.render(); facing = Math.sign(pos('LeftToeBase').z - pos('LeftFoot').z) || 1;
  for (const [name, build] of FLIGHT_CLIPS) { reset(); clips.set(name, build(scene, sk)!); }
}, 120_000);

const pos = (n: string) => { const b = boneNode(sk, n)!; b.computeWorldMatrix(true); return b.getAbsolutePosition().clone(); };
function at(name: string, u: number): void { const g = clips.get(name)!; reset(); g.start(false, 1, g.from, g.to, false); g.goToFrame(g.from + (g.to - g.from) * u); scene.render(); }
const elbow = (s: string) => {
  const E = pos(`${s}ForeArm`), a = pos(`${s}Arm`).subtract(E).normalize(), b = pos(`${s}Hand`).subtract(E).normalize();
  return (Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(a, b)))) * 180) / Math.PI;
};
/** Which way he faces, off the standing body: these shapes point their toes, so a toe says nothing here. */
let facing = 0;
const ahead = () => facing;
const shape = (name: string, u: number) => {
  at(name, u); const f = ahead(), h = pos('Hips'), rel = (n: string) => { const p = pos(n); return { y: p.y, z: (p.z - h.z) * f, x: p.x - h.x }; };
  return { hips: h.y, lf: rel('LeftFoot'), rf: rel('RightFoot'), lh: rel('LeftHand'), rh: rel('RightHand'), head: pos('Head').y, le: elbow('Left'), re: elbow('Right') };
};
const NAMES = ['hover', 'cruise', 'bank_left', 'bank_right'].map((n) => `freerun_fly_${n}`);

describe('the flying body', () => {
  it('each loop closes, and no part of it moves faster than a body at ease (no pop)', () => {
    for (const n of NAMES) {
      const g = clips.get(n)!, sec = (g.to - g.from) / 30, N = 48;
      at(n, 0); const parts = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'Head']; const a = parts.map(pos);
      at(n, 1); parts.forEach((p, i) => expect(Vector3.Distance(pos(p), a[i]), `${n} ${p}`).toBeLessThan(0.005));
      let prev = a;
      for (let k = 1; k <= N; k++) { at(n, k / N); const now = parts.map(pos); now.forEach((p, i) => expect(Vector3.Distance(p, prev[i]) / (sec / N), `${n} ${parts[i]}`).toBeLessThan(0.6)); prev = now; }
    }
  });
  it('no knee or elbow bends the wrong way or locks; the hands stay out of the body and apart from the feet', () => {
    for (const n of NAMES) for (const u of [0, 0.25, 0.5]) {
      const s = shape(n, u);
      for (const e of [s.le, s.re]) { expect(e, n).toBeGreaterThan(100); expect(e, n).toBeLessThan(178); }
      for (const h of [s.lh, s.rh]) expect(Math.hypot(h.x, h.z), n).toBeGreaterThan(0.2);
      for (const k of ['Left', 'Right']) { const K = pos(`${k}Leg`), H = pos(`${k}UpLeg`), F = pos(`${k}Foot`), f = ahead(); const mid = H.z + ((F.z - H.z) * (K.y - H.y)) / (F.y - H.y || -1); expect((K.z - mid) * f, `${n} ${k} knee`).toBeGreaterThan(-0.02); }
    }
  });
  it('the hover hangs with one knee up; the cruise is long, arms behind; the bank reaches into its turn, the two a mirror', () => {
    const h = shape(NAMES[0], 0), c = shape(NAMES[1], 0), l = shape(NAMES[2], 0), r = shape(NAMES[3], 0);
    expect(Math.abs(h.lf.y - h.rf.y)).toBeGreaterThan(0.15);
    expect(c.lh.z).toBeLessThan(-0.05); expect(c.rh.z).toBeLessThan(-0.05);
    expect(c.head - Math.max(c.lf.y, c.rf.y)).toBeGreaterThan(1.2);
    const out = (s: typeof r, k: 'lh' | 'rh') => Math.abs(s[k].x);
    expect(out(r, 'rh')).toBeGreaterThan(out(r, 'lh') + 0.15);
    expect(out(l, 'lh')).toBeGreaterThan(out(l, 'rh') + 0.15);
    expect(out(l, 'lh')).toBeCloseTo(out(r, 'rh'), 1);
  });
});
