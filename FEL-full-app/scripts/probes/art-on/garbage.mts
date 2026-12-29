// art-on: what the floor check and the steady joints cost a body a frame, time and garbage, over clips a mode plays.
//   CLIPS=bball_mc_dribble_idle,idle_stand npx tsx --expose-gc scripts/probes/art-on/garbage.mts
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
const url = process.env.FILE ?? '/models/candidates/fel-kit-male.mobile.glb';
for (const mode of (process.env.MODES ?? 'onevone').split(',')) {
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = mode;
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, url); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0], root = c.rootNodes[0] as any, nodes = sk.bones.map((b) => b.getTransformNode()!), bind = nodes.map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion!.clone() }));
  registerAuthoredClips(new CharacterAnimator(scene, c.animationGroups), scene, sk, scopeForMode(mode));
  const h = un(cleanNs).mountCleanRigging(scene, root, c.meshes.filter((m) => /^(Body|Kit_shoes)/.test(m.name)), sk, 0)!;
  const want = (process.env.CLIPS ?? 'idle_stand,bball_mc_dribble_idle,bball_mc_defend_stance,bball_dribble_run,bball_run,bball_defend_slide_left').split(','), gc = (globalThis as { gc?: () => void }).gc!;
  for (const g of scene.animationGroups) { if (!want.includes(g.name)) continue; const poses: { n: any; p: any; q: any }[][] = [];
    for (let i = 0; i < 20; i++) { const at = g.from + ((g.to - g.from) * i) / 19; for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion!.copyFrom(q); }
      for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), k = ta.animation.targetProperty; if (k === 'rotationQuaternion' || k === 'position') ta.target[k].copyFrom(v); } poses.push(bind.map(({ n }) => ({ n, p: n.position.clone(), q: n.rotationQuaternion!.clone() }))); }
    const run = (step: boolean, R: number): [number, number] => { gc(); const h0 = process.memoryUsage().heapUsed, t0 = performance.now(); for (let r = 0; r < R; r++) { for (const { n, p, q } of poses[r % 20]) { n.position.copyFrom(p); n.rotationQuaternion.copyFrom(q); } if (step) h.step(); } return [(performance.now() - t0) / R, (process.memoryUsage().heapUsed - h0) / R]; };
    run(true, 3000); const best = (step: boolean): [number, number] => { const L = Array.from({ length: 25 }, () => run(step, 300)); return [Math.min(...L.map((x) => x[0])), Math.min(...L.map((x) => Math.max(0, x[1])))]; }, a = best(false), b = best(true);   // the quickest of 25: the machine is shared
    console.log(`${mode} ${g.name.padEnd(28)} ${((b[0] - a[0]) * 1000).toFixed(0)} us a step, ${((b[1] - a[1]) / 1024).toFixed(1)} KB of garbage; joints held ${h.lastClampedJoints}, lift ${(h.lastLiftM * 100).toFixed(1)} cm`); }
}
process.exit(0);
