// swap-in: does the finished pair tear anywhere? Every clip a mode may play (its whole scope, not a list), on his and her two files and on today's
// two bodies, with heroOne.test.ts's own measure: the longest an edge of the mesh grows past its rest length, and how many grow by over 20 cm.
//   MODES=onevone,dunk FRAMES=5 npx tsx scripts/probes/swap-in/tear.mts
import { readFileSync } from 'node:fs';
import * as B from '@babylonjs/core';
import '@babylonjs/loaders/glTF/index.js';
import * as animNs from '../../../lib/babylon/anim/CharacterAnimator.ts';
import * as authNs from '../../../lib/babylon/anim/authored/index.ts';
import * as scopeNs from '../../../lib/babylon/anim/clipScope.ts';
import * as normNs from '../../../lib/babylon/anim/rigNormalize.ts';
import * as bodyNs from '../../../lib/babylon/core/playerBody.ts';
import * as heroNs from '../../../lib/babylon/core/heroBody.ts';
const un = <T,>(m: T): T => (m as unknown as { default?: T }).default ?? m;
const { NullEngine, Scene, SceneLoader, FreeCamera, Vector3, Quaternion } = un(B), { CharacterAnimator } = un(animNs), { registerAuthoredClips } = un(authNs), { scopeForMode } = un(scopeNs), { gateContainerRig } = un(normNs), P = un(bodyNs), H = un(heroNs);
const MODES = (process.env.MODES ?? 'onevone,threevthree,threepoint,dunk,dunkduel').split(','), N = Number(process.env.FRAMES ?? 5);
const RIVALS = (process.env.RIVALS ?? '').split(',').filter(Boolean);      // RIVALS=tusk,wisp: those opponents' finished bodies beside today's files of the same people (lane/rivals-one)
const FILES: Record<string, string> = RIVALS.length ? Object.fromEntries(RIVALS.flatMap((k) => [[`today ${k}`, `/models/rivals/${k}.glb`], [k, `/models/rivals-one/${k}/${k}.glb`], [`${k} phone`, `/models/rivals-one/${k}/${k}.mobile.glb`]])) : { 'today m': H.KIT_BODY_URL.male, 'today f': H.KIT_BODY_URL.female, 'him': P.HERO_ONE_URL, 'him phone': P.HERO_ONE_MOBILE_URL, 'her': P.HERO_WOMAN_URL, 'her phone': P.HERO_WOMAN_MOBILE_URL };
console.info = () => undefined;
const done = new Map<string, { cm: number; over: number; at: string }>();   // body|clip: a clip is the same in every mode
for (const [who, url] of Object.entries(FILES)) for (const mode of MODES) {
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = mode;
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, url); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0], bind = sk.bones.map((b) => b.getTransformNode()!).filter(Boolean).map((n) => ({ n, p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }));
  registerAuthoredClips(new CharacterAnimator(scene, c.animationGroups), scene, sk, scopeForMode(mode));
  const parts = c.meshes.filter((m) => m.skeleton && m.getTotalVertices() > 0 && (who.startsWith('today ') && RIVALS.length ? !/lod/i.test(m.name) : who.startsWith('today') ? /^(Body|eyes|Kit_tops_top_lab|Kit_shorts_shorts_court|Kit_shoes_shoes_flight)$/.test(m.name) : m.name !== 'Body_under')).map((m) => {
    const rest = Float32Array.from(m.getVerticesData('position')!), idx = m.getIndices()!, seen = new Set<number>(), e: number[] = [], V = rest.length / 3;
    for (let t = 0; t < idx.length; t += 3) for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) { const k = Math.min(a, b) * V + Math.max(a, b); if (!seen.has(k)) { seen.add(k); e.push(a, b); } }
    return { m, rest, e, len: Float32Array.from({ length: e.length / 2 }, (_, i) => Math.hypot(rest[e[2 * i] * 3] - rest[e[2 * i + 1] * 3], rest[e[2 * i] * 3 + 1] - rest[e[2 * i + 1] * 3 + 1], rest[e[2 * i] * 3 + 2] - rest[e[2 * i + 1] * 3 + 2])) };
  });
  let clips = 0; const worst = { cm: 0, over: 0, at: '' }, bad: string[] = [];
  for (const g of scene.animationGroups) {
    if (!g.targetedAnimations.length) continue; clips++; const key = `${who}|${g.name}`; let d = done.get(key);
    if (!d) { d = { cm: 0, over: 0, at: '' };
      for (let i = 0; i < N; i++) {
        for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion = q.clone(); }
        const at = g.from + ((g.to - g.from) * i) / (N - 1);
        for (const ta of g.targetedAnimations) if (ta.animation.targetProperty === 'rotationQuaternion') (ta.target as { rotationQuaternion: unknown }).rotationQuaternion = (ta.animation.evaluate(at) as { clone(): unknown }).clone();
        for (const { n } of bind) n.computeWorldMatrix(true); for (const k of c.skeletons) k.prepare(true);
        for (const q of parts) { const x = q.m.getPositionData(true, false)!; let over = 0; const rs: number[] = [], st = Math.max(1, Math.floor(q.len.length / 300));
          for (let j = 0; j < q.len.length; j += st) if (q.len[j] > 1e-3) { const a = q.e[2 * j] * 3, b = q.e[2 * j + 1] * 3; rs.push(Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]) / q.len[j]); } rs.sort((a, b) => a - b); const k = rs[rs.length >> 1] || 1;
          for (let j = 0; j < q.len.length; j++) { const a = q.e[2 * j] * 3, b = q.e[2 * j + 1] * 3, gr = Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]) - k * q.len[j]; if (gr > 0.2 || gr !== gr) over++; if (gr * 100 > d.cm) { d.cm = gr * 100; d.at = `${q.m.name} in ${g.name}@${i}/${N - 1}`; } }
          d.over = Math.max(d.over, over); }
      }
      done.set(key, d); }
    if (d.cm > worst.cm) { worst.cm = d.cm; worst.at = d.at; } worst.over = Math.max(worst.over, d.over); if (d.cm > 8) bad.push(`${g.name} ${d.cm.toFixed(1)}`);
  }
  console.log(`${mode.padEnd(12)} ${who.padEnd(10)} ${clips} clips: longest growth ${worst.cm.toFixed(1)} cm (${worst.at}), edges over 20 cm ${worst.over}; over 8 cm: ${bad.length ? bad.slice(0, 12).join(', ') : 'none'}`);
  scene.dispose();
}
process.exit(0);
