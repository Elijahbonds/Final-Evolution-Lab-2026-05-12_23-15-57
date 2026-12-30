// lane/motion-dunks: THE KNEE KEEPS ITS SIDE (knob anim.polishKnee, on since 2026-12-30): the side a re-solved leg's knee goes to, and how far a pin may hold a leg.
import { describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { holdable, HOLD_REACH, KNEE_SIDE, kneeSide, kneeSideOn } from './legSink';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z), HIP = v(0, 0.9, 0), KNEE = v(0, 0.5, 0.12), FOOT = v(0, 0.08, 0);
const deg = (a: Vector3, b: Vector3) => Math.acos(Math.min(1, Vector3.Dot(a.normalizeToNew(), b.normalizeToNew()))) * 57.2958;
describe('the knee keeps its side', () => {
  it('ships on, and not in a locked mode', () => { expect(KNEE_SIDE).toBe(1); expect(kneeSideOn({ metadata: { felModeId: 'onevone' } })).toBe(true); expect(kneeSideOn({ metadata: { felModeId: 'dunk' } })).toBe(false); });
  it('a foot left where it is keeps the knee exactly; its bend is never more or less', () => {
    const s = kneeSide(HIP, KNEE, FOOT, FOOT); expect(s.x).toBeCloseTo(0, 9); expect(s.z).toBeCloseTo(0.12, 3);
    for (const t of [v(0.3, 0.08, 0.2), v(-0.4, 0.2, -0.5), v(0, 0.3, 0.7)]) { const k = kneeSide(HIP, KNEE, FOOT, t); expect(k.length()).toBeCloseTo(s.length(), 6); expect(Math.abs(Vector3.Dot(k, t.subtract(HIP)))).toBeLessThan(1e-6); }
  });
  it('a foot held further and further ahead of the clip\'s never swings the knee round (the old middle-of-the-line rule did, inside a hand\'s breadth)', () => {
    let last = kneeSide(HIP, KNEE, FOOT, FOOT), behind = 0;
    for (let d = 0.01; d <= 0.6; d += 0.01) {
      const t = v(0.02, 0.08, d), k = kneeSide(HIP, KNEE, FOOT, t); expect(deg(k, last)).toBeLessThan(3); expect(k.z).toBeGreaterThan(0); last = k;
      const mid = KNEE.subtract(HIP.add(t).scale(0.5)), ax = t.subtract(HIP).normalize(), o = mid.subtract(ax.scale(Vector3.Dot(mid, ax))); if (o.z < 0) behind++;
    }
    expect(behind, 'the old rule: the knee behind the leg').toBeGreaterThan(0);
  });
  it('a pin holds the foot while the leg reaches it, and lets go by as much as it is short, without a step', () => {
    const L = 0.86, at = (z: number) => holdable(v(0, 0.9, z), v(0, 0.1, z), v(0, 0.1, 0), 1, L); expect(at(0.1)).toBe(1); expect(at(3)).toBeLessThan(0.1); expect(at(0)).toBe(1);
    let was = NaN; for (let z = 0; z < 2; z += 0.05) { const foot = v(0, 0.1, z * (1 - at(z))), far = Vector3.Distance(foot, v(0, 0.9, z)); expect(far).toBeLessThanOrEqual(L * HOLD_REACH + 1e-6); if (z) expect(Math.abs(foot.z - was)).toBeLessThan(0.0501); was = foot.z; }
    expect(holdable(v(0, 0.9, 0), v(0, 0.1, 0), v(0, 0.1, 1), 0.3, L)).toBeLessThanOrEqual(0.3);
  });
});
