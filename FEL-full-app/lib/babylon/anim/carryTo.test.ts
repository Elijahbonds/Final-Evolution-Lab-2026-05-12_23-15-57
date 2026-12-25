import { describe, it, expect } from 'vitest';
import { NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { carryTo } from './carryTo';

/** An arm of 0.29 + 0.27 m with a ball a palm off the wrist, under a body turned any way (and mirrored, as a loaded body's root is). */
function rig(mirror: boolean, elbowDeg = 40) {
  const scene = new Scene(new NullEngine()), root = new TransformNode('root', scene); root.position.set(0.3, 2.4, -9.7); root.rotationQuaternion = Quaternion.RotationYawPitchRoll(2.6, 0.2, -0.1); if (mirror) root.scaling.z = -1;
  const mk = (n: string, p: TransformNode, at: Vector3, q: Quaternion) => { const t = new TransformNode(n, scene); t.parent = p; t.position.copyFrom(at); t.rotationQuaternion = q; return t; }, D = Math.PI / 180;
  const shoulder = mk('LeftArm', root, new Vector3(0.18, 0.5, 0), Quaternion.RotationYawPitchRoll(0.3, 1.1, 0.4)), elbow = mk('LeftForeArm', shoulder, new Vector3(0, 0.29, 0), Quaternion.RotationAxis(new Vector3(1, 0, 0), elbowDeg * D)), hand = mk('LeftHand', elbow, new Vector3(0, 0.27, 0), Quaternion.RotationYawPitchRoll(0, 0.3, 0.2)), ball = mk('ball', hand, new Vector3(0.02, 0.09, 0.11), Quaternion.Identity());
  for (const t of [root, shoulder, elbow, hand, ball]) t.computeWorldMatrix(true);
  return { arm: { shoulder, elbow, hand } as never, shoulder, elbow, hand, ball };
}
const turned = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180 / Math.PI;

describe('carryTo: the thing in the hand, put where it should be', () => {
  it('puts the ball on the point in one step, on a body turned any way and on a mirrored one', () => {
    for (const mirror of [false, true]) for (const d of [[0.2, 0.1, 0.1], [-0.25, -0.1, 0.05], [0, 0.3, -0.2], [0.05, -0.3, 0.2]]) {
      const r = rig(mirror), sh = r.shoulder.getAbsolutePosition().clone(), at = r.ball.getAbsolutePosition().add(new Vector3(d[0], d[1], d[2])); const l = at.subtract(sh); if (l.length() > 0.6) at.copyFrom(sh.add(l.scale(0.6 / l.length())));
      expect(carryTo(r.arm, r.ball, at)).toBeLessThan(0.001); expect(Vector3.Distance(r.ball.getAbsolutePosition(), at)).toBeLessThan(0.001);
    }
  });
  it('keeps the bones as long as they were, and leaves a ball that is there already where it is', () => {
    const r = rig(true), q = r.shoulder.rotationQuaternion!.clone(), at = r.ball.getAbsolutePosition().clone(); expect(carryTo(r.arm, r.ball, at)).toBeLessThan(1e-4); expect(turned(q, r.shoulder.rotationQuaternion!)).toBeLessThan(0.2);
    carryTo(r.arm, r.ball, at.add(new Vector3(0.1, 0.1, 0))); expect(Vector3.Distance(r.shoulder.getAbsolutePosition(), r.elbow.getAbsolutePosition())).toBeCloseTo(0.29, 4); expect(Vector3.Distance(r.elbow.getAbsolutePosition(), r.hand.getAbsolutePosition())).toBeCloseTo(0.27, 4);
  });
  it('a point out of reach: the arm goes long toward it and does not break', () => {
    const r = rig(false), sh = r.shoulder.getAbsolutePosition().clone(), at = sh.add(new Vector3(0, 3, 0)), off = carryTo(r.arm, r.ball, at); expect(off).toBeGreaterThan(2); expect(Number.isFinite(off)).toBe(true);
    const d = r.ball.getAbsolutePosition().subtract(sh); expect(Vector3.Dot(d.normalize(), new Vector3(0, 1, 0))).toBeGreaterThan(0.999);
  });
  it('a nearly straight arm does not roll over for a small move (the flip that threw the ball 0.2 m in one frame)', () => {
    for (const bend of [1, 3, 8]) { const r = rig(true, bend), q = r.shoulder.rotationQuaternion!.clone(), sh = r.shoulder.getAbsolutePosition(), b = r.ball.getAbsolutePosition(), at = b.add(sh.subtract(b).normalize().scale(0.01)).add(new Vector3(0.01, 0, 0.01)); expect(carryTo(r.arm, r.ball, at)).toBeLessThan(0.002); expect(turned(q, r.shoulder.rotationQuaternion!)).toBeLessThan(15); }
  });
});
