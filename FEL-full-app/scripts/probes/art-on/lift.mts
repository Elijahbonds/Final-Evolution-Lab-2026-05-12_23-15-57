// art-on: how much ui.cleanRigging's foot check raises the body, over the clips a mode may play on level ground (the hand and the ball go up with it).
//   MODES=onevone,dunk FRAMES=6 npx tsx scripts/probes/art-on/lift.mts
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
const N = Number(process.env.FRAMES ?? 6), url = process.env.FILE ?? '/models/candidates/fel-kit-male.mobile.glb';
for (const mode of (process.env.MODES ?? 'onevone,dunk,karate').split(',')) {
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = mode;
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, url); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0], root = c.rootNodes[0] as any, nodes = sk.bones.map((b) => b.getTransformNode()!), bind = nodes.map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion!.clone() }));
  registerAuthoredClips(new CharacterAnimator(scene, c.animationGroups), scene, sk, scopeForMode(mode));
  const h = un(cleanNs).mountCleanRigging(scene, root, c.meshes.filter((m) => /^(Body|Kit_shoes)/.test(m.name)), sk, 0)!, rows: [string, number][] = [];
  for (const g of scene.animationGroups) { if (!g.targetedAnimations.length) continue; let most = 0;
    for (let i = 0; i < N; i++) { for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion!.copyFrom(q); } const at = g.from + ((g.to - g.from) * i) / (N - 1);
      for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), k = ta.animation.targetProperty; if (k === 'rotationQuaternion' || k === 'position') ta.target[k].copyFrom(v); }
      for (const n of nodes) n.computeWorldMatrix(true); h.step(); most = Math.max(most, h.lastLiftM * 100); }
    rows.push([g.name, most]); }
  rows.sort((a, b) => b[1] - a[1]); const over = (cm: number) => rows.filter((r) => r[1] > cm).length;
  console.log(`${mode}: ${rows.length} clips, sole ${(h.soleOffsetM * 100).toFixed(1)} cm under the foot joint; lifted over 1 cm in ${over(1)}, over 5 in ${over(5)}, over 15 in ${over(15)}: ${rows.slice(0, 26).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ')}`); scene.dispose();
}
process.exit(0);
