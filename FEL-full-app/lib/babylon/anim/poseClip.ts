// poseClip — body-independent clip authoring (ship pass 3, rung 1; owner
// sign-off 2026-09-03, RIG-ADJACENT).
//
// An authored clip used to store upper-arm/forearm quaternion OFFSETS solved
// on one body's bone axes; a new body invalidated all of them (18/24 rig tests
// failed on the MPFB2 candidate). A pose clip stores what the author actually
// meant: per key, TORSO rotations (euler degrees, body-independent) and where
// the HANDS and FEET are, in body-local metres. At build time, on the LIVE
// skeleton, each key's torso is posed, each hand/foot target is reached with
// the node-space two-bone solver we already ship, and the resulting LOCAL
// rotations become the quaternion keys. Targets scale with the body (Hips
// height), so a 1.66 m body and a 1.80 m body both make the same movement.
// Root translation is never carried — movement is code-driven.
import { Quaternion, Vector3 } from '@babylonjs/core';
import { openedReach } from './runArm';
import type { AnimationGroup, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { boneNode } from './boneLookup';
import { buildQuatClip, eulerQ, type QuatKeys } from './restPose';
import { armChain, reachArm, anatomicalElbowPole, elbowBackDir, type ArmChain } from './HandIK';
import { frameAbove } from './TwoBoneIK';
import { bindFrame } from './bindFrame';
import { plantLeg } from './FootPlanting';
import { smoothByDefault, smoothQuatKeys, smoothScalarKeys, HOOPS_MOTION_MODES, hoopsMotionModeOf, type Q4 } from './smoothKeys';
import { HOOPS_OVERHEAD_CLIPS } from './authored/hoopsOverhead';   // (a data table: the clip-scope test reads anim/authored/ as data)
import { DESNAP_CLIPS, SPEED_CAP_CLIPS, capTracks, celebrateEaseOn, clipSmoothOn, desnapTracks } from './clipDesnap';
import { feel } from '../../feel-panel/feel';

// ── lane/improve-hoops phase 3 (2026-11-22): THE BODIES' CLIPS COST THE HOOPS LOADS THEIR TIME ──
// Measured on the phone tier (scripts/probes/improve-hoops/loadprof.mjs, a CPU profile of the whole load): buildPoseClip was 24 s of the
// 1v1 load's 45 s before the pre-warm, 40 s of the 3v3's 61 s and 17 s of the 3-Point's 35 s — about 217 clips solved by IK on every
// body, each key re-computing every node's world matrix up to six times. Two switches, each off = exactly the build before:
//   perf.poseClipFast   after an arm or a leg is solved, only that limb's nodes are recomputed (nothing else moved: the same matrices,
//                       bit for bit — poseClip.fast.test.ts), and the per-key reset skips a recompute the next one overwrites.
//   perf.poseClipShare  a body whose rig is the same as one already built (the same bones, bind pose, proportions and scale; where it
//                       stands and which way it faces do not enter the solve, which works in the body's own frame) is handed a copy of
//                       that body's solved keys instead of solving them again. The copy agrees with its own solve to float rounding (a
//                       body at another spot already differs from the first by that much: 7e-5 at most in a quaternion, measured).
/** 1 = the limb-only recompute; 0 = every node after every step, as before (shipped 0: the phase missed its 1v1 bar by 2 points — FEEL-PANEL.md). */
export const POSE_CLIP_FAST = 1;   // owner 2026-12-01: ON (was 0; docs/OWNER-DECISIONS.md 2026-12-01)
/** 1 = a body with the same rig reuses the solved keys; 0 = every body solves every clip, as before (shipped 0). */
export const POSE_CLIP_SHARE = 0;
export const poseClipFastOn = (): boolean => feel('perf.poseClipFast', POSE_CLIP_FAST) >= 0.5;
export const poseClipShareOn = (): boolean => feel('perf.poseClipShare', POSE_CLIP_SHARE) >= 0.5;
/** The shared keys kept at most (one entry a clip a rig a mode): past it the store starts again (a long session through many modes). */
export const POSE_CLIP_SHARE_MAX = 3000;
interface SharedClip { bones: [string, Float64Array][]; hipsY: Float64Array | null }
const sharedClips = new Map<string, SharedClip>();
/** Probes and tests: how many solves were reused / done since the page loaded, and a way to start the store again. */
export const poseClipShareStats = { hits: 0, misses: 0, clear(): void { sharedClips.clear(); this.hits = 0; this.misses = 0; }, size: (): number => sharedClips.size };
/** A 53-bit string hash (cyrb53): the clip's keys are hashed, not kept, in the store's key. */
function hash53(str: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}:${str.length}`;
}
const rigSigs = new WeakMap<Skeleton, string>();
/** What a solve reads off a rig: every bone's name and bind (rest) transform, the nodes between the hips and the top, the top's scale
 *  and which way is up for it — never where it stands or its yaw. Exact numbers: only rigs that are the same to the last bit share. */
function rigSignature(sk: Skeleton, hips: TransformNode, top: TransformNode): string {
  const hit = rigSigs.get(sk); if (hit) return hit;
  const parts: string[] = [];
  const bf = bindFrame(sk);
  for (const b of sk.bones) {
    const n = b.getTransformNode(); const t = n ? bf.bind.get(n) : undefined; const r = n ? bf.parentRot.get(n) : undefined;
    parts.push(`${b.name}:${t ? [t.p.x, t.p.y, t.p.z, t.q.x, t.q.y, t.q.z, t.q.w].join(',') : '-'}:${r ? [r.x, r.y, r.z, r.w].join(',') : '-'}:${(b.getParent()?.name) ?? ''}`);
  }
  for (let n = hips.parent as TransformNode | null; n && n !== top; n = n.parent as TransformNode | null) {
    const q = n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation);
    parts.push(`^${n.name.replace(/_c\d+$|_[a-z]\d+$/, '')}:${[n.position.x, n.position.y, n.position.z, q.x, q.y, q.z, q.w, n.scaling.x, n.scaling.y, n.scaling.z].join(',')}`);
  }
  top.computeWorldMatrix(true);
  const up = Vector3.TransformNormal(Vector3.Up(), top.getWorldMatrix());
  const det = top.getWorldMatrix().determinant();
  parts.push(`top:${[top.scaling.x, top.scaling.y, top.scaling.z].join(',')}:up${[up.x, up.y, up.z].map((v) => v.toFixed(6)).join(',')}:det${det < 0 ? -1 : 1}`);
  const sig = hash53(parts.join('|'));
  rigSigs.set(sk, sig);
  return sig;
}

export type Deg3 = [number, number, number];
/** lane/hoops-anim (p-layup2): the ball's centre in the holding hand's node frame — ballRig's PALM_OFFSET (A+ P8 H4, measured on the hero
 *  rig), the left hand's mirrored across its local x (DUNK-BALL-ARMS-RIM: the rig's LeftHand frame is the right's mirror). */
export const GUIDE_BALL_IN_HAND: Readonly<Record<'Left' | 'Right', readonly [number, number, number]>> = { Right: [0.12, -0.04, -0.08], Left: [-0.12, -0.04, -0.08] };
/** The ball's radius (m) and the palm's centre past the wrist (m; animPolish's PALM_M): the guide's palm on the ball's surface. */
export const GUIDE_BALL_R = 0.12, GUIDE_PALM_M = 0.08;
/** Which way round the ball the guide palm sits: this much of the body's side (toward the guide hand) and the rest toward its shoulder
 *  (a hand on the ball's side, a little under and behind it — the gather's cradle). (new) */
export const GUIDE_SIDE_SHARE = 0.75;
/** The guide hand's wrist target (world, pure geometry): the ball held by `holder` (a hand node, `holderSide`), the guide palm on the ball's
 *  surface on the guide's side (`sideDir`, world, unit: toward the guide hand's side of the body), the wrist GUIDE_PALM_M back toward the
 *  guide's shoulder. */
export function guideWristTarget(holder: TransformNode, holderSide: 'Left' | 'Right', guideShoulder: TransformNode, sideDir: Vector3): Vector3 {
  const palm = guidePalmTarget(holder, holderSide, guideShoulder, sideDir); const sh = guideShoulder.getAbsolutePosition();
  const back = sh.subtract(palm); const lb = back.length() || 1;
  return palm.add(back.scaleInPlace(GUIDE_PALM_M / lb));
}
/** Where the guide PALM goes (world): on the ball's surface on the guide's side (see guideWristTarget). */
export function guidePalmTarget(holder: TransformNode, holderSide: 'Left' | 'Right', guideShoulder: TransformNode, sideDir: Vector3): Vector3 {
  holder.computeWorldMatrix(true); guideShoulder.computeWorldMatrix(true);
  const o = GUIDE_BALL_IN_HAND[holderSide];
  const ballC = Vector3.TransformCoordinates(new Vector3(o[0], o[1], o[2]), holder.getWorldMatrix());
  const sh = guideShoulder.getAbsolutePosition();
  const toSh = sh.subtract(ballC); const L = toSh.length() || 1; toSh.scaleInPlace(1 / L);
  const u = sideDir.scale(GUIDE_SIDE_SHARE).addInPlace(toSh.scale(1 - GUIDE_SIDE_SHARE)).normalize();
  return ballC.add(u.scale(GUIDE_BALL_R));
}
/** The guide solve's refinements: the palm is PALM_M along the SOLVED forearm, so the wrist is re-aimed off the arm as it came out. */
export const GUIDE_SOLVE_PASSES = 3;

export interface PoseKey {
  t: number;
  /** Euler degrees per torso/leg bone (Hips, Spine, Spine1, Spine2, Neck, Head, LeftUpLeg, LeftLeg, …). Absolute, like eulerQ keys. */
  bones?: Record<string, Deg3>;
  /** Wrist targets, body-local metres (+x right, +y up, +z forward), authored for REF_HIPS_Y. */
  hands?: { Left?: [number, number, number]; Right?: [number, number, number] };
  /**
   * Wrist targets measured FROM THE POSED SHOULDER, body-local metres, in REF_ARM_LEN proportions (VENICE-SKATE-THPS,
   * 2026-09-09). `hands` is absolute-from-the-root, which is right for a reach at a fixed thing in the world (the rim,
   * the ball) — but wrong for a stance, where the author means "hands out to the sides", and the shoulder has already
   * been carried somewhere else by the torso keys (the board stance yaws the hips 74°). Authoring the offset makes the
   * elbow angle a direct function of its LENGTH: |rel| = REF_ARM_LEN is a locked straight arm, and each 0.04 m shorter
   * bends it roughly another 10°. Wins over `hands` for the same side when both are given.
   */
  handsRel?: { Left?: [number, number, number]; Right?: [number, number, number] };
  /**
   * Wrist targets in THIS BODY's own metres from the root (+x right, +y up, +z forward) — no reference scaling (HOOPS MOTION phase 4c,
   * 2026-09-29). `hands` is authored for the reference body and re-expressed for each one (its height, its arm), which is right for a pose;
   * it is wrong for a point a body-specific thing puts there — the handle moves' ball path (anim/handlePaths) is laid on each body's own
   * dribble stance (its fitted palm), so a v2 handle clip keys its hands where THAT body's path touches the ball. The point is where the hand
   * is in the FINAL pose (after the key's hipsY). Wins over `hands` for the same side; `handsRel` wins over both.
   */
  handsBody?: { Left?: [number, number, number]; Right?: [number, number, number] };
  /** Elbow pole directions (body-local); default: out to the side and back. */
  poles?: { Left?: [number, number, number]; Right?: [number, number, number] };
  /** Ankle targets, body-local metres. */
  feet?: { Left?: [number, number, number]; Right?: [number, number, number] };
  /** lane/hoops-anim: ankle targets in THIS BODY'S OWN metres in the final pose (as `handsBody` for the hands): not scaled by the leg's
   *  length, so a planted foot that runs back along the travel at a clip's stride does so at that stride on every body (a `feet` target
   *  is scaled by the leg ratio: the stepping slide's planted foot ran at that ratio of the stride and slid). Wins over `feet`. */
  feetBody?: { Left?: [number, number, number]; Right?: [number, number, number] };
  /**
   * Knee pole directions for `feet` (body-local); default: the body's front. HOTFIX (2026-09-24): a knee toward the front is right
   * for a stance and a lunge, but a bent leg reaching BEHIND a low pelvis then points its knee at the floor and through it — the
   * Spider-Man's back leg has to turn its knee out to the side while it is bent and only face the court once it is nearly straight.
   */
  kneePoles?: { Left?: [number, number, number]; Right?: [number, number, number] };
  /**
   * HOOPS MOTION phase 4c (2026-09-29): each leg this key poses with `bones` (and no `feet` target) is solved again to the ankle those bones
   * put there, the knee toward the body's front — the pole the runtime foot planter uses (FootPlanting: `root.forward`). The planter twists
   * a planted leg's knee to that pole on every frame it holds the foot, and lets the clip's own knee show on a touchdown frame (the pin
   * starts where the ankle is: no drift, no solve): a clip whose knee faces elsewhere flicks between the two. The v2 handle clips turned the
   * hips 24–28° with the legs keyed wide, and the knees sat 22–39° off the planter's pole (0.10–0.14 m at the knee; the phase-1 hesi and
   * the idle 6–7°) — 4c's probe read it as one-frame thigh pops of 1000–2100°/s on every crossing clip. Same ankles, the knee on the pole.
   */
  kneesFront?: boolean;
  /** Hips vertical offset (metres) — the only translation a clip carries. */
  hipsY?: number;
  /**
   * lane/hoops-anim (owner card v32 p-layup2, "Fix those animations"): THIS hand goes ON THE BALL the other hand holds. Solved after the
   * other arm: the ball's centre is that hand's palm offset (ballRig's PALM_OFFSET, the left mirrored) and this hand's wrist goes where its
   * palm sits on the ball's surface on this hand's side (GUIDE_* below). Wins over `hands` / `handsRel` / `handsBody` for this side. A clip
   * keys it on its two-hand frames (the gather to the release); the runtime hand pass (animPolish) closes the last centimetres.
   */
  guideOn?: 'Left' | 'Right';
  /** A smooth clip eases to a stop on this key (zero velocity in and out): the top of a wind-up, a held accent. */
  hold?: boolean;
}
export interface PoseClipOpts {
  /** 2026-12-16 (owner: "the arms look bent"): no elbow of the clip shuts past this (degrees, 180 = straight; runArm.openedReach). Off when absent. */
  openElbowsDeg?: number;
  /** …and the elbow from which it is left as keyed (default: runArm CAPTURE_ELBOW_KNEE_DEG). */
  openElbowsKneeDeg?: number;
  /** Resample the keys as a joint-space cubic (smoothKeys). Default: the dunk family (smoothByDefault). */
  smooth?: boolean;
  /** [1 2 1] passes over the keys first (a capture's jitter). Default: from smoothByDefault. */
  prefilter?: number;
  /** Hold every elbow pole to the arm's anatomy (HandIK.anatomicalElbowPole). Default: the dunk family, and — HOOPS MOTION phase 3c —
   *  'overhead' for the hoops overhead families (HOOPS_OVERHEAD_CLIPS): the rule on the keys whose hand is over the shoulder only. */
  anatomicalPoles?: boolean | 'overhead';
  /** HOOPS MOTION phase 3c: the clip loops — the smoothing's end slopes are one, across the seam (smoothKeys `periodic`). Default: a clip
   *  whose first key is at 0, whose last is at `duration` and is the same pose as the first. */
  periodic?: boolean;
  /** lane/hoops-anim (owner card v32 p-layup2): THE GUIDE HAND BAKED ONTO THE BALL. After the clip is solved (and smoothed), it is played
   *  back every 1/30 s from 0 to `until` (the release) and at each sample the `side` arm is solved onto the ball the other hand holds
   *  (guidePalmTarget; the elbow kept on the side it was), and those samples replace that arm's keys up to the release — so the hand stays
   *  on the ball BETWEEN the keys too (the joint-space curve between two guided keys drew the palm up to 26 cm off as the ball rose a
   *  metre). After `until` the clip's own keys stand. */
  guide?: { side: 'Left' | 'Right'; until: number };
}
/**
 * HOOPS MOTION phase 3c (plan §3 "Anatomical elbow poles"): THE OVERHEAD FAMILIES. Every hoops finish over the head was authored with the
 * dunk pass's first pole — out and BACK (UP_R [0.9, 0.1, −0.3]) — so with the ball above the head the elbow trailed behind a hand held in
 * front of it: an arm bent the wrong way at the shoulder (base2: post moves 13.0, layups 12.1 wrong-way elbow frames a window; the dunk
 * pass measured the same on its carry-up and fixed it with this rule). The floater, the hook, the reverse, the finger roll, the Mikan, the
 * up-and-under, the spin and hang layups, the fadeaway, the block reach, the hand up and the late follow-through, with their _left
 * versions: the rule applies on their OVERHEAD keys (the hand above the shoulder) — the low keys (the gather, the dribble hand they
 * start from) keep the poles they had: re-rolling the low gathers made 84 forearm pops in the dunk pass (p9f).
 */
export { HOOPS_OVERHEAD_CLIPS };
/** A key's hand this far over its shoulder (m, body scale) is an OVERHEAD arm for the 'overhead' rule. */
export const OVERHEAD_HAND_OVER_SHOULDER_M = 0.05;
/** The pole rule a clip gets by default: the dunk family everywhere (not push 1-2's low gathers), the hoops overhead families on their
 *  overhead keys, nothing else. */
export function anatomicalByDefault(name: string, modeId?: string | null): boolean | 'overhead' {
  if (/^dunk_/.test(name) && !/^dunk_gather_/.test(name)) return true;
  return HOOPS_OVERHEAD_CLIPS.includes(name) && !!modeId && HOOPS_MOTION_MODES.has(modeId) ? 'overhead' : false;   // (a hoops mode's bodies)
}
/** Dev A/B (HOOPS MOTION phase 3c): `?capPrefilter=0|1` builds the hoops captures (bball_mc_*) with that prefilter. */
export function capturePrefilterOverride(search: string | null | undefined, dev: boolean): number | null {
  if (!dev || !search) return null;
  const m = /[?&]capPrefilter=([01])\b/.exec(search);
  return m ? Number(m[1]) : null;
}
const CAP_PREFILTER = capturePrefilterOverride(typeof location !== 'undefined' ? location.search : null, process.env.NODE_ENV === 'development');
/** The sample rate a smoothed clip is written at. */
export const SMOOTH_FPS = 30;
/** Hips height the targets were authored against (the forge hero). */
export const REF_HIPS_Y = 0.96;
/** The forge hero's hip JOINTS (mean UpLeg height) at bind — the span a body is sized by (rig-measured 0.910). */
export const REF_HIP_JOINT_Y = 0.91;
/** Limb lengths the targets were authored against (the forge hero, measured 2026-09-03):
 *  shoulder→elbow→wrist 0.54 m, hip→knee→ankle 0.82 m. A body with shorter arms
 *  gets every hand target pulled toward its shoulder by the ratio, so the arm
 *  ends up in the same configuration instead of stretching short (the MPFB2
 *  candidate's arm is 0.486 m at 0.914 m hips: height alone under-shrinks). */
export const REF_ARM_LEN = 0.54;
export const REF_LEG_LEN = 0.82;

const ARM_BONES = ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm'];
const LEG_BONES = ['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'];

/** How far an elbow may close on the way between two keys beyond the more-closed of them before it counts as a fold (degrees). */
export const ELBOW_FOLD_DIP_DEG = 10;
/** The elbow's interior angle (180 = straight) for a forearm local rotation `fore`: the upper arm's line against the forearm's. */
function elbowInterior(arm: ArmChain, fore: Quaternion): number {
  const up = arm.elbow.position.scale(-1).normalize(), fo = arm.hand.position.applyRotationQuaternion(fore).normalize();
  return (Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(up, fo)))) * 180) / Math.PI;
}
/**
 * Whether playing from forearm rotation `from` to the arm's current one closes the elbow more than ELBOW_FOLD_DIP_DEG past both
 * ends. Babylon's slerp and smoothKeys both take the short way round, and the short way between two deep bends about far-apart axes
 * runs through a forearm lying inside the upper arm.
 */
export function elbowFoldsBetween(arm: ArmChain, from: Quaternion): boolean {
  const to = arm.elbow.rotationQuaternion; if (!to) return false;
  let mid = 180;
  for (let u = 0.05; u < 1; u += 0.05) mid = Math.min(mid, elbowInterior(arm, Quaternion.Slerp(from, to, u)));
  return Math.min(elbowInterior(arm, from), elbowInterior(arm, to)) - mid > ELBOW_FOLD_DIP_DEG;
}
/** Which side of the shoulder→hand line the elbow is on (world axes: a pole). */
function elbowSide(arm: ArmChain): Vector3 {
  const s = arm.shoulder.getAbsolutePosition(), e = arm.elbow.getAbsolutePosition().subtract(s), u = arm.hand.getAbsolutePosition().subtract(s).normalize();
  return e.subtract(u.scale(Vector3.Dot(e, u))).normalize();
}

/** The authored shoulder height a hand target is judged against for the 'overhead' rule's transitions (body-local, REF body). */
export const REF_SHOULDER_Y = 1.42;
type TransitionKey = PoseKey & { transition?: boolean };
/**
 * HOOPS MOTION phase 3c: THE ELBOW TURNS THROUGH ITS NATURAL SIDE ON THE WAY DOWN FROM AN OVERHEAD KEY TO A LOW ONE. With the rule on the overhead keys
 * only, a finish's descent went from an overhead key's elbow (forward) straight to the landing key's (out and back): the joint-space
 * cubic swung the elbow behind the arm while the hand was still over the head — the fadeaway's follow-through read 8 wrong-way frames
 * a window (smoke1), the up-and-under's 3. Where a hand comes down through the shoulder line between two keys, a key is inserted half-way (the
 * hands, the bones and the hips half-way, no authored pole): it is solved under the rule, so the elbow passes through the side the
 * anatomy gives a hand at that height (down, for an arm held forward) on its way round.
 */
export function withOverheadTransitions(keys: PoseKey[]): TransitionKey[] {
  const over = (k: PoseKey, side: 'Left' | 'Right'): boolean | null => {
    const h = k.hands?.[side], r = k.handsRel?.[side];
    if (r) return r[1] > OVERHEAD_HAND_OVER_SHOULDER_M; if (h) return h[1] > REF_SHOULDER_Y + OVERHEAD_HAND_OVER_SHOULDER_M; return null;
  };
  const lerp = (a: number, b: number) => (a + b) / 2;
  const out: TransitionKey[] = [];
  for (let i = 0; i < keys.length; i++) {
    const a = keys[i]; out.push(a);
    const b = keys[i + 1]; if (!b) continue;
    // (on the way DOWN only: on the way up the low key's elbow already leads round — an inserted key there added transit frames to the
    // block reach and the hang layup's rise, measured on the forge rig)
    const crosses = (['Left', 'Right'] as const).some((sd) => { const x = over(a, sd), y = over(b, sd); return x === true && y === false && !!a.hands?.[sd] === !!b.hands?.[sd]; });
    if (!crosses) continue;
    const mid: TransitionKey = { t: lerp(a.t, b.t), transition: true };
    const bones: Record<string, Deg3> = {};
    for (const [n, v] of Object.entries(a.bones ?? {})) { const w = b.bones?.[n] ?? v; bones[n] = [lerp(v[0], w[0]), lerp(v[1], w[1]), lerp(v[2], w[2])]; }
    for (const [n, w] of Object.entries(b.bones ?? {})) if (!bones[n]) bones[n] = w;
    mid.bones = bones;
    for (const f of ['hands', 'handsRel', 'feet'] as const) {
      const A = a[f], B = b[f]; if (!A || !B) continue;
      const o: { Left?: [number, number, number]; Right?: [number, number, number] } = {};
      for (const sd of ['Left', 'Right'] as const) { const x = A[sd], y = B[sd]; if (x && y) o[sd] = [lerp(x[0], y[0]), lerp(x[1], y[1]), lerp(x[2], y[2])]; }
      if (o.Left || o.Right) mid[f] = o;
    }
    if (a.kneePoles && b.kneePoles) mid.kneePoles = a.kneePoles;
    if (a.hipsY != null || b.hipsY != null) mid.hipsY = lerp(a.hipsY ?? 0, b.hipsY ?? 0);
    out.push(mid);
  }
  return out;
}

/** A loop's keys: the first at 0, the last at `duration`, and the last the same pose as the first (every field). */
export function closesLoop(keys: PoseKey[], duration: number): boolean {
  if (keys.length < 3) return false;
  const a = keys[0], b = keys[keys.length - 1];
  if (Math.abs(a.t) > 1e-6 || Math.abs(b.t - duration) > 1e-3) return false;
  const same = (x: unknown, y: unknown): boolean => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
  return same(a.bones, b.bones) && same(a.hands, b.hands) && same(a.handsRel, b.handsRel) && same(a.handsBody, b.handsBody) && same(a.poles, b.poles) && same(a.feet, b.feet) && same(a.feetBody, b.feetBody) && same(a.kneePoles, b.kneePoles) && (a.hipsY ?? 0) === (b.hipsY ?? 0);
}

export function buildPoseClip(scene: Scene, sk: Skeleton, name: string, duration: number, keys: PoseKey[], opts: PoseClipOpts = {}): AnimationGroup | null {
  // snapshot bind so every key is solved from the same start and the rig is left untouched
  const nodes = new Map<string, TransformNode>();
  for (const b of sk.bones) { const n = b.getTransformNode(); if (n) nodes.set(b.name.replace(/^mixamorig:?/, ''), n); }
  // Bind (rest matrices) and the meaning of a degree key come from the shared bind frame — see bindFrame.ts.
  const bf = bindFrame(sk);
  const bind = bf.bind;
  // World matrices refresh PARENT-FIRST. A forced compute on a node reads its
  // parent's CACHED matrix (the arm-solver lesson, 2026-09-03), so refreshing
  // in arbitrary order leaves the chest and shoulders stale under a new torso
  // pose and every reach lands short. No scene.render(): this runs at spawn.
  const hips = nodes.get('Hips'); if (!hips) return null;
  const top = (hips.parent as TransformNode | null) ?? hips;
  // lane/improve-hoops phase 3: perf.poseClipFast — the children lists read once (nothing is re-parented during a solve), and a limb's
  // solve recomputes that limb's nodes only (`refreshFrom`). Off: every refresh walks the whole body, as before.
  // The solve reads bone nodes only, so between keys only the bones and the nodes above them are recomputed (`need`: a mesh hung under
  // the rig, a garment or a hair card, is skipped until the end); the clip's last restore() walks everything, so the body is left
  // exactly as before.
  const fast = poseClipFastOn();
  const kidsOf = new Map<TransformNode, TransformNode[]>();
  const need = new Set<TransformNode>();
  if (fast) for (const n of nodes.values()) for (let x: TransformNode | null = n; x && !need.has(x); x = x === top ? null : (x.parent as TransformNode | null)) need.add(x);
  const kids = (n: TransformNode): TransformNode[] => {
    let k = kidsOf.get(n);
    if (!k) { k = n.getChildTransformNodes(true).filter((c) => need.has(c)); kidsOf.set(n, k); }
    return k;
  };
  const walkAll = (n: TransformNode): void => { n.computeWorldMatrix(true); for (const c of n.getChildTransformNodes(true)) walkAll(c); };
  const walkNeed = (n: TransformNode): void => { n.computeWorldMatrix(true); for (const c of kids(n)) walkNeed(c); };
  const refresh = () => { if (fast) walkNeed(top); else walkAll(top); };
  /** After a solve that wrote `n` and the nodes under it only: those recomputed (their parent's matrix is current). Off: everything. */
  const refreshFrom = (n: TransformNode) => { if (fast) walkNeed(n); else walkAll(top); };
  const setBind = () => { for (const [n, t] of bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); } };
  const restore = () => { setBind(); refresh(); };
  /** The end of a build: every node under the rig recomputed, as every build always left it. */
  const restoreAll = () => { setBind(); walkAll(top); };
  const root = hips.parent as TransformNode | null;
  // From BIND, not from whatever pose the rig holds: the body's scale below is read off the hip joints' height, so a clip
  // built on a crouched rig came out shrunk (built after the two-foot gather's −0.26 m, the take-off's struck-up hands
  // reached 1.35 m instead of 1.81 m — DUNK MOTION phase 7). Every mode builds at spawn, at bind, so play was unaffected.
  restoreAll();   // (the whole body, as before: a shared clip returns right after this)
  // lane/improve-hoops phase 3: perf.poseClipShare — the same rig, the same clip, the same keys, the same mode and switches: the keys
  // another body solved, copied (and the rig left at bind, refreshed, exactly as a solve leaves it)
  const modeIdForShare = hoopsMotionModeOf(scene.metadata as { felModeId?: string; felCarnivalEvent?: string } | null | undefined) ?? '';
  const shareKey = poseClipShareOn()
    ? `${name}|${duration}|${modeIdForShare}|${clipSmoothOn() ? 1 : 0}${celebrateEaseOn() ? 1 : 0}${CAP_PREFILTER ?? '-'}|${rigSignature(sk, hips, frameAbove(hips))}|${hash53(JSON.stringify(opts))}|${hash53(JSON.stringify(keys))}`
    : null;
  if (shareKey) {
    const got = sharedClips.get(shareKey);
    if (got) {
      poseClipShareStats.hits++;
      const bones: QuatKeys = {};
      for (const [bone, a] of got.bones) { const ks: [number, Quaternion][] = []; for (let i = 0; i < a.length; i += 5) ks.push([a[i], new Quaternion(a[i + 1], a[i + 2], a[i + 3], a[i + 4])]); bones[bone] = ks; }
      const hy: [number, number][] = []; if (got.hipsY) for (let i = 0; i < got.hipsY.length; i += 2) hy.push([got.hipsY[i], got.hipsY[i + 1]]);
      return buildQuatClip(scene, sk, name, duration, bones, hy.length ? hy : undefined);
    }
    poseClipShareStats.misses++;
  }
  const frame = frameAbove(hips);
  const keyed = (n: TransformNode, deg: Deg3): Quaternion => bf.keyed(n, deg);
  // Body height ratio = the hips' height ABOVE THE ROOT. This read the hips' absolute y, so a body spawned above y = 0 built
  // every clip over-scaled: the dancer stands on a 0.7 m podium and every hand target came out 1.73× — the idle's hanging
  // hands sat at its face for the whole routine (ANIM-READABILITY creative, 2026-09-07). Identical for a body at y = 0.
  const rootY = root ? root.getAbsolutePosition().y : 0;
  // EVERYONE-BODY-MOCAP-OPPONENTS (2026-09-14): the body is sized by its HIP JOINTS (the UpLeg bones the legs hang from),
  // not the Hips bone. The female kit body — and nova / ember / frost / sage, baked from it — puts the Hips bone 8 cm lower
  // than the male's over IDENTICAL legs (Hips 0.878 vs 0.958, UpLegs 0.910 on both, leg 0.844 on both; rig-measured),
  // so every clip on a female body was built at 0.915× and its crouch landed the ankles 9 cm under the floor. On the
  // forge hero, the male kit and the scan the two measures agree (0.910 / 0.910 = 0.958 / 0.96 within 0.2%).
  const upLegs = ['LeftUpLeg', 'RightUpLeg'].map((n) => nodes.get(n)).filter((n): n is TransformNode => !!n);
  const scale = upLegs.length
    ? (upLegs.reduce((a, n) => a + n.getAbsolutePosition().y, 0) / upLegs.length - rootY) / REF_HIP_JOINT_Y || 1
    : (hips.getAbsolutePosition().y - rootY) / REF_HIPS_Y || 1;
  // Targets are WORLD-AXIS offsets from the root's position — the same frame the
  // rig tests and the arm-solver tool always measured in (+x = the hero's right
  // at bind). The root's import matrix carries a handedness mirror, so pushing
  // targets through it would swap left and right (measured: the golf top landed
  // over the wrong shoulder).
  const rootPos = root ? root.getAbsolutePosition().clone() : Vector3.Zero();
  const arms = { Left: armChain(sk, 'Left'), Right: armChain(sk, 'Right') };
  const legs = { Left: ['LeftUpLeg', 'LeftLeg', 'LeftFoot'], Right: ['RightUpLeg', 'RightLeg', 'RightFoot'] } as const;
  const dist = (a: TransformNode, b: TransformNode) => Vector3.Distance(a.getAbsolutePosition(), b.getAbsolutePosition());
  // DUNK-POSTURE-LEGS (2026-09-08): the targets are BODY-frame metres (+x = the hero's right, +z = his front), and the
  // body's frame is read off the rig at bind — the hip line for RIGHT, the toes for FRONT, world up for UP — not assumed
  // to be the world axes. A spawn that yaws the root before the clips build (every mode that faces the hero at −z:
  // yawRad π) had put every hand and foot target on WORLD +z = BEHIND the body, and the leg solver's knee pole behind it
  // with them: measured on the live dunk hero, the mocap's ankles landed at the authored z NEGATED (a heel kick authored
  // behind the body hung in front, the knees bent BACKWARD through the whole flight), the gather's "arms swung back"
  // swung forward, the finishes' "crunch down and through" went behind the head. The node rig tests (no yaw, the
  // importer's mirror still on the root) resolve to the identity frame, so their convention is unchanged.
  const bodyFrame = (() => {
    const up = Vector3.Up();
    const lul = nodes.get('LeftUpLeg'), rul = nodes.get('RightUpLeg');
    let right = lul && rul ? rul.getAbsolutePosition().subtract(lul.getAbsolutePosition()) : new Vector3(1, 0, 0);
    right.y = 0; if (right.lengthSquared() < 1e-6) right = new Vector3(1, 0, 0); right.normalize();
    const det = frame.getWorldMatrix().determinant();
    let front = Vector3.Cross(up, right).scale(det < 0 ? -1 : 1);   // a right-handed body: up × right = front, mirrored under a reflected root
    const toes: Vector3[] = [];
    for (const side of ['Left', 'Right'] as const) { const f = nodes.get(`${side}Foot`), t = nodes.get(`${side}ToeBase`); if (f && t) { const d = t.getAbsolutePosition().subtract(f.getAbsolutePosition()); d.y = 0; if (d.lengthSquared() > 1e-4) toes.push(d.normalize()); } }
    if (toes.length) { const toe = toes.reduce((a, b) => a.add(b), Vector3.Zero()).normalize(); if (Vector3.Dot(toe, front) < 0) front = front.scale(-1); }   // the toes settle the sign; the cross product settles the axis
    front.normalize();
    return { right, up, front };
  })();
  /** A body-frame offset (or direction) expressed in world axes. */
  const inBody = (v: [number, number, number]) => bodyFrame.right.scale(v[0]).addInPlace(bodyFrame.up.scale(v[1])).addInPlace(bodyFrame.front.scale(v[2]));
  const toWorld = (v: [number, number, number]) => rootPos.add(inBody([v[0] * scale, v[1] * scale, v[2] * scale]));
  const armRatio = (side: 'Left' | 'Right') => { const a = arms[side]; return a ? (dist(a.shoulder, a.elbow) + dist(a.elbow, a.hand)) / REF_ARM_LEN : 1; };
  const legRatio = (side: 'Left' | 'Right') => { const [h, k, a] = legs[side].map((b) => nodes.get(b)); return h && k && a ? (dist(h, k) + dist(k, a)) / REF_LEG_LEN : 1; };
  const ratios = { arm: { Left: armRatio('Left'), Right: armRatio('Right') }, leg: { Left: legRatio('Left'), Right: legRatio('Right') } };
  // A limb target in reference proportions, re-expressed for this body: the
  // offset from the joint root (as the reference body would have had it, i.e.
  // this body's posed joint un-scaled by height) times the limb-length ratio.
  const forLimb = (tgt: [number, number, number], joint: TransformNode, ratio: number) => {
    joint.computeWorldMatrix(true);
    const j = joint.getAbsolutePosition();
    const jRef = rootPos.add(j.subtract(rootPos).scale(1 / scale));
    const authored = rootPos.add(inBody(tgt));
    return j.add(authored.subtract(jRef).scale(ratio));
  };

  const out: QuatKeys = {}; const hipsY: [number, number][] = [];
  /** DUNK MOTION phase 9: the dunk family's elbows are held to the arm's anatomy (opt out with `anatomicalPoles: false`); HOOPS MOTION
   *  phase 3c: the hoops overhead families on their overhead keys ('overhead'). */
  const modeId = hoopsMotionModeOf(scene.metadata as { felModeId?: string; felCarnivalEvent?: string } | null | undefined);   // HOOPS MOTION phase 3c: a hoops mode's bodies (3c review: the carnival's Slam Rush only)
  const anatomicalMode = opts.anatomicalPoles ?? anatomicalByDefault(name, modeId);   // (push 1-2's arms are low and authored true: the rule only re-rolled them — 84 forearm pops, p9f)
  const anatomical = anatomicalMode === true;
  const push = (bone: string, t: number, q: Quaternion) => { (out[bone] ??= []).push([t, q.clone()]); };
  /** Each arm's last solved key: the forearm's local rotation, and the side of the shoulder→hand line its elbow was on. */
  const lastArm: Partial<Record<'Left' | 'Right', { fore: Quaternion; side: Vector3 }>> = {};
  const solveKeys: TransitionKey[] = anatomicalMode === 'overhead' ? withOverheadTransitions(keys) : keys;
  for (const key of solveKeys) {
    if (fast) setBind(); else restore();   // (fast: the refresh below recomputes every node from these locals; nothing reads between)
    // 1) torso and any explicit bone keys
    for (const [bone, deg] of Object.entries(key.bones ?? {})) { const n = nodes.get(bone); if (n) n.rotationQuaternion = keyed(n, deg); }
    refresh();
    // 2) hands (a guide hand last: it goes where the other hand put the ball)
    for (const side of (key.guideOn === 'Left' ? ['Right', 'Left'] : ['Left', 'Right']) as ('Left' | 'Right')[]) {
      const rel = key.handsRel?.[side]; const body = key.handsBody?.[side]; const tgt = key.hands?.[side]; const arm = arms[side];
      const guide = key.guideOn === side ? arms[side === 'Left' ? 'Right' : 'Left'] : undefined;
      if (!arm || (!rel && !body && !tgt && !guide)) continue;
      const pole = key.poles?.[side] ?? [side === 'Left' ? -0.7 : 0.7, -0.2, -0.5];
      let world: Vector3;
      if (guide) world = guideWristTarget(guide.hand, side === 'Left' ? 'Right' : 'Left', arm.shoulder, bodyFrame.right.scale(side === 'Left' ? -1 : 1));
      else if (rel) {
        const r = ratios.arm[side];
        arm.shoulder.computeWorldMatrix(true);
        world = arm.shoulder.getAbsolutePosition().add(inBody([rel[0] * r, rel[1] * r, rel[2] * r]));
      } else if (body) world = rootPos.add(inBody(body)).addInPlace(bodyFrame.up.scale(-(key.hipsY ?? 0) * scale));   // (this body's own metres IN THE FINAL POSE — phase 4c's handsBody: the key is solved with the hips at bind and hipsY then lowers the whole body, so the target is raised by it here)
      else world = forLimb(tgt as [number, number, number], arm.shoulder, ratios.arm[side]);
      if (opts.openElbowsDeg) {   // the hand moved out along its own line from the shoulder until the elbow is open enough
        arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
        const s0 = arm.shoulder.getAbsolutePosition(), e0 = arm.elbow.getAbsolutePosition();
        const to = world.subtract(s0), reach = to.length();
        if (reach > 1e-4) world = s0.add(to.scale(openedReach(reach, Vector3.Distance(s0, e0), Vector3.Distance(e0, arm.hand.getAbsolutePosition()), opts.openElbowsDeg, opts.openElbowsKneeDeg) / reach));
      }
      // DUNK MOTION phase 9: the dunk family's elbows point where an elbow can (HandIK.anatomicalElbowPole): an authored pole in the
      // forbidden half turned into the allowed one, a missing one the upper arm's natural back plus a flare out to its own side
      let poleW = inBody(pole);
      // HOOPS MOTION phase 3c: 'overhead' = the rule on this key only if its hand is over the shoulder
      arm.shoulder.computeWorldMatrix(true);
      const keyRule = anatomical || (anatomicalMode === 'overhead' && (!!key.transition || world.y - arm.shoulder.getAbsolutePosition().y > OVERHEAD_HAND_OVER_SHOULDER_M * scale));
      if (keyRule) {
        arm.shoulder.computeWorldMatrix(true); const sh = arm.shoulder.getAbsolutePosition();
        if (!key.poles?.[side]) { const nat = elbowBackDir(sh, world, bodyFrame.up, bodyFrame.front); if (nat.sagittal >= 0.35) poleW = nat.dir.add(bodyFrame.right.scale(side === 'Left' ? -0.6 : 0.6)).normalize(); }
        poleW = anatomicalElbowPole(poleW, sh, world, bodyFrame.up, bodyFrame.front);
      }
      const upper0 = arm.shoulder.rotationQuaternion?.clone(), fore0 = arm.elbow.rotationQuaternion?.clone();
      reachArm(arm, world, poleW, 1);   // the pole is a body-frame direction too
      refreshFrom(arm.shoulder);
      if (guide) {   // lane/hoops-anim p-layup2: the palm sits PALM_M along the forearm as SOLVED — re-aim the wrist off it, a few passes
        const palm = guidePalmTarget(guide.hand, side === 'Left' ? 'Right' : 'Left', arm.shoulder, bodyFrame.right.scale(side === 'Left' ? -1 : 1));
        for (let pass = 0; pass < GUIDE_SOLVE_PASSES; pass++) {
          const e = arm.elbow.getAbsolutePosition(), w = arm.hand.getAbsolutePosition(); const d = w.subtract(e); const dl = d.length() || 1;
          world = palm.subtract(d.scaleInPlace(GUIDE_PALM_M / dl));
          reachArm(arm, world, poleW, 1); refreshFrom(arm.shoulder);
        }
      }
      // HOTFIX (2026-09-24): THE ELBOW DOES NOT PASS THROUGH THE UPPER ARM BETWEEN TWO KEYS. The rule above picks each key's side on
      // its own, and it can jump: the ball hand whipping from the waist to the face (dunk_mocap 0.08 → 0.16, back → down) and the off
      // arm lifting beside a torso leaning back (dunk_360_eastbay 1.0 → 1.25, back → front). Each key was a legal arm, but the forearm's
      // bend is keyed as a local rotation, and between two bends past 90° about far-apart axes the shortest rotation goes through the
      // fold: the elbow closed to 5° and 3° mid-segment on the sweep rig (rig-joint-tests, red in CI since phase 9). So a key whose arm
      // would fold on the way in is re-solved with the elbow on the side nearest the one it was on at the key before, among the sides the
      // rule allows and that do not fold. Measured: it fires on those two keys of the procedural body (224 clips) and nowhere else, and
      // never on the 45 GLB bodies (the forge hero, the scan, both kits, the 41 athletes; 214 clips each) — which are only two distinct
      // skeletons: 44 share the forge hero's joint heights, and the female kit differs from them in its hips and head alone.
      const last = lastArm[side];
      if (keyRule && last && upper0 && fore0 && elbowFoldsBetween(arm, last.fore)) {
        const sh = arm.shoulder.getAbsolutePosition().clone(), u = world.subtract(sh).normalize();
        const b1 = Vector3.Cross(u, Math.abs(u.x) < 0.9 ? Vector3.Right() : Vector3.Up()).normalize(), b2 = Vector3.Cross(u, b1);
        let best = { upper: arm.shoulder.rotationQuaternion!.clone(), fore: arm.elbow.rotationQuaternion!.clone(), near: -Infinity };
        for (let k = 0; k < 24; k++) {   // every 15° round the arm's line
          const p = b1.scale(Math.cos((k * Math.PI) / 12)).addInPlace(b2.scale(Math.sin((k * Math.PI) / 12)));
          if (!anatomicalElbowPole(p, sh, world, bodyFrame.up, bodyFrame.front).equalsWithEpsilon(p, 1e-6)) continue;   // the forbidden half
          arm.shoulder.rotationQuaternion = upper0.clone(); arm.elbow.rotationQuaternion = fore0.clone(); refreshFrom(arm.shoulder);
          reachArm(arm, world, p, 1);
          refreshFrom(arm.shoulder);
          const near = Vector3.Dot(elbowSide(arm), last.side);
          if (near > best.near && !elbowFoldsBetween(arm, last.fore)) best = { upper: arm.shoulder.rotationQuaternion!.clone(), fore: arm.elbow.rotationQuaternion!.clone(), near };
        }
        arm.shoulder.rotationQuaternion = best.upper; arm.elbow.rotationQuaternion = best.fore; refreshFrom(arm.shoulder);
      }
      if (arm.elbow.rotationQuaternion) lastArm[side] = { fore: arm.elbow.rotationQuaternion.clone(), side: elbowSide(arm) };
    }
    // 3) feet
    for (const side of ['Left', 'Right'] as const) {
      const tgt = key.feet?.[side];
      const [h, k, a] = legs[side].map((b) => nodes.get(b)); if (!h || !k || !a) continue;
      const fb = key.feetBody?.[side];
      if (fb) {   // (lane/hoops-anim: this body's own metres in the final pose — raised by the hipsY that lowers the whole body after)
        const kp = key.kneePoles?.[side];
        plantLeg(h, k, a, rootPos.add(inBody(fb)).addInPlace(bodyFrame.up.scale(-(key.hipsY ?? 0) * scale)), kp ? inBody(kp).normalize() : bodyFrame.front);
        refreshFrom(h); continue;
      }
      if (!tgt) {
        // phase 4c kneesFront: the keyed leg, to its own ankle, the knee toward the body's front (the foot planter's pole)
        if (key.kneesFront) { a.computeWorldMatrix(true); plantLeg(h, k, a, a.getAbsolutePosition().clone(), bodyFrame.front); refreshFrom(h); }
        continue;
      }
      const kp = key.kneePoles?.[side];
      plantLeg(h, k, a, forLimb(tgt, h, ratios.leg[side]), kp ? inBody(kp).normalize() : bodyFrame.front);   // the knee toward the body's front
      refreshFrom(h);
    }
    // 4) read back local rotations for every bone the key touched
    const touched = new Set<string>(Object.keys(key.bones ?? {}));
    for (const side of ['Left', 'Right'] as const) { if (key.hands?.[side] || key.handsRel?.[side] || key.handsBody?.[side] || key.guideOn === side) for (const b of ARM_BONES) if (b.startsWith(side)) touched.add(b); if (key.feet?.[side] || key.feetBody?.[side] || key.kneesFront) for (const b of LEG_BONES) if (b.startsWith(side)) touched.add(b); }
    for (const bone of touched) { const n = nodes.get(bone); if (n?.rotationQuaternion) push(bone, key.t, n.rotationQuaternion); }
    if (key.hipsY != null) hipsY.push([key.t, key.hipsY * scale]);
  }
  restoreAll();
  /** lane/hoops-anim p-layup2 (opts.guide): the guide arm re-solved onto the ball at every 1/30 s up to `until`, from the clip as solved. */
  function bakeGuide(gs: 'Left' | 'Right', until: number): void {
    const hs = gs === 'Left' ? 'Right' : 'Left'; const arm = arms[gs], hold = arms[hs]; if (!arm || !hold) return;
    const sample = (tr: [number, Quaternion][], t: number): Quaternion => {
      if (t <= tr[0][0]) return tr[0][1]; const last = tr[tr.length - 1]; if (t >= last[0]) return last[1];
      let i = 0; while (i + 1 < tr.length && tr[i + 1][0] < t) i++;
      const [t0, q0] = tr[i], [t1, q1] = tr[i + 1]; return Quaternion.Slerp(q0, q1, t1 > t0 ? (t - t0) / (t1 - t0) : 0);
    };
    const names = [`${gs}Arm`, `${gs}ForeArm`];
    const baked: [number, Quaternion][][] = names.map(() => []);
    const side = bodyFrame.right.scale(gs === 'Left' ? -1 : 1);
    const steps = Math.max(1, Math.round(until * SMOOTH_FPS));
    for (let k = 0; k <= steps; k++) {
      const t = (until * k) / steps;
      setBind();
      for (const [bone, tr] of Object.entries(out)) { const n = nodes.get(bone); if (n && tr.length) n.rotationQuaternion = sample(tr, t).clone(); }
      refresh();
      const palm = guidePalmTarget(hold.hand, hs, arm.shoulder, side);
      // the elbow stays on the side it was — and an overhead hand's elbow where an elbow can go (HOOPS MOTION 3c's rule: the guide arm
      // up beside a ball at the release pointed its elbow back on the reverse, 3 / 4 wrong-way frames on the rig test; held at every height)
      const sh = arm.shoulder.getAbsolutePosition();
      const pole = anatomicalElbowPole(elbowSide(arm), sh, palm, bodyFrame.up, bodyFrame.front);   // (high AND low: a low guide hand's elbow pointed forward at the gather)
      for (let pass = 0; pass <= GUIDE_SOLVE_PASSES; pass++) {
        const e = arm.elbow.getAbsolutePosition(), w = arm.hand.getAbsolutePosition(); const d = w.subtract(e); const dl = d.length() || 1;
        reachArm(arm, palm.subtract(d.scaleInPlace(GUIDE_PALM_M / dl)), pole, 1); refreshFrom(arm.shoulder);
      }
      names.forEach((bone, i) => { const n = nodes.get(bone); if (n?.rotationQuaternion) baked[i].push([t, n.rotationQuaternion.clone()]); });
    }
    names.forEach((bone, i) => {
      if (!baked[i].length) return;
      const after = (out[bone] ?? []).filter(([t]) => t > until + 0.5 / SMOOTH_FPS);
      out[bone] = [...baked[i], ...after];
    });
    restoreAll();
  }
  // DUNK MOTION phase 2: the joint-space cubic between the poses (slow-in / slow-out, velocity continuous through a key,
  // a pose reached and never overshot) instead of Babylon's constant-speed slerp from key to key
  const byDefault = smoothByDefault(name, modeId);
  if (opts.smooth ?? byDefault != null) {
    // HOOPS MOTION phase 3c: a loop's end slopes are one (periodic) — explicit, or read off the keys (the last key at the clip's end is
    // the first key's pose); the hoops captures' prefilter can be A/B'd in dev (?capPrefilter=)
    const prefilter = opts.prefilter ?? (/^bball_mc_/.test(name) && CAP_PREFILTER !== null ? CAP_PREFILTER : byDefault ?? 0);
    const so = { fps: SMOOTH_FPS, duration, holds: keys.filter((k) => k.hold).map((k) => k.t), prefilter, periodic: opts.periodic ?? (!/^dunk_/.test(name) && closesLoop(keys, duration)) };   // (the dunk family's curves stay as they were)
    for (const bone of Object.keys(out)) {
      const dense = smoothQuatKeys(out[bone].map(([t, q]) => ({ t, q: [q.x, q.y, q.z, q.w] as Q4 })), so);
      out[bone] = dense.map((k) => [k.t, new Quaternion(k.q[0], k.q[1], k.q[2], k.q[3])]);
    }
    if (hipsY.length > 1) { const dense = smoothScalarKeys(hipsY.map(([t, v]) => ({ t, v })), so); hipsY.length = 0; for (const k of dense) hipsY.push([k.t, k.v]); }
  }
  // CLIP-SMOOTH (2026-11-03): the measured clips' own single-frame snaps re-keyed over the keys either side (clipDesnap.ts), the
  // holds untouched; feel knob anim.clipSmooth (default on) — off builds the clip exactly as before
  if (DESNAP_CLIPS.has(name) && clipSmoothOn()) desnapTracks(out, keys.filter((k) => k.hold).map((k) => k.t));
  // GAMEPLAY-CLEAN-7: a listed clip's fast stretch (the celebration's elbows, 28–32° a frame) under a speed cap; knob anim.celebrateEase
  const capBones = SPEED_CAP_CLIPS.get(name);
  if (capBones && celebrateEaseOn()) capTracks(out, capBones, keys.filter((k) => k.hold).map((k) => k.t));
  if (opts.guide) bakeGuide(opts.guide.side, opts.guide.until);
  if (shareKey) {   // perf.poseClipShare: the solved keys kept for the next body with this rig (a copy: the group's keys are mirrored in place later)
    if (sharedClips.size >= POSE_CLIP_SHARE_MAX) sharedClips.clear();
    const bones: [string, Float64Array][] = Object.entries(out).map(([bone, ks]) => { const a = new Float64Array(ks.length * 5); ks.forEach(([t, q], i) => { a.set([t, q.x, q.y, q.z, q.w], i * 5); }); return [bone, a]; });
    const hy = hipsY.length ? new Float64Array(hipsY.flat()) : null;
    sharedClips.set(shareKey, { bones, hipsY: hy });
  }
  return buildQuatClip(scene, sk, name, duration, out, hipsY.length ? hipsY : undefined);
}
