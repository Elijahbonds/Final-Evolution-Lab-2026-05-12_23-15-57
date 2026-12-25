// lane/motion-dunks (2026-12-25): THE THING IN THE HAND, PUT WHERE IT SHOULD BE. A reach solves for the wrist; the ball lies a palm away from it and turns with the
// forearm, so the solve that puts the wrist right swings the ball off again (0.2-0.4 m at the ring). Here the ball IS the end of the forearm: the elbow bends till the
// ball is as far from the shoulder as the point is, then the whole arm swings at the shoulder till it is there. One exact step, the smallest turn of each joint: no
// elbow hint, so nothing to flip when the arm is nearly straight. Rotations only.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type { TransformNode } from '@babylonjs/core';
import type { ArmChain } from './HandIK';

const inv = Matrix.Identity(), S = new Vector3(), E = new Vector3(), B = new Vector3(), T = new Vector3(), u = new Vector3(), v = new Vector3(), n = new Vector3(), R = new Quaternion();

/** Turn `node` by R given in its parent's frame. */
const turn = (node: TransformNode): void => { const q = node.rotationQuaternion!; R.multiplyToRef(q, q); q.normalize(); };
const intoParent = (node: TransformNode): void => { const p = node.parent as TransformNode | null; if (p) p.computeWorldMatrix(true).invertToRef(inv); else Matrix.IdentityToRef(inv); };

/** Move `held` (it hangs from `arm.hand`) to `at` (world), as near as the arm's length allows. Returns how far off it ends (m). */
export function carryTo(arm: ArmChain, held: TransformNode, at: Vector3): number {
  const fresh = (): void => { arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true); held.computeWorldMatrix(true); };
  if (!arm.shoulder.rotationQuaternion || !arm.elbow.rotationQuaternion) return Infinity;
  fresh();
  intoParent(arm.elbow);   // the bend, in the upper arm's frame
  Vector3.TransformCoordinatesToRef(arm.shoulder.getAbsolutePosition(), inv, S); Vector3.TransformCoordinatesToRef(arm.elbow.getAbsolutePosition(), inv, E); Vector3.TransformCoordinatesToRef(held.getAbsolutePosition(), inv, B); Vector3.TransformCoordinatesToRef(at, inv, T);
  S.subtractToRef(E, u); B.subtractToRef(E, v); const a = u.length(), b = v.length(); if (a < 1e-6 || b < 1e-6) return Infinity;
  const want = Math.max(Math.abs(a - b) * 1.02, Math.min((a + b) * 0.995, Vector3.Distance(S, T))), cos = (x: number): number => Math.max(-1, Math.min(1, x));
  const is = Math.acos(cos(Vector3.Dot(u, v) / (a * b))), to = Math.acos(cos((a * a + b * b - want * want) / (2 * a * b)));
  Vector3.CrossToRef(u, v, n); if (n.length() > 1e-6 * a * b) { n.normalize(); Quaternion.RotationAxisToRef(n, to - is, R); turn(arm.elbow); }
  fresh();
  intoParent(arm.shoulder);   // the swing, in the shoulder's parent's frame
  Vector3.TransformCoordinatesToRef(arm.shoulder.getAbsolutePosition(), inv, S); Vector3.TransformCoordinatesToRef(held.getAbsolutePosition(), inv, B); Vector3.TransformCoordinatesToRef(at, inv, T);
  B.subtractToRef(S, u); T.subtractToRef(S, v); if (u.length() < 1e-6 || v.length() < 1e-6) return Infinity; u.normalize(); v.normalize();
  Quaternion.FromUnitVectorsToRef(u, v, R); turn(arm.shoulder);
  fresh();
  return Vector3.Distance(held.getAbsolutePosition(), at);
}
