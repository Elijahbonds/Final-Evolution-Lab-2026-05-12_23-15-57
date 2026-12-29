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
import { dunkBallAt, palmOffsetOf } from './ballRig';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { animDt } from './motionLayers';
import { armChain, reachArm, shapeReach, limitArmRoll, limitElbowSwing, forgetElbowSwing, reachElbowPole, bodyFrontWorld, type ArmChain } from './HandIK';
import { boneNode } from './boneLookup';
import { feel } from '../../feel-panel/feel';
import { seenIron } from './seenIron';
import { HELD_MPS, HELD_OVER_MPS } from './ballCarry';
import { lagToward, WRIST_LAG_TAU } from '../core/DunkHands';
import { markSlam, slamReach, type SlamPlayBall, SLAM_HAND_MPS, SLAM_LIFT, SLAM_FOLLOW, SLAM_LET_GO, SLAM_PULL, SLAM_STAND, SLAM_WRIST, slamPull } from '../hoops/slamOver';

export interface RimReachOpts {
  scene: Scene; skeleton: Skeleton; root: TransformNode; ball: AbstractMesh;
  rim: Vector3; ringR: number; ballR?: number;
  /** The way from the board to the court: a body never hangs on the board's side of the ring. */
  court?: Vector3;
  /** A body that reaches for the ring only with hoops.slamReach on (the 3v3 opponents): the plays go on reading its ball where its clip has it. */
  slamOnly?: boolean;
  /** hoops.slamReach: everyone else on the floor; he never comes down on one of them. */
  others?: () => readonly TransformNode[];
}
export interface RimReachHandle {
  /** The reach weight (0..1) for the frame about to render, and which hand carries the ball (default: the ball's parent hand, else Right). */
  set(w01: number, side?: 'Left' | 'Right'): void;
  /** What this (hoops.slamReach, anim.rigExtras) has put on the hips comes off now: before a clip starts whose fade would take the lifted hips for its own start. Nothing at 0. */
  settle(): void;
  /** The body hangs from the ring now (the mode's rim hang). lane/rig-bar: only a body with fingers answers (rigExtras, knob anim.rigExtras). */
  hang(on: boolean, leftMs?: number): void;   // `leftMs`: how much of the hang is left (anim.hangTurn lets go with one hand before it ends)
  /** lane/rig-bar: one frame of the flight, after the mode has placed and turned the body. A body with fingers stops in front of the iron, keeps the way it came in by (it does
   *  not turn round as its feet pass under the ring) and comes down where it hung. `reverse`: a slam with the back to the ring, which stays the mode's own. Every other body: nothing. */
  fly(k: number, reverse?: boolean, hangMayCome?: boolean): void;
  /** How fast the flight's clock runs after the hang: 1 for every body but one that hung by its hands. */
  fall(): number;
  dispose(): void;
}

const REACH_POLE_CAP = Math.PI / 2;
/** hoops.slamReach: how fast a joint of a dunking arm may turn (degrees a second: 24 in one frame of 60; the hand's grip of the ball adds up to 5), one without the ball (17: the polish layer, where it has fallen behind a quick arm, catches up at 1.75 times that arm's own pace, which is to stay under 30), and how long after the landing that still holds (s). */
export const SLAM_TURN_DEG = 1440, SLAM_TURN_FREE_DEG = 1000, SLAM_TURN_TAIL = 0.5;
/** lane/rig-bar: a hang by both hands, in front of the ring. `body`: how far in front of the ring's middle the head stays (m), `soft`: over how much of the way in it slows
 *  down to that (m); `slideTo`, `liftFrom`, `liftTo`, `letFrom`, `letTo`: on the flight's clock (it stands still in the hang, at 0.62 to 0.64), when he is held out in full, when he is up at arm's length, and when he
 *  is let go to his landing (`landBy`: the root has followed him out by then); `fall`: the clock's pace on the way down after a hang, which starts half an arm higher than the clip's; `straight`: how much of the arm's length hangs between the shoulder and the wrist; `lift`, `drop`: at most this much higher or lower than the
 *  clip (m); `take`, `take2`, `let`: the ball hand's, the other hand's way to the iron, and letting go (s); `wide`: how far apart the hands are, of the shoulders' width; `face`: the least the chest looks at the ring
 *  (cosine), or the hang stays the clip's own; `clear`: this much air under the palm, which the wrist's own bend closes (m). The iron is the one on the screen (seenIron). `into`: how long the way out takes when the hang is only earned in the air (s). `assumption:` by eye. */
export const RIM_GRIP = { body: 0.42, soft: 0.05, slideTo: 0.3, liftFrom: 0.15, liftTo: 0.5, letFrom: 0.64, landBy: 0.88, letTo: 0.99, fall: 0.7, own: 0.05, into: 0.15, turnDeg: 1700, straight: 0.97, lift: 0.6, drop: 0.35, take: 0.1, take2: 0.18, let: 0.24, wide: 0.95, face: 0.5, clear: 0.014, round: 0.05, dip: 0.1, wrist: 0.8, slide: 0.05, back: 0.12, over: 0.02, under: 0.8 } as const;
/** lane/rig-bar-drop, the second hang (knob anim.hangTurn, 0): he takes the iron the same way, lets go with one hand and swings round to that side to come down facing the court. `lead`: this long before
 *  the hang ends one hand lets go and the turn begins; `time`: the whole turn, through the drop; `ramp`: the share of it that speeds up, and slows down; `either`: this near to a half turn both ways round are as
 *  good, and the ball hand is the one that holds; `low`: how soon the free hand is down (s), to `side`, `down` and `ahead` of its shoulder (m), and back to the clip from `back` to `done` on the flight's clock. `assumption:` by eye. */
export const HANG_TURN = 0;
export const RIM_TURN = { lead: 0.16, time: 0.46, ramp: 0.2, either: 165, low: 0.16, side: 0.28, down: 0.36, ahead: 0.14, back: 0.74, done: 0.96 } as const;
/** How much of the turn is done at `x` (0..1) of its time: up to speed, steady, and down again. */
export const turnDone = (x: number): number => { const r = RIM_TURN.ramp, v = 1 / (1 - r), u = Math.min(1, Math.max(0, x)); return u < r ? (v * u * u) / (2 * r) : u > 1 - r ? 1 - (v * (1 - u) ** 2) / (2 * r) : v * (u - r / 2); };
const smooth = (a: number, b: number, x: number): number => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** How far a body whose head is `x` in front of the ring's middle is held out: nothing while it is well outside, then it slows and stops at RIM_GRIP.body. */
/** hoops.slamReach: a frame can be drawn with no step of the flight in it (a hitch); the slam is held over this many, or he dropped 18 cm for one of them. */
const SLAM_SKIP = 4;
export const heldOut = (x: number, body: number = RIM_GRIP.body, soft: number = RIM_GRIP.soft): number => { const v = (body - x) / soft; return soft * (v > 30 ? v : Math.log1p(Math.exp(v))); };
/** At this point of the flight: how much of the way out and up the hips take, and how much of it the root has taken over (he comes down where he hung). */
export const holdAt = (k: number): { out: number; up: number; root: number } => ({ out: smooth(0, RIM_GRIP.slideTo, k) * (1 - smooth(RIM_GRIP.landBy, RIM_GRIP.letTo, k)), up: smooth(RIM_GRIP.liftFrom, RIM_GRIP.liftTo, k) * (1 - smooth(RIM_GRIP.letFrom, RIM_GRIP.letTo, k)), root: smooth(RIM_GRIP.letFrom, RIM_GRIP.landBy, k) });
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

type Hold = { dir: Vector3; palm: Vector3; spot: Vector3; off: number };   // off: s since this hand let go, below 0 while it holds
type RimAt = { along: number; palm?: Vector3; off?: number };
const rimAtOf = (h: TransformNode): RimAt | null => (h.metadata as { felRimAt?: RimAt } | null | undefined)?.felRimAt ?? null;
export function mountRimReach(o: RimReachOpts): RimReachHandle {
  const ballR = o.ballR ?? 0.12;
  const arms: Record<'Left' | 'Right', ArmChain | null> = { Left: armChain(o.skeleton, 'Left'), Right: armChain(o.skeleton, 'Right') };
  let w = 0, asked = 0, side: 'Left' | 'Right' = 'Right', lagLive = false, stamp = 0;
  let into = 1, hanging = false, gk = 0, gt = 0, gt2 = 0, fk = 0, flown = -9, on = false, faced = 0, outBy = 0, hungBy = false, undo: [TransformNode, Quaternion][] | null = null; const outW = new Vector3(), sideW = new Vector3(), headW = new Vector3(), moveW = new Vector3(), at2 = new Vector3(), grip = new Vector3(), wrist = new Vector3(), hung = new Vector3(), inv = Matrix.Identity(); let gripAt: Hold | null = null, elbowTo: Vector3 | null = null, grip2At: Hold | null = null, elbow2: Vector3 | null = null, gk2 = 0; const grip2 = new Vector3(), want2 = new Vector3(); let iron: { at: Vector3; R: number; tube: number } = { at: o.rim, R: o.ringR, tube: 0.02 }, wrote: number[] | null = null;
  const hips = boneNode(o.skeleton, 'Hips'), head = boneNode(o.skeleton, 'Head'), alongOf = (h: TransformNode): number | null => rimAtOf(h)?.along ?? null, palmW = new Vector3(), lineW = new Vector3(), poleW = new Vector3(), elbowW = new Vector3(), foreW = new Vector3(), onIron = new Vector3(), ringW = new Vector3();
  const chainTo = (n: TransformNode | null): TransformNode[] => { const out: TransformNode[] = []; for (let q = n; q && q !== hips; q = q.parent as TransformNode | null) out.unshift(q); return out; };
  const torso = { Left: chainTo(arms.Left?.shoulder ?? null), Right: chainTo(arms.Right?.shoulder ?? null) };
  // the turn (anim.hangTurn): how far round he goes (radians, + to the side the rig calls Left), for how long he has been at it, and the arm that let go
  let plainAt = -9; let leftMs = Infinity, far = 0, turning = -1, free: ArmChain | null = null, carry: Hold | null = null, left: Hold | null = null; const lowTo = new Vector3();
  const letGo = (): void => {
    const c = o.court; if (!c || !gripAt || !grip2At || feel('anim.hangTurn', HANG_TURN) < 0.5) return;
    const a = Math.atan2(c.x, c.z) - Math.atan2(-outW.x, -outW.z), d = Math.atan2(Math.sin(a), Math.cos(a)), most = RIM_TURN.either * Math.PI / 180, way = Math.abs(d) > most ? (side === 'Left' ? -1 : 1) : Math.sign(d) || 1;
    far = way * d >= 0 ? d : d + way * 2 * Math.PI; turning = 0; const holds: 'Left' | 'Right' = way > 0 ? 'Right' : 'Left'; free = arms[way > 0 ? 'Left' : 'Right'];
    if (holds !== side) { [gripAt, grip2At] = [grip2At, gripAt]; [elbowTo, elbow2] = [elbow2, elbowTo]; [gt, gt2] = [gt2, gt]; side = holds; } carry = gripAt; left = grip2At;   // the first arm is the one that holds
  };
  /** The body goes with the hands: the hips are the clip's plus the way to go, never twice (a paused clip does not write them again). */
  const raise = (by: Vector3 | null): void => {
    if (!hips) return; const at = hips.position;
    if (wrote && Math.abs(at.x - wrote[3]) + Math.abs(at.y - wrote[4]) + Math.abs(at.z - wrote[5]) < 1e-7) at.set(wrote[0], wrote[1], wrote[2]);
    wrote = null; const chain = (): void => { hips.computeWorldMatrix(true); for (const s of ['Left', 'Right'] as const) for (const n of torso[s]) n.computeWorldMatrix(true); }; if (!by || by.lengthSquared() <= 1e-8) { chain(); return; } const x = at.x, y = at.y, z = at.z;
    hips.computeWorldMatrix(true); (hips.parent as TransformNode | null)?.getWorldMatrix().invertToRef(inv); hung.copyFrom(by); if (hips.parent) Vector3.TransformNormalToRef(hung, inv, hung);
    at.addInPlace(hung); wrote = [x, y, z, at.x, at.y, at.z]; chain();
  };
  // what moves the body AFTER the animations (a 1v1 / 3v3 body falls in the physics step while its flight sets the height, 8 to 13 cm by the hang): last frame's
  // move is this frame's to a millimetre or two, and the hang aims for where the hand will be drawn, not for where it is solved
  const before = new Vector3(), slip = new Vector3(); let placed = false;
  const lag = new Vector3(), aim = new Vector3(), want = new Vector3(), reachT = new Vector3(), short = new Vector3(), cockA = new Vector3(), cockB = new Vector3(), seat = new Vector3(), cocked = Quaternion.Identity(), up0 = new Vector3(), liftBy = new Vector3(), clipHand = new Quaternion(), handWas = new Vector3(), lineage: TransformNode[] = [], armWas = [new Quaternion(), new Quaternion()]; let stood = 0, outGo = 0, slipH = 0, slipS = 0, sawH = 0, sawS = 0, seen = false, hangs = false, gone = 0, liftAt = -9, hangFor = 0, byHands = false; let handAt = -9, pk = 0, short0 = 0, risen = 0, riseV = 0;
  /** hoops.slamReach: today's jump leaves the wrist of a straight arm under the ring. The body goes up by what the arm lacks (the hips, as the hang does it), on the hang's own clock: nothing at the take-off, all of it by the slam, gone at the landing. */
  /** The head's own way up from the hips, so that it is read where this frame has it. */
  const spine = (): void => { for (let q: TransformNode | null = head; q && q !== hips; q = q.parent as TransformNode | null) lineage.unshift(q); for (const q of lineage) q.computeWorldMatrix(true); lineage.length = 0; };
  /** How far out from the ring's middle a joint is, on the side he came from (m; below 0: past it). */
  const outOf = (n: TransformNode): number => { const p = n.getAbsolutePosition(); return (p.x - o.rim.x) * outW.x + (p.z - o.rim.z) * outW.z; };
  /** What is written after this moves him again (the body's own speed goes on carrying him in, 7 cm a frame off a full run): where he was drawn, against where this put him, is allowed for in the next frame. */
  const drawnAt = (): void => {
    if (!seen || !head) return; seen = false; const mate = arms[side === 'Left' ? 'Right' : 'Left'], to = (was: number, d: number): number => { const v = was + (d - was) * 0.5; return Math.max(-SLAM_STAND.slip, Math.min(SLAM_STAND.slip, v)); };
    hips?.computeWorldMatrix(true); for (const n of torso[side === 'Left' ? 'Right' : 'Left']) n.computeWorldMatrix(true); spine(); slipH = to(slipH, outOf(head) - sawH + slipH); if (mate) { mate.shoulder.computeWorldMatrix(true); slipS = to(slipS, outOf(mate.shoulder) - sawS + slipS); }
  };
  const rise = (dt: number): void => {
    const arm = arms[side], held = !!arm && o.ball.parent === arm.hand; raise(null); if (!arm) return;
    // he stays in front of the ring, as a body that hangs does: carried in by the flight he stood right under it, and the ball that now drops at once came down through him
    if (head) {
      const mate = arms[side === 'Left' ? 'Right' : 'Left'], S = SLAM_STAND; spine(); mate?.shoulder.computeWorldMatrix(true); const out = holdAt(pk).out, x = outOf(head) + slipH, x2 = mate ? outOf(mate.shoulder) + slipS : 9;
      // clear of the ring by the head; and by the shoulder of the other arm, which he turns in to the ring as he slams (the ball came down on it)
      const clear = Math.max(S.least, Math.min(S.head, S.shoulder - (outOf(arm.shoulder) - outOf(head)))), in2 = smooth(S.offFrom, S.offTo, pk), stand = (more: number): number => { const a = heldOut(x + more, clear, S.soft); return a + in2 * Math.max(0, heldOut(x2 + more, S.off, S.soft) - a); };
      const by = stand(0) * out; outW.scaleToRef(by, moveW); sawH = x + by; sawS = x2 + by; seen = true;
      const need = stand(-stood) * (pk <= RIM_GRIP.letFrom ? out : 1); outGo = pk > RIM_GRIP.letFrom ? need - outBy : 0; outBy = need;   // what the root takes over, read off the flight as it would be without it: the flight and the landing go on carrying him in after the let-go, 20 cm more, back under the ball
    }
    if (held) {
      for (const q of [arm.shoulder, arm.elbow, arm.hand]) q.computeWorldMatrix(true); const s = arm.shoulder.getAbsolutePosition(), e = arm.elbow.getAbsolutePosition(), h = arm.hand.getAbsolutePosition();
      const len = SLAM_LIFT.straight * (Vector3.Distance(s, e) + Vector3.Distance(e, h)), off = Vector3.Distance(seatOf(arm.hand), h), flat = Math.min(len, Math.max(0, Math.hypot(s.x + moveW.x - o.rim.x, s.z + moveW.z - o.rim.z) - o.ringR));
      short0 = Math.min(SLAM_LIFT.most, Math.max(0, o.rim.y + ballR + SLAM_LIFT.over - off * Math.cos(Math.atan(SLAM_WRIST.ahead)) - Math.sqrt(len * len - flat * flat) - s.y));
    }
    const go = short0 * holdAt(pk).up * (pk > 0.4 && pk < 0.65 && w <= 0.001 ? 0 : 1), d = go - risen, v = Math.sign(d) * Math.min(SLAM_LIFT.mps, Math.sqrt(2 * SLAM_LIFT.ease * Math.abs(d))), turn = SLAM_LIFT.ease * dt; riseV += Math.max(-turn, Math.min(turn, v - riseV)); if (Math.abs(riseV * dt) >= Math.abs(d) && Math.abs(riseV - v) < turn) { risen = go; riseV = v; } else risen = Math.max(0, risen + riseV * dt); raise(up0.set(moveW.x, risen, moveW.z)); liftBy.copyFrom(up0); liftAt = stamp; byHands = false;
  };
  /** hoops.slamOver: the wrist lays back under the ball, from the clip's own hand (`clipHand`), and snaps down when it is gone. */
  const seatOf = (h: TransformNode): Vector3 => Vector3.TransformCoordinatesToRef(palmOffsetOf(o.ball, h.name, null) as Vector3, h.getWorldMatrix(), seat);   // the ball's place in this palm: it may still be on its way there
  const cock = (arm: ArmChain, g: number, dt: number): void => {
    const n = arm.hand, up = n.parent as TransformNode | null; if (!up || !n.rotationQuaternion) return;
    if (o.ball.parent === n) {
      n.rotationQuaternion.copyFrom(clipHand); up.computeWorldMatrix(true).invertToRef(inv); n.computeWorldMatrix(true); const at = n.getAbsolutePosition();
      seatOf(n).subtractToRef(at, cockA); cockB.set(o.rim.x - at.x, 0, o.rim.z - at.z); if (cockB.lengthSquared() > 1) cockB.normalize(); cockB.scaleInPlace(SLAM_WRIST.ahead); cockB.y = 1;
      Vector3.TransformNormalToRef(cockA, inv, cockA); Vector3.TransformNormalToRef(cockB, inv, cockB); cockA.normalize(); cockB.normalize();
      const a = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(cockA, cockB)))); if (a < 1e-3 || a > 3.1) { cocked.set(0, 0, 0, 1); return; }
      Quaternion.RotationAxisToRef(Vector3.Cross(cockA, cockB).normalize(), Math.min(a, SLAM_WRIST.most) * g, cocked);
    } else Quaternion.SlerpToRef(cocked, Quaternion.Identity(), 1 - Math.exp(-dt / SLAM_WRIST.snap), cocked);
    cocked.multiplyToRef(clipHand, n.rotationQuaternion); n.computeWorldMatrix(true); if (o.ball.parent === n) o.ball.computeWorldMatrix(true);
  };
  // hoops.slamReach is drawn only: where the ball would be without it, for the plays (slamOver.slamPlayBall). Today's own reach is solved on the arm first and taken off again, its ball kept to a held ball's speed.
  const lag0 = new Vector3(), want0 = new Vector3(), play: SlamPlayBall = { frame: -9, at: new Vector3(), root: new Vector3() }, playQ = [new Quaternion(), new Quaternion(), new Quaternion()]; let lag0Live = false;
  const todays = (dt: number): void => {
    const arm = arms[side], other = arms[side === 'Left' ? 'Right' : 'Left']; raise(null); if (!arm || o.ball.parent !== arm.hand) { lag0Live = false; return; }
    const ns = [arm.shoulder, arm.elbow, arm.hand]; if (ns.some((n) => !n.rotationQuaternion)) return; ns.forEach((n, i) => { playQ[i].copyFrom(n.rotationQuaternion!); n.computeWorldMatrix(true); }); o.ball.computeWorldMatrix(true);
    if (w > 0.001 && !o.slamOnly) {
      const sh = arm.shoulder.getAbsolutePosition(), el = arm.elbow.getAbsolutePosition(), hd = arm.hand.getAbsolutePosition(), bw = dunkBallAt(o.ball, false); if (!lag0Live) { lag0.copyFrom(hd); lag0Live = true; }
      lagToward(lag0, rimApproachAim(bw, o.rim, o.ringR, ballR, aim), dt, WRIST_LAG_TAU, lag0); want0.copyFrom(lag0).subtractInPlace(bw); want0.scaleInPlace(Math.min(1, w)).addInPlace(hd);
      if (other) other.shoulder.computeWorldMatrix(true); const front = bodyFrontWorld(o.skeleton, o.root), pole = reachElbowPole(sh, other ? other.shoulder.getAbsolutePosition() : sh.subtract(Vector3.Cross(Vector3.Up(), front)), want0, front), shaped = shapeReach(sh, el, hd, want0, pole, undefined, REACH_POLE_CAP * Math.min(1, w));
      reachArm(arm, shaped.target, shaped.pole, 1); for (const n of ns) n.computeWorldMatrix(true); o.ball.computeWorldMatrix(true);
    } else lag0Live = false;
    const to = dunkBallAt(o.ball, false), root = o.root.getAbsolutePosition(), frame = o.scene.getFrameId();
    if (frame - play.frame === 1) { const most = Math.max(HELD_MPS * dt, Vector3.Distance(root, play.root) + HELD_OVER_MPS * dt), far = Vector3.Distance(to, play.at); if (far > most) Vector3.LerpToRef(play.at, to, most / far, play.at); else play.at.copyFrom(to); } else play.at.copyFrom(to);
    play.root.copyFrom(root); play.frame = frame; ((o.ball.metadata ??= {}) as { felSlamPlay?: SlamPlayBall }).felSlamPlay = play;
    ns.forEach((n, i) => { n.rotationQuaternion!.copyFrom(playQ[i]); n.computeWorldMatrix(true); }); o.ball.computeWorldMatrix(true);
  };
  /** hoops.slamReach: the way he comes in by (off the ring's middle; right under it, the way he looks), and from the let-go on the root takes over what the hips stood off, so he comes down where he is drawn. */
  const heldOff = (k: number, first: boolean): void => {
    const p = o.root.position, x = p.x - o.rim.x, z = p.z - o.rim.z, l = Math.hypot(x, z), c = o.court, y = o.root.rotation.y;
    if (first || k < RIM_GRIP.liftFrom) { if (l > 0.15) outW.set(x / l, 0, z / l); else if (first) outW.set(-Math.sin(y), 0, -Math.cos(y)); if (c) { const d = Vector3.Dot(outW, c); if (d < 0.1) outW.addInPlace(c.scale(0.1 - d)).normalize(); } }
    let to = Math.max(0, outBy + outGo) * holdAt(k).root; const free = (q: Vector3, by: number): number => Math.hypot(p.x + outW.x * by - q.x, p.z + outW.z * by - q.z);
    if (to > 0) for (const b of o.others?.() ?? []) while (to > 0 && free(b.position, to) < SLAM_STAND.room && free(b.position, to) < free(b.position, 0)) to = Math.max(0, to - 0.02);   // nearer to somebody than there is room for: he comes down short of him, where today's flight would have put him
    stood = first ? 0 : stood + Math.max(-SLAM_STAND.go, Math.min(SLAM_STAND.go, to - stood)); p.x += outW.x * stood; p.z += outW.z * stood;
  };
  const apply = () => {
    stamp++; w = asked;
    const dt = o.scene.getEngine().getDeltaTime() / 1000; if (hanging && turning < 0 && leftMs <= RIM_TURN.lead * 1000) letGo(); if (turning >= 0) { turning += dt; w = 0; } if (fingers()) for (const [z, h] of [[arms[side], gripAt], [arms[side === 'Left' ? 'Right' : 'Left'], grip2At]] as const) (z!.hand.metadata as { felOnIron?: boolean | 'off' }).felOnIron = h ? (h.off >= 0 ? 'off' : true) : hungBy && stamp - flown <= 1 && fk < 1 && on ? 'off' : false;   // rigExtras: these fingers go to the iron, not to a ball in the ring; once it lets go ('off', to the landing) the palm does not turn back to the bar
    const offing = !hanging || leftMs <= RIM_GRIP.slide * 1000;
    gt = grasp(gripAt, offing, gt, RIM_GRIP.take, dt); gt2 = grasp(grip2At, offing || turning >= 0, gt2, RIM_GRIP.take2, dt); gk = smooth(0, 1, gt); gk2 = smooth(0, 1, gt2);
    if (!hanging && gt <= 0 && gt2 <= 0) gripAt = elbowTo = grip2At = elbow2 = null;
    if (wrote) raise(null);
    const flying = stamp - flown <= 1 && fk < 1 && on; if (!flying) onRim(false); if (turning >= 0 && !flying) { turning = -1; free = carry = null; }
    placed = w > 0.001 || gk > 0 || flying; if (placed) { o.root.computeWorldMatrix(true); before.copyFrom(o.root.getAbsolutePosition()); } else slip.setAll(0);
    if ((flying || gt > 0 || gt2 > 0) && fingers()) { undo ??= []; for (const s of ['Left', 'Right'] as const) for (const n of [arms[s]!.shoulder, arms[s]!.elbow, arms[s]!.hand]) if (n.rotationQuaternion) undo.push([n, n.rotationQuaternion.clone()]); }
    if (flying) hold(); else if (slamReach() && stamp - plainAt <= SLAM_SKIP && pk > 0 && pk < 1) { if (!placed) { o.root.computeWorldMatrix(true); before.copyFrom(o.root.getAbsolutePosition()); placed = true; } todays(dt); rise(dt); if (o.ball.parent && o.ball.parent === arms[side]?.hand) w = Math.max(w, slamPull(pk)); } else risen = riseV = 0;
    if (w <= 0.001 && gk <= 0) { if (hangs && !hanging && slamReach()) easeOff(); if (lagLive) { if (arms.Left) forgetElbowSwing(arms.Left); if (arms.Right) forgetElbowSwing(arms.Right); } lagLive = false; lower(); return; }
    const arm = arms[side]; if (!arm) return;
    const other = arms[side === 'Left' ? 'Right' : 'Left'];
    arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
    const sh = arm.shoulder.getAbsolutePosition(), el = arm.elbow.getAbsolutePosition(), hd = arm.hand.getAbsolutePosition();
    const along = gk > 0 ? alongOf(arm.hand) : null;
    if (along !== null && gripAt && elbowTo) wristOn(arm, rimAtOf(arm.hand)!, gripAt, elbowTo, wrist);
    const slam = slamReach() && gk <= 0 && (!fingers() || stamp - plainAt <= SLAM_SKIP) && !!arm.hand.rotationQuaternion; if (slam) { clipHand.copyFrom(arm.hand.rotationQuaternion!); if (!lagLive) cocked.set(0, 0, 0, 1); cock(arm, Math.min(1, w), dt); }
    const carried = o.ball.parent === arm.hand;
    if (carried) o.ball.computeWorldMatrix(true);
    const plain = stamp - plainAt <= 1, bw = carried ? (slam ? seatOf(arm.hand) : dunkBallAt(o.ball, !plain)) : null;   // a plain dunk: the arm goes where every other body's goes, by the palm they share
    // the wrist LAGS onto the iron (τ WRIST_LAG_TAU) from wherever the clip's hand was when the reach came on
    if (!lagLive) { lag.copyFrom(hd); short.setAll(0); lagLive = true; }
    rimApproachAim(bw, o.rim, o.ringR, ballR, aim);
    lagToward(lag, aim, o.scene.getEngine().getDeltaTime() / 1000, WRIST_LAG_TAU, lag);
    // aim the BALL at the point, not the wrist: pull the target back by this frame's palm offset
    reachT.copyFrom(lag); if (bw) reachT.subtractInPlace(bw.subtract(hd));
    // hoops.slamOver: the lag above trails in the WORLD, so at full weight a rising body's hand hung behind its own clip; what lags here is only how far the clip is short of the ring
    if (slam) { lagToward(short, aim.subtractInPlace(bw ?? hd), dt, SLAM_PULL.tau, short); reachT.copyFrom(hd).addInPlace(short); }
    want.copyFrom(hd).addInPlace(reachT.subtract(hd).scale(Math.min(1, w)));
    if (slam) { const far = Vector3.Distance(want, handWas), most = SLAM_HAND_MPS * dt; if (handAt === stamp - 1 && far > most) Vector3.LerpToRef(handWas, want, most / far, want); }
    if (along !== null && gripAt && elbowTo) { away(gripAt, wrist); Vector3.LerpToRef(want, wrist, gk, want); round(gripAt, gk, want); outside(gripAt, want); }
    // the arm's own outside (away from the other shoulder), held to its anatomy for this target — not the bone name's sign
    if (other) other.shoulder.computeWorldMatrix(true);
    const pole = reachElbowPole(sh, other ? other.shoulder.getAbsolutePosition() : sh.subtract(Vector3.Cross(Vector3.Up(), bodyFrontWorld(o.skeleton, o.root))), want, fingers() && !plain ? chest() : bodyFrontWorld(o.skeleton, o.root));
    // a hand wound up behind him points away from the ring, and the shaping below lets go of an aim near a half turn (the arm flew back to its clip for one frame, 76 cm): with the ball in the hand the arm goes on from
    // where it was last drawn; so too all through a hang, whose clip holds the hand far from the ring (it flew off by 0.8 m and came back in steps, to and fro for a quarter of a second), and while the fingers take the iron
    const goesOn = slam || (slamReach() && gk > 0), on2 = goesOn && (carried || hangs) && handAt === stamp - 1; if (on2) { arm.shoulder.rotationQuaternion?.copyFrom(armWas[0]); arm.elbow.rotationQuaternion?.copyFrom(armWas[1]); for (const n of [arm.shoulder, arm.elbow, arm.hand]) n.computeWorldMatrix(true); }
    const shaped = shapeReach(sh, on2 ? arm.elbow.getAbsolutePosition() : el, on2 ? arm.hand.getAbsolutePosition() : hd, want, pole, undefined, REACH_POLE_CAP * Math.min(1, Math.max(w, along !== null ? gk : 0)));
    // a hanging arm is all but straight, where "which way the elbow points" flips on a millimetre and the forearm and hand spin with it: it keeps the side it took hold with
    if (along !== null && elbowTo) { Vector3.TransformNormalToRef(elbowTo, o.root.getWorldMatrix(), poleW); Vector3.LerpToRef(shaped.pole, poleW, gk, shaped.pole); }
    reachArm(arm, shaped.target, shaped.pole, 1); if (slam && carried) cock(arm, Math.min(1, w), 0); if (goesOn) { arm.hand.computeWorldMatrix(true); handWas.copyFrom(arm.hand.getAbsolutePosition()); handAt = stamp; }
    if (slam && still === stamp - 1) limitArmRoll(arm, lastArm[side][0], REACH_SWING_RATE_DEG * Math.PI / 180 * slowed()); else if (!slam) limitElbowSwing(arm, Math.min(0.05, o.scene.getEngine().getDeltaTime() / 1000), stamp, REACH_SWING_RATE_DEG);   // no one-frame upper-arm roll at full extension
    if (goesOn && arm.shoulder.rotationQuaternion && arm.elbow.rotationQuaternion) { armWas[0].copyFrom(arm.shoulder.rotationQuaternion); armWas[1].copyFrom(arm.elbow.rotationQuaternion); }
    if (along !== null && gripAt) layHand(arm, gripAt, gk); if (along !== null && grip2At) { second(other); if (other) layHand(other, grip2At, gk2); }
    lower();
  };
  /** hoops.slamReach, coming down from a hang: when the reach ends the arm still trails the landing's clip (25 cm), and that went in one cut (the hand 73 cm in a frame). The rest of it goes over the next frames. */
  const easeOff = (): void => {
    const a = arms[side], f = SLAM_LET_GO[stamp - handAt - 1] ?? 0; if (!a || f <= 0 || !a.shoulder.rotationQuaternion || !a.elbow.rotationQuaternion) return;
    [a.shoulder, a.elbow].forEach((n, i) => { Quaternion.SlerpToRef(n.rotationQuaternion!, armWas[i], f, n.rotationQuaternion!); armWas[i].copyFrom(n.rotationQuaternion!); });
  };
  /** The free hand comes down beside him: the hang's clip keeps both hands up, and turned with him that one went through the net. */
  const lower = (): void => {
    if (turning < 0 || !free || fk >= RIM_TURN.done) return; const g = smooth(RIM_GRIP.slide, RIM_GRIP.slide + RIM_TURN.low, turning) * (1 - smooth(RIM_TURN.back, RIM_TURN.done, fk)); if (g <= 0) return;
    const other = arms[side]!; for (const n of [other.shoulder, free.shoulder, free.elbow, free.hand]) n.computeWorldMatrix(true);
    const s = free.shoulder.getAbsolutePosition(), q = other.shoulder.getAbsolutePosition(), f = chest(), l = Math.hypot(s.x - q.x, s.z - q.z) || 1;
    lowTo.set(s.x + (s.x - q.x) / l * RIM_TURN.side + f.x * RIM_TURN.ahead, s.y - RIM_TURN.down, s.z + (s.z - q.z) / l * RIM_TURN.side + f.z * RIM_TURN.ahead); Vector3.LerpToRef(free.hand.getAbsolutePosition(), lowTo, g, lowTo);
    const shaped = shapeReach(s, free.elbow.getAbsolutePosition(), free.hand.getAbsolutePosition(), lowTo, reachElbowPole(s, q, lowTo, f), undefined, REACH_POLE_CAP * g);
    reachArm(free, shaped.target, shaped.pole, 1); limitElbowSwing(free, Math.min(0.05, o.scene.getEngine().getDeltaTime() / 1000), stamp, REACH_SWING_RATE_DEG);
  };
  /** One hand's hold: it comes, it holds, and to let go it slides back off the bar before anything pulls it down (its fingers were dragged through the iron and the net). */
  const grasp = (h: Hold | null, off: boolean, g: number, take: number, dt: number): number => { if (h && off && h.off < 0) h.off = 0; else if (h && h.off >= 0) h.off += dt; return Math.min(1, Math.max(0, g + (!h || h.off >= RIM_GRIP.slide ? -dt / RIM_GRIP.let : h.off >= 0 ? 0 : dt / take))); };
  /** Off the bar, outward over its top, and then on the court's side of it until the hands are under the net. */
  const away = (h: Hold, at: Vector3): void => {
    if (h.off < 0) return; const p = smooth(0, RIM_GRIP.slide, h.off), b = RIM_GRIP.back * p, u = RIM_GRIP.over * Math.sin(Math.PI * p); at.x += h.dir.x * b; at.z += h.dir.z * b; at.y += u; h.spot.x += h.dir.x * b; h.spot.z += h.dir.z * b; h.spot.y += u;
  };
  const outside = (h: Hold, at: Vector3): void => {
    if (h.off < 0) return; const need = iron.R + RIM_GRIP.back - ((at.x - iron.at.x + slip.x) * outW.x + (at.z - iron.at.z + slip.z) * outW.z), k = smooth(0, RIM_GRIP.slide, h.off) * (1 - smooth(RIM_GRIP.under, RIM_GRIP.landBy + 0.05, fk)); if (need > 0) { at.x += outW.x * need * k; at.z += outW.z * need * k; }
  };
  const ringAt = (h: Hold, out: Vector3): Vector3 => out.copyFrom(h.dir).scaleInPlace(iron.R).addInPlace(iron.at).subtractInPlace(slip);
  /** Where the wrist goes for the palm on its hold, the body where it now is: the hand runs on from the forearm, so the elbow the solve will give is found first
   *  (a few rounds; an arm that gives is bent, and its hand does not lie on the shoulder's line). `side`: where the elbow points, in the body's frame. */
  const wristOn = (arm: ArmChain, my: RimAt, hold: Hold, side: Vector3, out: Vector3): void => {
    const ring = ringAt(hold, ringW), s = arm.shoulder.getAbsolutePosition(), e = arm.elbow.getAbsolutePosition(), A = Vector3.Distance(s, e), B = Vector3.Distance(e, arm.hand.getAbsolutePosition());
    Vector3.TransformNormalToRef(side, o.root.getWorldMatrix(), poleW); ring.subtractToRef(s, lineW).normalize(); lineW.scaleToRef(-my.along, out).addInPlace(ring);
    for (let k = 0; k < 6; k++) {
      out.subtractToRef(s, elbowW); const l = Math.min(A + B - 1e-4, Math.max(1e-4, elbowW.length())), a = Math.max(-A, Math.min(A, (A * A + l * l - B * B) / (2 * l))); elbowW.normalize();
      lineW.copyFrom(elbowW).scaleInPlace(-Vector3.Dot(poleW, elbowW)).addInPlace(poleW).normalize().scaleInPlace(Math.sqrt(Math.max(0, A * A - a * a))); elbowW.scaleInPlace(a).addInPlace(lineW).addInPlace(s);
      out.subtractToRef(elbowW, foreW).normalize(); onIron.copyFrom(ring); standOff(my, hold.palm, foreW, onIron); foreW.scaleToRef(-my.along, out).addInPlace(onIron);
    }
    hold.spot.copyFrom(onIron);
  };
  /** The way there goes under the bar and round its outside: straight across, the fingers stood up through it. */
  const round = (h: Hold, g: number, at: Vector3): void => { if (h.off >= 0) return; const b = 4 * g * (1 - g); at.x += h.dir.x * RIM_GRIP.round * b; at.z += h.dir.z * RIM_GRIP.round * b; at.y -= RIM_GRIP.dip * b; };
  /** The palm's skin meets the iron, not the bones: `at` moves off to the back of the hand by the iron's radius and the flesh, square to the hand's line. */
  const standOff = (my: RimAt, palmTo: Vector3, line: Vector3, at: Vector3): void => {
    if (!my.palm) return; lineW.copyFrom(line).normalize(); palmW.copyFrom(palmTo); palmW.subtractInPlace(lineW.scaleInPlace(Vector3.Dot(palmW, lineW)));
    if (palmW.lengthSquared() > 1e-4) at.subtractInPlace(palmW.normalize().scaleInPlace(iron.tube + (my.off ?? 0) + RIM_GRIP.clear));
  };
  const fingers = (): boolean => !!hips && !!head && !!arms.Left && !!arms.Right && alongOf(arms.Left.hand) !== null && alongOf(arms.Right.hand) !== null;
  /** Which way the chest looks, level, off the shoulders (the feet, which bodyFrontWorld reads, point anywhere in the air). The rig named Left draws on the +x side of a body that looks along +z. */
  const chest = (): Vector3 => { const l = arms.Left!.shoulder.getAbsolutePosition(), r = arms.Right!.shoulder.getAbsolutePosition(); return new Vector3(r.z - l.z, 0, l.x - r.x).normalize(); };
  /** The place on the iron for this arm: on the side he hangs on, off to the arm's own side by its share of the shoulders' width. */
  const gripFor = (arm: ArmChain, other: ArmChain): Hold => {
    const s = arm.shoulder.getAbsolutePosition(), q = other.shoulder.getAbsolutePosition(), wide = Math.hypot(s.x - q.x, s.z - q.z), sin = Math.min(0.75, (0.5 * RIM_GRIP.wide * wide) / iron.R) * ((s.x - q.x) * sideW.x + (s.z - q.z) * sideW.z < 0 ? -1 : 1);
    const dir = new Vector3(outW.x * Math.sqrt(1 - sin * sin) + sideW.x * sin, 0, outW.z * Math.sqrt(1 - sin * sin) + sideW.z * sin); return { dir, palm: dir.scale(-1), spot: new Vector3(), off: -1 };   // from outside, over the top, the palm to the ring's middle
  };
  /** One frame of the flight: the body is held out in front of the iron and up at arm's length under it, and in the hang both hands take their places. */
  let took = 1; const tookFrom = new Vector3();   // out of a slam into the hold: from where the slam has his hips, over RIM_GRIP.into
  const hold = (): void => {
    const L = arms.Left!, R = arms.Right!; raise(null); for (const a of [L, R]) for (const q of [a.shoulder, a.elbow, a.hand]) q.computeWorldMatrix(true);
    const near: TransformNode[] = []; for (let q: TransformNode | null = head; q && q !== hips; q = q.parent as TransformNode | null) near.unshift(q); for (const q of near) q.computeWorldMatrix(true);
    const h = holdAt(fk); { const g = smooth(0, 1, into); h.out *= g; h.up *= g; } headW.copyFrom(head!.getAbsolutePosition()).subtractInPlace(iron.at).addInPlace(slip); const s = heldOut(headW.x * outW.x + headW.z * outW.z); if (fk <= RIM_GRIP.letFrom) outBy = s * h.out; outW.scaleToRef(s * h.out, moveW);
    const facing = Vector3.Dot(chest(), outW) < -RIM_GRIP.face; let up = -9, was = -9;
    for (const [a, b] of [[L, R], [R, L]]) { const s = a.shoulder.getAbsolutePosition(), e = a.elbow.getAbsolutePosition(); at2.copyFrom(s).addInPlace(moveW); const u = hangFrom(at2, Vector3.Distance(s, e) + Vector3.Distance(e, a.hand.getAbsolutePosition()), ringAt((free && (a === free ? left : carry)) || gripFor(a, b), grip), alongOf(a.hand)!, want2); if (a === free) was = u; else up = Math.max(up, u); }
    if (free && was > up) up += (was - up) * (1 - smooth(RIM_GRIP.slide, RIM_GRIP.slide + RIM_TURN.low, turning));   // the arm that let go is off the bar before he settles under the one that holds: dropping at once drew its hand through
    moveW.y = up * h.up; if (took < 1) { took = Math.min(1, took + Math.min(0.05, o.scene.getEngine().getDeltaTime() / 1000) / RIM_GRIP.into); Vector3.LerpToRef(tookFrom, moveW, smooth(0, 1, took), moveW); } raise(moveW); liftAt = stamp; byHands = true;
    if (hanging && !gripAt && facing) { hungBy = true;
      const a = arms[side]!, b = side === 'Left' ? R : L; gripAt = gripFor(a, b); grip2At = gripFor(b, a); inv.copyFrom(Matrix.Invert(o.root.getWorldMatrix())); const front = outW.scale(-1);
      const pole = (x: ArmChain, y: ArmChain, to: Hold): Vector3 => { for (const q of [x.shoulder, y.shoulder]) q.computeWorldMatrix(true); return Vector3.TransformNormal(reachElbowPole(x.shoulder.getAbsolutePosition(), y.shoulder.getAbsolutePosition(), ringAt(to, grip), front), inv); };
      elbowTo = pole(a, b, gripAt); elbow2 = pole(b, a, grip2At);
    }
  };
  /** The hand lies on the iron: on from the forearm, its palm the way the hold wants it (the clip bends the wrist, and the hands hung beside the ring). */
  const layHand = (arm: ArmChain, to: Hold, g: number): void => {
    const n = arm.hand, m = n.metadata as { felPalmAt?: { fore: Vector3 }; felRimAt?: RimAt } | null, up = n.parent as TransformNode | null; if (!m?.felPalmAt || !m.felRimAt?.palm || !up || !n.rotationQuaternion) return;
    arm.elbow.computeWorldMatrix(true); n.computeWorldMatrix(true); up.computeWorldMatrix(true).invertToRef(inv);
    n.getAbsolutePosition().subtractToRef(arm.elbow.getAbsolutePosition(), foreW); foreW.normalize();
    // to its own place on the iron: the elbow may still be on its way, and on along the forearm the hand then ran into the bar and came round it from below
    to.spot.subtractToRef(n.getAbsolutePosition(), lineW); if (lineW.length() > 0.04) { lineW.normalize(); const a = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(foreW, lineW)))); Vector3.LerpToRef(foreW, lineW, Math.min(1, RIM_GRIP.wrist / Math.max(a, 1e-6)), foreW); }
    Vector3.TransformNormalToRef(foreW, inv, foreW); foreW.normalize(); Vector3.TransformNormalToRef(to.palm, inv, palmW);
    const frame = (f: Vector3, q: Vector3): Quaternion => { const y = q.subtract(f.scale(Vector3.Dot(q, f))).normalize(); return Quaternion.RotationQuaternionFromAxis(f, y, Vector3.Cross(f, y)); };
    const want = frame(foreW, palmW).multiply(Quaternion.Inverse(frame(m.felPalmAt.fore.clone().normalize(), m.felRimAt.palm))); if (Number.isFinite(want.w)) Quaternion.SlerpToRef(n.rotationQuaternion, want, g, n.rotationQuaternion);
  };
  /** The other hand: from wherever the clip has it to its own place on the iron. */
  const second = (arm: ArmChain | null): void => {
    const my = arm && rimAtOf(arm.hand); if (!arm || !my || !elbow2 || gk2 <= 0) return;
    for (const q of [arm.shoulder, arm.elbow, arm.hand]) q.computeWorldMatrix(true);
    const sh = arm.shoulder.getAbsolutePosition(), el = arm.elbow.getAbsolutePosition(), hd = arm.hand.getAbsolutePosition();
    wristOn(arm, my, grip2At!, elbow2, want2); away(grip2At!, want2); Vector3.LerpToRef(hd, want2, gk2, want2); round(grip2At!, gk2, want2); outside(grip2At!, want2); Vector3.TransformNormalToRef(elbow2, o.root.getWorldMatrix(), poleW);
    const shaped = shapeReach(sh, el, hd, want2, poleW, undefined, REACH_POLE_CAP * gk2); shaped.pole.copyFrom(poleW);
    reachArm(arm, shaped.target, shaped.pole, 1); limitElbowSwing(arm, Math.min(0.05, o.scene.getEngine().getDeltaTime() / 1000), stamp, REACH_SWING_RATE_DEG);
  };
  /** hoops.slamReach: the ball is gone, and the slam finishes down in front of the net. Both arms swung on across under it (the reach held the hand at the ring, the other elbow came round behind it), and the ball came down on them:
   *  the hand and the elbow of each are kept out in front, on the side he came from, until he is down. On a rim he hangs from, only the free arm, and only until the ball is past him. */
  const lastArm = { Left: [new Quaternion(), new Quaternion(), new Quaternion()], Right: [new Quaternion(), new Quaternion(), new Quaternion()] }; let still = -9, late = 9;   // each arm's three joints as they were last drawn, and at which frame
  /** This frame's time as the game runs it: at the slam and at the landing it all but stands for a moment (a hit's stop). An arm that went on by the wall clock there was drawn standing by the polish layer, and then caught up 75 degrees in a frame. */
  const slowed = (): number => animDt(o.scene.getEngine().getDeltaTime() / 1000, o.scene.animationTimeScale);
  /** hoops.slamReach: no joint of either arm turns more than SLAM_TURN_DEG a second, from the jump to SLAM_TURN_TAIL after the landing. Where the reach let go the arm folded past the shoulder, 80 to 150 degrees in a frame. */
  const steady = (): void => {
    if (!slamReach()) return; const holds = on && stamp - flown <= 1 && fk < 1, dt = holds ? Math.min(0.05, o.scene.getEngine().getDeltaTime() / 1000) : slowed(), up = holds || (stamp - plainAt <= SLAM_SKIP && pk > 0 && pk < 1); late = up ? 0 : late + dt; const live = up || late <= SLAM_TURN_TAIL, chained = still === stamp - 1;   // hands on their way to the iron and on it: by the wall clock, as the hold itself runs, and quicker, or a finger is left in the bar
    for (const s of ['Left', 'Right'] as const) { const a = arms[s]; if (!a) continue; const most = (holds ? RIM_GRIP.turnDeg : o.ball.parent === a.hand || (hangs && pk < 0.65) ? SLAM_TURN_DEG : SLAM_TURN_FREE_DEG) * Math.PI / 180 * dt; [a.shoulder, a.elbow, a.hand].forEach((n, i) => { const q = n.rotationQuaternion, w0 = lastArm[s][i]; if (!q) return;
      if (live && chained) { const by = 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(w0, q)))); if (by > most) Quaternion.SlerpToRef(w0, q, most / by, q); } w0.copyFrom(q); }); }
    if (handAt === stamp) { const a = arms[side]; if (a) { armWas[0].copyFrom(lastArm[side][0]); armWas[1].copyFrom(lastArm[side][1]); for (const n of [a.shoulder, a.elbow, a.hand]) n.computeWorldMatrix(true); handWas.copyFrom(a.hand.getAbsolutePosition()); } }
    still = stamp;
  };
  const follow = (): void => {
    hangFor = hangs ? hangFor + Math.min(0.05, o.scene.getEngine().getDeltaTime() / 1000) : 0;
    const live = slamReach() && (!hangs || hangFor < SLAM_FOLLOW.hang) && pk > SLAM_FOLLOW.from && pk < 1 && stamp - plainAt <= SLAM_SKIP && !!arms[side] && !arms.Left?.hand.getChildren().includes(o.ball) && !arms.Right?.hand.getChildren().includes(o.ball);
    if (!live && gone <= 0) return; gone = Math.max(0, Math.min(1, gone + Math.min(0.05, o.scene.getEngine().getDeltaTime() / 1000) / (live ? SLAM_FOLLOW.sec : -SLAM_FOLLOW.back))); const g = smooth(0, 1, gone);
    if (g > 0) for (const a of [arms.Left, arms.Right]) {
      if (!a || (hangs && a === arms[side])) continue; for (const n of [a.shoulder, a.elbow, a.hand]) n.computeWorldMatrix(true); const h = heldOut(outOf(a.hand), SLAM_FOLLOW.out, SLAM_FOLLOW.soft) * g, e = heldOut(outOf(a.elbow), SLAM_FOLLOW.out, SLAM_FOLLOW.soft) * g; if (h + e < 0.002) continue;
      outW.scaleToRef(h, want2).addInPlace(a.hand.getAbsolutePosition()); outW.scaleToRef(e, poleW).addInPlace(a.elbow.getAbsolutePosition()).subtractInPlace(a.shoulder.getAbsolutePosition()); reachArm(a, want2, poleW, 1);
    }
  };
  /** Tells the posture layer that the hang faces him now: it turned the chest to the rim from the root, which hangs past the ring, and held it 60 degrees round for the whole hang. */
  const onRim = (v: boolean): void => { const m = (o.root.metadata ??= {}) as { felOnRim?: boolean }; if ((m.felOnRim ?? false) !== v) m.felOnRim = v; };
  // What this put on the body comes off again before the next frame: the layers that write the hips and the arms look for what THEY left there. Without it one of them took the
  // way out for a new pose and added its own centimetre to it every frame of the hang (measured in the 1v1: 25 cm by the end).
  const clean = (): void => { if (wrote && (undo || slamReach())) raise(null); if (undo) for (const [n, q] of undo) n.rotationQuaternion?.copyFrom(q); undo = null; };
  const cleaned = o.scene.onBeforeAnimationsObservable.add(clean);
  const obs: Observer<Scene> | null = o.scene.onAfterAnimationsObservable.add(() => { apply(); follow(); steady(); });
  // A clip with no hips of its own (the hang's) has them eased to where they stand, after this has run (CharacterAnimator.riseFor, 2026-12-28): the lift went for as long as that fade took, and came back at once (0.6 m in a frame)
  const relift = (): void => { if (hips && wrote && liftAt === stamp && Math.abs(hips.position.x - wrote[3]) + Math.abs(hips.position.y - wrote[4]) + Math.abs(hips.position.z - wrote[5]) >= 1e-7) {
    if (!byHands) { raise(liftBy); return; } const at = hips.position; for (let i = 0; i < 3; i++) wrote[i] = at.asArray()[i]; at.set(wrote[3], wrote[4], wrote[5]); hips.computeWorldMatrix(true); for (const s of ['Left', 'Right'] as const) for (const n of torso[s]) n.computeWorldMatrix(true);   // by the hands: exactly where he was solved, the arms are at the iron from there
  } };
  const drawn = o.scene.onBeforeActiveMeshesEvaluationObservable.add(() => { relift(); if (!placed) return; placed = false; o.root.computeWorldMatrix(true).getTranslationToRef(slip); slip.subtractInPlace(before); if (slip.length() > 0.3) slip.setAll(0); if (play.frame === o.scene.getFrameId()) { play.at.addInPlace(slip); play.root.addInPlace(slip); } drawnAt(); });
  // The polish layer slows a quick turn of an arm (720 degrees a second, drawn only): right for a snap of a clip, wrong for a hand on its way to or off the bar, which it held back in it.
  // While the hands are at the iron, to the landing, the arms are drawn as they were solved: noted before that layer runs (it keeps itself last), put back before the fingers are.
  const own = [...new Set([...(hips ? [hips] : []), ...torso.Left, ...torso.Right, ...(['Left', 'Right'] as const).flatMap((s) => (arms[s] ? [arms[s]!.shoulder, arms[s]!.elbow, arms[s]!.hand] : []))])].map((n) => ({ n, q: new Quaternion() })); let mine = 0, noted = false;
  const note = o.scene.onBeforeCameraRenderObservable.add(() => {
    if (noted) return; const at = fingers() && (!!gripAt || !!grip2At || (hungBy && on && stamp - flown <= 1 && fk < 1)); mine = Math.min(1, Math.max(0, mine + (at ? 1 : -1) * o.scene.getEngine().getDeltaTime() / 1000 / RIM_GRIP.own));
    if (mine > 0) { noted = true; for (const b of own) if (b.n.rotationQuaternion) b.q.copyFrom(b.n.rotationQuaternion); }
  });
  const back = o.scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
    if (!noted) return; noted = false; for (const b of own) if (b.n.rotationQuaternion) { Quaternion.SlerpToRef(b.n.rotationQuaternion, b.q, mine, b.n.rotationQuaternion); b.n.computeWorldMatrix(true); }
  }, undefined, true);
  return {
    set(w01, s) {
      w = asked = Math.max(0, Math.min(1, w01)); if (w <= 0) hanging = false;
      if (turning >= 0) return; if (s) side = s; else { const p = o.ball.parent; if (p && /LeftHand/.test(p.name)) side = 'Left'; else if (p && /RightHand/.test(p.name)) side = 'Right'; }
    },
    settle() { if (wrote) raise(null); },
    hang(on, left) { hanging = on && fingers(); if (on) hangs = true; leftMs = left ?? Infinity; },
    fly(k, reverse, hangMayCome = true) {
      if (stamp - flown > 3 || k < fk - 0.01) on = false; const slamming = slamReach() && !on && (o.ball.parent === arms.Left?.hand || o.ball.parent === arms.Right?.hand), here = !reverse && fingers() && (on || (hangMayCome && !slamming));   // hoops.slamReach: he slams it as every other body does, and takes hold of the iron once the ball has left his hand
        // a dunk that cannot hang is flown as every other body flies it: held out, he let the ball go 25 cm further out, and it came down on him after he had landed
      onRim(here && k >= RIM_GRIP.liftFrom && k < 1); if (!here) { on = false; plainAt = stamp; const again = k < pk || k <= 0; if (again) { short0 = 0; outBy = 0; outGo = 0; slipH = slipS = 0; hangs = false; } pk = k; if (slamReach()) heldOff(k, again); if (slamReach() && k < 1 && (o.ball.parent === arms.Left?.hand || o.ball.parent === arms.Right?.hand)) markSlam(o.ball); return; }
      const slammed = !on && slamReach() && stamp - plainAt <= 2 && k >= RIM_GRIP.liftFrom;   // out of a slam: held out from the first frame, on the side he came in by (the root is past the ring's middle by now)
      const r = o.root, p = r.position; if (!on) { into = k < 0.1 || slammed ? 1 : 0; hungBy = false; outBy = 0; turning = -1; free = carry = null; took = slammed ? 0 : 1; if (slammed) tookFrom.copyFrom(up0); } const first = !on; flown = stamp; fk = k; on = true; into = Math.min(1, into + o.scene.getEngine().getDeltaTime() / 1000 / RIM_GRIP.into);
      if (first) { iron = seenIron(o.scene, o.rim) ?? { at: o.rim, R: o.ringR, tube: 0.02 }; faced = r.rotation.y; }
      if (slammed) sideW.set(outW.z, 0, -outW.x); else if (first || k < RIM_GRIP.liftFrom) {      // the way he comes in by, off the ring's middle; right under it: the way he looks
        const x = p.x - iron.at.x, z = p.z - iron.at.z, l = Math.hypot(x, z), c = o.court; if (l > 0.15) outW.set(x / l, 0, z / l); else if (first) outW.set(-Math.sin(faced), 0, -Math.cos(faced));
        if (c) { const d = Vector3.Dot(outW, c); if (d < 0.1) outW.addInPlace(c.scale(0.1 - d)).normalize(); } sideW.set(outW.z, 0, -outW.x);
      }
      const d = Math.atan2(-outW.x, -outW.z) - faced; faced += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-(o.scene.getEngine().getDeltaTime() / 1000) / 0.08)); r.rotation.y = faced + (turning >= 0 ? far * turnDone(turning / RIM_TURN.time) : 0);
      const by = outBy * holdAt(k).root; p.x += outW.x * by; p.z += outW.z * by;
    },
    fall: () => (hungBy && !hanging && on ? RIM_GRIP.fall : 1),
    dispose() { if (obs) o.scene.onAfterAnimationsObservable.remove(obs); o.scene.onBeforeActiveMeshesEvaluationObservable.remove(drawn); o.scene.onBeforeAnimationsObservable.remove(cleaned); o.scene.onBeforeCameraRenderObservable.remove(note); o.scene.onBeforeActiveMeshesEvaluationObservable.remove(back); },
  };
}

/** The reach weight on a drive dunk's flight clock: on over the last stretch before the resolve, held through the hang
 *  (the clock parks at RIM_HANG.k), off once the body drops away. Zero for a swatted flight. */
export function rimReachWeight(k: number, resolveK: number, swatted: boolean): number {
  if (swatted) return 0;
  const s = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return s(resolveK - 0.22, resolveK - 0.04, k) * (1 - s(resolveK + 0.1, resolveK + 0.28, k));
}
