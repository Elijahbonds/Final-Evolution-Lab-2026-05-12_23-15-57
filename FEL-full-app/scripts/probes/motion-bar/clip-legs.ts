// lane/motion-3v3-2: WHOSE LEG IS IT? One clip on the player's body with the body travelling under it: the clip alone, then with the foot layer on top. Prints the
// most a thigh turns in one frame, and with `trace` the frames round it (what the clip asked, what was drawn, the knee's bend, planted or not).
//   npx tsx scripts/probes/motion-bar/clip-legs.ts <clip> [from=run] [to=bball_idle_stand] [trace=1] [knob=value ...]
import { readFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, TransformNode, Vector3, type AbstractMesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { CharacterAnimator } from '../../../lib/babylon/anim/CharacterAnimator';
import { registerAuthoredClips } from '../../../lib/babylon/anim/authored';
import { mountFootPlanting } from '../../../lib/babylon/anim/FootPlanting';
import { neverBindPose, sanitizeImportedGroups } from '../../../lib/babylon/anim/importSanitizer';
import { boneNode } from '../../../lib/babylon/anim/boneLookup';
const [clip = 'bball_hesi_v2_right', ...kv] = process.argv.slice(2);
const opt: Record<string, string> = Object.fromEntries(kv.map((p) => p.split('=')));
const { from = 'run', to = 'bball_idle_stand', trace = '0', ...knobs } = opt;
async function main(): Promise<void> {
  setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(knobs)) setFeelOverride(k, Number(v));
  for (const layer of [false, true]) {
    const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene); const quiet = console.info; console.info = () => {};
    const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
    for (const g of r.animationGroups) g.stop(); const sk = r.skeletons[0]; sanitizeImportedGroups(r.animationGroups);
    const A = new CharacterAnimator(scene, r.animationGroups); registerAuthoredClips(A, scene, sk, null); neverBindPose(A, 'idle_stand'); console.info = quiet;
    (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60; scene.useConstantAnimationDeltaTime = true;
    const root = r.meshes[0] as unknown as TransformNode; root.rotationQuaternion ??= Quaternion.Identity(); const face = root.rotationQuaternion.clone();
    const L = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'].map((b) => boneNode(sk, b)!), asked: Quaternion[] = L.map(() => new Quaternion());
    scene.onAfterAnimationsObservable.add(() => L.forEach((n, i) => asked[i].copyFrom(n.rotationQuaternion!)));
    const P = layer ? mountFootPlanting(scene, r.meshes[1] as AbstractMesh, sk, { root }) : null;
    const ang = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180 / Math.PI, bend = (q: Quaternion) => ang(q, Quaternion.Identity());
    // the body's own front, as the foot layer reads it
    let worstAll = [0, ''] as [number, string];
    for (const mps of [0, 0.5, 1, 1.5, 2, 3, 4, 5]) for (const phase of [0, 7, 14, 21]) for (const way of [1, -1, 0]) {   // forward, backward, sideways
      root.position.set(0, 0, 0); root.rotationQuaternion = face.clone(); const step = (n: number, v: number, each?: (i: number) => void) => { for (let i = 0; i < n; i++) { const f = root.forward, s = root.right; const d = way === 0 ? s : f.scale(way); root.position.addInPlace(d.scale(v / 60)); scene.render(); each?.(i); } };
      A.play(from, { loop: true, fadeSec: 0, restart: true }); step(40 + phase, mps); A.play(clip, { loop: false, fadeSec: 0.08, restart: true });
      let was = L.map((n) => n.rotationQuaternion!.clone()), wasA = asked.map((q) => q.clone()); let most = [0, 0, 0] as [number, number, number]; const log: string[] = [];
      const look = (i: number) => { L.forEach((n, k) => { const d = ang(was[k], n.rotationQuaternion!); if (d > most[0]) most = [d, i, k]; });
        log.push(`${i} ` + [0, 1].map((k) => `${k ? 'R' : 'L'} thigh ${ang(was[k], L[k].rotationQuaternion!).toFixed(0)} (clip ${ang(wasA[k], asked[k]).toFixed(0)}) knee ${bend(L[k + 2].rotationQuaternion!).toFixed(0)} (clip ${bend(asked[k + 2]).toFixed(0)})${P && (k ? P.debug.right : P.debug.left).planted ? ' down' : ''}`).join(' | '));
        was = L.map((n) => n.rotationQuaternion!.clone()); wasA = asked.map((q) => q.clone()); };
      step(48, mps, look); A.play(to, { loop: true, fadeSec: 0.12 }); step(20, mps, (i) => look(48 + i));
      if (most[0] > worstAll[0]) worstAll = [most[0], `${mps} m/s ${way === 1 ? 'forward' : way ? 'backward' : 'sideways'} phase ${phase}: ${['left thigh', 'right thigh', 'left shin', 'right shin'][most[2]]} at frame ${most[1]}\n     ` + (trace === '1' ? log.slice(Math.max(0, most[1] - 5), most[1] + 5).join('\n     ') : '')];
      if (most[0] > 35) console.log(`   ${layer ? 'with the foot layer' : 'clip alone'} ${mps} way ${way} phase ${phase}: ${most[0].toFixed(0)} deg, frame ${most[1]}`);
    }
    console.log(`${clip} ${layer ? 'WITH the foot layer' : 'the clip ALONE'}: most in a frame ${worstAll[0].toFixed(0)} deg, ${worstAll[1]}`); P?.dispose(); scene.dispose();
  }
}
void main().then(() => process.exit(0));
