// art-on: a clip as the game runs it, one step after the other with ui.cleanRigging's step on every frame and without: how far the knees and feet drift
// apart (measured from the hips, so the lift does not count), and how fast a joint under a held one keeps turning (it must not pile up).
//   MODE=library CLIPS=ex_bench_press,ex_squat_bw npx tsx scripts/probes/art-on/run.mts
import { readFileSync } from 'node:fs';
import * as B from '@babylonjs/core';
import '@babylonjs/loaders/glTF/index.js';
import * as animNs from '../../../lib/babylon/anim/CharacterAnimator.ts';
import * as authNs from '../../../lib/babylon/anim/authored/index.ts';
import * as scopeNs from '../../../lib/babylon/anim/clipScope.ts';
import * as normNs from '../../../lib/babylon/anim/rigNormalize.ts';
import * as cleanNs from '../../../lib/babylon/core/cleanRigging.ts';
import * as feelNs from '../../../lib/feel-panel/feel.ts';
const un = <T,>(m: T): T => (m as unknown as { default?: T }).default ?? m;
const { NullEngine, Scene, SceneLoader, FreeCamera, Vector3 } = un(B), { CharacterAnimator } = un(animNs), { registerAuthoredClips } = un(authNs), { scopeForMode } = un(scopeNs), { gateContainerRig } = un(normNs), F = un(feelNs);
F.setFeelUser(true); F.setFeelSession(null); F.setFeelOverride('ui.cleanRigging', 1); console.info = () => undefined;
const url = process.env.FILE ?? '/models/candidates/fel-kit-male.mobile.glb', J = ['LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftHand', 'RightHand'], want = process.env.CLIPS?.split(',');
for (const mode of (process.env.MODE ?? 'library').split(',')) {
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = mode;
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, url); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0], root = c.rootNodes[0] as any, nodes = sk.bones.map((b) => b.getTransformNode()!), by = new Map(sk.bones.map((b) => [b.name, b.getTransformNode()!])), bind = nodes.map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion!.clone() }));
  registerAuthoredClips(new CharacterAnimator(scene, c.animationGroups), scene, sk, { ...(scopeForMode(mode) ?? {}), lazy: false } as never);   // every clip, also those a mode builds when first played
  const h = un(cleanNs).mountCleanRigging(scene, root, c.meshes.filter((m) => /^(Body|Kit_shoes)/.test(m.name)), sk, 0)!, rows: [string, number, string, number][] = [];
  const groups = scene.animationGroups.filter((g) => g.targetedAnimations.length && (!want || want.some((w) => g.name.startsWith(w))));
  for (const g of groups) { const S = Number(process.env.STEPS ?? 90), seen: { at: any[]; turn: any[] }[][] = [];
    for (const on of [false, true]) { for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion!.copyFrom(q); } const log: { at: any[]; turn: any[] }[] = [];
      for (let i = 0; i < S; i++) { const at = g.from + ((g.to - g.from) * i) / (S - 1);
        for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), k = ta.animation.targetProperty; if (k === 'rotationQuaternion' || k === 'position') ta.target[k].copyFrom(v); }
        for (const n of nodes) n.computeWorldMatrix(true); if (on) { h.step(); for (const n of nodes) n.computeWorldMatrix(true); }
        const hip = by.get('Hips')!.getAbsolutePosition(); log.push({ at: J.map((j) => by.get(j)!.getAbsolutePosition().subtract(hip)), turn: J.map((j) => by.get(j)!.absoluteRotationQuaternion.clone()) }); }
      seen.push(log); }
    let most = 0, who = '', turn = 0; for (let i = 0; i < S; i++) J.forEach((j, k) => { const d = Vector3.Distance(seen[0][i].at[k], seen[1][i].at[k]) * 100; if (d > most) { most = d; who = `${j} at ${i}`; } if (k > 1) { const a = seen[0][i].turn[k], b = seen[1][i].turn[k]; turn = Math.max(turn, 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w))) * 180 / Math.PI); } });
    rows.push([g.name, most, who, turn]); }
  rows.sort((a, b) => Math.max(b[1], b[3]) - Math.max(a[1], a[3])); const bad = rows.filter((r) => r[1] > 0.5 || r[3] > 1);
  console.log(`${mode}: ${rows.length} clips, ${bad.length} where a knee, foot or hand is not where the clip has it: ${bad.slice(0, 20).map(([n, d, w, t]) => `${n} ${d.toFixed(1)} cm (${w}) turned ${t.toFixed(0)}`).join('; ')}`); scene.dispose();
}
process.exit(0);
