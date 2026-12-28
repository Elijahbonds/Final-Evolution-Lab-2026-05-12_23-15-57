// lane/motion-clips: DOES HE STAND? Headless, on the player's body: run -> <clip> -> idle_stand, frame by frame: the hips' and the lowest foot's height,
// both knees' bend and the largest one-frame turn of any bone.
//   npx tsx scripts/probes/motion-bar/clip-stand.ts [clip=karate_hit_react] [every=3] [knob=value ...]
import { readFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { CharacterAnimator } from '../../../lib/babylon/anim/CharacterAnimator';
import { registerAuthoredClips } from '../../../lib/babylon/anim/authored';
import { installOpponentMotion } from '../../../lib/babylon/anim/opponentMotion';
import { neverBindPose, sanitizeImportedGroups } from '../../../lib/babylon/anim/importSanitizer';
import { boneNode } from '../../../lib/babylon/anim/boneLookup';
const [clip = 'karate_hit_react', every = '3', ...kv] = process.argv.slice(2);
async function main(): Promise<void> {
  setFeelUser(true); setFeelSession(null); for (const p of kv) { const [k, v] = p.split('='); setFeelOverride(k, Number(v)); }
  const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene); const quiet = console.info; console.info = () => {};
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop(); const sk = r.skeletons[0]; sanitizeImportedGroups(r.animationGroups);
  const A = new CharacterAnimator(scene, r.animationGroups); registerAuthoredClips(A, scene, sk, null); neverBindPose(A, 'idle_stand'); installOpponentMotion(A, scene, sk, null); console.info = quiet;
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60; scene.useConstantAnimationDeltaTime = true;
  const names = ['Hips', 'Spine', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'], N = names.map((b) => boneNode(sk, b)!) as TransformNode[];
  const at = (b: string): Vector3 => { const n = boneNode(sk, b)!; n.computeWorldMatrix(true); return n.getAbsolutePosition().clone(); }, ang = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180 / Math.PI;
  const bend = (s: string): number => { const h = at(`${s}UpLeg`), k = at(`${s}Leg`), f = at(`${s}Foot`), a = k.subtract(h).normalize(), b = f.subtract(k).normalize(); return Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(a, b)))) * 180 / Math.PI; };
  for (const from of ['idle_stand', 'karate_guard_step', 'run']) {
    A.play(from, { loop: true, fadeSec: 0, restart: true }); for (let i = 0; i < 37; i++) scene.render();
    A.play(clip, { loop: false, fadeSec: 0.06, restart: true }); let prev = N.map((n) => n.rotationQuaternion!.clone()), worst = [0, '', 0] as [number, string, number]; const line: string[] = [];
    for (let i = 0; i < 60; i++) {
      scene.render(); N.forEach((n, k) => { const a = ang(prev[k], n.rotationQuaternion!); if (a > worst[0]) worst = [a, names[k], i]; }); prev = N.map((n) => n.rotationQuaternion!.clone());
      if (i % Number(every) === 0) line.push(`${i}: hips ${at('Hips').y.toFixed(2)} feet ${at('LeftFoot').y.toFixed(2)} ${at('RightFoot').y.toFixed(2)} knees ${bend('Left').toFixed(0)} ${bend('Right').toFixed(0)}`);
    }
    console.log(`${from} -> ${clip}: largest turn in a frame ${worst[0].toFixed(0)} deg (${worst[1]}, frame ${worst[2]})\n   ` + line.join('\n   '));
  }
}
void main().then(() => process.exit(0));
