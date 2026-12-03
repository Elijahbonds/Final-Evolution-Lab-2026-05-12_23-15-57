// PASS-2 (Dec 2 gameplay audit, "plant the feet"): THE STOP BENCH — how far a planted foot skates through a STOP, headless.
// Same build as slide-bench.mts (NullEngine, a virtual 60 fps clock, the shipped hero rig and the 1v1 hero's clips, the basketball tree,
// MoveLegs, the foot planter, footGlide last). The body runs straight ahead at --speed, brakes at --decel to a stop, then stands.
//
// The read is footGlide's header read: the STANCE foot (the lower ankle) within 3 cm of its own floor (each foot's floor learnt standing
// before the run), its travel in the WORLD summed over the stop window (from the first braking frame to --hold s after the body stopped).
//
//   npx tsx scripts/probes/hoops-gap/stop-bench.mts [--speed 4.5] [--decel 15] [--hold 1.0] [--ball 0|1] [--trace]
//   env: FEEL='{"knob.id": value}' (feel-panel values, as the rig's FEEL)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
let vt = 1000; const DT = 1 / 60;
Object.defineProperty(globalThis, 'performance', { value: { now: () => vt }, configurable: true });
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const BJS = await import('@babylonjs/core');
await import('@babylonjs/loaders/glTF/index.js');
const un = <T,>(ns: T): T => ((ns as unknown as { default?: T }).default ?? ns);
const { setFeelUser, setFeelSession, setFeelOverride } = un(await import(APP + '/lib/feel-panel/feel.ts'));
setFeelUser(true); setFeelSession(null);
if (process.env.FEEL) for (const [k, v] of Object.entries(JSON.parse(process.env.FEEL))) setFeelOverride(k, Number(v));
const { CharacterAnimator } = un(await import(APP + '/lib/babylon/anim/CharacterAnimator.ts'));
const { registerAuthoredClips } = un(await import(APP + '/lib/babylon/anim/authored/index.ts'));
const { sanitizeImportedGroups, neverBindPose } = un(await import(APP + '/lib/babylon/anim/importSanitizer.ts'));
const { installSafePlay } = un(await import(APP + '/lib/babylon/anim/clipRegistry.ts'));
const { installOpponentMotion, HERO_CAPTURE, variantFor } = un(await import(APP + '/lib/babylon/anim/opponentMotion.ts'));
const { rightHandHoops, leftDribbleTwins } = un(await import(APP + '/lib/babylon/anim/hoopsHand.ts'));
const { solveArmsDown } = un(await import(APP + '/lib/babylon/anim/restPose.ts'));
const { applyRestPoseToSkeleton } = un(await import(APP + '/lib/babylon/anim/restPoseApply.ts'));
const { mountFootPlanting } = un(await import(APP + '/lib/babylon/anim/FootPlanting.ts'));
const { FootGlide } = un(await import(APP + '/lib/babylon/anim/footGlide.ts'));
const { MoveLegs } = un(await import(APP + '/lib/babylon/anim/moveLegs.ts'));
const { boneNode } = un(await import(APP + '/lib/babylon/anim/boneLookup.ts'));
const BT = un(await import(APP + '/lib/babylon/anim/basketballTree.ts'));
const { HipSteer } = un(await import(APP + '/lib/babylon/anim/hipSteer.ts'));
const { NullEngine, Scene, FreeCamera, Vector3, SceneLoader } = BJS;
const SPEED = Number(arg('--speed', '4.5')), DECEL = Number(arg('--decel', '15')), HOLD = Number(arg('--hold', '1.0'));
const BALL = arg('--ball', '1') === '1', GLIDE = arg('--glide', '1') === '1';
const TOP_MPS = 6.4;

const engine = new NullEngine();
(engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => DT * 1000;
const scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true; scene.metadata = { felModeId: 'onevone' };
new FreeCamera('c', new Vector3(0, 1, -3), scene);
const b64 = fs.readFileSync(path.join(APP, 'public/models/fel-hero.glb')).toString('base64');
const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + b64, scene, undefined, '.glb');
for (const g of r.animationGroups) g.stop();
const root = r.meshes[0] as unknown as import('@babylonjs/core').TransformNode;
root.rotationQuaternion = null; root.rotation = new Vector3(0, 0, 0); root.scaling.setAll(1); root.position.set(0, 0, 0);
const sk = r.skeletons[0];
sanitizeImportedGroups(r.animationGroups);
const animator = new CharacterAnimator(scene, r.animationGroups);
registerAuthoredClips(animator, scene, sk);
neverBindPose(animator, 'idle_stand'); installSafePlay(animator, 'onevone-me');
installOpponentMotion(animator, scene, sk, undefined, HERO_CAPTURE);
applyRestPoseToSkeleton(sk, solveArmsDown(sk));
const skinned = r.meshes.find((m) => m.skeleton === sk) ?? r.meshes[0];
mountFootPlanting(scene, skinned, sk, { root, intensity: 1 });
animator.play('idle_stand', { loop: true });
rightHandHoops(animator, sk); leftDribbleTwins(animator, sk);
const tree = new BT.BasketballAnimTree(animator);
tree.attachSteer(HipSteer.for(scene, sk, root));
tree.attachLegs(MoveLegs.for(scene, sk, (n: string) => animator.groupFor(n), (n: string) => variantFor(n, animator.clipNames)));
const glide = GLIDE ? FootGlide.for(scene, sk, root) : null;
const lf = boneNode(sk, 'LeftFoot')!, rf = boneNode(sk, 'RightFoot')!;
const rows: { l: number[]; r: number[]; root: number[]; phase: string; st: string; modes: string }[] = [];
let sp = 0;
const frame = (phase: string) => {
  vt += DT * 1000;
  root.position.z += sp * DT;
  const st = tree.update({ dtSec: DT, speedMps: sp, speed01: Math.min(1, sp / TOP_MPS), crossover: false, nearestDefender: Infinity, hasBall: BALL, shooting: false, dunking: false, driving: false, defending: false, bracing: false, staggered: false, ...(sp > 0.6 ? { travelOffRad: 0 } : {}) });
  scene.render();
  for (const n of [lf, rf]) n.computeWorldMatrix(true);
  const a = lf.getAbsolutePosition(), b = rf.getAbsolutePosition();
  rows.push({ l: [a.x, a.y, a.z], r: [b.x, b.y, b.z], root: [root.position.x, root.position.z], phase, st: String(st), modes: glide ? glide.modes.join('/') : '-' });
};
for (let i = 0; i < 60; i++) frame('stand');
for (let i = 0; i < 30; i++) { sp = SPEED * (i + 1) / 30; frame('ramp'); }
for (let i = 0; i < 120; i++) frame('run');
while (sp > 0) { sp = Math.max(0, sp - DECEL * DT); frame('stop'); }
for (let i = 0; i < Math.round(HOLD * 60); i++) frame('stand2');
// each foot's floor: its 5th-percentile height standing before the run
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
const stand = rows.filter((x) => x.phase === 'stand').slice(30);
const fl = [pct(stand.map((x) => x.l[1]), 0.05), pct(stand.map((x) => x.r[1]), 0.05)];
let stopSlide = 0, stopAny = 0, worst = 0, frames = 0, runSlide = 0, runFrames = 0;
const trace: string[] = [];
for (let i = 1; i < rows.length; i++) {
  const f = rows[i], p = rows[i - 1];
  const lowL = f.l[1] <= f.r[1];
  const stance = lowL ? f.l : f.r, stanceP = lowL ? p.l : p.r, stanceFl = lowL ? fl[0] : fl[1];
  const d = Math.hypot(stance[0] - stanceP[0], stance[2] - stanceP[2]) * 100;
  const on = stance[1] < stanceFl + 0.03;
  const inStop = f.phase === 'stop' || f.phase === 'stand2';
  if (inStop) {
    frames++;
    if (on) { stopSlide += d; worst = Math.max(worst, d); }
    for (const [ft, fp, k] of [[f.l, p.l, 0], [f.r, p.r, 1]] as const) if (ft[1] < fl[k] + 0.03) stopAny += Math.hypot(ft[0] - fp[0], ft[2] - fp[2]) * 100;
  }
  if (f.phase === 'run' && on) { runSlide += d; runFrames++; }
  if (process.argv.includes('--trace') && inStop) trace.push(`${on ? '*' + d.toFixed(1) : ' '} ${i} ${f.phase} ${f.st} ${f.modes} | L y ${((f.l[1] - fl[0]) * 100).toFixed(1)} d ${(Math.hypot(f.l[0] - p.l[0], f.l[2] - p.l[2]) * 100).toFixed(1)} | R y ${((f.r[1] - fl[1]) * 100).toFixed(1)} d ${(Math.hypot(f.r[0] - p.r[0], f.r[2] - p.r[2]) * 100).toFixed(1)} | root ${((f.root[1] - p.root[1]) * 100).toFixed(1)}`);
}
if (trace.length) console.log(trace.join('\n'));
console.log(JSON.stringify({ speed: SPEED, decel: DECEL, ball: BALL, glide: GLIDE, feel: process.env.FEEL ?? null, stopFrames: frames, stopStanceSlideCm: +stopSlide.toFixed(1), stopAnyGroundedFootTravelCm: +stopAny.toFixed(1), worstFrameCm: +worst.toFixed(2), runStanceSlideCmPerFrame: +(runSlide / Math.max(1, runFrames)).toFixed(2) }));
process.exit(0);
