// lane/anim-polish: THE FOOT BENCH (from hoops-gap/stop-bench.mts, PASS-2's STOP BENCH) — how far a planted foot skates through a STOP, headless.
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
const { mountAnimPolish } = un(await import(APP + '/lib/babylon/anim/animPolish.ts'));
const SPEED = Number(arg('--speed', '4.5')), DECEL = Number(arg('--decel', '15')), HOLD = Number(arg('--hold', '1.0')), TURN = Number(arg('--turn', '0'));
const BALL = arg('--ball', '1') === '1';
const TOP_MPS = 6.4;
// lane/anim-polish: the same hero, clips, tree and leg layers as the stop bench, plus the polish layer LAST (animPolish), and the feet read
// AS DRAWN (an onAfterRender observer inserted first: before the layer puts its bones back). Phases: stand, ramp, run (a TURN deg cut at
// its middle, --turn), stop, stand. Per phase, the rig's planted test (page.js analyse): the lower foot within 5 cm of the 5th-percentile
// foot height, not rising (> 2 mm a frame) — its travel cm/s, cm per step, p90 cm a frame — and the leg bones' pops (page.js's test).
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
FootGlide.for(scene, sk, root);
const pol = mountAnimPolish({ scene, skeleton: sk, root, ball: null });
const W = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'].map((n) => boneNode(sk, n)!);
const lf = boneNode(sk, 'LeftFoot')!, rf = boneNode(sk, 'RightFoot')!;
const rows: { l: number[]; r: number[]; root: number[]; phase: string; q: number[][]; modes: string }[] = [];
let cur: { l: number[]; r: number[]; q: number[][]; modes: string } | null = null;
scene.onAfterRenderObservable.add(() => { const a = lf.getAbsolutePosition(), b = rf.getAbsolutePosition(); cur = { l: [a.x, a.y, a.z], r: [b.x, b.y, b.z], q: W.map((n) => { const q = n.rotationQuaternion!; return [q.x, q.y, q.z, q.w]; }), modes: pol.debug.feet.join('/') }; }, undefined, true);
let sp = 0, yaw = 0;
const frame = (phase: string) => {
  vt += DT * 1000;
  root.position.x += Math.sin(yaw) * sp * DT; root.position.z += Math.cos(yaw) * sp * DT; root.rotation.y = yaw;
  tree.update({ dtSec: DT, speedMps: sp, speed01: Math.min(1, sp / TOP_MPS), crossover: false, nearestDefender: Infinity, hasBall: BALL, shooting: false, dunking: false, driving: false, defending: false, bracing: false, staggered: false, ...(sp > 0.6 ? { travelOffRad: 0 } : {}) });
  scene.render();
  rows.push({ ...cur!, root: [root.position.x, root.position.z], phase });
};
for (let i = 0; i < 60; i++) frame('stand');
for (let i = 0; i < 30; i++) { sp = SPEED * (i + 1) / 30; frame('ramp'); }
for (let i = 0; i < 120; i++) { if (TURN && i >= 60 && i < 72) yaw += TURN * Math.PI / 180 / 12; frame(TURN && i >= 60 ? 'cut' : 'run'); }
while (sp > 0) { sp = Math.max(0, sp - DECEL * DT); frame('stop'); }
for (let i = 0; i < Math.round(HOLD * 60); i++) frame('stand2');
const pct = (a: number[], p: number) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
const floor = pct(rows.filter((x) => x.phase === 'stand').slice(30).flatMap((x) => [x.l[1], x.r[1]]), 0.05);   // the feet standing before the run: one floor for every run (a whole-run percentile moves with what the layer does to the feet)
const qa = (a: number[], b: number[]) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI * 60;
const speeds = W.map((_, j) => rows.map((x, i) => (i ? qa(rows[i - 1].q[j], x.q[j]) : 0)));
const out: Record<string, unknown> = { speed: SPEED, turn: TURN, feel: process.env.FEEL ?? null };
for (const ph of ['ramp', 'run', 'cut', 'stop', 'stand2']) {
  const slides: number[] = [], steps: number[] = []; const run: (number | null)[] = [null, null]; let pops = 0; const st3: number[] = [];
  for (let i = 1; i < rows.length; i++) {
    const f = rows[i], p = rows[i - 1]; if (f.phase !== ph) continue;
    for (const k of [0, 1]) {
      const ft = k ? f.r : f.l, fp = k ? p.r : p.l, o = k ? f.l : f.r;
      const pl = ft[1] < floor + 0.05 && ft[1] <= o[1] && !(ft[1] - fp[1] > 0.002);
      if (pl) { const s = Math.hypot(ft[0] - fp[0], ft[2] - fp[2]); slides.push(s); run[k] = (run[k] ?? 0) + s; } else if (run[k] !== null) { steps.push(run[k]!); run[k] = null; }
      if (ft[1] < floor + 0.03 && ft[1] <= o[1]) st3.push(Math.hypot(ft[0] - fp[0], ft[2] - fp[2]));   // footGlide's stance read: the lower foot within 3 cm
    }
    for (let j = 0; j < W.length; j++) { const w = speeds[j]; const nb: number[] = []; for (let k = Math.max(1, i - 6); k <= Math.min(rows.length - 1, i + 6); k++) if (k !== i) nb.push(w[k]); nb.sort((a, b) => a - b); const med = nb[Math.floor(nb.length / 2)] || 0; const side = Math.max(w[i - 3] || 0, w[i + 3] || 0); if (w[i] >= 600 && w[i] >= 3.5 * Math.max(med, 60) && w[i] >= 3 * side) { pops++; if (process.argv.includes('--pops')) console.log(`POP ${ph} frame ${i} ${['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'][j]} ${Math.round(w[i])} deg/s (around: ${[-3, -2, -1, 1, 2, 3].map((d) => Math.round(w[i + d] || 0)).join(' ')}) modes ${rows[i - 1].modes} -> ${rows[i].modes}`); } }
  }
  for (const k of [0, 1]) if (run[k] !== null) steps.push(run[k]!);
  const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  out[ph] = { planted: slides.length, cmS: +(mean(slides) * 6000).toFixed(1), p90cm: +(pct(slides, 0.9) * 100).toFixed(2), cmPerStep: +(mean(steps) * 100).toFixed(2), steps: steps.length, stance3cmS: +(mean(st3) * 6000).toFixed(1), legPops: pops, maxLegDegS: Math.round(Math.max(...speeds.flatMap((w) => w.filter((_, i) => rows[i].phase === ph)))) };
}
if (process.argv.includes('--trace')) for (const [i, f] of rows.entries()) if (i && f.phase !== 'stand') { const p = rows[i - 1]; console.log(`${i} ${f.phase} ${f.modes} LL ${Math.round(speeds[2][i])} LF ${Math.round(speeds[4][i])} L y${((f.l[1] - floor) * 100).toFixed(1)} d${(Math.hypot(f.l[0] - p.l[0], f.l[2] - p.l[2]) * 100).toFixed(1)} R y${((f.r[1] - floor) * 100).toFixed(1)} d${(Math.hypot(f.r[0] - p.r[0], f.r[2] - p.r[2]) * 100).toFixed(1)}`); }
console.log(JSON.stringify(out));
process.exit(0);
