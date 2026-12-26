// art-on: how far every clip a mode may play twists each limb about its own length: counted from zero (as ui.cleanRigging shipped) and from the
// resting pose. "over" is the share of clip moments that the limit would change, "most" the largest change in degrees.
//   MODES=onevone,dunk,karate FRAMES=9 npx tsx scripts/probes/art-on/twist.mts
import { readFileSync } from 'node:fs';
import * as B from '@babylonjs/core';
import '@babylonjs/loaders/glTF/index.js';
import * as animNs from '../../../lib/babylon/anim/CharacterAnimator.ts';
import * as authNs from '../../../lib/babylon/anim/authored/index.ts';
import * as scopeNs from '../../../lib/babylon/anim/clipScope.ts';
import * as normNs from '../../../lib/babylon/anim/rigNormalize.ts';
import * as cleanNs from '../../../lib/babylon/core/cleanRigging.ts';
const un = <T,>(m: T): T => (m as unknown as { default?: T }).default ?? m;
const { NullEngine, Scene, SceneLoader, FreeCamera, Vector3, Quaternion } = un(B), { CharacterAnimator } = un(animNs), { registerAuthoredClips } = un(authNs), { scopeForMode } = un(scopeNs), { gateContainerRig } = un(normNs), { decomposeSwingTwist, JOINT_TWIST_LIMITS_RAD } = un(cleanNs);
const N = Number(process.env.FRAMES ?? 9), CHILD: Record<string, string> = { Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' }, D = 180 / Math.PI;
console.info = () => undefined;
for (const url of (process.env.FILES ?? '/models/candidates/fel-kit-male.mobile.glb').split(',')) for (const mode of (process.env.MODES ?? 'onevone,dunk,karate').split(',')) {
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = mode;
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, url); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0], by = new Map(sk.bones.map((b) => [b.name, b.getTransformNode()!])), rest = new Map([...by].map(([n, t]) => [n, (t.rotationQuaternion ?? Quaternion.Identity()).clone()]));
  registerAuthoredClips(new CharacterAnimator(scene, c.animationGroups), scene, sk, scopeForMode(mode));
  const tally = new Map<string, { zero: number; zeroMost: number; rest: number; restMost: number; at: string }>(); let n = 0;
  for (const g of scene.animationGroups) { if (!g.targetedAnimations.length) continue;
    for (let i = 0; i < N; i++) { n++; const at = g.from + ((g.to - g.from) * i) / (N - 1), q = new Map(rest);
      for (const ta of g.targetedAnimations) if (ta.animation.targetProperty === 'rotationQuaternion') q.set(ta.target.name.replace(/_c\d+$/, ''), ta.animation.evaluate(at).clone());
      for (const side of ['Left', 'Right']) for (const [j, k] of Object.entries(CHILD)) { const name = side + j, axis = by.get(side + k)!.position.clone().normalize(), lim = JOINT_TWIST_LIMITS_RAD[name], cur = q.get(name)!;
        const z = Math.abs(decomposeSwingTwist(cur, axis).twistAngleRad) - lim, r = Math.abs(decomposeSwingTwist(Quaternion.Inverse(rest.get(name)!).multiply(cur), axis).twistAngleRad) - lim;
        const t = tally.get(name) ?? { zero: 0, zeroMost: 0, rest: 0, restMost: 0, at: '' }; if (z > 0) { t.zero++; t.zeroMost = Math.max(t.zeroMost, z * D); } if (r > 0) { t.rest++; if (r * D > t.restMost) { t.restMost = r * D; t.at = g.name; } } tally.set(name, t); } } }
  console.log(`${mode} ${url.split('/').pop()}: ${n} moments`); for (const [name, t] of tally) console.log(`   ${name.padEnd(13)} from zero: over ${(100 * t.zero / n).toFixed(0)} %, most ${t.zeroMost.toFixed(0)}   from rest: over ${(100 * t.rest / n).toFixed(0)} %, most ${t.restMost.toFixed(0)} (${t.at})`);
  scene.dispose();
}
process.exit(0);
