// LIBRARY-AUDIT (2026-12-26, audit only): one basic motion-quality reading for EVERY exercise loop on both kit bodies.
//   npx tsx scripts/probes/library-audit/clip-quality.ts <out.json> [clip…]        (env VERIFY=1: check the fast path)
// The harness and measures of lib/babylon/anim/authored/exerciseFixes.test.ts (the real builders, the real bodies, a NullEngine,
// every frame of the loop at 30 a second), made general so they can be read on a clip nobody has looked at:
//   seam      the largest joint gap between the last frame and the first (a loop that does not close pops once a lap)
//   pop       the largest ONE-FRAME spike in a joint's speed: its speed on a frame minus the larger of its speeds two frames
//             either side (a hand that travels fast is not a pop; a joint that jumps and stops is). It fails the gate only when
//             the spike is also 2.5 times its neighbours (`ratio`): a jump's arm swing peaks sharply and is not a pop
//   peak      the largest joint speed (m/s), for reading beside `pop`
//   trunk     the share of frames a wrist or an elbow is inside the trunk (nearer than 7 cm to the hips-to-neck line; a trunk is
//             about 11 cm deep from that line to the chest), and the deepest reading
//   head      the share of frames a wrist is inside the head (nearer than 7.5 cm to the skull's centre)
//   legs      the share of frames the two shins or the two thighs pass through each other (segments nearer than 5 cm)
//   floor     how far the lowest joint goes under the floor allowance (ankles under their standing height; wrists, knees, hips
//             and head under 2 cm). READ ONLY, not in the gate or the score: the stage grounds the body itself, so the keys'
//             floor is not the stage's (scripts/probes/visual-pass/stage-strips.mts header, measured there)
//   planter   on loops where the body is down (the hips under half their standing height for most of the loop): how far the foot
//             planter (FootPlanting.stepContact, the contact machine) would hold an ankle from where the clip puts it before it
//             lets go: the knee-rock's defect (a lying body's foot pinned). Over 10 cm is a visible fight.
//   wander    on the pad loops only (the stage draws a preacher pad): how far an elbow leaves its first point
// What this is NOT: the stage. The stage adds the planter, the clip polish and the props; this reads the authored keys alone.
// A clip this flags is a candidate; scripts/probes/visual-pass/stage-strips.mts on the same clip is the picture.
import fs from 'node:fs';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../../../lib/babylon/anim/boneLookup';
import { DEFAULT_CONTACT, stepContact, type ContactState } from '../../../lib/babylon/anim/FootPlanting';
import { EXERCISE_BUILDERS } from '../../../lib/babylon/anim/authored/exercise';
import { DEMO_PROPS, TRAVEL_CLIPS } from '../../../lib/library/demo';

const BODIES = { male: 'public/models/candidates/fel-kit-male.glb', female: 'public/models/candidates/fel-kit-female.glb' } as const;
type Body = keyof typeof BODIES;
const JOINTS = ['Hips', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
export const GATE = { seam: 0.02, pop: 1.5, popRatio: 2.5, trunk: 0.05, head: 0.05, legs: 0.05, floor: 0.03, planter: 0.10, wander: 0.03 } as const;
type Frame = Record<string, Vector3>;

function segDist(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): number {
  const d1 = q1.subtract(p1), d2 = q2.subtract(p2), r = p1.subtract(p2);
  const a = d1.lengthSquared(), e = d2.lengthSquared(), f = Vector3.Dot(d2, r);
  let s = 0, t = 0;
  if (a > 1e-9 && e > 1e-9) {
    const b = Vector3.Dot(d1, d2), c = Vector3.Dot(d1, r), den = a * e - b * b;
    s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
    t = (b * s + f) / e;
    if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
  }
  return Vector3.Distance(p1.add(d1.scale(s)), p2.add(d2.scale(t)));
}
function toLine(p: Vector3, a: Vector3, b: Vector3): number {
  const ab = b.subtract(a), t = Math.min(1, Math.max(0, Vector3.Dot(p.subtract(a), ab) / ab.lengthSquared()));
  return Vector3.Distance(p, a.add(ab.scale(t)));
}

export interface Reading { clip: string; body: Body; frames: number; seam: number; seamJoint: string; pop: number; popAt: string; ratio: number; peak: number; trunk: number; trunkDeep: number; head: number; legs: number; floor: number; floorAt: string; planter: number; wander: number | null; travel: boolean; fails: string[]; score: number }

async function main() {
  const [outFile, ...only] = process.argv.slice(2);
  const all: Reading[] = [];
  for (const [body, file] of Object.entries(BODIES) as [Body, string][]) {
    const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
    const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + fs.readFileSync(file).toString('base64'), scene, undefined, '.glb');
    for (const g of r.animationGroups) g.stop();
    const sk: Skeleton = r.skeletons[0];
    const bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>();
    for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
    const reset = () => { for (const x of [...scene.animationGroups]) x.stop(); for (const [n, t] of bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); } scene.render(); };
    const read = (): Frame => Object.fromEntries(JOINTS.map((j) => { const n = boneNode(sk, j)!; n.computeWorldMatrix(true); return [j, n.getAbsolutePosition().clone()]; }));
    reset();
    const stand = read();
    const ankle0 = Math.min(stand.LeftFoot.y, stand.RightFoot.y);
    const t0 = Date.now();
    for (const [clip, build] of EXERCISE_BUILDERS) {
      if (only.length && !only.includes(clip)) continue;
      reset();
      const g: AnimationGroup | null = build(scene, sk);
      if (!g) { all.push({ clip, body, frames: 0, seam: 0, seamJoint: '', pop: 0, popAt: '', ratio: 0, peak: 0, trunk: 0, trunkDeep: 0, head: 0, legs: 0, floor: 0, floorAt: '', planter: 0, wander: null, travel: false, fails: ['does-not-build'], score: 99 }); continue; }
      const fs_: Frame[] = [];
      for (let f = g.from; f <= g.to; f++) { reset(); g.start(false, 1, g.from, g.to, false); g.goToFrame(f); scene.render(); fs_.push(read()); }
      g.stop(); g.dispose();
      const n = fs_.length;
      // seam
      let seam = 0, seamJoint = '';
      for (const j of JOINTS) { const d = Vector3.Distance(fs_[0][j], fs_[n - 1][j]); if (d > seam) { seam = d; seamJoint = j; } }
      // speeds (the loop's own frames; the last frame is the first again, so the lap wraps at n-1)
      const m = n - 1;
      let pop = 0, popAt = '', peak = 0, ratio = 0;
      for (const j of JOINTS) {
        const v = Array.from({ length: m }, (_, i) => Vector3.Distance(fs_[i + 1][j], fs_[i][j]) * 30);
        for (let i = 0; i < m; i++) {
          peak = Math.max(peak, v[i]);
          const nb = Math.max(v[(i - 2 + m) % m], v[(i + 2) % m]);
          const spike = v[i] - nb;
          if (spike > pop) { pop = spike; popAt = `${j}@${i}`; ratio = v[i] / (nb + 0.5); }
        }
      }
      // through the body
      let trunkN = 0, trunkDeep = 1, headN = 0, legsN = 0, floor = 0, floorAt = '';
      for (let i = 0; i < m; i++) {
        const f = fs_[i];
        const dTrunk = Math.min(...['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'].map((j) => toLine(f[j], f.Hips, f.Neck)));
        trunkDeep = Math.min(trunkDeep, dTrunk); if (dTrunk < 0.07) trunkN++;
        const skull = f.Head.add(f.Head.subtract(f.Neck).normalize().scale(0.08));
        if (Math.min(Vector3.Distance(f.LeftHand, skull), Vector3.Distance(f.RightHand, skull)) < 0.075) headN++;
        if (Math.min(segDist(f.LeftLeg, f.LeftFoot, f.RightLeg, f.RightFoot), segDist(f.LeftUpLeg, f.LeftLeg, f.RightUpLeg, f.RightLeg) < 0.05 ? 0 : 1) < 0.05) legsN++;
        for (const j of JOINTS) {
          const allow = j.endsWith('Foot') ? ankle0 : 0.02;
          const under = allow - f[j].y;
          if (under > floor) { floor = under; floorAt = `${j}@${i}`; }
        }
      }
      // the planter's fight (two laps)
      let planter = 0;
      const hipsLow = fs_.map((f) => f.Hips.y).sort((a, b) => a - b)[Math.floor(m / 2)] < stand.Hips.y * 0.5;
      if (hipsLow) for (const s of ['Left', 'Right']) {
        let st: ContactState = { planted: false, pin: { x: 0, y: 0, z: 0 } };
        for (let k = 0; k < 2 * m; k++) {
          const a = fs_[k % m][`${s}Foot`];
          st = stepContact(st, a.y, { x: a.x, y: a.y, z: a.z }, DEFAULT_CONTACT);
          if (st.planted) planter = Math.max(planter, Math.hypot(a.x - st.pin.x, a.z - st.pin.z));
        }
      }
      const pad = DEMO_PROPS[clip] === 'preacher';
      const wander = pad ? Math.max(...['Left', 'Right'].map((s) => Math.max(...fs_.map((f) => Vector3.Distance(f[`${s}ForeArm`], fs_[0][`${s}ForeArm`]))))) : null;
      const travel = !!TRAVEL_CLIPS[clip];
      const R: Reading = { clip, body, frames: n, seam, seamJoint, pop, popAt, ratio, peak, trunk: trunkN / m, trunkDeep, head: headN / m, legs: legsN / m, floor, floorAt, planter, wander, travel, fails: [], score: 0 };
      if (seam > GATE.seam) R.fails.push('seam');
      if (pop > GATE.pop && ratio > GATE.popRatio) R.fails.push('pop');
      if (R.trunk > GATE.trunk) R.fails.push('trunk');
      if (R.head > GATE.head) R.fails.push('head');
      if (R.legs > GATE.legs) R.fails.push('legs');
      if (planter > GATE.planter) R.fails.push('planter');
      if (wander !== null && wander > GATE.wander) R.fails.push('wander');
      R.score = seam / GATE.seam + (ratio > GATE.popRatio ? pop / GATE.pop : 0) + R.trunk / 0.25 + R.head / 0.25 + R.legs / 0.25 + planter / 0.2 + (wander ?? 0) / GATE.wander;
      all.push(R);
    }
    console.error(`${body}: ${all.filter((x) => x.body === body).length} clips in ${((Date.now() - t0) / 1000).toFixed(0)} s (standing ankle ${ankle0.toFixed(3)} m)`);
    scene.dispose();
  }
  if (outFile) fs.writeFileSync(outFile, JSON.stringify(all));
  const clips = [...new Set(all.map((x) => x.clip))];
  const worst = clips.map((c) => all.filter((x) => x.clip === c).sort((a, b) => b.score - a.score)[0]);
  const failing = worst.filter((x) => clips.length && all.some((y) => y.clip === x.clip && y.fails.length));
  console.log(`clips ${clips.length}; clean on both bodies ${clips.length - failing.length}; failing a gate on either body ${failing.length}`);
  for (const k of ['seam', 'pop', 'trunk', 'head', 'legs', 'planter', 'wander', 'does-not-build']) console.log(`  ${k}: ${clips.filter((c) => all.some((y) => y.clip === c && y.fails.includes(k))).length}`);
  for (const x of worst.sort((a, b) => b.score - a.score).slice(0, 40)) console.log(`${x.score.toFixed(1).padStart(6)}  ${x.clip.padEnd(34)} ${x.body.padEnd(6)} [${[...new Set(all.filter((y) => y.clip === x.clip).flatMap((y) => y.fails))].join(',')}] seam ${x.seam.toFixed(3)} pop ${x.pop.toFixed(2)} x${x.ratio.toFixed(1)} (${x.popAt}) peak ${x.peak.toFixed(1)} trunk ${(x.trunk * 100).toFixed(0)}% (${x.trunkDeep.toFixed(3)}) head ${(x.head * 100).toFixed(0)}% legs ${(x.legs * 100).toFixed(0)}% floor ${x.floor.toFixed(3)} (${x.floorAt}) planter ${x.planter.toFixed(2)}${x.wander !== null ? ` wander ${x.wander.toFixed(3)}` : ''}`);
}
void main();
