// lane/hoops-anim: the pop guard's pure step — a jump is eased under the pop meter's floor and lands on the pose; a bone at its own pace,
// however fast, is never touched.
import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@babylonjs/core';
import { guardBone, guardStep, qAngleDeg, qExp, qLog, GUARD_HZ, GUARD_MAX_OFF_DEG, GUARD_PEAK_DEG_S } from './hoopsAnimFix';

const DT = 1 / 60;
const rotY = (deg: number): Quaternion => Quaternion.RotationAxis(new Vector3(0, 1, 0), (deg * Math.PI) / 180);
const rotX = (deg: number): Quaternion => Quaternion.RotationAxis(new Vector3(1, 0, 0), (deg * Math.PI) / 180);

/** Feed a sequence of wanted rotations; return the drawn ones. */
function run(wants: Quaternion[], hz = GUARD_HZ): Quaternion[] {
  const g = guardBone(); const out: Quaternion[] = [];
  for (const w of wants) { const o = new Quaternion(); guardStep(g, w, DT, hz, o); out.push(o); }
  return out;
}
const paces = (qs: Quaternion[]): number[] => qs.slice(1).map((q, i) => qAngleDeg(qs[i], q) / DT);
/** The pop meter's test (scripts/probes/hoops-anim/anim-ext.mjs): ≥ 600 deg/s, ≥ 3.5× the ±6-frame median (floored 60), ≥ 3× 3 frames away. */
function meterPops(qs: Quaternion[]): number[] {
  const w = [0, ...paces(qs)]; const out: number[] = [];
  for (let i = 1; i < w.length; i++) {
    const nb: number[] = []; for (let k = Math.max(1, i - 6); k <= Math.min(w.length - 1, i + 6); k++) if (k !== i) nb.push(w[k]);
    nb.sort((a, b) => a - b); const med = nb[Math.floor(nb.length / 2)] || 0; const side = Math.max(w[i - 3] || 0, w[i + 3] || 0);
    if (w[i] >= 600 && w[i] >= 3.5 * Math.max(med, 60) && w[i] >= 3 * side) out.push(i);
  }
  return out;
}

describe('hoopsAnimFix: the pop guard step', () => {
  it('log and exp are inverse', () => {
    for (const q of [rotY(10), rotX(-120), rotY(179).multiply(rotX(30))]) {
      const v = qLog(q, new Vector3()); expect(qAngleDeg(qExp(v, new Quaternion()), q)).toBeLessThan(1e-3);
    }
  });

  it('a bone at its own pace (a slow drift, a steady 900 deg/s swing) is drawn as the layers want; a swing out of a stand is let go after the hold and caught up smoothly', () => {
    const slow = Array.from({ length: 40 }, (_, i) => rotX(i * 0.5));
    const d0 = run(slow); for (let i = 0; i < slow.length; i++) expect(qAngleDeg(d0[i], slow[i])).toBeLessThan(1e-3);
    const fast = Array.from({ length: 100 }, (_, i) => rotY(i < 10 ? 0 : (i - 9) * 15));   // still, then 900 deg/s at once
    const d1 = run(fast);
    // (the first GUARD_HOLD_FRAMES frames read as a jump and are absorbed; the gap then closes on the spring, never at once)
    for (const p of paces(d1)) expect(p).toBeLessThan(900 + GUARD_PEAK_DEG_S + 50);
    for (let i = 70; i < fast.length; i++) expect(qAngleDeg(d1[i], fast[i]), `frame ${i}`).toBeLessThan(0.01);
    expect(meterPops(fast)).toEqual([]); expect(meterPops(d1)).toEqual([]);   // (neither is a pop to the meter)
  });

  it('a 40 deg one-frame jump (a seam) is drawn under the 600 deg/s pop floor and lands on the pose within 0.4 s', () => {
    const seq = Array.from({ length: 60 }, (_, i) => (i < 10 ? rotY(i * 0.3) : rotY(40 + i * 0.3)));
    const d = run(seq);
    expect(qAngleDeg(seq[9], seq[10]) / DT).toBeGreaterThan(2000);   // the layers' jump
    for (const p of paces(d)) expect(p).toBeLessThan(600);
    expect(meterPops(seq)).toEqual([10]); expect(meterPops(d)).toEqual([]);
    expect(qAngleDeg(d[10], seq[9])).toBeLessThan(1);   // the jump frame carries on where it was
    expect(qAngleDeg(d[10 + 24], seq[10 + 24])).toBeLessThan(1.5);   // 0.4 s on: on the pose
    expect(qAngleDeg(d[59], seq[59])).toBeLessThan(0.1);
  });

  it('a jump there and straight back (a one-frame knee flip) is hardly drawn at all', () => {
    const seq = Array.from({ length: 40 }, (_, i) => (i === 15 ? rotX(40) : rotX(0)));
    const d = run(seq);
    let worst = 0; for (const q of d) worst = Math.max(worst, qAngleDeg(q, rotX(0)));
    expect(worst).toBeLessThan(5);
  });

  it('a 120 deg jump is a real change: only GUARD_MAX_OFF_DEG of it is eased, the rest drawn at once (the arm never trails far off the pose)', () => {
    const seq = Array.from({ length: 80 }, (_, i) => (i < 10 ? rotX(0) : rotX(120)));
    const d = run(seq);
    expect(qAngleDeg(d[10], seq[10])).toBeLessThan(GUARD_MAX_OFF_DEG + 0.5);   // never further off than the cap
    expect(qAngleDeg(d[9], d[10])).toBeGreaterThan(120 - GUARD_MAX_OFF_DEG - 1);
    for (const p of paces(d).slice(10)) expect(p).toBeLessThan(600);   // and the eased part under the floor
  });

  it('a jump spread over two or three frames (a fast blend, a pole flip in steps) is eased whole: the guard does not drop it half way', () => {
    for (const k of [2, 3]) {
      const seq = Array.from({ length: 140 }, (_, i) => rotX(i < 10 ? 0 : 14 * Math.min(k, i - 9)));   // k frames of 840 deg/s (under the cap whole)
      const d = run(seq);
      expect(meterPops(seq).length, `burst ${k}`).toBeGreaterThan(0);
      for (const p of paces(d)) expect(p, `burst ${k}`).toBeLessThan(600);
      expect(meterPops(d), `burst ${k}`).toEqual([]);
      expect(qAngleDeg(d[139], seq[139])).toBeLessThan(0.1);
    }
  });
});
