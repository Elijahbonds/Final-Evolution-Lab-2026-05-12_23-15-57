// rimReach — THE HAND MEETS THE IRON on a game dunk (owner, 2026-09-18: "hand and rim"). The dunk contest pulls the ball
// hand onto the ring with a lagged two-bone reach (DunkMode handIkApply, DUNK-HANDS-RIM); the 1v1 / 3v3 drive dunks did not —
// the root was carried so the BALL was over the ring at the resolve (DriveFlight.handShift) and the clip's own arm was
// left to land wherever the capture put it: a hand a palm short of the iron, or through it, and a release from mid-air.
// This is the contest's reach as a mountable: on top of the frame's clip pose (after-animations) the ball hand is solved
// toward a point resting on the ring — approached OVER the front lip, never up through the underside — with the palm
// offset so the BALL's centre goes where the reach point is. The mode feeds the weight from its flight clock.
// HOOPS MOTION phase 3c (plan §3: "the rim reach gets the anatomical pole, the elbow swing limit and the hinge"): the elbow's side was
// picked by the arm's bone NAME and turned by the root, so on the mirrored runtime rig (rig RightArm draws on the body's left) the ball
// arm's elbow pointed ACROSS THE CHEST (S26). The pole is now the arm's own outside read off the shoulders, held to the arm's anatomy for
// the reach (HandIK.reachElbowPole: an overhead arm's elbow points forward, never back behind the ball); the elbow may not swing round the
// shoulder→hand line faster than REACH_SWING_RATE_DEG (the dunk reach's limitElbowSwing); and the body's hinged arm (motionLayers) is
// mounted after this reach, so it is the last writer of the arm.
import { Matrix, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { armChain, reachArm, shapeReach, limitElbowSwing, forgetElbowSwing, reachElbowPole, bodyFrontWorld, type ArmChain } from './HandIK';
import { boneNode } from './boneLookup';
import { seenIron } from './seenIron';
import { lagToward, WRIST_LAG_TAU } from '../core/DunkHands';

export interface RimReachOpts {
  scene: Scene; skeleton: Skeleton; root: TransformNode; ball: AbstractMesh;
  rim: Vector3; ringR: number; ballR?: number;
}
export interface RimReachHandle {
  /** The reach weight (0..1) for the frame about to render, and which hand carries the ball (default: the ball's parent hand, else Right). */
  set(w01: number, side?: 'Left' | 'Right'): void;
  /** The body hangs from the ring now (the mode's rim hang). lane/rig-bar: only a body with fingers answers (rigExtras, knob anim.rigExtras). */
  hang(on: boolean): void;
  dispose(): void;
}

const REACH_POLE_CAP = Math.PI / 2;
/** lane/rig-bar: a hang by the hand. The clip draws the body under the ring with the hands well short of the iron. `straight`: how much
 *  of the arm's length hangs between the shoulder and the wrist; `lift`, `drop`: at most this much higher or lower than the clip (m); `sec`: how fast it takes hold and lets go. The
 *  iron is the one on the screen (seenIron). `assumption:` by eye. */
export const RIM_GRIP = { straight: 0.97, lift: 0.6, drop: 0.35, sec: 0.045, let: 0.09 } as const;
/** Where the wrist hangs and how far the body must come up for it (or down: an arm that hangs is straight). `ring`: the point on the iron, `along`: wrist to knuckles. */
export function hangFrom(shoulder: Vector3, armLen: number, ring: Vector3, along: number, out: Vector3): number {
  // the arm goes straight to the iron; the shoulder it would need is found once more from where the wrist then is
  let lift = 0;
  for (let i = 0; i < 4; i++) {
    out.copyFrom(ring).subtractInPlace(shoulder); out.y -= lift; const l = out.length() || 1; out.scaleInPlace(-along / l).addInPlace(ring);
    const flat = Math.hypot(out.x - shoulder.x, out.z - shoulder.z), top = Math.sqrt(Math.max(0, (RIM_GRIP.straight * armLen) ** 2 - flat * flat));
    lift = Math.min(RIM_GRIP.lift, Math.max(-RIM_GRIP.drop, out.y - top - shoulder.y));
  }
  return lift;
}
/** The elbow's swing round the shoulder→hand line, at most (°/s) — DunkMode's REACH_SWING_RATE_DEG. */
export const REACH_SWING_RATE_DEG = 720;

/** Where the ball should come to rest on the ring: over the centre, a radius and a touch above the iron's plane — but a
 *  ball still short of the ring and under its plane aims first at a point just in front of and above the FRONT lip. */
export function rimApproachAim(bw: { x: number; y: number; z: number } | null, rim: Vector3, ringR: number, ballR: number, out: Vector3): Vector3 {
  const c = ballR + 0.01;
  out.set(rim.x, rim.y + ballR + 0.02, rim.z);
  if (!bw) return out;
  const dx = bw.x - rim.x, dz = bw.z - rim.z, r = Math.hypot(dx, dz);
  if (bw.y >= rim.y + 0.02 || r <= ringR - c || r >= ringR + c + 0.25) return out;
  const ux = r > 1e-3 ? dx / r : 0, uz = r > 1e-3 ? dz / r : 1, o = ringR + c + 0.01;
  out.set(rim.x + ux * o, rim.y + c * 0.8, rim.z + uz * o);
  return out;
}

type RimAt = { along: number; palm?: Vector3; off?: number };
const rimAtOf = (h: TransformNode): RimAt | null => (h.metadata as { felRimAt?: RimAt } | null | undefined)?.felRimAt ?? null;
export function mountRimReach(o: RimReachOpts): RimReachHandle {
  const ballR = o.ballR ?? 0.12;
  const arms: Record<'Left' | 'Right', ArmChain | null> = { Left: armChain(o.skeleton, 'Left'), Right: armChain(o.skeleton, 'Right') };
  let w = 0, side: 'Left' | 'Right' = 'Right', lagLive = false, stamp = 0;
  let hanging = false, gk = 0; const grip = new Vector3(), wrist = new Vector3(), hung = new Vector3(), inv = Matrix.Identity(); let gripAt: Vector3 | null = null, elbowTo: Vector3 | null = null, iron: { at: Vector3; R: number; tube: number } = { at: o.rim, R: o.ringR, tube: 0.02 }, wrote: number[] | null = null;
  const hips = boneNode(o.skeleton, 'Hips'), alongOf = (h: TransformNode): number | null => rimAtOf(h)?.along ?? null, palmW = new Vector3(), lineW = new Vector3();
  const chainTo = (n: TransformNode | null): TransformNode[] => { const out: TransformNode[] = []; for (let q = n; q && q !== hips; q = q.parent as TransformNode | null) out.unshift(q); return out; };
  const torso = { Left: chainTo(arms.Left?.shoulder ?? null), Right: chainTo(arms.Right?.shoulder ?? null) };
  /** The body comes up under the hand that hangs: the hips are the clip's plus the lift, never twice (a paused clip does not write them again). */
  const raise = (up: number): void => {
    if (!hips) return; const at = hips.position;
    if (wrote && Math.abs(at.x - wrote[3]) + Math.abs(at.y - wrote[4]) + Math.abs(at.z - wrote[5]) < 1e-7) at.set(wrote[0], wrote[1], wrote[2]);
    wrote = null; const chain = (): void => { hips.computeWorldMatrix(true); for (const n of torso[side]) n.computeWorldMatrix(true); }; if (Math.abs(up) <= 1e-4) { chain(); return; } const x = at.x, y = at.y, z = at.z;
    hips.computeWorldMatrix(true); (hips.parent as TransformNode | null)?.getWorldMatrix().invertToRef(inv); hung.set(0, up, 0); if (hips.parent) Vector3.TransformNormalToRef(hung, inv, hung);
    at.addInPlace(hung); wrote = [x, y, z, at.x, at.y, at.z]; chain();
  };
  // what moves the body AFTER the animations (a 1v1 / 3v3 body falls in the physics step while its flight sets the height, 8 to 13 cm by the hang): last frame's
  // move is this frame's to a millimetre or two, and the hang aims for where the hand will be drawn, not for where it is solved
  const before = new Vector3(), slip = new Vector3(); let placed = false;
  const lag = new Vector3(), aim = new Vector3(), want = new Vector3(), reachT = new Vector3();
  const apply = () => {
    stamp++;
    const dt = o.scene.getEngine().getDeltaTime() / 1000, tau = hanging ? RIM_GRIP.sec : RIM_GRIP.let; gk += ((hanging ? 1 : 0) - gk) * (1 - Math.exp(-dt / tau)); if (!hanging && gk < 0.01) { gk = 0; gripAt = elbowTo = null; }
    if (wrote) raise(0);
    placed = w > 0.001 || gk > 0; if (placed) { o.root.computeWorldMatrix(true); before.copyFrom(o.root.getAbsolutePosition()); } else slip.setAll(0);
    if (w <= 0.001 && gk <= 0) { if (lagLive) { if (arms.Left) forgetElbowSwing(arms.Left); if (arms.Right) forgetElbowSwing(arms.Right); } lagLive = false; return; }
    const arm = arms[side]; if (!arm) return;
    const other = arms[side === 'Left' ? 'Right' : 'Left'];
    arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
    const sh = arm.shoulder.getAbsolutePosition(), el = arm.elbow.getAbsolutePosition(), hd = arm.hand.getAbsolutePosition();
    const along = gk > 0 ? alongOf(arm.hand) : null;
    if (along !== null) {      // the hand goes to the iron where it is nearest and stays there; the body hangs from it
      if (!gripAt) { iron = seenIron(o.scene, o.rim) ?? { at: o.rim, R: o.ringR, tube: 0.02 }; const dx = hd.x - o.rim.x, dz = hd.z - o.rim.z, l = Math.hypot(dx, dz) || 1; gripAt = new Vector3(dx / l, 0, dz / l); }
      grip.copyFrom(gripAt).scaleInPlace(iron.R).addInPlace(iron.at).subtractInPlace(slip);
      const len = Vector3.Distance(sh, el) + Vector3.Distance(el, hd), my = rimAtOf(arm.hand)!;
      // the palm's skin meets the iron, not the bones: the whole hand stands off to the back of the palm by the iron's own radius and the flesh. The palm is where the arm had it last
      if (my.palm) { hangFrom(sh, len, grip, along, wrist); grip.subtractToRef(wrist, lineW).normalize(); Vector3.TransformNormalToRef(my.palm, arm.hand.getWorldMatrix(), palmW); palmW.subtractInPlace(lineW.scaleInPlace(Vector3.Dot(palmW, lineW))); if (palmW.lengthSquared() > 1e-4) grip.subtractInPlace(palmW.normalize().scaleInPlace(iron.tube + (my.off ?? 0))); }
      const up = hangFrom(sh, len, grip, along, wrist) * gk; raise(up);
      arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
    }
    const carried = o.ball.parent === arm.hand;
    if (carried) o.ball.computeWorldMatrix(true);
    const bw = carried ? o.ball.getAbsolutePosition() : null;
    // the wrist LAGS onto the iron (τ WRIST_LAG_TAU) from wherever the clip's hand was when the reach came on
    if (!lagLive) { lag.copyFrom(hd); lagLive = true; }
    rimApproachAim(bw, o.rim, o.ringR, ballR, aim);
    lagToward(lag, aim, o.scene.getEngine().getDeltaTime() / 1000, WRIST_LAG_TAU, lag);
    // aim the BALL at the point, not the wrist: pull the target back by this frame's palm offset
    reachT.copyFrom(lag); if (bw) reachT.subtractInPlace(bw.subtract(hd));
    want.copyFrom(hd).addInPlace(reachT.subtract(hd).scale(Math.min(1, w)));
    if (along !== null) Vector3.LerpToRef(want, wrist, gk, want);
    // the arm's own outside (away from the other shoulder), held to its anatomy for this target — not the bone name's sign
    if (other) other.shoulder.computeWorldMatrix(true);
    const pole = reachElbowPole(sh, other ? other.shoulder.getAbsolutePosition() : sh.subtract(Vector3.Cross(Vector3.Up(), bodyFrontWorld(o.skeleton, o.root))), want, bodyFrontWorld(o.skeleton, o.root));
    const shaped = shapeReach(sh, el, hd, want, pole, undefined, REACH_POLE_CAP * Math.min(1, Math.max(w, along !== null ? gk : 0)));
    // a hanging arm is all but straight, where "which way the elbow points" flips on a millimetre and the forearm and hand spin with it: it keeps the side it took hold with
    if (along !== null) { if (!elbowTo) elbowTo = Vector3.TransformNormal(pole, Matrix.Invert(o.root.getWorldMatrix())); Vector3.TransformNormalToRef(elbowTo, o.root.getWorldMatrix(), shaped.pole); }
    reachArm(arm, shaped.target, shaped.pole, 1);
    limitElbowSwing(arm, Math.min(0.05, o.scene.getEngine().getDeltaTime() / 1000), stamp, REACH_SWING_RATE_DEG);   // no one-frame upper-arm roll at full extension
  };
  const obs: Observer<Scene> | null = o.scene.onAfterAnimationsObservable.add(apply);
  const drawn = o.scene.onBeforeActiveMeshesEvaluationObservable.add(() => { if (!placed) return; placed = false; o.root.computeWorldMatrix(true).getTranslationToRef(slip); slip.subtractInPlace(before); if (slip.length() > 0.3) slip.setAll(0); });
  return {
    set(w01, s) {
      w = Math.max(0, Math.min(1, w01)); if (w <= 0) hanging = false;
      if (s) side = s; else { const p = o.ball.parent; if (p && /LeftHand/.test(p.name)) side = 'Left'; else if (p && /RightHand/.test(p.name)) side = 'Right'; }
    },
    hang(on) { hanging = on && !!hips && !!arms[side] && alongOf(arms[side]!.hand) !== null; },
    dispose() { if (obs) o.scene.onAfterAnimationsObservable.remove(obs); o.scene.onBeforeActiveMeshesEvaluationObservable.remove(drawn); },
  };
}

/** The reach weight on a drive dunk's flight clock: on over the last stretch before the resolve, held through the hang
 *  (the clock parks at RIM_HANG.k), off once the body drops away. Zero for a swatted flight. */
export function rimReachWeight(k: number, resolveK: number, swatted: boolean): number {
  if (swatted) return 0;
  const s = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return s(resolveK - 0.22, resolveK - 0.04, k) * (1 - s(resolveK + 0.1, resolveK + 0.28, k));
}
