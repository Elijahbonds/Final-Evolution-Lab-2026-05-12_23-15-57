// animPolish — THE LAST WORD ON A HOOPS BODY'S POSE (lane/anim-polish, owner 2026-12-07: "Feet stay planted (no sliding), head and eyes
// follow the ball, hands lock onto the ball, smoother blends between moves").
//
// Four corrections, each behind its own feel knob (group "Anim · polish"), each measured on the drawn pose AFTER every other layer
// (the clips, the posture, the planter, footGlide, the carries, the rim reach, the hinge, the contact poses):
//   · FOOT LOCK (`anim.polishFootLock`): a foot on the floor stays where it touched down. footGlide lifts a skimming foot and steps a
//     gliding one while the body is still; what it leaves is the STANCE foot creeping under a moving body (the clip's stride and the
//     body's pace never match exactly: 0.38 cm a frame at a run on the stop bench). Here a grounded foot is LOCKED at its touch-down
//     point (two-bone IK, the knee in its own plane, the foot's turn kept) until the clip lifts it, the clip has carried it LOCK_DRIFT_M
//     away, or the leg cannot reach; then it CATCHES UP in the air (CATCH_SEC, lifted CATCH_LIFT_M at the middle) — a slide becomes a
//     step.
//   · LOOK (`anim.polishLook`): the head turns the rest of the way to what the body should be watching — the man you guard on defence,
//     the ball when it is loose or in flight, nothing new with the ball in your hands (the posture layer and HoopsLook already read the
//     defender and the rim there). Measured on the head as drawn; split over the neck and the head; capped at the neck's natural range
//     off the chest (LOOK_YAW_MAX_DEG / LOOK_PITCH_MAX_DEG); critically damped over LOOK_TAU_SEC. The eyes (art-p1's eye meshes, where a
//     body has them) are handed the same point through gazeTarget.
//   · HAND ON BALL (`anim.polishHandBall`): the carrier's dribble hand meets the ball at the top of the bounce, and the free hand goes on
//     the ball's side while the other holds it (the gather, the set, the layup's two hands, a catch) — the palm put on the ball's surface
//     by the arm's two-bone IK whenever it is within HAND_REACH_M of it, eased in and out over HAND_EASE_SEC.
//   · PHONE (`anim.polishPhone`): how much of this a phone runs (it is CPU, a few bones a body).
//
// DRAWN ONLY. The layer writes just before the camera draws (onBeforeCameraRender, kept LAST there every frame: after the carries'
// held-ball step and a gather's step) and PUTS BACK every rotation it wrote right after the frame is drawn (onAfterRender, inserted
// first: before the carry samples the drawn arm), recomputing the world matrices under them. So nothing the game reads between frames
// — a hand for a release, a foot, a head, the carry's own memory of the drawn arm — ever sees these writes, and the ball is never
// moved: the hand that holds it is never touched, nor any bone above it. Nothing here reads or writes a speed, the root, a timer, a
// random number or the ball. With every knob at 0 the layer returns before it reads a bone: the game exactly as before.
//
// RIG-ADJACENT. GATE 0 is animPolish.rig.test.ts: the hero GLB through the 22-bone spec, every bone this layer drives found by name.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, AnimationGroup, Camera, Nullable, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { boneNode } from './boneLookup';
import { matricesOfLimb, matrixUnder } from './oneMatrix';
import { bindFrame, type BindFrame } from './bindFrame';
import { chainRotationToRef, frameAbove, solveChainInFrame } from './TwoBoneIK';
import { reachElbowPole, shapeReach } from './HandIK';
import { polishCarryOn, polishLandOn } from './cleanMotion';   // lane/motion-on
import { courtGame } from './clipScope';
import { holdable, kneePoleToRef, kneeSide, kneeSideToRef, kneeSideOn, legReachOn, putElsewhere } from './legSink';
import { swingSpeed } from './FootPlanting';
import { animDt } from './motionLayers';
import { setPostureGaze } from './gazeTarget';
import { AirRise, glideKneeOn } from './footGlide';
import { feel } from '../../feel-panel/feel';   // feel-panel knobs anim.polish* (lib/feel-panel/knobs.ts, group "Anim · polish")

// ── the knobs ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** 1 = a grounded foot is locked where it touched down, and catches up in the air; 0 = the feet as before. Knob `anim.polishFootLock`. */
export const POLISH_FOOT_LOCK = 1;
/** 1 = the head turns the rest of the way to the man you guard / the loose ball, the eyes with it; 0 = as before. Knob `anim.polishLook`. */
export const POLISH_LOOK = 1;
/** 1 = the dribble hand meets the ball and the free hand goes on it beside the holding hand; 0 = as before. Knob `anim.polishHandBall`. */
export const POLISH_HAND_BALL = 1;
/** 1 = an upper-body bone's one-frame snap (a clip switch the crossfade missed) is eased over a few frames; 0 = as before. Knob
 *  `anim.polishBlend`. */
export const POLISH_BLEND = 1;
/** What a phone runs: 0 none of it, 1 the feet, 2 the feet and the hands, 3 everything (the head and the eyes, the snap easing too).
 *  Knob `anim.polishPhone`. */
export const POLISH_PHONE = 3;

// ── the foot lock (new numbers) ──────────────────────────────────────────────────────────────────────────────────────────────────
/** A foot within this of its floor (m, the ankle over its standing height) and not rising is on the floor. (new) */
export const LOCK_GROUND_M = 0.03;
/** …and a locked foot is let go once the clip lifts it this far over its floor (m). (new) */
export const LOCK_LIFT_M = 0.045;
/** A foot the layers before move faster than this over the floor (m/s) is swinging, not landing: never locked. (new) */
export const LOCK_MAX_MPS = 1.5;
/** A locked foot is let go once the clip has carried it this far from the lock (m): it steps. Knob `anim.polishLockDriftM`. (new) */
export const LOCK_DRIFT_M = 0.16;
/** A locked foot the leg misses by more than this (m: out of reach) is let go. (new) */
export const LOCK_MISS_M = 0.01;
/** A let-go foot reaches the clip's foot over this long (s)… Knob `anim.polishCatchSec`. (new) */
export const CATCH_SEC = 0.12;
/** A foot that lands before its catch is over comes down to the floor with this time constant (s). (new) */
export const LAND_SEC = 0.035;
/** A lock let go less than this from the clip's foot (m) hands straight back: nothing to catch up. (new) */
export const CATCH_MIN_M = 0.01;
/** …lifted this high at the middle when it moves along the floor (m, full at CATCH_FULL_M of catch-up) — over footGlide's 5 cm skim
 *  clearance, so a catch-up reads as a step… (new) */
export const CATCH_LIFT_M = 0.07;
export const CATCH_FULL_M = 0.08;
/** …and it covers the distance in the first CATCH_XZ_SHARE of the time, then comes down (a foot lands, it does not skate in). (new) */
export const CATCH_XZ_SHARE = 0.75;
/** …and it leaves the floor before it moves: no travel in the first CATCH_LIFT_FIRST of the time (a foot the clip slid past the lock
 *  is picked UP, then put down where the clip has it). (new) */
export const CATCH_LIFT_FIRST = 0.2;
/** A foot's floor is learnt from it standing still (m/s), inside this band over the root (m), over this time constant (s). */
export const FLOOR_STILL_MPS = 0.2;
export const FLOOR_BAND_M: readonly [number, number] = [0.0, 0.12];
export const FLOOR_TAU_SEC = 0.5;
/** A foot the clip swings forward faster than this (m/s, relative to the body: FootPlanting's plantSpeed) is not locked. */
export const LOCK_SWING_MPS = 0.6;
/** The body counts as still under this ground speed (m/s; footGlide's STILL_BODY_MPS): no new lock. */
export const LOCK_FROM_MPS = 0.5;
/** A foot that comes down slows as it comes down (1) / slides in at the clip's own speed (0). Knob `anim.polishLand`. (lane/motion-dunks) */
/** The landing: over the last LAND_FROM_M to the floor the foot's pace over it goes from LAND_TOP_MPS down to nothing at LAND_FLAT_M; what the
 *  clip travels on meanwhile is the lock's drift, made up when the foot next lifts. Swept on recorded minutes of 1v1 and 3v3 (docs/MOTION-BAR.md). */
export const LAND_FROM_M = 0.035, LAND_FLAT_M = 0.006, LAND_TOP_MPS = 3.8;
/** The most a landing foot `up` m over its floor travels (m/s). Pure. */
export const landPace = (up: number): number => LAND_TOP_MPS * Math.max(0, Math.min(1, (up - LAND_FLAT_M) / (LAND_FROM_M - LAND_FLAT_M)));
/** A move longer than this in one frame (m) is a placement, not a step: every lock is dropped. */
export const TELEPORT_M = 0.8;

// ── the look (new numbers) ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** The head turns at most this far off the chest (deg yaw) and this far up or down (deg). Knob `anim.polishLookYawDeg`. (new) */
export const LOOK_YAW_MAX_DEG = 75;
export const LOOK_PITCH_MAX_DEG = 40;
/** The turn follows its target critically damped with this time constant (s). Knob `anim.polishLookSec`. (new) */
export const LOOK_TAU_SEC = 0.1;
/** The neck takes this share of the turn, the head the rest (the posture layer's EYES_SPLIT). */
export const LOOK_SPLIT: readonly [number, number] = [0.4, 0.6];
/** A target nearer the head than this (m) is not looked at (it would spin the head). */
export const LOOK_MIN_M = 0.35;

// ── the hands (new numbers) ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** A palm within this of the ball's surface (m) goes onto it, fully from half of it. Knob `anim.polishHandReachM`. (new)
 *  Owner card v29 (2026-12-08, a-layup "Widen to ~26 cm"): 0.2 → 0.26, so the layup's guide hand (measured ~24 cm off) reaches. */
export const HAND_REACH_M = 0.26;
/** The hand's weight eases in over this long (s), out over HAND_RELEASE_SEC, and the wrist's pull moves at most HAND_STEP_M a 60 Hz
 *  frame (1.8 m/s off the clip's hand). (new) */
export const HAND_EASE_SEC = 0.06;
export const HAND_RELEASE_SEC = 0.1;
export const HAND_STEP_M = 0.03;
/** lane/hoops-anim (owner card v32 p-layup2, "both hands on the ball through the gather and the release"): while a body HOLDS the ball
 *  and a layup-family finish plays (FINISH_CLIP_RE), its guide hand goes on the ball's SIDE — between the far side from the holding hand
 *  and its own shoulder (FINISH_SIDE_SHARE), not the nearest point of the ball — from up to this far (m; the capture gathers hold the guide
 *  52–86 cm off, measured on the rig), its pull moving FINISH_STEP_M a frame. The authored finishes are keyed on the ball already
 *  (anim.layupGuideOn); this closes the captures'. Knob `anim.finishGuideM`; 0 = the hands as before. (new) */
export const FINISH_REACH_M = 0.95;
export const FINISH_STEP_M = 0.06;
/**
 * lane/motion-3v3-2: THE GUIDE ARM SPUN AT THE SHOULDER. On a layup the free hand is folded 6 to 15 cm from its own shoulder, and the pass above pulls its wrist to
 * the ball in a straight line: past the shoulder, where the arm's direction turns half round in a frame or two and the upper arm with it (61 to 146 degrees in a
 * frame, in the reverse layup and the gather). At 1 the arm goes there by turning at its joints: the whole reach is solved with the elbow on the side a real one
 * has, and shoulder and elbow turn to it, at most GUIDE_ARM_STEP of the way a frame (seven frames; the pull took ten), and back the same way.
 * Feel knob `anim.guideArmOn`, 1v1 and 3v3 only.
 */
export const GUIDE_ARM_ON = 1;   // the owner, "Yes to the picks", 2026-12-29
export const GUIDE_ARM_STEP = 0.15;
/** The reach itself follows a ball that sweeps past him at most this many degrees a frame at the shoulder. */
export const GUIDE_ARM_TURN_DEG = 24;
/** The arm goes all the way to the ball once the pull's weight is past this (a part of a TURN leaves the hand far off: three quarters of it, half a metre). */
export const GUIDE_ARM_ALL_AT = 0.4;
/** An arm on its way out of the body may turn this much in one frame. */
export const GUIDE_ARM_OUT_DEG = 36;
/** The way there leads across the chest and past the neck: forearm and hand are kept outside them. Half widths of the chest (to the side, to the front), of the
 *  neck and of the head, off the player's skin in its rest pose, and the room an arm needs over them (m). */
export const GUIDE_ARM_BODY = { side: 0.15, front: 0.12, neck: 0.065, head: 0.1, room: 0.04 };
export const FINISH_SIDE_SHARE = 0.6;
export const FINISH_CLIP_RE = /layup|finger_roll|floater|euro|reverse|hook|runner|scoop|mikan|up_and_under/;
/** The palm's centre: this far on from the wrist along the forearm (m; the hoops rig has no finger bones). The rig probe's PALM_M. */
export const PALM_M = 0.08;
/** The ball's radius (m; the hoops ball, the rig probe's BALL_R). */
export const BALL_R = 0.12;

/** The four switches as this frame reads them (knobs, then the phone's cap). Exported for the tests. */
export function polishSwitches(phone: boolean): { foot: boolean; look: boolean; hand: boolean; blend: boolean } {
  const foot = feel('anim.polishFootLock', POLISH_FOOT_LOCK) >= 0.5, look = feel('anim.polishLook', POLISH_LOOK) >= 0.5, hand = feel('anim.polishHandBall', POLISH_HAND_BALL) >= 0.5;
  const blend = feel('anim.polishBlend', POLISH_BLEND) >= 0.5;
  if (!phone) return { foot, look, hand, blend };
  const cap = feel('anim.polishPhone', POLISH_PHONE);
  return { foot: foot && cap >= 1, hand: hand && cap >= 2, look: look && cap >= 3, blend: blend && cap >= 3 };
}

// ── pure: the snap easing ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** A bone turning at least this fast (deg/s) in one frame… (the rig probe's pop floor) */
export const SNAP_FLOOR_DEG_S = 600;
/** …and this many times its own recent pace (the median of its last SNAP_WINDOW frames, floored at SNAP_MIN_PACE_DEG_S) is a snap. */
export const SNAP_K = 3.5;
export const SNAP_WINDOW = 6;
export const SNAP_MIN_PACE_DEG_S = 60;
/** A snap is eased at this pace (deg/s; or the bone's own recent pace × SNAP_K, if faster) until the drawn bone has caught the clip. (new)
 *  Knob `anim.polishBlendDegS`. */
export const SNAP_EASE_DEG_S = 720;
/** The pace a bone may turn this frame (deg/s), from its pace this frame and its recent ones (pure): Infinity = no easing (a bone moving
 *  at its own pace, however fast), else the eased pace. `lagging`: the drawn bone has not caught the clip since an earlier snap. */
const _sorted: number[] = [];
export function snapPace(now: number, recent: readonly number[], lagging: boolean, easeDegS: number): number {
  // the median of the recent paces (a scratch insertion sort: no array a bone a frame)
  const n = recent.length; _sorted.length = n;
  for (let i = 0; i < n; i++) { const v = recent[i]; let j = i - 1; while (j >= 0 && _sorted[j] > v) { _sorted[j + 1] = _sorted[j]; j--; } _sorted[j + 1] = v; }
  const med = Math.max(SNAP_MIN_PACE_DEG_S, n ? _sorted[Math.floor(n / 2)] : 0);
  const snap = now >= SNAP_FLOOR_DEG_S && now >= SNAP_K * med;
  return snap || lagging ? Math.max(easeDegS, SNAP_K * med * 0.5) : Infinity;
}

/**
 * lane/motion-3v3-2: THE EASED ARM THAT JUMPED ONE FRAME LATE. A bone catching up may turn at SNAP_K / 2 times its recent pace, and that pace has the snap itself in it: the
 * hand that let go of the ball was held for one frame and then caught up at 50 to 90 degrees a frame, over a clip that moved 11 to 30 (the arm that shot, after a
 * layup, a jump shot, a dribble move). At 1 a bone catches up at the clip's own pace and the easing's on top of it, never faster than at 0.
 * Feel knob `anim.easePaceOn`, 1v1 and 3v3 only.
 */
export const EASE_PACE_ON = 1;   // the owner, "Yes to the picks", 2026-12-29

/**
 * lane/motion-3v3-3, knob `anim.takeBallOn` (0 = as before), 1v1 and 3v3 only: THE HAND GOES TO THE BALL. The ball is hung on a hand from one frame to the next, and that
 * frame the arm is wherever the ball is: 60 to 160 degrees away from the frame before (a gather into a scoop, a finger roll, the hanging layup). The easing above leaves an
 * arm that has the ball alone, because the drawn ball hangs from it. At 1 the arm goes there over two to five frames, at most TAKE_DEG of the way a frame, and the BALL is
 * drawn where the game has it the whole time, so the ball does not wait or jump; only when the game's own ball jumps with the arm (a dribble cut into a layup's gather)
 * does it go along in the hand. The free arm catches up no faster than an arm does either
 * (it was let up to 73 degrees a frame). Drawn only: the game's hand, its ball, the release and the press are as they were.
 */
export const TAKE_BALL_ON = 1;   // on since 2026-12-30 (the owner's "Switch on what's built", as the coordinator passed it on)
export const TAKE_DEG = 32, TAKE_FRAMES = 5;
/** A ball that jumps this far (m) off its own way in one frame was put there with the arm (a clip that starts elsewhere): it goes along in the hand instead. */
export const BALL_JUMP_M = 0.25;
/** How many frames an arm `gap` degrees from the ball takes to get to it (pure). */
export const takeFrames = (gap: number): number => Math.max(2, Math.min(TAKE_FRAMES, Math.ceil(gap / TAKE_DEG)));
/** The fastest an arm catches up (degrees in a sixtieth of a second), unless its own recent pace and the easing's on top are faster. */
export const CATCH_UP_DEG = 40;
/** …and the fastest an arm is drawn at all while the switch is on: what is over it comes in the next frame. */
export const ARM_TOP_DEG = 45;
const armPace = (recent: readonly number[], easeDegS: number): number => Math.min(ARM_TOP_DEG * 60, Math.max(CATCH_UP_DEG * 60, medianOf(recent) + easeDegS));
const medianOf = (v: readonly number[]): number => { const n = v.length; if (!n) return 0; for (let i = 0; i < n; i++) { const x = v[i]; let j = i - 1; while (j >= 0 && _med[j] > x) { _med[j + 1] = _med[j]; j--; } _med[j + 1] = x; } return _med[n >> 1]; };
const _med: number[] = [];
/** Where along the arm the body is looked for (clearBody): the upper arm twice, then the forearm; the hand's two spots are a length past the wrist. */
const CLEAR_AT = [-0.6, -1e-3, 0.25, 0.5, 0.75, 1];

/**
 * lane/motion-3v3-3, knob `anim.dribbleArmOn` (0 = as before), 1v1 and 3v3 only: THE DRIBBLING ARM STAYS AN ARM. The free ball pulls the wrist up to HAND_REACH_M off its
 * pose, in a straight line. An arm folded near its own shoulder (the spin, the hesitation, a pick-up into the layup) is pulled past it, and the upper arm turns half
 * round and back in two or three frames (97, 136 and 87 degrees, live); a forearm pulled out to its limit falls back 50 to 75 degrees in the frame the pull
 * ends. At 1 the reach turns the shoulder and the elbow at most DRIBBLE_ARM_OFF_DEG off the pose, and what is drawn turns no faster in a frame than the guide arm does
 * (`anim.guideArmOn`), on the way to the ball, on the way back and as the ball is caught. Drawn only, as above.
 */
export const DRIBBLE_ARM_ON = 1;   // on since 2026-12-30 (the owner's "Switch on what's built", as the coordinator passed it on)
export const DRIBBLE_ARM_OFF_DEG = 60;

// ── pure: the carry (lane/motion-bar, 2026-12-24) ────────────────────────────────────────────────────────────────────────────────
// The easing above holds a snapping bone to a set pace and lets go when it catches up: the bone starts at that pace in one frame and stops in
// one frame, so a big snap becomes two smaller ones. The carry takes the jump out of the pose, lets the bone go on at the speed it had, and
// gives the jump back over about a sixth of a second. Replayed on a recorded minute of 1v1 (3600 frames): 229 one frame jumps in the clips as
// they blend, 138 with the easing above, 61 with this. Nothing is late: the clip under it runs on its own clock.
/** One frame jumps: held to a pace (0) / carried through at the bone's own speed (1). Knob `anim.polishCarryOn`. */
/** How fast a jump is given back (s, the time constant). */
export const CARRY_TAU_SEC = 0.05;
/** The most speed a bone carries into a jump (rad/s). */
export const CARRY_MAX_RAD_S = 8;
/** A foot the carry is still bringing to its new spot STEPS there instead of sliding: lifted by a share of the way it has to go, at most
 *  this far, the lift itself moving no faster than STEP_LIFT_M_S. */
export const STEP_LIFT_SHARE = 0.6, STEP_LIFT_MAX_M = 0.06, STEP_LIFT_M_S = 1.5;
/** The lift for a foot `shift` m from its spot and `up` m over the floor already. Pure. */
export const stepLift = (lift: number, shift: number, up: number, dt: number): number => {
  const want = Math.max(0, Math.min(STEP_LIFT_MAX_M, STEP_LIFT_SHARE * (shift - 0.015)) - Math.max(0, up)), d = STEP_LIFT_M_S * dt;
  return lift + Math.max(-d, Math.min(d, want - lift));
};
/** A leg joins a carry this many frames after the body started one. */
const LEG_JOIN_FRAMES = 3;
/** A leg by its node's name. A spawned body's nodes carry a suffix (`LeftFoot_c86`): matched at the end only, no leg in a match was ever a leg. */
export const LEG_RE = /(UpLeg|Leg|Foot)/;
/** The ball hand's pull on the carry: its own time constant (s). It starts and stops moving smoothly, and a ball that is caught does not
 *  throw the arm back in one frame. */
export const HAND_CARRY_SEC = 0.045;
/** `v` critically damped to nothing over `dt`, its rate `u` with it (both changed). */
export function decay(v: Vector3, u: Vector3, tau: number, dt: number): void {
  const w = 1 / tau, e = Math.exp(-w * dt);
  const kx = u.x + w * v.x, ky = u.y + w * v.y, kz = u.z + w * v.z;
  v.set((v.x + kx * dt) * e, (v.y + ky * dt) * e, (v.z + kz * dt) * e);
  u.set((u.x - w * kx * dt) * e, (u.y - w * ky * dt) * e, (u.z - w * kz * dt) * e);
}
/** The turn from `a` to `b` as axis times angle (rad), the short way. */
export function turnVec(a: Quaternion, b: Quaternion, out: Vector3): Vector3 {   // b · a⁻¹
  const ax = -a.x, ay = -a.y, az = -a.z, aw = a.w;
  let x = b.w * ax + b.x * aw + b.y * az - b.z * ay, y = b.w * ay - b.x * az + b.y * aw + b.z * ax, z = b.w * az + b.x * ay - b.y * ax + b.z * aw, w = b.w * aw - b.x * ax - b.y * ay - b.z * az;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.hypot(x, y, z), k = s > 1e-9 ? (2 * Math.atan2(s, w)) / s : 2; return out.set(x * k, y * k, z * k);
}
/** `q` turned by `v` (axis times angle), onto `out`. */
export function turnBy(v: Vector3, q: Quaternion, out: Quaternion): Quaternion {
  const a = v.length(), s = a > 1e-9 ? Math.sin(a / 2) / a : 0.5, x = v.x * s, y = v.y * s, z = v.z * s, w = Math.cos(a / 2);
  return out.copyFromFloats(w * q.x + x * q.w + y * q.z - z * q.y, w * q.y - x * q.z + y * q.w + z * q.x, w * q.z + x * q.y - y * q.x + z * q.w, w * q.w - x * q.x - y * q.y - z * q.z);
}
export interface CarryState { in1: Quaternion | null; out1: Quaternion; out2: Quaternion; pace: number[]; v: Vector3; u: Vector3; on: boolean; fresh: boolean }
export const carryIdle = (): CarryState => ({ in1: null, out1: new Quaternion(), out2: new Quaternion(), pace: [], v: new Vector3(), u: new Vector3(), on: false, fresh: false });
const _cv = new Vector3(), _cq = new Quaternion();
/** One bone, one frame: `q` is where the clip has it, the return is where to draw it (`q` itself when nothing is carried). `may`: a new jump may
 *  start a carry (never on an arm the ball hangs from: that one only finishes what it began). */
export function stepCarry(s: CarryState, q: Quaternion, dt: number, may = true, tau = CARRY_TAU_SEC): Quaternion {
  if (!s.in1) { s.in1 = q.clone(); s.out1.copyFrom(q); s.out2.copyFrom(q); s.pace.length = 0; s.on = false; return q; }
  const now = turnVec(s.in1, q, _cv).length() / dt * 180 / Math.PI;
  const snap = may && snapPace(now, s.pace, false, 1) !== Infinity; s.pace.push(now); if (s.pace.length > SNAP_WINDOW) s.pace.shift();
  if (snap) {
    turnVec(s.out2, s.out1, s.u).scaleInPlace(1 / dt); const m = s.u.length(); if (m > CARRY_MAX_RAD_S) s.u.scaleInPlace(CARRY_MAX_RAD_S / m);
    turnBy(_cv.copyFrom(s.u).scaleInPlace(dt), s.out1, _cq); turnVec(q, _cq, s.v); s.on = true; s.fresh = true;   // drawn where it was going; the rest is the jump
  } else if (s.on) {
    if (s.fresh) { s.u.subtractInPlace(_cv.scaleInPlace(1 / dt)); const m = s.u.length(); if (m > CARRY_MAX_RAD_S) s.u.scaleInPlace(CARRY_MAX_RAD_S / m); s.fresh = false; }   // now the clip's own speed is known too
    decay(s.v, s.u, tau, dt); if (s.v.length() < 0.002 && s.u.length() < 0.05) s.on = false;
  }
  s.in1.copyFrom(q); s.out2.copyFrom(s.out1); if (s.on) turnBy(s.v, q, s.out1); else s.out1.copyFrom(q);
  return s.on ? s.out1 : q;
}

/** lane/motion-on: an arm thrown at the ball over two or three frames is no jump (its neighbours are as fast), so nothing above sees it. `out`, what stepCarry drew, turns at most
 *  `most` degrees from where the part was drawn last frame; what is left over is given back as any jump is. */
export function capPace(s: CarryState, q: Quaternion, out: Quaternion, most: number): Quaternion {
  const d = turnVec(s.out2, s.out1, _cv).length() * 180 / Math.PI; if (d <= most) return out;
  turnBy(_cv.scaleInPlace(most / d), s.out2, _cq); s.out1.copyFrom(_cq); turnVec(q, s.out1, s.v); if (!s.on) { s.u.setAll(0); s.on = true; } s.fresh = false; return s.out1;
}

/** m: a hand that has just taken the ball may be drawn this far from where it holds it, no more (the ball is drawn in it). */
export const HELD_OFF_M = 0.1;
/** s: the arm's own time constant: a catch or a let-go is over in a tenth of a second. */
export const ARM_CARRY_SEC = 0.035;

// ── pure: the foot lock ──────────────────────────────────────────────────────────────────────────────────────────────────────────
export type LockMode = 'free' | 'locked' | 'catch';
export interface LockState { mode: LockMode; at: { x: number; y: number; z: number }; from: { x: number; y: number; z: number }; t: number; lastH: number; /** where a catch drew the ankle last frame */ last: { x: number; y: number; z: number }; /** a foot landing from a catch: its height coming down */ drop: number; /** on the floor last frame */ down: boolean; /** the clip's foot last frame (only the landing reads it) */ was?: { x: number; z: number } }
export const lockIdle = (): LockState => ({ mode: 'free', at: { x: 0, y: 0, z: 0 }, from: { x: 0, y: 0, z: 0 }, t: 0, lastH: NaN, last: { x: 0, y: 0, z: 0 }, drop: -Infinity, down: false });
export interface LockIn {
  /** The ankle as the layers before drew it (world); its height over the root; its speed over the floor (m/s). */
  c: { x: number; y: number; z: number }; h: number; v: number;
  /** This foot's floor height over the root (NaN: not learnt yet), the root's world height, the frame's dt (s). */
  floor: number; rootY: number; dt: number;
  /** The body is (nearly) still: no new lock (footGlide holds and steps a still body's feet); a lock already held runs on. */
  bodyStill?: boolean;
  /** The clip's swing speed for this foot (FootPlanting.swingSpeed: forward relative to the body along its travel, m/s): a foot the
   *  clip is carrying forward is in its swing, never locked (a stance foot goes back under the body or stays). */
  swing?: number;
  /** Knob values: the drift that lets a lock go, the catch-up time. */
  driftM?: number; catchSec?: number;
  /** Knob `anim.polishLand`: a foot slows as it comes down. */
  land?: boolean;
  /** Knob `anim.legReachOn`: a foot let go of starts from the height it was drawn at. It started from the height it was TAKEN at: one taken 18 cm up, on its way down,
   *  stood on the floor for ten frames and was put back up there in one, the knee folding 46 to 62 degrees (a hook's and a dunk's landing). */
  drawn?: boolean;
}
/** One foot, one frame (pure): where to draw its ankle (world), or null to leave it where the layers before drew it. Mutates `s`. */
export function stepLock(s: LockState, i: LockIn): { x: number; y: number; z: number } | null {
  const known = Number.isFinite(i.floor);
  const rising = Number.isFinite(s.lastH) && i.dt > 0 && (i.h - s.lastH) / i.dt > 0.15;
  s.lastH = i.h;
  if (!known) { s.mode = 'free'; return null; }
  const floorW = i.rootY + i.floor;
  const down = i.h < i.floor + LOCK_GROUND_M && !rising;
  const grounded = down && s.down;   // two frames on the floor: a one-frame touch (a clip's foot brushing it mid-swing) is not a stance
  s.down = down;
  const drift = i.driftM ?? LOCK_DRIFT_M, catchSec = Math.max(0.02, i.catchSec ?? CATCH_SEC);
  const up = i.h - i.floor, was = s.was; s.was = { x: i.c.x, z: i.c.z };
  if (i.land && s.mode === 'locked' && up > LAND_FLAT_M) {   // still coming down: the held point goes on toward the clip's foot, slower and slower
    const gx = i.c.x - s.at.x, gz = i.c.z - s.at.z, g = Math.hypot(gx, gz), k = g > 1e-6 ? Math.min(1, landPace(up) * i.dt / g) : 0; s.at.x += gx * k; s.at.z += gz * k;
  }
  if (s.mode === 'locked') {
    const d = Math.hypot(i.c.x - s.at.x, i.c.z - s.at.z);
    // let go: a lock the clip never pulled from (a foot it only touched down) hands straight back; any other catches up in the air
    if (i.h > i.floor + LOCK_LIFT_M || rising || d > drift) { if (d < CATCH_MIN_M) { s.mode = 'free'; return null; } s.mode = 'catch'; s.t = 0; s.from = { ...s.at }; s.last = { ...s.at }; }
    else { s.drop = Number.isFinite(s.drop) ? floorW + (s.drop - floorW) * Math.exp(-i.dt / LAND_SEC) : -Infinity; const y = Math.max(i.c.y, floorW, s.drop); if (i.drawn) s.at.y = y; return { x: s.at.x, y, z: s.at.z }; }   // where it touched down, at the clip's height (a heel it lifts), never under the floor (a foot landing from a catch comes down over LAND_SEC)
  }
  if (s.mode === 'catch') {
    s.t += i.dt; const u = Math.min(1, s.t / catchSec), ux = Math.min(1, Math.max(0, (u - CATCH_LIFT_FIRST) / (CATCH_XZ_SHARE - CATCH_LIFT_FIRST))), e = ux * ux * (3 - 2 * ux);   // over the floor early, down late: a step, not a skim
    const gap = Math.hypot(i.c.x - s.from.x, i.c.z - s.from.z);
    const lift = CATCH_LIFT_M * Math.min(1, gap / CATCH_FULL_M) * Math.sin(Math.PI * u);
    const out = { x: s.from.x + (i.c.x - s.from.x) * e, y: Math.max(i.c.y, floorW + lift, s.from.y + (i.c.y - s.from.y) * e), z: s.from.z + (i.c.z - s.from.z) * e };
    // the clip puts the foot down again before the catch is over (a short stance): it lands where it is drawn now — no jump, the rest of
    // the offset is the next catch's
    if (u < 1 && grounded && !i.bodyStill && !((i.swing ?? 0) > LOCK_SWING_MPS) && Math.hypot(s.last.x - i.c.x, s.last.z - i.c.z) < drift) { s.mode = 'locked'; s.at = { x: s.last.x, y: i.c.y, z: s.last.z }; s.drop = s.last.y; return { x: s.last.x, y: Math.max(i.c.y, floorW, s.drop), z: s.last.z }; }
    if (u < 1) { s.last = { ...out }; return out; }
    // caught up: a foot that comes down on the floor stays there (the clip may still be gliding it in: footGlide's step, a crossfade)
    s.mode = 'free';
    if (grounded && !i.bodyStill && !((i.swing ?? 0) > LOCK_SWING_MPS)) { s.mode = 'locked'; s.at = { x: i.c.x, y: i.c.y, z: i.c.z }; s.drop = -Infinity; }
    return null;
  }
  // free, coming down faster over the floor than a landing foot may: held from here, a pace's worth on from where it was drawn last
  if (i.land && was && !i.bodyStill && !rising && up < LAND_FROM_M && i.v > landPace(up)) {
    const k = landPace(up) / i.v; s.mode = 'locked'; s.drop = -Infinity;
    s.at = { x: was.x + (i.c.x - was.x) * k, y: i.c.y, z: was.z + (i.c.z - was.z) * k }; return { x: s.at.x, y: Math.max(i.c.y, floorW), z: s.at.z };
  }
  // free: a grounded foot that is not swinging locks where it is now (no jump: the lock starts on the drawn point) — while the body
  // moves: a still body's feet are footGlide's (it holds them and steps them in place)
  if (grounded && i.v < LOCK_MAX_MPS && !i.bodyStill && !((i.swing ?? 0) > LOCK_SWING_MPS)) { s.mode = 'locked'; s.at = { x: i.c.x, y: i.c.y, z: i.c.z }; s.drop = -Infinity; }
  return null;
}

// ── pure: the look ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
const wrap = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
/** The extra yaw and pitch (rad) that turn a head facing (headYaw, headEl) — in the body's frame — to a target at (tYaw, tEl), with the
 *  head's yaw off the chest kept inside ±yawMax and its elevation inside ±pitchMax (pure). */
export function lookWant(headYaw: number, headEl: number, chestYaw: number, tYaw: number, tEl: number, yawMax: number, pitchMax: number): { yaw: number; pitch: number } {
  const off = clamp(wrap(tYaw - chestYaw), -yawMax, yawMax);   // where the head may point, off the chest
  return { yaw: wrap(chestYaw + off - headYaw), pitch: clamp(tEl, -pitchMax, pitchMax) - headEl };
}
/** A critically damped follow (pure): the value and its rate after dt toward `to` with time constant tau. */
export function damp(x: number, v: number, to: number, tau: number, dt: number): [number, number] {
  if (!(tau > 1e-4)) return [to, 0];
  const w = 2 / tau, e = Math.exp(-w * dt / 2), d = x - to, k = (v + (w / 2) * d) * dt;
  return [to + (d + k) * e, (v - (w / 2) * k) * e];
}

/** Who a body watches, from what the mode knows (pure). `role`: 'carrier' (the ball in his hands or on his dribble: null, the posture
 *  layer's own read stands), 'defender' (guarding the man with the ball: his chest — the ball once it is loose or in flight), 'offball'
 *  (the ball). */
export function polishLookTarget(role: 'carrier' | 'defender' | 'offball' | null, man: Vector3 | null, ball: Vector3 | null, ballLoose: boolean, out: Vector3): Vector3 | null {
  if (!role || role === 'carrier') return null;
  if (role === 'defender' && man && !ballLoose) return out.set(man.x, man.y + MAN_CHEST_Y, man.z);
  return ball ? out.copyFrom(ball) : null;
}
/** The man's chest over his root (m; HoopsLook's CHEST_Y). */
export const MAN_CHEST_Y = 1.25;

// ── pure: the palm on the ball ───────────────────────────────────────────────────────────────────────────────────────────────────
/** Where the wrist goes so the palm (PALM_M on from the wrist along the forearm) sits on the ball's surface nearest it, and the palm's
 *  gap to that surface now (m; negative = inside the ball). Pure; writes `outWrist`. */
export function palmOnBall(forearm: Vector3, wrist: Vector3, ballC: Vector3, outWrist: Vector3): number {
  const dx = wrist.x - forearm.x, dy = wrist.y - forearm.y, dz = wrist.z - forearm.z; const L = Math.hypot(dx, dy, dz) || 1;
  const px = wrist.x + dx / L * PALM_M, py = wrist.y + dy / L * PALM_M, pz = wrist.z + dz / L * PALM_M;
  const rx = px - ballC.x, ry = py - ballC.y, rz = pz - ballC.z; const r = Math.hypot(rx, ry, rz) || 1e-6;
  const k = BALL_R / r;   // the palm moved along the ball's radius onto its surface; the wrist moves with it
  outWrist.set(wrist.x + (ballC.x + rx * k - px), wrist.y + (ballC.y + ry * k - py), wrist.z + (ballC.z + rz * k - pz));
  return r - BALL_R;
}
/** The hand's target weight from the palm's gap (pure): 0 past `reach`, 1 inside half of it, smooth between. */
export function handWeight(gap: number, reach: number): number {
  if (!(reach > 0) || gap >= reach) return 0;
  const u = clamp((reach - gap) / (reach * 0.5), 0, 1);
  return u * u * (3 - 2 * u);
}

// ── the mount ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface AnimPolishOpts {
  scene: Scene; skeleton: Skeleton; root: TransformNode; ball: AbstractMesh | null;
  /** What this body is to the play this frame (see polishLookTarget) and the man it guards / is guarded by. */
  role?: () => 'carrier' | 'defender' | 'offball' | null;
  man?: () => Vector3 | null;
  /** The ball is loose or in flight (nobody holds or dribbles it). */
  ballLoose?: () => boolean;
  /** This body is the one on the ball (dribbling or holding it): only then do its hands go to it. */
  onBall?: () => boolean;
  /** The rig hand dribbling now, if this body is dribbling ('both' through a crossing move: the catching hand meets it too). */
  dribbleHand?: () => 'LeftHand' | 'RightHand' | 'both' | null;
  /** A tag for the dev seam. */
  tag?: string;
}
export interface AnimPolishHandle {
  dispose(): void;
  /** The head's forward as drawn (world, unit) — the probe's gaze read; written into `out`. Works with the knobs off too. */
  headForward(out: Vector3): Vector3 | null;
  /** Probe reads: each foot's mode, the look's applied yaw/pitch (deg), each hand's weight. */
  readonly debug: { feet: LockMode[]; lookDeg: [number, number]; hands: [number, number]; ms: number; eased: number };
  /** A probe's own read of the pose this layer is about to work on, every drawn frame (scripts/probes/motion-bar/replay.mts). */
  before?: () => void;
}
interface PLeg { hip: TransformNode; knee: TransformNode; ankle: TransformNode; pole: Vector3 | null; last: Vector3; lastRel: Vector3; seen: boolean; floor: number; s: LockState; lift: number; shift: number }
interface PArm { side: 'Left' | 'Right'; shoulder: TransformNode; elbow: TransformNode; hand: TransformNode; w: number; off: Vector3; offV: Vector3; last: CarryState[]; whole: boolean;
  /** lane/motion-3v3-3 (DRIBBLE_ARM_ON): shoulder, elbow and hand as drawn last frame, and as their pose had them. */
  was: Quaternion[] | null; pose: Quaternion[] | null; J?: TransformNode[];
  /** lane/motion-3v3-2 (GUIDE_ARM_ON): how far the arm has turned to the ball (0 to 1), and the reach's own shoulder and elbow turns. */
  turn: number; toS: Quaternion | null; toE: Quaternion | null; fromS: Quaternion | null; fromE: Quaternion | null; outS: Quaternion | null; outE: Quaternion | null; outH: Quaternion | null; fromH: Quaternion | null }
const FORWARD: Readonly<Vector3> = new Vector3(0, 0, 1), RIGHT: Readonly<Vector3> = new Vector3(1, 0, 0), UP: Readonly<Vector3> = new Vector3(0, 1, 0);
const lq = (n: TransformNode): Quaternion => n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation);
/** Do two turns stand further apart than the angle whose half has this cosine? (`qDeg(a, b) > 1`, without the arc cosine.) */
const apart = (a: Quaternion, b: Quaternion, cosHalf: number): boolean => Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w) < cosHalf;
const COS_1 = Math.cos(Math.PI / 360), COS_HALF = Math.cos(Math.PI / 720);   // 1 degree, half a degree
/** The clips that end in a finish (FINISH_CLIP_RE) and play on this drawn frame, looked for once a scene and not once a body: a court has over a thousand clips. */
const finishing = new WeakMap<Scene, { fid: number; groups: AnimationGroup[] }>();
function finishGroups(scene: Scene): AnimationGroup[] {
  let f = finishing.get(scene); if (!f) finishing.set(scene, f = { fid: -1, groups: [] });
  const fid = scene.getFrameId(); if (f.fid !== fid) { f.fid = fid; f.groups.length = 0; for (const g of scene.animationGroups) if (g.isPlaying && FINISH_CLIP_RE.test(g.name)) f.groups.push(g); }
  return f.groups;
}

export function mountAnimPolish(o: AnimPolishOpts): AnimPolishHandle {
  const { scene, skeleton, root } = o;
  const node = (n: string): TransformNode | null => boneNode(skeleton, n);
  const legs: PLeg[] = [];
  for (const sd of ['Left', 'Right'] as const) {
    const hip = node(`${sd}UpLeg`), knee = node(`${sd}Leg`), ankle = node(`${sd}Foot`);
    if (hip && knee && ankle) legs.push({ hip, knee, ankle, pole: null, last: new Vector3(), lastRel: new Vector3(), seen: false, floor: NaN, s: lockIdle(), lift: 0, shift: 0 });
  }
  const arms: PArm[] = [];
  for (const sd of ['Left', 'Right'] as const) {
    const shoulder = node(`${sd}Arm`), elbow = node(`${sd}ForeArm`), hand = node(`${sd}Hand`);
    if (shoulder && elbow && hand) arms.push({ side: sd, shoulder, elbow, hand, w: 0, off: new Vector3(), offV: new Vector3(), last: [carryIdle(), carryIdle(), carryIdle()], whole: false, turn: 0, was: null, pose: null, toS: null, toE: null, fromS: null, fromE: null, outS: null, outE: null, outH: null, fromH: null });
  }
  const neck = node('Neck'), head = node('Head'), chest = node('Spine2'), hips = node('Hips');
  const frame: TransformNode | null = hips ? frameAbove(hips) : null;
  const bf: BindFrame | null = hips ? bindFrame(skeleton) : null;
  const bindInv = new Map<TransformNode, Quaternion>();
  for (const n of [neck, head, chest, ...legs.map((l) => l.hip)]) {
    if (!n || !bf) continue;
    const b = bf.bind.get(n), Rp = bf.parentRot.get(n) ?? Quaternion.Identity();
    bindInv.set(n, Quaternion.Inverse(b ? Rp.multiply(b.q) : Quaternion.Identity()));
  }
  const debug = { feet: ['free', 'free'] as LockMode[], lookDeg: [0, 0] as [number, number], hands: [0, 0] as [number, number], ms: 0, eased: 0 };
  // the snap easing's per-bone memory: the clip's rotation last frame, what was drawn, the bone's recent paces (deg/s)
  // (the legs are the foot layers': footGlide's lifts and steps and the foot lock turn leg bones fast on purpose — eased, a skim was drawn
  // lower, measured on the rig's cut)
  const snapBones = skeleton.bones.map((b) => b.getTransformNode()).filter((n): n is TransformNode => !!n && !/(UpLeg|Leg|Foot|Toe)/.test(n.name));
  const snapMem = snapBones.map(() => ({ inQ: null as Quaternion | null, outQ: null as Quaternion | null, pace: [] as number[], at: 0, take: 0, on: true, arm: false }));
  /** This frame's pace into the bone's last few (the oldest goes: only their median is read, so their order is nothing). */
  const paceIn = (m: { pace: number[]; at: number }, now: number): void => { if (m.pace.length < SNAP_WINDOW) { m.pace.push(now); m.at = 0; } else { m.pace[m.at] = now; m.at = (m.at + 1) % SNAP_WINDOW; } };
  let armsMarked = false; let ballWas: { n: TransformNode; p: Vector3 } | null = null, ballGoes = false, ballSeenN = 0; const ballAt0 = new Vector3(), ballAt1 = new Vector3(), ballAtQ = new Vector3();   // lane/motion-3v3-3: the drawn ball's own place under its hand, put back after the draw
  const ballAncestors = new Set<TransformNode>(); const easedNodes: TransformNode[] = [];
  let gazeOn = false; const gazeAt = new Vector3();
  // scratch
  const _ch = new Quaternion(), _d = new Quaternion(), _rp = new Quaternion(), _a = new Quaternion(), _b = new Quaternion(), _q = new Quaternion(), _rho = new Quaternion();
  const _v = new Vector3(), _t = new Vector3(), _fwd = new Vector3(), _tgt = new Vector3(), _bend = new Vector3(), _mid = new Vector3(), _w = new Vector3(), _ax = new Vector3();
  const _fa = new Vector3(), _wr = new Vector3(), _bc = new Vector3(), _look = new Vector3(), _hp = new Vector3();
  const _inv = new Matrix();
  const frameFwd = (n: TransformNode, out: Vector3): Vector3 => { chainRotationToRef(n, frame!, _ch).multiplyToRef(bindInv.get(n)!, _d); return FORWARD.rotateByQuaternionToRef(_d, out); };
  const rightOf = (n: TransformNode, out: Vector3): Vector3 => { chainRotationToRef(n, frame!, _ch).multiplyToRef(bindInv.get(n)!, _d); return RIGHT.rotateByQuaternionToRef(_d, out).normalize(); };
  const rotateInFrame = (n: TransformNode, rho: Quaternion): void => {
    const par = n.parent as TransformNode | null; const Rp = par && par !== frame ? chainRotationToRef(par, frame!, _rp) : _rp.copyFromFloats(0, 0, 0, 1);
    Quaternion.InverseToRef(Rp, _a).multiplyToRef(rho, _b); _b.multiplyToRef(Rp, _a); _a.multiplyToRef(lq(n), _q);
    n.rotationQuaternion = _q.clone();   // a FRESH quaternion (a clip's or another layer's reference to the old one must not see this write)
  };
  // ── the restore list: every node written this frame and what it held, put back after the draw ──
  // CACHE-NEUTRAL (measured on the 1v1 rig: a forced world-matrix recompute of the body's root, after the physics moved it, drew the held
  // ball 2.9 mm off the base and the game diverged at frame 666): the layer never forces a world matrix it does not write; and for every
  // node it writes, that node's and its descendants' CACHED world matrices are kept as the base left them and put back after the draw — so
  // whatever the game reads between frames (a hand, a foot, the ball) is the base's to the bit.
  const saved: { n: TransformNode; ref: Nullable<Quaternion>; q: Quaternion }[] = [];
  const cached: { n: TransformNode; m: Matrix; p: Vector3; rid: number }[] = []; let cachedN = 0; const cachedSet = new Set<TransformNode>();   // (its records are used again from frame to frame)
  type WorldCache = { _worldMatrix: Matrix; _absolutePosition: Vector3; _isAbsoluteSynced: boolean; _worldMatrixDeterminantIsDirty: boolean; _currentRenderId: number };
  const keep = (n: TransformNode): void => { if (cachedSet.has(n)) return; cachedSet.add(n); const w = n as unknown as WorldCache; if (!w._worldMatrix || !w._absolutePosition) return; const c = (cached[cachedN++] ??= { n, m: new Matrix(), p: new Vector3(), rid: 0 }); c.n = n; c.m.copyFrom(w._worldMatrix); c.p.copyFrom(w._absolutePosition); c.rid = w._currentRenderId; };
  /** A node and all under it, once a frame (one already kept was kept with everything under it). */
  const keepAll = (n: TransformNode): void => { if (cachedSet.has(n)) return; keep(n); const c = (n as unknown as { _children: TransformNode[] | null })._children; if (c) for (let i = 0; i < c.length; i++) keepAll(c[i]); };
  const save = (n: TransformNode, held = false): boolean => {
    if (!held && ballAncestors.has(n)) return false;   // (never: the parts above keep off these; a last guard)
    for (const s of saved) if (s.n === n) return true;
    const ref = n.rotationQuaternion; saved.push({ n, ref, q: (ref ?? Quaternion.FromEulerVector(n.rotation)).clone() });
    keepAll(n);
    return true;
  };
  const holderHand = (): TransformNode | null => {
    const b = o.ball; if (!b) return null;
    for (let p = b.parent as TransformNode | null, i = 0; p && i < 8; p = p.parent as TransformNode | null, i++) for (const a of arms) if (p === a.hand) return a.hand;
    return null;
  };
  /** legSink.legPole without its forced root recompute: the knee's pole, its memory in the root's frame (the CACHED root rotation). */
  const _pq = new Quaternion(), _pPrev = new Vector3(), _pOut = new Vector3();
  const kneePole = (leg: PLeg, bend: Vector3, fwd: Vector3): Vector3 => {
    const q = root.absoluteRotationQuaternion;
    const prev = leg.pole ? leg.pole.applyRotationQuaternionToRef(q, _pPrev) : null;
    const p = kneePoleToRef(bend, prev, fwd, _pOut);
    Quaternion.InverseToRef(q, _pq);
    if (leg.pole) p.applyRotationQuaternionToRef(_pq, leg.pole); else leg.pole = p.applyRotationQuaternion(_pq);
    return p;
  };
  // ── per-frame state ──
  let lastRoot = new Vector3(), rootSeen = false, lastRootX = 0, lastRootZ = 0, rootSeen2 = false;
  let lookYaw = 0, lookYawV = 0, lookPitch = 0, lookPitchV = 0, lastFrame = -1;
  const phone = (): boolean => (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile';

  const air = new AirRise(root);
  const applyFeet = (dt: number): void => {
    if (legs.length !== 2) return;
    const rp = root.getAbsolutePosition(), rootY = rp.y;   // the CACHED root (never forced: see the restore list)
    const rise = air.at(rootY, dt);   // lane/motion-bar: a body in the air has its floor that much further down (a foot locked in mid-air in every jump shot)
    const step = rootSeen ? Math.hypot(rp.x - lastRoot.x, rp.z - lastRoot.z) : 0; lastRoot.copyFrom(rp); rootSeen = true;
    const placed = putElsewhere(scene, step, dt, TELEPORT_M);
    const rsx = rootSeen2 ? rp.x - lastRootX : 0, rsz = rootSeen2 ? rp.z - lastRootZ : 0; lastRootX = rp.x; lastRootZ = rp.z; rootSeen2 = true;
    const yaw = Math.atan2(root.getWorldMatrix().m[8], root.getWorldMatrix().m[10]);
    const fwd = _fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
    const driftM = feel('anim.polishLockDriftM', LOCK_DRIFT_M), catchSec = feel('anim.polishCatchSec', CATCH_SEC), land = polishLandOn(scene), reach = legReachOn(scene), side = kneeSideOn(scene) || reach;
    for (let i = 0; i < 2; i++) {
      const l = legs[i];
      const c = _v.copyFrom(l.ankle.getAbsolutePosition());   // as cached: the base's own read
      const mv = l.seen ? Math.hypot(c.x - l.last.x, c.z - l.last.z) : 0;
      const relX = c.x - rp.x, relZ = c.z - rp.z; const sw = l.seen && !placed ? swingSpeed({ x: rsx, z: rsz }, { x: relX - l.lastRel.x, z: relZ - l.lastRel.z }, dt) : 0; l.lastRel.set(relX, 0, relZ);
      const jumped = placed || mv > TELEPORT_M;
      if (jumped) l.s = lockIdle();
      l.last.copyFrom(c); l.seen = true;
      const v = jumped ? 0 : mv / dt, h = c.y - rootY;
      if (!rise && v < FLOOR_STILL_MPS && h >= FLOOR_BAND_M[0] && h <= FLOOR_BAND_M[1]) l.floor = Number.isFinite(l.floor) ? l.floor + (h - l.floor) * (1 - Math.exp(-dt / FLOOR_TAU_SEC)) : h;
      l.lift = jumped ? 0 : stepLift(l.lift, l.shift, Number.isFinite(l.floor) ? h + rise - l.floor : 0, dt);
      const tg = stepLock(l.s, { c, h, v, floor: l.floor - rise, rootY, dt, driftM, catchSec, bodyStill: placed || step / dt < LOCK_FROM_MPS, swing: sw, land, drawn: reach });
      debug.feet[i] = l.s.mode;
      if (!tg && l.lift < 1e-4) continue;
      const t = tg ? _tgt.set(tg.x, tg.y + l.lift, tg.z) : _tgt.set(c.x, c.y + l.lift, c.z);
      save(l.hip); save(l.knee); save(l.ankle);
      const chain = lq(l.hip).multiplyToRef(lq(l.knee), _a).multiplyToRef(lq(l.ankle), _q).clone();
      let short = 0;   // lane/motion-dunks: a held foot goes as far as the leg reaches, as the plant and the glide do: past that the knee snapped straight for a frame
      if (tg && side) {   // lane/motion-3v3-3
        const h = l.hip.getAbsolutePosition(), k = l.knee.getAbsolutePosition(), u = holdable(h, _w.set(c.x, t.y, c.z), t, 1, Vector3.Distance(h, k) + Vector3.Distance(k, c));
        short = (1 - u) * Math.hypot(t.x - c.x, t.z - c.z); t.x = c.x + (t.x - c.x) * u; t.z = c.z + (t.z - c.z) * u;
      }
      const bend = l.knee.getAbsolutePosition().subtractToRef(l.hip.getAbsolutePosition().addToRef(t, _mid).scaleInPlace(0.5), _bend);
      if (side || glideKneeOn(scene)) kneeSideToRef(l.hip.getAbsolutePosition(), l.knee.getAbsolutePosition(), l.ankle.getAbsolutePosition(), t, bend);
      const miss = solveChainInFrame(l.hip, l.knee, l.ankle, t, kneePole(l, bend, fwd)).miss + short;
      if (l.s.mode === 'locked' && miss > LOCK_MISS_M) { l.ankle.computeWorldMatrix(true); const a = l.ankle.getAbsolutePosition(); l.s.mode = 'catch'; l.s.t = 0; l.s.from = { x: a.x, y: a.y, z: a.z }; l.s.last = { ...l.s.from }; }
      // the foot keeps its turn (as footGlide does): the ankle's chain product is what it was
      l.ankle.rotationQuaternion = Quaternion.InverseToRef(lq(l.hip).multiplyToRef(lq(l.knee), _b), _b).multiply(chain);
      l.ankle.computeWorldMatrix(true);
    }
  };

  // lane/hoops-anim p-layup2: is a layup-family finish playing on THIS body (one of its animation groups, by name, weighted in)?
  const bodyNodes = new Set<unknown>(skeleton.bones.map((x) => x.getTransformNode()).filter((n) => !!n));
  const groupMine = new WeakMap<object, boolean>();
  const finishPlaying = (): boolean => {
    for (const g of finishGroups(scene)) {
      let mine = groupMine.get(g);
      if (mine === undefined) { const t = g.targetedAnimations[0]?.target; mine = !!t && bodyNodes.has(t); groupMine.set(g, mine); }
      if (mine && (g.weight < 0 || g.weight > 0.3)) return true;
    }
    return false;
  };
  /** The guide's wrist target onto `out` (the palm on the ball's side: off the holding hand, toward its own shoulder); returns the palm's
   *  distance from there (m). */
  const _g1 = new Vector3(), _g2 = new Vector3();
  const guideOnBall = (a: PArm, holder: TransformNode, out: Vector3): number => {
    const e = a.elbow.getAbsolutePosition(), w = a.hand.getAbsolutePosition();
    const dx = w.x - e.x, dy = w.y - e.y, dz = w.z - e.z; const L = Math.hypot(dx, dy, dz) || 1;
    const px = w.x + dx / L * PALM_M, py = w.y + dy / L * PALM_M, pz = w.z + dz / L * PALM_M;
    _g1.copyFrom(_bc).subtractInPlace(holder.getAbsolutePosition()).normalize().scaleInPlace(1 - FINISH_SIDE_SHARE);
    _g2.copyFrom(a.shoulder.getAbsolutePosition()).subtractInPlace(_bc).normalize().scaleInPlace(FINISH_SIDE_SHARE);
    _g1.addInPlace(_g2).normalize().scaleInPlace(BALL_R).addInPlace(_bc);   // the palm's spot
    out.set(w.x + (_g1.x - px), w.y + (_g1.y - py), w.z + (_g1.z - pz));
    return Math.hypot(_g1.x - px, _g1.y - py, _g1.z - pz);
  };
  /** The body's front (level, world) off its two shoulders; which way round they are named is read once, against the root's front. */
  let frontSign = 0; const _fr = new Vector3();
  const chestFront = (): Vector3 => {
    const l = arms[0].shoulder.getAbsolutePosition(), r = arms[1].shoulder.getAbsolutePosition(); _fr.set(l.z - r.z, 0, r.x - l.x).normalize();
    if (!frontSign) { const m = root.getWorldMatrix().m; frontSign = _fr.x * m[8] + _fr.z * m[10] < 0 ? -1 : 1; }
    return _fr.scaleInPlace(frontSign);
  };
  /** A turn from `a` to `b`, kept on the same way round while it lasts (`b` is written so that it never swaps to the other way in one frame). */
  const towards = (a: Quaternion, b: Quaternion, w: number): Quaternion => {
    const c = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w, th = Math.acos(Math.max(-1, Math.min(1, c))), sn = Math.sin(th); if (sn < 1e-4) return (w < 0.5 ? a : b).clone();
    const p = Math.sin((1 - w) * th) / sn, q = Math.sin(w * th) / sn; return new Quaternion(a.x * p + b.x * q, a.y * p + b.y * q, a.z * p + b.z * q, a.w * p + b.w * q).normalize();
  };
  const near = (q: Quaternion, to: Quaternion): Quaternion => (Quaternion.Dot(q, to) < 0 ? q.scale(-1) : q.clone());
  /** The arm as it stands, turned at the shoulder until forearm and hand are clear of the body (in the rig's own frame, as every turn here). */
  const armMatrices = (a: PArm): void => matricesOfLimb(a.shoulder, a.elbow, a.hand);
  /** Everything that hangs on `n`, whose own matrix is fresh (each once, from the top down). */
  const matricesBelow = (n: TransformNode): void => { const c = (n as unknown as { _children: TransformNode[] | null })._children; if (c) for (let i = 0; i < c.length; i++) if (typeof c[i].computeWorldMatrix === 'function') { matrixUnder(c[i]); matricesBelow(c[i]); } };
  const _cb = Array.from({ length: 6 }, () => new Vector3()), _cbSh = new Vector3(), _cbE = new Vector3(), _cbW = new Vector3(), _cbH = new Vector3(), _cbM = new Matrix(), _cbQ = new Quaternion();
  const clearBody = (a: PArm): void => {
    if (!frame || !chest || !neck || !head) return; const inv = frame.getWorldMatrix().invertToRef(_cbM), G = GUIDE_ARM_BODY, at = (n: TransformNode, out: Vector3): Vector3 => Vector3.TransformCoordinatesToRef(n.getAbsolutePosition(), inv, out);
    const [lo, nk, up, fr, sd, t0] = _cb; at(chest, lo); at(neck, nk).subtractToRef(lo, up).normalize(); lo.subtractInPlace(up.scaleToRef(0.15, t0)); Vector3.TransformNormalToRef(chestFront(), inv, fr); fr.subtractInPlace(up.scaleToRef(Vector3.Dot(fr, up), t0)).normalize();
    Vector3.CrossToRef(up, fr, sd).normalize();
    // every point below is read across, up and in front of the chest (sd, up, fr): an arm is a straight line there too, so a point on it is six sums
    const own = (n: TransformNode, out: Vector3): Vector3 => { const v = at(n, t0).subtractInPlace(lo); return out.set(Vector3.Dot(v, sd), Vector3.Dot(v, up), Vector3.Dot(v, fr)); };
    const sh = own(a.shoulder, _cbSh), hc = own(head, _cbH); hc.y += 0.1; const top = sh.y;
    for (let pass = 0; pass < 4; pass++) {
      const e = own(a.elbow, _cbE), w = own(a.hand, _cbW), L = Vector3.Distance(e, w) || 1; let deep = 1e-3, hit = false, rx = 0, ry = 0, rz = 0, ox = 0, oz = 0;
      for (let i = 0; i < 8; i++) {   // (below 0: the upper arm, which reaches the far side only in front of the chest)
        const t = i < 6 ? CLEAR_AT[i] : 1 + (i === 6 ? 0.08 : 0.14) / L, q = t < 0 ? sh : w, f = Math.abs(t), x = e.x + (q.x - e.x) * f, h = e.y + (q.y - e.y) * f, z = e.z + (q.z - e.z) * f;
        const low = h > 0 && h < top ? (G.front + G.room) * (1 - Math.hypot(x / (G.side + G.room), z / (G.front + G.room))) : h >= top && h < top + 0.12 ? G.neck + G.room - Math.hypot(x, z) : 0, d = Math.max(low, G.head + G.room - Math.hypot(x - hc.x, h - hc.y, z - hc.z));
        if (d > deep) { deep = d; hit = true; rx = x - sh.x; ry = h - sh.y; rz = z - sh.z; ox = x * 0.4; oz = Math.max(z, 0) + 0.05; }   // (to the front, never out through his back)
      }
      if (!hit || rx * rx + ry * ry + rz * rz < 1e-3) return;
      const on = Math.hypot(ox, oz) || 1; ox /= on; oz /= on; const ax = ry * oz, ay = rz * ox - rx * oz, az = -ry * ox, s = Math.hypot(ax, ay, az); if (s < 1e-3) return;
      t0.set((sd.x * ax + up.x * ay + fr.x * az) / s, (sd.y * ax + up.y * ay + fr.y * az) / s, (sd.z * ax + up.z * ay + fr.z * az) / s);
      rotateInFrame(a.shoulder, Quaternion.RotationAxisToRef(t0, Math.min(0.5, deep / s), _cbQ)); armMatrices(a);
    }
  };
  /** GUIDE_ARM_ON: this arm turned to the ball at its joints. `target`: the wrist's spot this frame, or null while the arm goes back. */
  const turnArm = (a: PArm, target: Vector3 | null, kept: boolean): void => {
    a.turn += Math.max(-GUIDE_ARM_STEP, Math.min(GUIDE_ARM_STEP, (target ? Math.min(1, a.w / GUIDE_ARM_ALL_AT) : 0) - a.turn));
    if (a.turn <= 1e-3 && a.outS && (qDeg(a.outS, lq(a.shoulder)) > 1 || qDeg(a.outE!, lq(a.elbow)) > 1 || (!!a.outH && qDeg(a.outH, lq(a.hand)) > 1))) a.turn = 1.1e-3;   // (not back on the clip yet)
    if (a.turn <= 1e-3) { a.turn = 0; a.toS = a.toE = a.fromS = a.fromE = a.outS = a.outE = a.outH = a.fromH = null; return; }
    save(a.shoulder, kept); save(a.elbow, kept); save(a.hand, kept);
    const s0 = lq(a.shoulder).clone(), e0 = lq(a.elbow).clone(), h0 = lq(a.hand).clone(), chain = s0.multiply(e0).multiply(h0), pose = (s: Quaternion, e: Quaternion): void => { a.shoulder.rotationQuaternion = s; a.elbow.rotationQuaternion = e; armMatrices(a); };
    if (target) {
      if (a.toS && a.toE) pose(a.toS.clone(), a.toE.clone());   // (solved on from last frame's, so the elbow never changes side)
      const at = a.shoulder.getAbsolutePosition(), other = arms[a === arms[0] ? 1 : 0]; if (!other) return;
      solveChainInFrame(a.shoulder, a.elbow, a.hand, target, reachElbowPole(at, other.shoulder.getAbsolutePosition(), target, chestFront()), 1);
      const nS = near(lq(a.shoulder), a.toS ?? s0), nE = near(lq(a.elbow), a.toE ?? e0), far = a.toS ? qDeg(a.toS, nS) : 0, part = far > GUIDE_ARM_TURN_DEG ? GUIDE_ARM_TURN_DEG / far : 1;
      a.toE = a.toE && part < 1 ? towards(a.toE, nE, part) : nE; a.toS = a.toS && part < 1 ? towards(a.toS, nS, part) : nS;
    }
    if (!a.toS || !a.toE) return;
    // the clip's own turns are read on the same side as last frame's (a clip's quaternion may come back negated)
    const own = [a.fromS ? qDeg(a.fromS, s0) : 0, a.fromE ? qDeg(a.fromE, e0) : 0, a.fromH ? qDeg(a.fromH, h0) : 0]; a.fromH = h0;
    a.fromS = near(s0, a.fromS ?? a.toS); a.fromE = near(e0, a.fromE ?? a.toE);
    const over = feel('anim.takeBallOn', TAKE_BALL_ON) >= 0.5 && courtGame(scene) ? (d: number): number => Math.max(d, Math.min(d + GUIDE_ARM_TURN_DEG, CATCH_UP_DEG)) : (d: number): number => d + GUIDE_ARM_TURN_DEG;   // lane/motion-3v3-3
    // as drawn, each joint turns at most the clip's own turn this frame and GUIDE_ARM_TURN_DEG: two arms that point apart have no way between them that stays slow
    const step = (was: Quaternion, to: Quaternion, most: number): Quaternion => { const q = near(to, was), d = qDeg(was, q); return d > most ? towards(was, q, most / d) : q; };
    pose(towards(a.fromS, a.toS, a.turn), towards(a.fromE, a.toE, a.turn)); clearBody(a);   // clear of the body first, then paced; what the pace leaves inside comes out as far as GUIDE_ARM_OUT_DEG lets it
    const last = a.outS ?? s0;
    a.outS = step(last, lq(a.shoulder).clone(), over(own[0])); a.outE = step(a.outE ?? e0, lq(a.elbow).clone(), over(own[1]));
    pose(a.outS.clone(), a.outE.clone()); clearBody(a); a.outS = step(last, lq(a.shoulder).clone(), Math.max(over(own[0]), GUIDE_ARM_OUT_DEG)); pose(a.outS.clone(), a.outE.clone());
    a.outH = step(a.outH ?? h0, lq(a.shoulder).multiply(lq(a.elbow)).invert().multiply(chain).normalize(), over(own[2])); a.hand.rotationQuaternion = a.outH.clone();   // the hand keeps its turn, the wrist no faster than the rest
    a.hand.computeWorldMatrix(true);
  };
  /** DRIBBLE_ARM_ON: `base` is this arm's pose (shoulder, elbow, hand), the arm stands where the reach put it. Drawn no further off than an arm goes, and no faster.
   *  An arm on its pose, now and in the last frame, is most arms in most frames: it is only remembered. */
  const paceArm = (a: PArm, base: Quaternion[], kept: boolean): boolean => {
    const J = a.J ??= [a.shoulder, a.elbow, a.hand], first = !a.was || !a.pose, was = a.was ??= J.map(() => new Quaternion()), pose = a.pose ??= J.map(() => new Quaternion()); let late = false, off = false;
    if (!first) for (let k = 0; k < 3; k++) { late ||= apart(was[k], pose[k], COS_1); off ||= apart(lq(J[k]), base[k], COS_HALF); }
    if (first || a.turn || (!late && !off)) { for (let k = 0; k < 3; k++) { was[k].copyFrom(lq(J[k])); pose[k].copyFrom(base[k]); } return false; }   // (a guide arm on its way is paced by turnArm)
    const now = J.map((n) => lq(n).clone()), own = base.map((q, k) => qDeg(pose[k], q));
    const chain = base[0].multiply(base[1]).multiply(base[2]), step = (k: number, to: Quaternion): Quaternion => { const q = near(to, was[k]), d = qDeg(was[k], q), m = Math.max(own[k], Math.min(own[k] + GUIDE_ARM_TURN_DEG, CATCH_UP_DEG)); return d > m ? towards(was[k], q, m / d) : q; };
    const part = (k: number): Quaternion => { const q = near(now[k], base[k]), d = qDeg(base[k], q); return d > DRIBBLE_ARM_OFF_DEG ? towards(base[k], q, DRIBBLE_ARM_OFF_DEG / d) : q; };
    const S = step(0, part(0)), E = step(1, part(1)), H = step(2, S.multiply(E).invert().multiply(chain).normalize()), same = qDeg(S, now[0]) < 0.01 && qDeg(E, now[1]) < 0.01 && qDeg(H, now[2]) < 0.01;   // (the hand keeps its turn)
    for (let k = 0; k < 3; k++) { was[k].copyFrom(same ? now[k] : k === 0 ? S : k === 1 ? E : H); pose[k].copyFrom(base[k]); }
    if (same) return false;
    save(a.shoulder, kept); save(a.elbow, kept); save(a.hand, kept); a.shoulder.rotationQuaternion = S; a.elbow.rotationQuaternion = E; a.hand.rotationQuaternion = H;
    armMatrices(a); matricesBelow(a.hand); return true;
  };
  const baseOf = [0, 1].map(() => [0, 1, 2].map(() => new Quaternion())), ballOf = new Vector3();
  const applyHands = (dt: number, carry: boolean): void => {
    if (carry || !(feel('anim.dribbleArmOn', DRIBBLE_ARM_ON) >= 0.5 && courtGame(scene))) { if (arms[0]?.was) for (const a of arms) a.was = a.pose = null; reachHands(dt, carry); return; }
    for (let i = 0; i < arms.length; i++) { const a = arms[i], q = baseOf[i]; q[0].copyFrom(lq(a.shoulder)); q[1].copyFrom(lq(a.elbow)); q[2].copyFrom(lq(a.hand)); }
    const b = o.ball; if (b) ballOf.copyFrom(b.getAbsolutePosition()); reachHands(dt, carry);
    for (let i = 0; i < arms.length; i++) { const kept = ballAncestors.has(arms[i].hand); if (paceArm(arms[i], baseOf[i], kept) && kept && !ballGoes && b?.parent) holdBall(b, ballOf); }
  };
  /** The ball of the arm that has it, drawn at `at` (world) whatever that arm does this frame; its own place under the hand is put back after the draw. */
  const holdBall = (b: TransformNode, at: Vector3): void => {
    const par = b.parent as TransformNode; par.computeWorldMatrix(true); ballWas ??= { n: b, p: b.position.clone() };
    b.position.copyFrom(Vector3.TransformCoordinates(at, par.getWorldMatrix().clone().invert())); b.computeWorldMatrix(true);
  };
  const reachHands = (dt: number, carry: boolean): void => {
    const b = o.ball; if (!b || !arms.length) { debug.hands[0] = debug.hands[1] = 0; return; }
    const reach = feel('anim.polishHandReachM', HAND_REACH_M);
    const finishReach = feel('anim.finishGuideM', FINISH_REACH_M); const finishOn = finishReach > 0 && finishPlaying();
    const held = holderHand();
    const onBall = o.onBall ? o.onBall() : false;
    const dribble = o.dribbleHand ? o.dribbleHand() : null;
    const loose = o.ballLoose ? o.ballLoose() : false;
    _bc.copyFrom(b.getAbsolutePosition());   // as cached (never forced)
    const joints = arms.length === 2 && feel('anim.guideArmOn', GUIDE_ARM_ON) >= 0.5 && courtGame(scene);   // lane/motion-3v3-2
    const k = 1 - Math.exp(-dt / HAND_EASE_SEC), kOff = 1 - Math.exp(-dt / HAND_RELEASE_SEC);
    for (let i = 0; i < arms.length; i++) {
      const a = arms[i];
      // an arm the ball hangs from is never moved, and lets go AT ONCE (an eased-out weight would still pull the hand that just caught it:
      // measured on the rig, a between-the-legs catch drew the ball 5 cm off for a frame)
      const kept = ballAncestors.has(a.hand);
      if (kept && a.turn && !carry) { a.turn = 0; a.toS = a.toE = a.fromS = a.fromE = a.outS = a.outE = a.outH = a.fromH = null; }
      if (kept && !a.turn && (!carry || a.off.lengthSquared() < 1e-6)) { a.offV.set(0, 0, 0); a.w = 0; a.off.set(0, 0, 0); debug.hands[i] = 0; continue; }
      // which hands may go to the ball: never the one holding it (the ball hangs from it); the free hand beside a holding one; the dribble
      // hand while this body dribbles; either hand of the body on a loose ball's catch (onBall with nobody holding it)
      const may = held ? held !== a.hand : onBall && (dribble ? dribble === 'both' || `${a.side}Hand` === dribble : loose);
      const fin = !!held && held !== a.hand && finishReach > 0 && finishOn;   // lane/hoops-anim p-layup2: the guide on a finish
      let want = 0;
      if (may) {
        const gap = fin ? guideOnBall(a, held!, _w) : palmOnBall(_fa.copyFrom(a.elbow.getAbsolutePosition()), _wr.copyFrom(a.hand.getAbsolutePosition()), _bc, _w);
        want = handWeight(gap, fin ? Math.max(reach, finishReach) : reach);
      }
      if (kept) { want = 0; a.w = 0; }   // the carry: the arm that just caught the ball comes back smoothly, the drawn ball in its hand
      a.w += (want - a.w) * (want > a.w ? k : kOff); if (a.w < 1e-3) a.w = 0;
      debug.hands[i] = a.w;
      // lane/motion-3v3-2: a finish's guide arm turns to the ball at its joints. A pull it still has from the dribble before is let go of below, and the arm turns on from there
      const joint = joints && (fin || a.turn > 0), go = joint && fin && !kept && a.w > 0, to = go ? (guideOnBall(a, held!, _w), _w.clone()) : null;
      if (joint && a.off.lengthSquared() < 1e-6) { a.off.set(0, 0, 0); a.offV.set(0, 0, 0); turnArm(a, to, kept); if (a.turn) continue; }
      // the hand's pull, as an OFFSET of the wrist from where the clip has it, moved at most HAND_STEP_M a frame: a ball that drops away
      // fast (the protect dribble's short bounce) is let go of smoothly, never with the arm whipped after it
      _wr.copyFrom(a.hand.getAbsolutePosition());
      if (a.w > 0 && !joint) { if (fin) guideOnBall(a, held!, _w); else palmOnBall(_fa.copyFrom(a.elbow.getAbsolutePosition()), _wr, _bc, _w); _w.subtractInPlace(_wr).scaleInPlace(a.w); } else _w.set(0, 0, 0);
      if (carry) { a.off.subtractInPlace(_w); decay(a.off, a.offV, HAND_CARRY_SEC, dt); a.off.addInPlace(_w); }
      else {
      _t.copyFrom(_w).subtractInPlace(a.off); const stepL = _t.length(), stepMax = (fin ? FINISH_STEP_M : HAND_STEP_M) * dt * 60;
      if (stepL > stepMax) _t.scaleInPlace(stepMax / stepL);
      a.off.addInPlace(_t);
      }
      if (a.off.lengthSquared() < 1e-8) { a.off.set(0, 0, 0); continue; }
      save(a.shoulder, kept); save(a.elbow, kept); save(a.hand, kept);
      _w.copyFrom(_wr).addInPlace(a.off);
      // the elbow's own side (off the shoulder–wrist line) is its pole: the arm keeps its shape, only reaches
      const s = a.shoulder.getAbsolutePosition(), e = a.elbow.getAbsolutePosition(), h = a.hand.getAbsolutePosition();
      const ax = h.x - s.x, ay = h.y - s.y, az = h.z - s.z; const L2 = ax * ax + ay * ay + az * az || 1;
      const tt = ((e.x - s.x) * ax + (e.y - s.y) * ay + (e.z - s.z) * az) / L2;
      _t.set(e.x - s.x - ax * tt, e.y - s.y - ay * tt, e.z - s.z - az * tt);
      if (_t.lengthSquared() < 1e-6) _t.set(0, -1, 0); else _t.normalize();
      const chain = lq(a.shoulder).multiplyToRef(lq(a.elbow), _a).multiplyToRef(lq(a.hand), _q).clone();
      const shaped = shapeReach(s, e, h, _w, _t);   // never a flip: the aim and the elbow's twist capped (HandIK)
      solveChainInFrame(a.shoulder, a.elbow, a.hand, shaped.target, shaped.pole, 1);
      a.hand.rotationQuaternion = Quaternion.InverseToRef(lq(a.shoulder).multiplyToRef(lq(a.elbow), _b), _b).multiply(chain);   // the hand keeps its turn
      a.hand.computeWorldMatrix(true);
      if (joint) turnArm(a, to, kept);
    }
  };

  const qDeg = (a: Quaternion, b: Quaternion): number => 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w))) * 180 / Math.PI;
  const applyBlend = (dt: number): void => {
    // the ball hangs from its holder's hand: no bone above it is eased (the drawn ball never moves)
    const ease = feel('anim.polishBlendDegS', SNAP_EASE_DEG_S), own = feel('anim.easePaceOn', EASE_PACE_ON) >= 0.5 && courtGame(scene); let eased = 0;
    const taking = feel('anim.takeBallOn', TAKE_BALL_ON) >= 0.5 && courtGame(scene), ballAt = taking && o.ball && ballAncestors.size ? ballAtQ.copyFrom(o.ball.getAbsolutePosition()) : null; let took = false;
    if (taking && o.ball) {   // the ball's last two places: where its own way would have it now
      const b = o.ball.getAbsolutePosition(); if (ballSeenN > 1 && Math.hypot(b.x - 2 * ballAt0.x + ballAt1.x, b.y - 2 * ballAt0.y + ballAt1.y, b.z - 2 * ballAt0.z + ballAt1.z) > BALL_JUMP_M) ballGoes = true;
      ballAt1.copyFrom(ballAt0); ballAt0.copyFrom(b); if (ballSeenN < 2) ballSeenN++;
    }
    if (taking && !armsMarked) { armsMarked = true; snapBones.forEach((n, k) => { snapMem[k].arm = arms.some((a) => n === a.shoulder || n === a.elbow || n === a.hand); }); }   // lane/motion-3v3-3
    // a bone this close to where it was drawn is on its clip whatever its paces say: no pace below comes out slower than this
    const least = Math.min(ease, CATCH_UP_DEG * 60) * dt, held = ballAncestors.size > 0;
    for (let k = 0; k < snapBones.length; k++) {
      const n = snapBones[k], m = snapMem[k]; const q = lq(n), hangs = held && ballAncestors.has(n);
      if (taking && hangs && m.arm && m.inQ && m.outQ) {
        const now = qDeg(m.inQ, q) / dt, gap = qDeg(m.outQ, q); if (!m.take && gap > 1 && (snapPace(now, m.pace, false, ease) !== Infinity || gap > Math.min(now + ease, ARM_TOP_DEG * 60) * dt)) m.take = takeFrames(gap);
        paceIn(m, now); m.inQ.copyFrom(q); m.on = false;
        if (!m.take || gap < 1) { m.take = 0; m.outQ.copyFrom(q); continue; }
        const most = armPace(m.pace, ease) * dt;   // (a ball that swings on meanwhile is followed no faster than an arm goes)
        if (m.take <= 1 && gap <= most) { m.take = 0; m.outQ.copyFrom(q); continue; }
        save(n, true); Quaternion.SlerpToRef(m.outQ, q, Math.min(1 / m.take, most / gap), m.outQ); if (m.take > 1) m.take--; n.rotationQuaternion = m.outQ.clone(); eased++; took = true; easedNodes.push(n); continue;
      }
      m.take = 0;
      if (!m.inQ || !m.outQ || hangs) { m.inQ = (m.inQ ?? new Quaternion()).copyFrom(q); m.outQ = (m.outQ ?? new Quaternion()).copyFrom(q); m.pace.length = 0; m.on = true; continue; }
      const turn = qDeg(m.inQ, q), now = turn / dt, gap = m.on ? turn : qDeg(m.outQ, q);   // (m.on: it was drawn as its clip had it, so the two are one)
      if (gap <= least) { paceIn(m, now); m.inQ.copyFrom(q); m.outQ.copyFrom(q); m.on = true; continue; }
      let pace = snapPace(now, m.pace, gap > 0.5, ease); if (own && pace !== Infinity) pace = Math.min(pace, now + ease);   // lane/motion-3v3-2
      if (taking && m.arm) pace = pace === Infinity ? ARM_TOP_DEG * 60 : Math.min(pace, armPace(m.pace, ease));   // lane/motion-3v3-3
      paceIn(m, now);
      m.inQ.copyFrom(q);
      if (pace === Infinity || gap <= pace * dt) { m.outQ.copyFrom(q); m.on = true; continue; }
      m.on = false; save(n); Quaternion.SlerpToRef(m.outQ, q, (pace * dt) / gap, m.outQ); n.rotationQuaternion = m.outQ.clone(); eased++; easedNodes.push(n);
    }
    // the eased bones and everything under them, top down (the bones are in skeleton order: a parent before its children)
    for (const n of easedNodes) { n.computeWorldMatrix(true); matricesBelow(n); }
    easedNodes.length = 0;
    if (!took) ballGoes = false;   // (the arm is there: the next one is judged afresh)
    if (took && !ballGoes && ballAt && o.ball?.parent) {   // the ball stays where the game has it while the hand is on its way
      holdBall(o.ball, ballAt);
    }
    debug.eased = eased;
  };
  // The carry takes the legs too, but only when the rest of the body jumps with them: that is a change of clip. A leg that jumps alone is a
  // foot layer at work (footGlide's step), and carrying it dragged planted feet along the floor (measured in 3v3: 4 to 7 cm a frame at p90).
  const carryBones = skeleton.bones.map((b) => b.getTransformNode()).filter((n): n is TransformNode => !!n && !/Toe/.test(n.name)).sort((a, b) => +LEG_RE.test(a.name) - +LEG_RE.test(b.name));
  let bodyJump = 9;   // frames since a bone over the legs jumped
  const carried = carryBones.map(() => carryIdle());
  /** The carry (knob `anim.polishCarryOn`), in place of the easing above. */
  /** lane/motion-on: a hand on the iron stays on the iron, and a finger that lets go is out of it: no NEW jump is carried while this body hangs (what is being given back goes on). */
  const onRim = (): boolean => !!(o.root.metadata as { felOnRim?: boolean } | null | undefined)?.felOnRim;
  const applyCarry = (dt: number): void => {
    let n0 = 0; const hangs = onRim(); bodyJump++; const was = legs.map((l) => l.ankle.getAbsolutePosition().clone());
    for (let k = 0; k < carryBones.length; k++) {
      const n = carryBones[k], s = carried[k], held = ballAncestors.has(n), leg = LEG_RE.test(n.name), q = lq(n), d = stepCarry(s, q, dt, !held && !hangs && (!leg || bodyJump <= LEG_JOIN_FRAMES));
      if (s.fresh && !leg) bodyJump = 0;
      if (d === q) continue;
      save(n, held); n.rotationQuaternion = d.clone(); easedNodes.push(n); n0++;
    }
    for (const n of easedNodes) { n.computeWorldMatrix(true); matricesBelow(n); }
    legs.forEach((l, i) => { const p = l.ankle.getAbsolutePosition(); l.shift = n0 ? Math.hypot(p.x - was[i].x, p.z - was[i].z) : 0; });
    easedNodes.length = 0; debug.eased = n0;
  };
  /**
   * THE KNEES (knob `anim.polishKnee`, with the carry): what is left of a knee that swings round the line from hip to ankle in one frame is given back over
   * the same sixth of a second as every other join. Only that swing is touched, about that line, and a foot held in the world is turned back by as much: the ankle
   * (and that foot) stay exactly where they are drawn, so this cannot slide a planted foot, which carrying the whole leg did.
   */
  const knees = legs.map(() => ({ dir: null as Vector3 | null, ax: new Vector3(), turn: 0, c: carryIdle(), /** the foot swung with the leg (it was not held in the world): it goes with it now too */ along: false, foot: new Quaternion() }));
  const applyKnees = (dt: number): void => {
    if (!frame) return; const inv = frame.getWorldMatrix().invertToRef(_inv);
    legs.forEach((l, i) => {
      const k = knees[i], x = Vector3.TransformCoordinates(l.ankle.getAbsolutePosition(), inv).subtractInPlace(Vector3.TransformCoordinates(l.hip.getAbsolutePosition(), inv)); if (x.lengthSquared() < 1e-6) return; x.normalize();
      const f = frameFwd(l.hip, new Vector3()); f.subtractInPlace(x.scale(Vector3.Dot(f, x))); if (f.length() < 0.2) { k.dir = null; k.c.in1 = null; return; } f.normalize();   // the front of the thigh, square to the line
      if (k.dir) { const was = kneeSide(Vector3.ZeroReadOnly as Vector3, k.dir, k.ax, x); k.turn += Math.atan2(Vector3.Dot(Vector3.Cross(was, f), x), Vector3.Dot(was, f)); }
      k.dir = f; k.ax.copyFrom(x);
      const own = Quaternion.RotationAxis(UP as Vector3, k.turn), off = turnVec(own, stepCarry(k.c, own, dt), new Vector3()).y;
      if (k.c.on && k.c.fresh) k.along = turnVec(k.foot, lq(l.ankle), new Vector3()).length() < 0.35 * Math.abs(off); k.foot.copyFrom(lq(l.ankle)); if (Math.abs(off) < 1e-3) return;
      save(l.hip); save(l.knee); save(l.ankle); rotateInFrame(l.hip, Quaternion.RotationAxis(x, off)); if (!k.along) rotateInFrame(l.ankle, Quaternion.RotationAxis(x, -off));
      for (const n of [l.hip, l.knee, l.ankle]) n.computeWorldMatrix(true);
    });
  };
  /**
   * THE ARM, LAST (with the carry): whatever the layers before made of it, a hand that jumps is brought there over about a tenth of a second, and
   * each part of the arm turns there at a pace an arm has. The game's own arm takes and gives up the ball in one frame (anim/ballCarry); this is only how that is
   * DRAWN: the ball, its flight and the press are as they were. An arm that has just taken the ball is drawn at most HELD_OFF_M away, the ball in it;
   * when the ball itself was put there from elsewhere (a check, a new possession) the ball comes along all the way.
   */
  const _ball1 = new Vector3(), _hand0 = new Vector3(), _own = [new Quaternion(), new Quaternion(), new Quaternion()]; let ballSeen = false;
  const applyArms = (dt: number): void => {
    let ballPut = false; const hangs = onRim();
    if (o.ball) { const b = o.ball.getAbsolutePosition(); ballPut = ballSeen && Vector3.Distance(b, _ball1) > TELEPORT_M; _ball1.copyFrom(b); ballSeen = true; }
    for (const a of arms) {
      const kept = ballAncestors.has(a.hand), part = [a.shoulder, a.elbow, a.hand]; let on = false; _hand0.copyFrom(a.hand.getAbsolutePosition());
      const out = part.map((n, i) => { _own[i].copyFrom(lq(n)); const q = capPace(a.last[i], _own[i], stepCarry(a.last[i], _own[i], dt, !hangs, ARM_CARRY_SEC), hangs ? Infinity : ARM_TOP_DEG * 60 * dt); on = on || a.last[i].on; return q; });
      if (ballPut) a.whole = true; else if (!kept || !on) a.whole = false;
      if (!on) continue;
      const pose = (): void => { part.forEach((n, i) => { n.rotationQuaternion = out[i].clone(); }); for (const n of part) n.computeWorldMatrix(true); };
      for (const n of part) save(n, kept); pose();
      const off = Vector3.Distance(a.hand.getAbsolutePosition(), _hand0);
      if (kept && !a.whole && off > HELD_OFF_M) {   // near enough that the ball in it is where the game has it
        const k = HELD_OFF_M / off; a.last.forEach((c, i) => { if (!c.on) return; c.v.scaleInPlace(k); turnBy(c.v, _own[i], c.out1); out[i] = c.out1; }); pose();
      }
    }
  };
  const resetBlend = (): void => { ballSeen = false; for (const a of arms) { a.whole = false; for (const c of a.last) { c.in1 = null; c.on = false; } } for (const l of legs) l.shift = l.lift = 0; for (const s of carried) { s.in1 = null; s.on = false; } for (const m of snapMem) { m.inQ = null; m.outQ = null; m.pace.length = 0; m.take = 0; } };

  const applyLook = (dt: number, eyes: boolean): void => {
    if (!head || !neck || !chest || !frame || !bf) return;
    const role = o.role ? o.role() : null;
    const tgt = polishLookTarget(role, o.man ? o.man() : null, o.ball ? o.ball.getAbsolutePosition() : null, o.ballLoose ? o.ballLoose() : false, _look);
    let wantYaw = 0, wantPitch = 0;
    if (tgt) {
      const inv = frame.getWorldMatrix().invertToRef(_inv);
      const hp = Vector3.TransformCoordinatesToRef(head.getAbsolutePosition(), inv, _hp);
      const tp = Vector3.TransformCoordinatesToRef(tgt, inv, _t).subtractInPlace(hp);
      if (tp.length() > LOOK_MIN_M) {
        tp.normalize();
        frameFwd(head, _v); const hy = Math.atan2(_v.x, _v.z), he = Math.asin(clamp(_v.y, -1, 1));
        frameFwd(chest, _ax); const cy = Math.atan2(_ax.x, _ax.z);
        const D = Math.PI / 180;
        const w = lookWant(hy, he, cy, Math.atan2(tp.x, tp.z), Math.asin(clamp(tp.y, -1, 1)), feel('anim.polishLookYawDeg', LOOK_YAW_MAX_DEG) * D, LOOK_PITCH_MAX_DEG * D);
        wantYaw = w.yaw; wantPitch = w.pitch;
      }
      if (eyes) { gazeOn = true; gazeAt.copyFrom(tgt); }
    }
    const tau = feel('anim.polishLookSec', LOOK_TAU_SEC);
    [lookYaw, lookYawV] = damp(lookYaw, lookYawV, wantYaw, tau, dt);
    [lookPitch, lookPitchV] = damp(lookPitch, lookPitchV, wantPitch, tau, dt);
    debug.lookDeg[0] = lookYaw * 180 / Math.PI; debug.lookDeg[1] = lookPitch * 180 / Math.PI;
    if (Math.abs(lookYaw) < 1e-4 && Math.abs(lookPitch) < 1e-4) return;
    for (let pi = 0; pi < 2; pi++) {
      const n = pi === 0 ? neck : head, k = LOOK_SPLIT[pi];
      save(n);
      if (Math.abs(lookYaw) > 1e-4) { Quaternion.RotationAxisToRef(UP, lookYaw * k, _rho); rotateInFrame(n, _rho); }
      if (Math.abs(lookPitch) > 1e-4) { Quaternion.RotationAxisToRef(rightOf(n, _ax), -lookPitch * k, _rho); rotateInFrame(n, _rho); }
      n.computeWorldMatrix(true);
    }
  };

  // the eyes: handed the look's target after the posture layer wrote its own (the eye meshes read it before the next draw)
  const preObs: Observer<Scene> = scene.onAfterAnimationsObservable.add(() => {
    scene.onBeforeCameraRenderObservable.makeObserverBottomPriority(drawObs);   // the layer stays LAST before the camera (a gather's step is added later)
    if (gazeOn) setPostureGaze(skeleton, gazeAt);   // after the posture layer wrote its own: the eye meshes read it before this frame's draw
  });
  const drawObs: Observer<Camera> = scene.onBeforeCameraRenderObservable.add(() => {
    const fid = scene.getFrameId(); if (fid === lastFrame) return; lastFrame = fid;   // once a drawn frame (a second camera draws the same pose)
    if (root.isDisposed()) return;
    handle.before?.();
    const sw = polishSwitches(phone());
    gazeOn = false;
    if (!sw.foot && !sw.look && !sw.hand && !sw.blend) { lookYaw = lookPitch = lookYawV = lookPitchV = 0; rootSeen = rootSeen2 = false; for (const l of legs) { l.s = lockIdle(); l.seen = false; } for (const a of arms) { a.w = 0; a.off.set(0, 0, 0); } resetBlend(); return; }
    const dt = animDt(scene.getEngine().getDeltaTime() / 1000, scene.animationTimeScale);
    if (!(dt > 0)) return;   // a frame with no time in it (a hit-stop): the layers' pose stands
    const t0 = polishClock();
    // what the ball hangs from this frame (its parent chain, as the game left it): nothing in it is ever written
    ballAncestors.clear(); for (let p = o.ball?.parent as TransformNode | null, i = 0; p && i < 40; p = p.parent as TransformNode | null, i++) ballAncestors.add(p);
    const carry = sw.blend && polishCarryOn(scene);
    if (carry) applyCarry(dt); else if (sw.blend) applyBlend(dt); else resetBlend();
    if (sw.foot) applyFeet(dt); else { rootSeen = rootSeen2 = false; for (const l of legs) l.s = lockIdle(); }
    if (carry && kneeSideOn(scene)) applyKnees(dt); else for (const k of knees) { k.dir = null; k.c.in1 = null; }
    if (sw.hand) applyHands(dt, carry); else for (const a of arms) { a.w = 0; a.off.set(0, 0, 0); }
    if (carry) applyArms(dt);
    if (sw.look) applyLook(dt, !phone()); else { lookYaw = lookPitch = lookYawV = lookPitchV = 0; }
    debug.ms += polishClock() - t0;
  });
  const postObs: Observer<Scene> = scene.onAfterRenderObservable.add(() => {
    if (!saved.length) return;
    if (ballWas) { ballWas.n.position.copyFrom(ballWas.p); ballWas = null; }
    for (const s of saved) { if (s.ref) { s.ref.copyFrom(s.q); s.n.rotationQuaternion = s.ref; } else s.n.rotationQuaternion = null; }
    // a cache the base had already computed this frame goes back as it was; one it had not (it would have computed it at the draw, from
    // these same locals and ancestors) is computed now, in order — parents before children
    const rid = scene.getRenderId();
    for (let i = 0; i < cachedN; i++) { const c = cached[i], w = c.n as unknown as WorldCache; if (c.rid === rid) { w._worldMatrix.copyFrom(c.m); w._absolutePosition.copyFrom(c.p); w._isAbsoluteSynced = false; w._worldMatrixDeterminantIsDirty = true; } else c.n.computeWorldMatrix(true); }
    saved.length = 0; cachedN = 0; cachedSet.clear();
  }, undefined, true);
  const handle: AnimPolishHandle = {
    dispose() { scene.onAfterAnimationsObservable.remove(preObs); scene.onBeforeCameraRenderObservable.remove(drawObs); scene.onAfterRenderObservable.remove(postObs); },
    headForward(out: Vector3): Vector3 | null {
      if (!head || !frame || !bindInv.has(head)) return null;
      frameFwd(head, _v);
      return Vector3.TransformNormalToRef(_v, frame.getWorldMatrix(), out).normalize();
    },
    debug,
  };
  if (process.env.NODE_ENV === 'development' && o.tag) { const md = (scene.metadata ??= {}) as { animPolish?: Record<string, AnimPolishHandle>; animPolishClock?: (fn: () => number) => void }; (md.animPolish ??= {})[o.tag] = handle; md.animPolishClock = setPolishClock; }   // the rig probe's seam (+ its wall clock for the cost read)
  return handle;
}

/** The clock the layer's cost is read on (a probe swaps in the wall clock under its virtual one). */
export let polishClock: () => number = () => (typeof performance !== 'undefined' ? performance.now() : 0);
export function setPolishClock(fn: () => number): void { polishClock = fn; }
