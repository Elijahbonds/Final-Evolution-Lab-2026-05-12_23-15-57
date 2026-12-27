// CLIP QUALITY (LIBRARY slice 3, 2026-12-26): one basic motion reading for an exercise loop, from its joints on every frame.
//
// The measures of the audit's probe (scripts/probes/library-audit/clip-quality.ts, which grew out of exerciseFixes.test.ts),
// moved here so the guard (scripts/library-clip-quality-tests.ts), the probe and a test read ONE definition:
//   seam      the largest joint gap between the last frame and the first (a loop that does not close pops once a lap)
//   pop       the largest ONE-FRAME spike in a joint's speed: its speed on a frame minus the larger of its speeds two frames
//             either side. It fails only when the spike is also 2.5 times its neighbours (`ratio`): a jump's arm swing peaks
//             sharply and is not a pop
//   trunk     the share of frames a wrist or an elbow is inside the trunk (nearer than 7 cm to the hips-to-neck line)
//   head      the share of frames a wrist is IN the head: nearer than 7.5 cm to the skull's centre and either buried
//             (nearer than HEAD_BURIED) or passing (moving against the head faster than MOVING)
//   legs      the share of frames one leg is IN the other: shins or thighs nearer than 5 cm and either buried (nearer than
//             LEGS_BURIED) or passing (moving against each other faster than MOVING)
//   planter   on loops where the body is down (the hips under half their standing height for most of the loop): how far the
//             foot planter's contact machine (FootPlanting.stepContact) would hold an ankle from where the clip puts it
//   wander    on the pad loops only: how far an elbow leaves its first point
//
// HELD, OR THROUGH (the false positives the audit named, fixed by rule and not by a list). The first version counted every
// frame a wrist was near the skull's centre or two leg bones were near each other. A hand HELD on the head (a seated twist,
// a rope crunch) and legs held STACKED or CROSSED (a Copenhagen plank, a dancer or iron-cross stretch) are poses, and they
// read as faults for the whole loop. What a watcher sees as a fault is a limb going THROUGH another: so a near frame counts
// only when the two are also moving against each other (a limb that is passing), or when one is buried so deep in the other
// that no pose explains it. A limb that rests where it is and moves with what it rests on is not counted.
//
// What this is NOT: the stage. The stage adds the planter, the clip polish and the props; this reads the authored keys alone.
import { Vector3 } from '@babylonjs/core';
import { DEFAULT_CONTACT, stepContact, type ContactState } from '../FootPlanting';

export const QUALITY_JOINTS = ['Hips', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'] as const;
export type QFrame = Record<string, Vector3>;

export const GATE = { seam: 0.02, pop: 1.5, popRatio: 2.5, trunk: 0.05, head: 0.05, legs: 0.05, planter: 0.10, wander: 0.03 } as const;
/** near: a wrist to the skull's centre, a leg bone to the other leg's */
export const HEAD_NEAR = 0.075, LEGS_NEAR = 0.05;
/** buried: so deep that no held pose explains it (a skull is ~9 cm from its centre to the scalp; a shin ~4.5 cm thick) */
export const HEAD_BURIED = 0.035, LEGS_BURIED = 0.02;
/** passing: the two move against each other faster than this (m/s); a held pose drifts well under it */
export const MOVING = 0.3;
export type FailKind = 'seam' | 'pop' | 'trunk' | 'head' | 'legs' | 'planter' | 'wander' | 'does-not-build';
export const FAIL_KINDS: readonly FailKind[] = ['seam', 'pop', 'trunk', 'head', 'legs', 'planter', 'wander', 'does-not-build'];

export interface Reading {
  frames: number; seam: number; seamJoint: string; pop: number; popAt: string; ratio: number; peak: number;
  trunk: number; trunkDeep: number; head: number; headNear: number; headDeep: number; legs: number; legsNear: number; legsDeep: number;
  planter: number; wander: number | null; fails: FailKind[]; score: number;
}

function segClosest(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): { d: number; a: Vector3; b: Vector3 } {
  const d1 = q1.subtract(p1), d2 = q2.subtract(p2), r = p1.subtract(p2);
  const a = d1.lengthSquared(), e = d2.lengthSquared(), f = Vector3.Dot(d2, r);
  let s = 0, t = 0;
  if (a > 1e-9 && e > 1e-9) {
    const b = Vector3.Dot(d1, d2), c = Vector3.Dot(d1, r), den = a * e - b * b;
    s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
    t = (b * s + f) / e;
    if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
  }
  const A = p1.add(d1.scale(s)), B = p2.add(d2.scale(t));
  return { d: Vector3.Distance(A, B), a: A, b: B };
}
function toLine(p: Vector3, a: Vector3, b: Vector3): number {
  const ab = b.subtract(a), t = Math.min(1, Math.max(0, Vector3.Dot(p.subtract(a), ab) / ab.lengthSquared()));
  return Vector3.Distance(p, a.add(ab.scale(t)));
}
const skullOf = (f: QFrame): Vector3 => f.Head.add(f.Head.subtract(f.Neck).normalize().scale(0.08));

/**
 * Read a loop. `fs` is every frame of it at 30 a second (the last frame is the first again); `stand` the same joints standing
 * at bind. `pad`: the stage draws a preacher pad for it (the elbows must stay on one point).
 */
export function readLoop(fs: QFrame[], stand: QFrame, pad = false): Reading {
  const n = fs.length, m = n - 1;
  let seam = 0, seamJoint = '';
  for (const j of QUALITY_JOINTS) { const d = Vector3.Distance(fs[0][j], fs[n - 1][j]); if (d > seam) { seam = d; seamJoint = j; } }
  let pop = 0, popAt = '', peak = 0, ratio = 0;
  for (const j of QUALITY_JOINTS) {
    const v = Array.from({ length: m }, (_, i) => Vector3.Distance(fs[i + 1][j], fs[i][j]) * 30);
    for (let i = 0; i < m; i++) {
      peak = Math.max(peak, v[i]);
      const nb = Math.max(v[(i - 2 + m) % m], v[(i + 2) % m]);
      const spike = v[i] - nb;
      if (spike > pop) { pop = spike; popAt = `${j}@${i}`; ratio = v[i] / (nb + 0.5); }
    }
  }
  let trunkN = 0, trunkDeep = 1, headN = 0, headNear = 0, headDeep = 1, legsN = 0, legsNear = 0, legsDeep = 1;
  for (let i = 0; i < m; i++) {
    const f = fs[i], g = fs[i + 1];   // (g: the next frame of the lap; fs[m] is fs[0])
    const dTrunk = Math.min(...['LeftHand', 'RightHand', 'LeftForeArm', 'RightForeArm'].map((j) => toLine(f[j], f.Hips, f.Neck)));
    trunkDeep = Math.min(trunkDeep, dTrunk); if (dTrunk < 0.07) trunkN++;
    // a wrist in the head: near the skull's centre, and buried or passing (its place against the skull changing)
    const sk = skullOf(f), sk1 = skullOf(g);
    let headBad = false, headClose = false;
    for (const h of ['LeftHand', 'RightHand']) {
      const d = Vector3.Distance(f[h], sk);
      headDeep = Math.min(headDeep, d);
      if (d >= HEAD_NEAR) continue;
      headClose = true;
      const rel = g[h].subtract(sk1).subtract(f[h].subtract(sk)).length() * 30;
      if (d < HEAD_BURIED || rel > MOVING) headBad = true;
    }
    if (headClose) headNear++;
    if (headBad) headN++;
    // one leg in the other: shins or thighs near, and buried or passing (the nearest points sliding against each other)
    let legsBad = false, legsClose = false;
    for (const [a, b] of [['Leg', 'Foot'], ['UpLeg', 'Leg']] as const) {
      const c = segClosest(f[`Left${a}`], f[`Left${b}`], f[`Right${a}`], f[`Right${b}`]);
      legsDeep = Math.min(legsDeep, c.d);
      if (c.d >= LEGS_NEAR) continue;
      legsClose = true;
      const c1 = segClosest(g[`Left${a}`], g[`Left${b}`], g[`Right${a}`], g[`Right${b}`]);
      const rel = c1.a.subtract(c1.b).subtract(c.a.subtract(c.b)).length() * 30;
      if (c.d < LEGS_BURIED || rel > MOVING) legsBad = true;
    }
    if (legsClose) legsNear++;
    if (legsBad) legsN++;
  }
  // the planter's fight (two laps), only where the body is down
  let planter = 0;
  const hipsLow = fs.map((f) => f.Hips.y).sort((a, b) => a - b)[Math.floor(m / 2)] < stand.Hips.y * 0.5;
  if (hipsLow) for (const s of ['Left', 'Right']) {
    let st: ContactState = { planted: false, pin: { x: 0, y: 0, z: 0 } };
    for (let k = 0; k < 2 * m; k++) {
      const a = fs[k % m][`${s}Foot`];
      st = stepContact(st, a.y, { x: a.x, y: a.y, z: a.z }, DEFAULT_CONTACT);
      if (st.planted) planter = Math.max(planter, Math.hypot(a.x - st.pin.x, a.z - st.pin.z));
    }
  }
  const wander = pad ? Math.max(...['Left', 'Right'].map((s) => Math.max(...fs.map((f) => Vector3.Distance(f[`${s}ForeArm`], fs[0][`${s}ForeArm`]))))) : null;
  const R: Reading = {
    frames: n, seam, seamJoint, pop, popAt, ratio, peak, trunk: trunkN / m, trunkDeep, head: headN / m, headNear: headNear / m, headDeep,
    legs: legsN / m, legsNear: legsNear / m, legsDeep, planter, wander, fails: [], score: 0,
  };
  if (seam > GATE.seam) R.fails.push('seam');
  if (pop > GATE.pop && ratio > GATE.popRatio) R.fails.push('pop');
  if (R.trunk > GATE.trunk) R.fails.push('trunk');
  if (R.head > GATE.head) R.fails.push('head');
  if (R.legs > GATE.legs) R.fails.push('legs');
  if (planter > GATE.planter) R.fails.push('planter');
  if (wander !== null && wander > GATE.wander) R.fails.push('wander');
  R.score = seam / GATE.seam + (ratio > GATE.popRatio ? pop / GATE.pop : 0) + R.trunk / 0.25 + R.head / 0.25 + R.legs / 0.25 + planter / 0.2 + (wander ?? 0) / GATE.wander;
  return R;
}

export const DOES_NOT_BUILD: Reading = { frames: 0, seam: 0, seamJoint: '', pop: 0, popAt: '', ratio: 0, peak: 0, trunk: 0, trunkDeep: 0, head: 0, headNear: 0, headDeep: 0, legs: 0, legsNear: 0, legsDeep: 0, planter: 0, wander: null, fails: ['does-not-build'], score: 99 };
