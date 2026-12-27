// art-on: how the hips go up and down through a clip with ui.cleanRigging's lift and without.
// (built from run.mts) a clip as the game runs it, one step after the other with ui.cleanRigging's step on every frame and without: how far the knees and feet drift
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
  for (const g of scene.animationGroups.filter((g) => g.targetedAnimations.length && (!want || want.includes(g.name)))) { const S = Math.round((g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond * 60), Y: number[][] = [[], []], out: string[] = [], floor: number[][] = [[], []], stepH: number[] = [];
    for (const on of [0, 1]) for (let i = 0; i < S; i++) { for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion!.copyFrom(q); } const at = g.from + ((g.to - g.from) * i) / S;
      for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), k = ta.animation.targetProperty; if (k === 'rotationQuaternion' || k === 'position') ta.target[k].copyFrom(v); }
      for (const n of nodes) n.computeWorldMatrix(true); if (on) h.step(); for (const n of nodes) n.computeWorldMatrix(true); floor[on].push(100 * Math.min(...['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].map((j) => by.get(j)!.getAbsolutePosition().y))); Y[on].push(by.get('Hips')!.getAbsolutePosition().y * 100); }
    for (const y of Y) { const d = y.map((v, i) => v - y[(i + S - 1) % S]), dd = d.map((v, i) => Math.abs(v - d[(i + S - 1) % S])); out.push(`hip ${Math.min(...y).toFixed(0)} to ${Math.max(...y).toFixed(0)} cm (bob ${(Math.max(...y) - Math.min(...y)).toFixed(1)}), fastest ${Math.max(...d.map(Math.abs)).toFixed(1)} cm a frame, sharpest change ${Math.max(...dd).toFixed(1)}`); }
    const bob = Y.map((y) => Math.max(...y) - Math.min(...y)); if (!want && bob[0] - bob[1] < 4) continue;
    console.log(`${g.name}: today ${out[0]} | on ${out[1]} | lowest foot joint today ${Math.min(...floor[0]).toFixed(1)}..${Math.max(...floor[0]).toFixed(1)}, on ${Math.min(...floor[1]).toFixed(1)}..${Math.max(...floor[1]).toFixed(1)}`); }
 scene.dispose();
}
process.exit(0);
