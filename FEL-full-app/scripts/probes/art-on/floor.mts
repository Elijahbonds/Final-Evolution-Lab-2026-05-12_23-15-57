// lane/feet-floor: how deep the lowest corner of a body's shoes (or feet) stands under the court, as it was spawned with its root put back on 0, over the clips a mode
// may play, and with the floor check on. The mesh itself is measured (every corner of it that is under the shin at rest), not the bones. cm; + = over the floor.
//   FILES=/models/players/hero-one/hero-one.glb MODES=onevone CLIPS='idle|dribble' npx tsx scripts/probes/art-on/floor.mts
import { readFileSync } from 'node:fs';
import * as B from '@babylonjs/core';
import '@babylonjs/loaders/glTF/index.js';
import * as animNs from '../../../lib/babylon/anim/CharacterAnimator.ts';
import * as authNs from '../../../lib/babylon/anim/authored/index.ts';
import * as scopeNs from '../../../lib/babylon/anim/clipScope.ts';
import * as normNs from '../../../lib/babylon/anim/rigNormalize.ts';
import * as cleanNs from '../../../lib/babylon/core/cleanRigging.ts';
const un = <T,>(m: T): T => (m as unknown as { default?: T }).default ?? m;
const { NullEngine, Scene, SceneLoader, FreeCamera, Vector3, Matrix, VertexBuffer } = un(B), { CharacterAnimator } = un(animNs), { registerAuthoredClips } = un(authNs), { scopeForMode } = un(scopeNs), { gateContainerRig } = un(normNs), C = un(cleanNs);
const say = console.log; console.info = console.warn = console.error = () => undefined; if (!process.env.LOUD) console.log = () => undefined;
const P = '/models/players/', FILES = (process.env.FILES ?? `${P}hero-one/hero-one.glb,${P}hero-one/hero-one.mobile.glb,${P}cast-one/cast-one.glb,${P}cast-one/cast-one.mobile.glb`).split(','), want = new RegExp(process.env.CLIPS ?? '.'), N = Number(process.env.FRAMES ?? 7);
for (const url of FILES) for (const mode of (process.env.MODES ?? 'onevone,dunk').split(',')) {
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = mode;
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, url); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0], root = c.rootNodes[0] as any, nodes = sk.bones.map((b) => b.getTransformNode()!), bind = nodes.map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion!.clone() }));
  registerAuthoredClips(new CharacterAnimator(scene, c.animationGroups), scene, sk, scopeForMode(mode));
  // every corner under 30 cm at rest
  const parts = c.meshes.filter((m) => m.skeleton && m.getTotalVertices() > 0).map((m) => { const p = m.getVerticesData(VertexBuffer.PositionKind)!, j = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!, w = m.getVerticesData(VertexBuffer.MatricesWeightsKind)!; return { m, p, j, w, v: null as number[] | null }; });
  const _m = new Matrix(), _v = new Vector3();
  const lowest = (): { y: number; who: string } => { for (const n of nodes) n.computeWorldMatrix(true); let y = 9, who = '';
    for (const q of parts) { q.m.skeleton!.prepare(true); const M = q.m.skeleton!.getTransformMatrices(q.m), W = q.m.computeWorldMatrix(true).m, pick: number[] = []; const one = (i: number): number => { let X = 0, Y = 0, Z = 0; const a = q.p[i * 3], b = q.p[i * 3 + 1], d = q.p[i * 3 + 2];
      for (let k = 0; k < 4; k++) { const w = q.w[i * 4 + k]; if (!w) continue; const o = q.j[i * 4 + k] * 16; X += w * (a * M[o] + b * M[o + 4] + d * M[o + 8] + M[o + 12]); Y += w * (a * M[o + 1] + b * M[o + 5] + d * M[o + 9] + M[o + 13]); Z += w * (a * M[o + 2] + b * M[o + 6] + d * M[o + 10] + M[o + 14]); } return X * W[1] + Y * W[5] + Z * W[9] + W[13]; };
      if (!q.v) { for (let i = 0; i < q.p.length / 3; i++) if (one(i) < 0.3) pick.push(i); q.v = pick; } for (const i of q.v) { const t = one(i); if (t < y) { y = t; who = q.m.name; } } } return { y, who }; };
  const pose = (g: any, at: number): void => { for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion!.copyFrom(q); } if (g) for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), k = ta.animation.targetProperty; if (k === 'rotationQuaternion' || k === 'position') ta.target[k].copyFrom(v); } };
  pose(null, 0); const rest = lowest(), J = (n: string): number => (sk.bones.find((b) => b.name === n || b.name.endsWith(n))?.getTransformNode() as any)?.getAbsolutePosition().y ?? NaN;
  say(`\n${url.split('/').pop()} ${mode}: at rest the lowest corner is ${(rest.y * 100).toFixed(1)} (${rest.who}); ankle ${(J('LeftFoot') * 100).toFixed(1)}, toe joint ${(J('LeftToeBase') * 100).toFixed(1)}`);
  root.position.y -= rest.y; root.computeWorldMatrix(true);
  const h = C.mountCleanRigging(scene, root, c.meshes.filter((m) => !process.env.TODAY || /^(Body|Kit_shoes)/.test(m.name)), sk, 0, process.env.TODAY ? null : { twist: false, soles: true })!; root.position.y = 0; const rows: { n: string; off: number[]; on: number[]; hips: number }[] = [];
  for (const g of scene.animationGroups) { if (!g.targetedAnimations.length || !want.test(g.name)) continue; const r = { n: g.name, off: [] as number[], on: [] as number[], hips: 0 };
    for (let i = 0; i < N; i++) { const at = g.from + ((g.to - g.from) * i) / (N - 1); pose(g, at); r.off.push(lowest().y * 100); const y0 = J('Hips'); pose(g, at); for (const n of nodes) n.computeWorldMatrix(true); h.step(); r.on.push(lowest().y * 100); r.hips = Math.max(r.hips, (J('Hips') - y0) * 100); } rows.push(r); }
  const lo = (a: number[]): string => Math.min(...a).toFixed(1).padStart(6), hi = (a: number[]): string => Math.max(...a).toFixed(1).padStart(6);
  const all = (k: 'off' | 'on'): number[] => rows.flatMap((r) => r[k]).filter((x) => x < 3).sort((a, b) => a - b), pc = (a: number[], q: number): string => (a[Math.floor((a.length - 1) * q)] ?? NaN).toFixed(1);
  say(`sole ${(h.soleOffsetM * 100).toFixed(1)}; ${rows.length} clips, frames within 3 cm of the floor or under it: off deepest ${pc(all('off'), 0)} p5 ${pc(all('off'), .05)} middle ${pc(all('off'), .5)}; on deepest ${pc(all('on'), 0)} p5 ${pc(all('on'), .05)} middle ${pc(all('on'), .5)} p95 ${pc(all('on'), .95)}`);
  for (const r of rows.sort((a, b) => Math.min(...a.off) - Math.min(...b.off)).slice(0, Number(process.env.TOP ?? 12))) say(`  ${r.n.padEnd(34)} off ${lo(r.off)} ..${hi(r.off)}   on ${lo(r.on)} ..${hi(r.on)}   hips up ${r.hips.toFixed(1)}`);
}
process.exit(0);
