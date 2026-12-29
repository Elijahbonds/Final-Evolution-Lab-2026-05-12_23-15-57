// art-on: what ui.cleanRigging's and ui.muscleDeformation's steps cost a body a frame: microseconds and bytes of garbage, over one clip played round and round.
//   CLIPS=bball_mc_dribble_run node --expose-gc --import tsx scripts/probes/art-on/cost.mts
import { readFileSync } from 'node:fs';
import * as B from '@babylonjs/core';
import '@babylonjs/loaders/glTF/index.js';
import * as animNs from '../../../lib/babylon/anim/CharacterAnimator.ts';
import * as authNs from '../../../lib/babylon/anim/authored/index.ts';
import * as scopeNs from '../../../lib/babylon/anim/clipScope.ts';
import * as normNs from '../../../lib/babylon/anim/rigNormalize.ts';
import * as cleanNs from '../../../lib/babylon/core/cleanRigging.ts';
import * as musNs from '../../../lib/babylon/core/muscleDeformation.ts';
import * as feelNs from '../../../lib/feel-panel/feel.ts';
const un = <T,>(m: T): T => (m as unknown as { default?: T }).default ?? m;
const { NullEngine, Scene, SceneLoader, FreeCamera, Vector3 } = un(B), { CharacterAnimator } = un(animNs), { registerAuthoredClips } = un(authNs), { scopeForMode } = un(scopeNs), { gateContainerRig } = un(normNs), F = un(feelNs);
F.setFeelUser(true); F.setFeelSession(null); F.setFeelOverride('ui.cleanRigging', 1); F.setFeelOverride('ui.muscleDeformation', 1); console.info = () => undefined;
const url = '/models/candidates/fel-kit-male.mobile.glb', scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = 'onevone';
const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
gateContainerRig(c, url); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
const sk = c.skeletons[0], root = c.rootNodes[0] as any, nodes = sk.bones.map((b) => b.getTransformNode()!);
registerAuthoredClips(new CharacterAnimator(scene, c.animationGroups), scene, sk, { ...(scopeForMode('onevone') ?? {}), lazy: false } as never);
const h = un(cleanNs).mountCleanRigging(scene, root, c.meshes.filter((m) => /^(Body|Kit_shoes)/.test(m.name)), sk, 0)!, mu = un(musNs).mountMuscleDeformation(scene, sk, c.meshes)!, gc = (globalThis as any).gc as () => void;
for (const name of (process.env.CLIPS ?? 'bball_mc_dribble_run,bball_mc_dribble_idle,bball_mc_defend_stance,idle_stand').split(',')) {
  const g = scene.getAnimationGroupByName(name); if (!g) { console.log('no', name, scene.animationGroups.map((x) => x.name).filter((n) => /bball|jump|jab/.test(n)).slice(0, 60).join()); continue; }
  const S = 60, pose = (i: number): void => { const at = g.from + ((g.to - g.from) * (i % S)) / S; for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), k = ta.animation.targetProperty; if (k === 'rotationQuaternion' || k === 'position') ta.target[k].copyFrom(v); } for (const n of nodes) n.computeWorldMatrix(true); };
  const run = (f: () => void, N = 6000): [number, number] => { let ms = 0, by = 0; for (let i = 0; i < N; i++) { pose(i); if (i === N / 2) { ms = 0; by = 0; gc(); } const m0 = process.memoryUsage().heapUsed, t = performance.now(); f(); ms += performance.now() - t; const d = process.memoryUsage().heapUsed - m0; if (d > 0) by += d; } return [(ms / (N / 2)) * 1000, by / (N / 2)]; };
  let knees = 0; for (let i = 0; i < S; i++) { pose(i); h.step(); if (h.lastLiftM > 0.061) knees++; }
  const base = run(() => undefined), a = run(() => h.step()), b = run(() => mu.step()); console.log(`${name}: clean ${(a[0] - base[0]).toFixed(1)} us ${((a[1] - base[1]) / 1024).toFixed(1)} KB | muscle ${(b[0] - base[0]).toFixed(1)} us ${((b[1] - base[1]) / 1024).toFixed(1)} KB | knees bent in ${knees} of ${S}`);
}
process.exit(0);
