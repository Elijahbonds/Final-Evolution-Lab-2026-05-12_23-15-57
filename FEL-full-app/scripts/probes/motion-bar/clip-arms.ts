// lane/motion-clips: both arms of a clip on the player's body, frame by frame at 60: elbow bend, wrist height and place off the shoulder, turn of the upper arm and forearm a frame.
//   npx tsx scripts/probes/motion-bar/clip-arms.ts <clip> [knob=value ...]
import { readFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3, type AnimationGroup } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { CharacterAnimator } from '../../../lib/babylon/anim/CharacterAnimator';
import { registerAuthoredClips } from '../../../lib/babylon/anim/authored';
import { installOpponentMotion } from '../../../lib/babylon/anim/opponentMotion';
import { sanitizeImportedGroups } from '../../../lib/babylon/anim/importSanitizer';
import { boneNode } from '../../../lib/babylon/anim/boneLookup';
const [clip = 'bball_mc_dribble_idle', ...kv] = process.argv.slice(2);
async function main(): Promise<void> {
  setFeelUser(true); setFeelSession(null); for (const p of kv) { const [k, v] = p.split('='); setFeelOverride(k, Number(v)); }
  const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene); console.info = () => {}; const log = console.log; console.warn = () => {};
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop(); const sk = r.skeletons[0]; sanitizeImportedGroups(r.animationGroups);
  const A = new CharacterAnimator(scene, r.animationGroups); registerAuthoredClips(A, scene, sk, null); installOpponentMotion(A, scene, sk, null);
  const g = (A as unknown as { groups: Map<string, AnimationGroup> }).groups.get(clip)!, fps = g.targetedAnimations[0].animation.framePerSecond, sec = (g.to - g.from) / fps;
  const at = (b: string): Vector3 => { const n = boneNode(sk, b)!; n.computeWorldMatrix(true); return n.getAbsolutePosition().clone(); }, ang = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180 / Math.PI;
  log(clip, sec.toFixed(2), 's; frame | per side: elbow bend, wrist x y z, turn a frame of arm / forearm'); let prev: Quaternion[] | null = null;
  for (let f = 0; f <= Math.round(sec * 60); f++) {
    for (const t of g.targetedAnimations) (t.target as Record<string, unknown>)[t.animation.targetProperty] = (t.animation.evaluate(g.from + Math.min(sec, f / 60) * fps) as { clone(): unknown }).clone();
    const q = ['Left', 'Right'].flatMap((s) => [`${s}Arm`, `${s}ForeArm`].map((b) => boneNode(sk, b)!.rotationQuaternion!.clone()));
    log(String(f).padStart(3), ...['Left', 'Right'].map((s, i) => { const a = at(`${s}Arm`), e = at(`${s}ForeArm`), h = at(`${s}Hand`), u = e.subtract(a).normalize(), w = h.subtract(e).normalize();
      return `| ${(Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(u, w)))) * 180 / Math.PI).toFixed(0).padStart(4)}  ${h.x.toFixed(2)} ${h.y.toFixed(2)} ${h.z.toFixed(2)}  ${prev ? ang(q[i * 2], prev[i * 2]).toFixed(1) : '-'} / ${prev ? ang(q[i * 2 + 1], prev[i * 2 + 1]).toFixed(1) : '-'}`; })); prev = q;
  }
}
void main().then(() => process.exit(0));
