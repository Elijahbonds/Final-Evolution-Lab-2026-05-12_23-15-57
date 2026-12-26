// hero-one: the bones of the clips 1v1 plays, out of the game's own builders (no browser), so preview.py can picture the body in them.
//   npx tsx scripts/probes/hero-one/poses.ts <out.json> clip@share [...]
import { readFileSync, writeFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterAnimator } from '../../../lib/babylon/anim/CharacterAnimator';
import { buildAuthoredClip, registerAuthoredClips } from '../../../lib/babylon/anim/authored';
import { scopeForMode } from '../../../lib/babylon/anim/clipScope';
import { installOpponentMotion, HERO_CAPTURE } from '../../../lib/babylon/anim/opponentMotion';
import { KIT_BODY_URL } from '../../../lib/babylon/core/heroBody';
async function main(): Promise<void> {
const [out, ...keys] = process.argv.slice(2);
const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = 'onevone';
const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync(`public${KIT_BODY_URL.male}`).toString('base64'), scene, undefined, '.glb');
const sk = r.skeletons[0], an = new CharacterAnimator(scene, r.animationGroups); registerAuthoredClips(an, scene, sk, scopeForMode('onevone')); installOpponentMotion(an, scene, sk, undefined, HERO_CAPTURE);
const nodes = sk.bones.map((b) => b.getTransformNode()!).filter(Boolean), bind = new Map(nodes.map((n) => [n, [n.position.clone(), (n.rotationQuaternion ?? Quaternion.Identity()).clone()] as const]));
// bind-space to posed, a column-vector 4x4 in the file's own axes: preview.py --pose takes it as it is
const rootInv = r.meshes[0].computeWorldMatrix(true).clone().invert(), world = () => new Map(nodes.map((n) => [n.name, n.computeWorldMatrix(true).multiply(rootInv)] as const));
const walk = (): void => { for (const n of r.transformNodes) n.computeWorldMatrix(true); for (const n of nodes) n.computeWorldMatrix(true); };
walk(); const w0 = world(); const rel = (): Record<string, number[]> => { walk(); const w = world(); return Object.fromEntries([...w].map(([k, m]) => [k, [...w0.get(k)!.clone().invert().multiply(m).transpose().asArray()]])); };
const res: Record<string, Record<string, number[]>> = {}; const names = scene.animationGroups.map((g) => g.name);
for (const k of keys) { const [clip, f] = k.split('@'); let g = scene.animationGroups.find((x) => x.name === clip); if (!g) { buildAuthoredClip(an, scene, sk, clip); g = scene.animationGroups.find((x) => x.name === clip); } if (!g) { console.log('no clip', clip); continue; }
  for (const [n, [p, q]] of bind) { n.position.copyFrom(p); n.rotationQuaternion = q.clone(); } const at = g.from + (g.to - g.from) * Number(f);
  for (const ta of g.targetedAnimations) { const n = ta.target as TransformNode, v = ta.animation.evaluate(at); if (ta.animation.targetProperty === 'rotationQuaternion') n.rotationQuaternion = (v as Quaternion).clone(); else if (ta.animation.targetProperty === 'position') n.position.copyFrom(v as Vector3); }
  res[k] = rel(); }
writeFileSync(out, JSON.stringify(res)); console.log(Object.keys(res).length, 'poses;', names.length, 'clips:', names.filter((n) => !keys.length || n.startsWith('bball_')).join(' ')); process.exit(0);
}
void main();
