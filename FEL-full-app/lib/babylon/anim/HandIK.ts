// HandIK — the carrying arm reaches for the ball (Phase 2, owner decision:
// "code-driven + IK planting + hand IK for the ball"). Same node-space solver
// as the feet: shoulder and elbow receive rotations only, blended by weight so
// the clip's arm still reads when the hand is waiting for the ball.
import { Matrix, Quaternion, Space, Vector3 } from '@babylonjs/core';
import type { Skeleton, TransformNode } from '@babylonjs/core';
import { findBone } from './boneLookup';
import { solveChainInFrame } from './TwoBoneIK';

export interface ArmChain { shoulder: TransformNode; elbow: TransformNode; hand: TransformNode }

export function armChain(skeleton: Skeleton, side: 'Left' | 'Right'): ArmChain | null {
  const shoulder = findBone(skeleton, `${side}Arm`)?.getTransformNode() ?? null;
  const elbow = findBone(skeleton, `${side}ForeArm`)?.getTransformNode() ?? null;
  const hand = findBone(skeleton, `${side}Hand`)?.getTransformNode() ?? null;
  return shoulder && elbow && hand ? { shoulder, elbow, hand } : null;
}

/** Reach the hand (wrist) toward `target` (world), elbow toward `pole`
 *  (world direction: for a dribble, outward and back). Returns the miss. */
export function reachArm(arm: ArmChain, target: Vector3, pole: Vector3, weight = 1): number {
  // solved in the rig's own frame — see TwoBoneIK.solveChainInFrame (handedness)
  return solveChainInFrame(arm.shoulder, arm.elbow, arm.hand, target, pole, weight).miss;
}

// ── DUNK-SOFTS-NAMED (2026-09-08): a reach that stays continuous when the clip's arm points AWAY from the target ──
// The solver's aim is a from-to rotation and its pole a signed twist about the aim axis; both run to ±180° when the arm is
// wound up behind the shoulder (the mocap dunk's wind-up), and at a partial weight a slerp of a ±179° delta flips the arm by
// a full swing in one frame (measured: hand 3.40 → 2.92 m, elbow −0.26 m, one 17 ms frame). shapeReach moves the TARGET
// toward the arm so the aim delta never exceeds `aimCap`, and the POLE toward the elbow's current side so the twist never
// exceeds `poleCap`; both caps fade to nothing as the raw angle nears 180°, where the axis itself is ambiguous.
const DEG = Math.PI / 180;
const smooth = (a: number, b: number, x: number): number => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const angleBetween = (a: Vector3, b: Vector3): number => Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(a, b))));
/** Rotate unit `a` toward unit `b` by `theta` radians (≤ the angle between them), about their common perpendicular. */
function rotateToward(a: Vector3, b: Vector3, theta: number): Vector3 {
  if (theta <= 1e-6) return a.clone();
  let axis = Vector3.Cross(a, b);
  if (axis.lengthSquared() < 1e-8) { axis = Vector3.Cross(a, Vector3.Up()); if (axis.lengthSquared() < 1e-8) axis = Vector3.Cross(a, Vector3.Right()); }
  return a.applyRotationQuaternionToRef(Quaternion.RotationAxis(axis.normalize(), theta), new Vector3()).normalize();
}
export interface ReachShape { target: Vector3; pole: Vector3 }
/** The target and pole a partial-weight reach can follow without a flip: the aim from the arm's current line capped at
 *  `aimCap`, the pole from the elbow's current side capped at `poleCap`, both fading out between `fadeFrom` and 175°. */
export function shapeReach(shoulder: Vector3, elbow: Vector3, hand: Vector3, target: Vector3, pole: Vector3, aimCap = 150 * DEG, poleCap = 90 * DEG, fadeFrom = 120 * DEG, aimFadeFrom = 150 * DEG): ReachShape {
  const toT = target.subtract(shoulder); const dist = toT.length();
  const armDir = hand.subtract(shoulder);
  if (dist < 1e-4 || armDir.lengthSquared() < 1e-8) return { target: target.clone(), pole: pole.clone() };
  const tDir = toT.scale(1 / dist); armDir.normalize();
  const phi = angleBetween(armDir, tDir);
  const theta = Math.min(phi, aimCap * (1 - smooth(aimFadeFrom, 178 * DEG, phi)));
  const tDir2 = rotateToward(armDir, tDir, theta);
  const target2 = shoulder.add(tDir2.scale(dist));
  const elPerp = elbow.subtract(shoulder); elPerp.subtractInPlace(tDir2.scale(Vector3.Dot(elPerp, tDir2)));
  const polePerp = pole.subtract(tDir2.scale(Vector3.Dot(pole, tDir2)));
  if (elPerp.lengthSquared() < 1e-6 || polePerp.lengthSquared() < 1e-6) return { target: target2, pole: pole.clone() };
  elPerp.normalize(); polePerp.normalize();
  const psi = angleBetween(elPerp, polePerp);
  const th2 = Math.min(psi, poleCap * (1 - smooth(fadeFrom, 175 * DEG, psi)));
  return { target: target2, pole: rotateToward(elPerp, polePerp, th2) };
}

// ── THE ELBOW'S SWING ROUND THE SHOULDER→HAND LINE (moved here from ballCarry, DUNK MOTION phase 5, 2026-09-23) ───────────
// A two-bone solve is not continuous where the arm nears straight: its pole twist fades in with the elbow's bend over a narrow
// band, so the elbow can jump to the other side of the shoulder→hand line in one frame while the hand holds still — the upper arm
// ROLLS 60–120° in a frame (CLOTHING-SOFT-RESIDUAL C4 found it on the dribble at every catch). The dunk's reach to the rim does
// the same thing near full extension: the motion probe's biggest remaining pops were a 100–110° RightArm roll in one frame with
// the hand and elbow within 2 cm (the eastbay, the clutch, the plain carry-up as the reach came on). After the solve, the
// elbow's swing round that line is limited to `rateDeg` per second from where it was drawn last frame (measured in the
// shoulder's parent frame, so the body's own turn is not a swing). A rotation about that line never moves the hand.
type SwingMemo = { side: Vector3; stamp: number };
const swingMemo = new WeakMap<TransformNode, SwingMemo>();
/** Forget an arm's last drawn elbow side (the reach let go; the next solve starts free). */
export function forgetElbowSwing(arm: ArmChain): void { swingMemo.delete(arm.shoulder); }
/** The same limit for an arm that may be held out straight (the slam, 178 degrees at the elbow). There "which way the elbow points" is noise, and the limiter below, which keeps it, rolled the whole arm 80 to 148 degrees in a frame.
 *  Here the roll about the shoulder's line to the hand is read off the whole upper arm instead: `was` is its local rotation as last drawn, `most` the roll one frame may add (radians). The hand stays where it is. */
export function limitArmRoll(arm: ArmChain, was: Quaternion, most: number): void {
  const q = arm.shoulder.rotationQuaternion, parent = arm.shoulder.parent as TransformNode | null; if (!q) return; for (const n of [arm.shoulder, arm.elbow, arm.hand]) n.computeWorldMatrix(true);
  const axis = arm.hand.getAbsolutePosition().subtract(arm.shoulder.getAbsolutePosition()); if (parent) Vector3.TransformNormalToRef(axis, Matrix.Invert(parent.getWorldMatrix()), axis); if (axis.lengthSquared() < 1e-8) return; axis.normalize();
  const d = was.multiply(Quaternion.Inverse(q)); let roll = 2 * Math.atan2(d.x * axis.x + d.y * axis.y + d.z * axis.z, d.w); if (roll > Math.PI) roll -= 2 * Math.PI; else if (roll < -Math.PI) roll += 2 * Math.PI; if (Math.abs(roll) <= most) return;
  Quaternion.RotationAxis(axis, roll - Math.sign(roll) * most).multiplyToRef(q, q); q.normalize(); for (const n of [arm.shoulder, arm.elbow, arm.hand]) n.computeWorldMatrix(true);
}
/** Call right after solving `arm`: limit the elbow's swing round the shoulder→hand line to `rateDeg`/s. `stamp` counts drawn
 *  frames (a gap of more than one frame starts free). */
export function limitElbowSwing(arm: ArmChain, dt: number, stamp: number, rateDeg: number): void {
  arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
  const parent = arm.shoulder.parent as TransformNode | null;
  const toParent = parent ? parent.getWorldMatrix().clone().invert() : null;
  const inP = (v: Vector3) => (toParent ? Vector3.TransformCoordinates(v, toParent) : v.clone());
  const S = inP(arm.shoulder.getAbsolutePosition()), E = inP(arm.elbow.getAbsolutePosition()), H = inP(arm.hand.getAbsolutePosition());
  const axis = H.subtract(S), al = axis.length();
  if (al < 1e-5) { swingMemo.delete(arm.shoulder); return; }
  axis.scaleInPlace(1 / al);
  const perp = (v: Vector3) => { const p = v.subtract(axis.scale(Vector3.Dot(v, axis))); return p.lengthSquared() > 1e-10 ? p.normalize() : null; };
  let side = perp(E.subtract(S));
  if (!side) { swingMemo.delete(arm.shoulder); return; }
  const memo = swingMemo.get(arm.shoulder), prev = memo && memo.stamp === stamp - 1 && dt > 0 ? perp(memo.side) : null;
  if (prev) {
    const ang = Math.atan2(Vector3.Dot(Vector3.Cross(prev, side), axis), Vector3.Dot(prev, side));
    const maxRad = rateDeg * Math.PI / 180 * dt;
    if (Math.abs(ang) > maxRad) {
      const back = -(ang - Math.sign(ang) * maxRad);
      const worldAxis = parent ? Vector3.TransformNormal(axis, parent.getWorldMatrix()).normalize() : axis;
      arm.shoulder.rotate(worldAxis, back, Space.WORLD);   // about the line through the shoulder and the hand: the hand stays put
      arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
      side = Vector3.TransformNormal(side, Matrix.RotationAxis(axis, back));
    }
  }
  swingMemo.set(arm.shoulder, { side, stamp });
}

// THE ROLL OF A ROTATION ABOUT AN AXIS (the twist of a swing–twist decomposition) — the hinged arm below reads the forearm's pronation
// with it. (HOOPS MOTION phase 3c: limitArmTwist, the roll limiter that stood here "measured, not wired" since DUNK MOTION p8f, is gone —
// limiting the roll alone moved the discontinuity to the elbow; the hinge replaced it and is the last writer of every hoops arm.)
/** The roll (radians) of `delta` about unit `axis`: the twist of a swing–twist decomposition. */
export function twistAbout(delta: Quaternion, axis: Vector3): number {
  let w = delta.w, v = delta.x * axis.x + delta.y * axis.y + delta.z * axis.z;
  if (w < 0) { w = -w; v = -v; }
  return 2 * Math.atan2(v, w);
}

// DUNK MOTION phase 9 (2026-09-23; owner: "fix the orientation of the joints and proper biomechanics … analyze it"). WHERE AN ELBOW
// MAY POINT. An elbow bends toward the FRONT of the upper arm, so its point — the bulge the pole aims — is the upper arm's BACK (the
// triceps side), and that side turns as the arm rises: back with the arm hanging, down with it held forward, FORWARD with it overhead.
// Every dunk clip's overhead arm was solved with a pole out and BACK ([±0.9, 0.1, −0.3], and the poseClip default for the pole-less
// capture), so with the ball overhead the elbow trailed behind a hand held ahead of it — an arm bent the wrong way at the shoulder
// (12–18 frames a dunk on the ball arm, measured: the carry-up, the cock, the flush). A pole in the forbidden half is turned just into
// the allowed one; a pole already there is kept as authored. Lateral arms (the hand out to the side) have no sagittal back to keep.
/** The upper arm's back (the elbow's natural side) for an arm from `shoulder` to `hand`, and its lateral share (0 = sagittal). */
export function elbowBackDir(shoulder: Vector3, hand: Vector3, up: Vector3, front: Vector3): { dir: Vector3; sagittal: number } {
  const u = hand.subtract(shoulder); const ul = u.length(); if (ul < 1e-5) return { dir: front.scale(-1), sagittal: 0 };
  u.scaleInPlace(1 / ul);
  const uy = Vector3.Dot(u, up), uz = Vector3.Dot(u, front);
  const back = up.scale(-uz).addInPlace(front.scale(uy));   // hanging → back, forward → down, overhead → forward
  const perp = back.subtract(u.scale(Vector3.Dot(back, u)));
  return { dir: perp.lengthSquared() > 1e-8 ? perp.normalize() : front.scale(-1), sagittal: Math.hypot(uy, uz) };
}
/** `pole` kept, or turned just far enough toward the elbow's natural side that it points there by at least `minDot`. */
export function anatomicalElbowPole(pole: Vector3, shoulder: Vector3, hand: Vector3, up: Vector3, front: Vector3, minDot = 0.2): Vector3 {
  const { dir, sagittal } = elbowBackDir(shoulder, hand, up, front);
  if (sagittal < 0.35) return pole.clone();
  const u = hand.subtract(shoulder).normalize();
  const pp = pole.subtract(u.scale(Vector3.Dot(pole, u)));
  if (pp.lengthSquared() < 1e-8) return dir.clone();
  pp.normalize();
  if (Vector3.Dot(pp, dir) >= minDot) return pole.clone();
  for (let t = 0.05; t < 40; t *= 1.25) { const c = pp.add(dir.scale(t)).normalize(); if (Vector3.Dot(c, dir) >= minDot + 0.05) return c; }
  return dir.clone();
}

// HOOPS MOTION phase 3c: THE BODY'S FRONT AND AN ARM'S OWN OUTSIDE, READ OFF THE BODY. The rim reach picked its elbow side by the arm's
// bone NAME (`side === 'Left' ? −0.7 : 0.7`, turned by the root): on the runtime rig the bone named RightArm draws on the body's LEFT
// (groupMirror), so that pole pointed the elbow across the chest (S26). Its front was the root's +z, which is only the body's front for a
// root that is not reflected. Both are read off the skeleton instead.
/** The body's front in world, level: heel → toe of both feet (the toes settle it whatever the rig's naming or the root's handedness); the
 *  root's +z when the rig has no toes. */
export function bodyFrontWorld(skeleton: Skeleton, root: TransformNode): Vector3 {
  const acc = Vector3.Zero(); let n = 0;
  for (const sd of ['Left', 'Right']) {
    const f = findBone(skeleton, `${sd}Foot`)?.getTransformNode(), t = findBone(skeleton, `${sd}ToeBase`)?.getTransformNode();
    if (!f || !t) continue;
    f.computeWorldMatrix(true); t.computeWorldMatrix(true);
    const d = t.getAbsolutePosition().subtract(f.getAbsolutePosition()); d.y = 0;
    if (d.lengthSquared() > 1e-8) { acc.addInPlace(d.normalize()); n++; }
  }
  if (n && acc.lengthSquared() > 1e-8) return acc.normalize();
  root.computeWorldMatrix(true);
  const z = Vector3.TransformNormal(new Vector3(0, 0, 1), root.getWorldMatrix()); z.y = 0;
  return z.lengthSquared() > 1e-8 ? z.normalize() : new Vector3(0, 0, 1);
}
/** The elbow pole a reach starts from: out to THIS arm's own side (away from the other shoulder, however the bones are named), a touch
 *  down and back — the dunk reach's [±0.7, −0.2, −0.5] in body terms — then held to the arm's anatomy for the target (anatomicalElbowPole). */
export function reachElbowPole(shoulder: Vector3, otherShoulder: Vector3, target: Vector3, front: Vector3, up: Vector3 = Vector3.Up()): Vector3 {
  const out = shoulder.subtract(otherShoulder); out.subtractInPlace(up.scale(Vector3.Dot(out, up)));
  if (out.lengthSquared() < 1e-8) out.copyFrom(Vector3.Cross(up, front)); out.normalize();
  const pole = out.scale(0.7).addInPlace(up.scale(-0.2)).addInPlace(front.scale(-0.5)).normalize();
  return anatomicalElbowPole(pole, shoulder, target, up, front);
}

// DUNK MOTION phase 9 (2026-09-23; owner: "fix the orientation of the joints" · "fix the off arm on all the dunks"). THE HINGED ARM.
// Every arm in the game is solved from a hand target and an elbow pole, and the two-bone solver's from-to arcs leave the forearm's
// TWIST (about its own axis) wherever they land: at the slam's press the dunking forearm spun 92° in one frame (the jam re-aimed the
// reach), the off arm's upper arm rolled 90° with the elbow still (the gather) — the flips of this pass were all this one freedom.
// After every writer of the arm: (1) the upper arm is rolled about its own line so its elbow hinge (read off the rig at bind: the
// flexion carries the forearm toward the body's front) lies in the plane the arm actually bends in; (2) the forearm is rebuilt as a
// pure bend about that hinge, then its own twist (the pronation); (3) that twist follows what the writers wanted, no faster than a
// forearm turns. The elbow and the hand stay where they were solved; only the flips and the skin twists go.
export interface HingeArm { arm: ArmChain; h: Vector3; bindF: Quaternion; axisF: Vector3; tau: number; stamp: number }
/** The arm's hinge in the upper arm's local frame, from bind: ⟂ to the upper arm and the body's front, signed so +θ bends toward it. */
export function makeHingeArm(arm: ArmChain, bindUpper: Quaternion, bindF: Quaternion, frontInFrame: Vector3): HingeArm | null {
  const aL = arm.elbow.position.clone(); const fL = arm.hand.position.clone();
  if (aL.lengthSquared() < 1e-10 || fL.lengthSquared() < 1e-10) return null;
  aL.normalize(); fL.normalize();
  const frontL = frontInFrame.applyRotationQuaternion(Quaternion.Inverse(bindUpper));
  let h = Vector3.Cross(aL, frontL); if (h.lengthSquared() < 1e-8) return null; h.normalize();
  if (Vector3.Dot(aL.applyRotationQuaternion(Quaternion.RotationAxis(h, Math.PI / 2)), frontL) < 0) h = h.scale(-1);
  return { arm, h, bindF: bindF.clone(), axisF: fL, tau: 0, stamp: -10 };
}
const wrapPi = (x: number): number => { let v = x; while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; return v; };
// RIG-PERF (2026-10-16, owner: "optimise the rig layers"): the hinge runs on every hoops arm after every writer, every frame — 7 % of
// the 3v3's garbage (40 KB a frame) in fresh vectors, quaternions, a matrix clone and a closure. Its intermediates are these module
// scratches now (not re-entrant; nothing it calls hinges again). Same arithmetic in the same order: each ToRef form is the allocating
// form's own maths, and the parent's inverse is invertToRef (clone().invert() made the same 16 numbers); rigLayers.equivalence.test.ts
// holds every bone to the pre-change hinge bit for bit.
const IDENTITY_M: Readonly<Matrix> = Matrix.Identity();
const _hToP = new Matrix();
const _hS = new Vector3(), _hE = new Vector3(), _hP = new Vector3(), _ha = new Vector3(), _hb = new Vector3(), _hn = new Vector3(), _hw = new Vector3();
const _hp = new Vector3(), _hnp = new Vector3(), _ht = new Vector3(), _hcBind = new Vector3(), _hdNow = new Vector3();
const _hqU0 = new Quaternion(), _hqF0 = new Quaternion(), _hq1 = new Quaternion(), _hq2 = new Quaternion(), _hqUinv = new Quaternion();
const _hSwing = new Quaternion(), _hBase = new Quaternion(), _hWant = new Quaternion();
/** Apply the hinge to `H.arm` (call after every writer of the arm). `stamp` counts drawn frames; a gap re-seeds the twist.
 *  All in the upper arm's PARENT frame, from local rotations and that frame's inverse world matrix — never a node's decomposed world
 *  rotation, which a reflected import root corrupts (Babylon folds the mirror into the rotation). */
export function hingeArmApply(H: HingeArm, dt: number, stamp: number, twistRateDeg: number): void {
  const u = H.arm.shoulder, fo = H.arm.elbow, ha = H.arm.hand;
  const qU = u.rotationQuaternion, qF = fo.rotationQuaternion;
  if (!qU || !qF) return;
  u.computeWorldMatrix(true); fo.computeWorldMatrix(true); ha.computeWorldMatrix(true);
  const par = u.parent as TransformNode | null;
  const toP = par ? par.getWorldMatrix().invertToRef(_hToP) : IDENTITY_M;
  const S = Vector3.TransformCoordinatesToRef(u.getAbsolutePosition(), toP, _hS), E = Vector3.TransformCoordinatesToRef(fo.getAbsolutePosition(), toP, _hE), P = Vector3.TransformCoordinatesToRef(ha.getAbsolutePosition(), toP, _hP);
  const a = E.subtractToRef(S, _ha), b = P.subtractToRef(E, _hb); if (a.lengthSquared() < 1e-12 || b.lengthSquared() < 1e-12) return;
  a.normalize(); b.normalize();
  const theta = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(a, b))));
  const qU0 = _hqU0.copyFrom(qU), qF0 = _hqF0.copyFrom(qF);
  // (1) the upper arm's roll: its hinge onto the bend plane, fading out as the arm straightens (a straight arm has no plane)
  const w = Math.min(1, Math.max(0, (theta - 5 * DEG) / (15 * DEG)));
  if (w > 0) {
    const n = Vector3.CrossToRef(a, b, _hn).normalize();
    const hw = H.h.applyRotationQuaternionToRef(qU, _hw);
    const hp = hw.subtractToRef(a.scaleToRef(Vector3.Dot(hw, a), _ht), _hp), np = n.subtractToRef(a.scaleToRef(Vector3.Dot(n, a), _ht), _hnp);
    if (hp.lengthSquared() > 1e-8 && np.lengthSquared() > 1e-8) {
      hp.normalize(); np.normalize();
      const roll = Math.atan2(Vector3.Dot(Vector3.CrossToRef(hp, np, _ht), a), Vector3.Dot(hp, np)) * w;
      if (Math.abs(roll) > 1e-5) qU.copyFrom(Quaternion.RotationAxisToRef(a, roll, _hq1).multiplyToRef(qU, _hq2));   // about the upper arm's own line: the elbow stays
    }
  }
  // (2) the forearm: the bend that carries its bind line onto the solved one (the hand lands exactly where it was solved, whatever the
  // rig's bind elbow), then its own twist
  const qUinv = Quaternion.InverseToRef(qU, _hqUinv);
  const cBind = H.axisF.applyRotationQuaternionToRef(H.bindF, _hcBind).normalize();          // the forearm's line at bind, in the upper arm
  const dNow = b.applyRotationQuaternionToRef(qUinv, _hdNow).normalize();                     // …and where it is solved now
  const swing = Quaternion.FromUnitVectorsToRef(cBind, dNow, _hSwing);
  const base = swing.multiplyToRef(H.bindF, _hBase);
  const want = qUinv.multiplyToRef(qU0, _hq1).multiplyToRef(qF0, _hWant);                    // the writers' forearm, under the rolled upper arm
  const tauWant = twistAbout(Quaternion.InverseToRef(base, _hq1).multiplyToRef(want, _hq2), H.axisF);
  // (3) the twist follows, no faster than a forearm turns (a gap starts free)
  const fresh = H.stamp !== stamp - 1 || dt <= 0;
  H.tau = fresh ? tauWant : H.tau + Math.max(-twistRateDeg * DEG * dt, Math.min(twistRateDeg * DEG * dt, wrapPi(tauWant - H.tau)));
  H.stamp = stamp;
  qF.copyFrom(base.multiplyToRef(Quaternion.RotationAxisToRef(H.axisF, H.tau, _hq1), _hq2));
  u.computeWorldMatrix(true); fo.computeWorldMatrix(true); ha.computeWorldMatrix(true);
}
