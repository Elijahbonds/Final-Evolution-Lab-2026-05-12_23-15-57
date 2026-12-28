// FIGHT MOVES (lane/fight-moves, 2026-12-28): the Adventure fighter's own body shapes, for what the clip library had no shape for: the
// ground dash and the four ways a spell leaves the hands. Pose clips (anim/poseClip): they fit any body. They are not in the spawn's table:
// adventure/body/fightBody.ts builds them on the bodies that fight in the open world, so no other mode pays for them.
//
// Every cast clip has ONE release moment (fightLook SPELL_POSE.releaseSec): the hands are where the spell leaves on that frame.
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { boneNode } from '../boneLookup';
import { buildPoseClip, type PoseKey } from '../poseClip';
import { buildCombatRoll, buildLeanDodge } from './karate';

/** Elbows down and in: a fighter's arms, not a scarecrow's. */
const ELBOWS: PoseKey['poles'] = { Left: [-0.35, -0.85, -0.25], Right: [0.35, -0.85, -0.25] };
const READY_HANDS: PoseKey['hands'] = { Left: [-0.15, 1.30, 0.30], Right: [0.16, 1.26, 0.26] };
const READY: Omit<PoseKey, 't'> = { bones: { Hips: [2, 0, 0], Spine: [6, 0, 0], Neck: [2, 0, 0], LeftUpLeg: [-12, 0, 5], LeftLeg: [18, 0, 0], RightUpLeg: [-6, 0, -5], RightLeg: [16, 0, 0] }, hands: READY_HANDS, poles: ELBOWS, hipsY: -0.03 };

/** The ground dash: a low lunge off the back leg, the trunk ahead of the hips, the arms swept behind. */
export const buildDash = (scene: Scene, sk: Skeleton): AnimationGroup | null => buildPoseClip(scene, sk, 'karate_dash', 0.36, [
  { t: 0, bones: { Hips: [12, 0, 0], Spine: [12, 0, 0], Neck: [-8, 0, 0], LeftUpLeg: [-42, 0, 4], LeftLeg: [52, 0, 0], RightUpLeg: [8, 0, -4], RightLeg: [34, 0, 0] }, hands: { Left: [-0.26, 1.02, 0.04], Right: [0.24, 1.10, 0.26] }, poles: ELBOWS, hipsY: -0.08 },
  { t: 0.08, bones: { Hips: [24, 0, 0], Spine: [20, 0, 0], Neck: [-22, 0, 0], LeftUpLeg: [-84, 0, 4], LeftLeg: [64, 0, 0], RightUpLeg: [16, 0, -4], RightLeg: [22, 0, 0] }, hands: { Left: [-0.34, 0.96, -0.30], Right: [0.34, 0.98, -0.28] }, hipsY: -0.17 },
  { t: 0.2, bones: { Hips: [22, 0, 0], Spine: [18, 0, 0], Neck: [-20, 0, 0], LeftUpLeg: [-74, 0, 4], LeftLeg: [52, 0, 0], RightUpLeg: [20, 0, -4], RightLeg: [28, 0, 0] }, hands: { Left: [-0.34, 0.94, -0.26], Right: [0.34, 0.96, -0.24] }, hipsY: -0.16 },
  { t: 0.36, bones: { Hips: [8, 0, 0], Spine: [10, 0, 0], Neck: [-4, 0, 0], LeftUpLeg: [-26, 0, 5], LeftLeg: [36, 0, 0], RightUpLeg: [-8, 0, -5], RightLeg: [30, 0, 0] }, hands: { Left: [-0.20, 1.18, 0.20], Right: [0.20, 1.16, 0.18] }, poles: ELBOWS, hipsY: -0.07 },
]);

/** One hand throws it (a bolt; a lifted body let go): the shoulder winds back, the hips lead, the right palm ends out in front at the release. */
export const buildCastThrow = (scene: Scene, sk: Skeleton): AnimationGroup | null => buildPoseClip(scene, sk, 'karate_cast_throw', 0.56, [
  { t: 0, ...READY },
  { t: 0.11, bones: { Hips: [-2, 16, 0], Spine: [-6, 24, 0], Neck: [2, -22, 0], LeftUpLeg: [-20, -10, 5], LeftLeg: [20, 0, 0], RightUpLeg: [-4, -10, -6], RightLeg: [26, 0, 0] }, hands: { Left: [-0.06, 1.34, 0.42], Right: [0.38, 1.46, -0.12] }, poles: ELBOWS, hipsY: -0.06 },
  { t: 0.22, bones: { Hips: [6, -18, 0], Spine: [12, -20, 0], Neck: [-2, 20, 0], LeftUpLeg: [-34, 12, 5], LeftLeg: [34, 0, 0], RightUpLeg: [16, 12, -6], RightLeg: [14, 0, 0] }, hands: { Left: [-0.30, 1.10, 0.02], Right: [0.06, 1.42, 0.62] }, poles: ELBOWS, hipsY: -0.08 },
  { t: 0.34, bones: { Hips: [6, -20, 0], Spine: [16, -22, 0], Neck: [-4, 22, 0], LeftUpLeg: [-34, 14, 5], LeftLeg: [36, 0, 0], RightUpLeg: [16, 14, -6], RightLeg: [16, 0, 0] }, hands: { Left: [-0.32, 1.08, -0.02], Right: [-0.04, 1.28, 0.58] }, poles: ELBOWS, hipsY: -0.08 },
  { t: 0.56, ...READY },
]);

/** Both palms push it out (a cone): drawn in to the chest, then the whole trunk behind the hands. */
export const buildCastPush = (scene: Scene, sk: Skeleton): AnimationGroup | null => buildPoseClip(scene, sk, 'karate_cast_push', 0.7, [
  { t: 0, ...READY },
  { t: 0.16, bones: { Hips: [-4, 0, 0], Spine: [-8, 0, 0], Neck: [6, 0, 0], LeftUpLeg: [-20, 0, 6], LeftLeg: [34, 0, 0], RightUpLeg: [-12, 0, -6], RightLeg: [34, 0, 0] }, hands: { Left: [-0.20, 1.22, 0.24], Right: [0.20, 1.22, 0.24] }, poles: ELBOWS, hipsY: -0.09 },
  { t: 0.3, bones: { Hips: [8, 0, 0], Spine: [16, 0, 0], Neck: [-8, 0, 0], LeftUpLeg: [-38, 0, 6], LeftLeg: [36, 0, 0], RightUpLeg: [16, 0, -6], RightLeg: [14, 0, 0] }, hands: { Left: [-0.14, 1.34, 0.62], Right: [0.14, 1.34, 0.62] }, poles: ELBOWS, hipsY: -0.09 },
  { t: 0.46, bones: { Hips: [8, 0, 0], Spine: [15, 0, 0], Neck: [-8, 0, 0], LeftUpLeg: [-38, 0, 6], LeftLeg: [38, 0, 0], RightUpLeg: [16, 0, -6], RightLeg: [16, 0, 0] }, hands: { Left: [-0.18, 1.32, 0.60], Right: [0.18, 1.32, 0.60] }, poles: ELBOWS, hipsY: -0.09 },
  { t: 0.7, ...READY },
]);

/** Up out of a crouch with both arms opening (a burst all round, a ward, a sight): the hands are widest and highest at the release. */
export const buildCastRaise = (scene: Scene, sk: Skeleton): AnimationGroup | null => buildPoseClip(scene, sk, 'karate_cast_raise', 0.8, [
  { t: 0, ...READY },
  { t: 0.15, bones: { Hips: [12, 0, 0], Spine: [18, 0, 0], Neck: [8, 0, 0], LeftUpLeg: [-42, 0, 7], LeftLeg: [62, 0, 0], RightUpLeg: [-36, 0, -7], RightLeg: [58, 0, 0] }, hands: { Left: [-0.12, 1.00, 0.36], Right: [0.12, 0.98, 0.38] }, poles: ELBOWS, hipsY: -0.16 },
  { t: 0.3, bones: { Hips: [-4, 0, 0], Spine: [-10, 0, 0], Neck: [-10, 0, 0], LeftUpLeg: [-4, 0, 8], LeftLeg: [10, 0, 0], RightUpLeg: [-2, 0, -8], RightLeg: [10, 0, 0] }, hands: { Left: [-0.46, 1.68, 0.22], Right: [0.46, 1.68, 0.22] }, hipsY: -0.02 },
  { t: 0.52, bones: { Hips: [-2, 0, 0], Spine: [-6, 0, 0], Neck: [-6, 0, 0], LeftUpLeg: [-6, 0, 8], LeftLeg: [12, 0, 0], RightUpLeg: [-4, 0, -8], RightLeg: [12, 0, 0] }, hands: { Left: [-0.50, 1.56, 0.20], Right: [0.50, 1.56, 0.20] }, hipsY: -0.02 },
  { t: 0.8, ...READY },
]);

/** The lift, held for as long as the button is: the right arm out, the palm up under the weight, the left hand steadying. A loop. */
export const buildCastHold = (scene: Scene, sk: Skeleton): AnimationGroup | null => {
  const at = (d: number): Omit<PoseKey, 't'> => ({ bones: { Hips: [2, -10, 0], Spine: [4 + d * 60, -12, 0], Neck: [-4, 14, 0], LeftUpLeg: [-22, 8, 6], LeftLeg: [28, 0, 0], RightUpLeg: [4, 8, -6], RightLeg: [18, 0, 0] }, hands: { Left: [-0.18, 1.18 + d, 0.34], Right: [0.12, 1.42 + d, 0.58] }, poles: ELBOWS, hipsY: -0.06 - d * 0.4 });
  return buildPoseClip(scene, sk, 'karate_cast_hold', 1.0, [{ t: 0, ...at(0) }, { t: 0.5, ...at(0.03) }, { t: 1.0, ...at(0) }]);
};

// ── THE ROLL ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A shoulder roll the body really makes: the lead hand to the floor, the arm and that shoulder over it, across the back to the other hip, the
// feet under it and up. The hips turn once round (the old `karate_roll` ducks at 46 degrees and comes back up). The body's height is not
// authored: `settleOnFloor` lowers or lifts the hips on every frame until the lowest part of the flesh rests on the ground, on any body.

/** How far the flesh stands out from each bone (m): what touches the floor in a roll is skin, not a joint. */
const FLESH: Readonly<Record<string, number>> = {
  Hips: 0.11, Spine: 0.1, Spine1: 0.1, Spine2: 0.11, Neck: 0.07, Head: 0.1, LeftArm: 0.07, RightArm: 0.07, LeftForeArm: 0.05, RightForeArm: 0.05, LeftHand: 0.03, RightHand: 0.03,
  LeftUpLeg: 0.09, RightUpLeg: 0.09, LeftLeg: 0.06, RightLeg: 0.06, LeftFoot: 0.06, RightFoot: 0.06, LeftToeBase: 0.02, RightToeBase: 0.02,
};
/** Rewrites the clip's hip height so the lowest flesh rests on the floor (the hips' parent, as buildPoseClip reads it), 30 times a second. */
export function settleOnFloor(g: AnimationGroup | null, sk: Skeleton): AnimationGroup | null {
  const hips = boneNode(sk, 'Hips') as TransformNode | null, lift = g?.targetedAnimations.find((t) => t.target === hips && t.animation.targetProperty === 'position');
  const base = hips?.parent as TransformNode | null, head = boneNode(sk, 'Head') as TransformNode | null, neck = boneNode(sk, 'Neck') as TransformNode | null;
  if (!g || !hips || !lift || !base || !head || !neck) return g;
  const parts = Object.keys(FLESH).map((n) => [boneNode(sk, n) as TransformNode | null, FLESH[n]] as const).filter((x): x is readonly [TransformNode, number] => !!x[0]);
  const nodes = [hips, ...hips.getChildTransformNodes(false)];   // parents before children
  const kept = nodes.map((n) => [n, n.rotationQuaternion?.clone() ?? null, n.position.clone()] as const);
  const pose = (): void => { for (const n of nodes) n.computeWorldMatrix(true); };
  base.computeWorldMatrix(true); pose();
  const floor = base.getAbsolutePosition().y, y0 = hips.getAbsolutePosition().y;
  hips.position.y += 0.1; pose(); const per = 0.1 / Math.max(1e-6, hips.getAbsolutePosition().y - y0); hips.position.y -= 0.1;   // a rig may be scaled above the hips
  const n = Math.max(2, Math.round(((g.to - g.from) / lift.animation.framePerSecond) * 30)), keys: { frame: number; value: Vector3 }[] = [];
  for (let i = 0; i <= n; i++) {
    const f = g.from + (i / n) * (g.to - g.from);
    for (const ta of g.targetedAnimations) {
      const v = ta.animation.evaluate(f) as Quaternion | Vector3, node = ta.target as TransformNode;
      if (ta.animation.targetProperty === 'position') node.position.copyFrom(v as Vector3); else node.rotationQuaternion = (v as Quaternion).clone();
    }
    pose();
    let low = Infinity;
    for (const [node, r] of parts) low = Math.min(low, node.getAbsolutePosition().y - r);
    const h = head.getAbsolutePosition(), d = h.subtract(neck.getAbsolutePosition()).normalize();
    low = Math.min(low, h.y + d.y * 0.1 - 0.1);   // the crown
    const at = hips.position.clone(); at.y += (floor - low) * per;
    keys.push({ frame: f, value: at });
  }
  lift.animation.setKeys(keys);
  for (const [node, q, p] of kept) { node.rotationQuaternion = q; node.position.copyFrom(p); }
  pose();
  return g;
}

interface RollKey { t: number; /** Hips pitch over the whole turn (deg), the trunk's curl, the lean onto the lead shoulder, the neck. */ turn: number; curl: number; lean: number; neck: number; thighs: [number, number]; knees: [number, number]; /** Wrists from the shoulder, in the trunk's own axes (x out, y up the trunk, z out of the chest). */ left: [number, number, number]; right: [number, number, number] }
const ROLL_SEC = 0.6;
const ROLL: readonly RollKey[] = [
  { t: 0, turn: 14, curl: 18, lean: 0, neck: -6, thighs: [-46, -20], knees: [58, 44], left: [0.12, -0.3, 0.3], right: [0.08, -0.2, 0.42] },
  { t: 0.06, turn: 50, curl: 34, lean: -10, neck: 10, thighs: [-78, -30], knees: [66, 34], left: [0.1, -0.16, 0.42], right: [0.0, 0.1, 0.5] },   // the lead hand reaches the floor
  { t: 0.12, turn: 100, curl: 44, lean: -22, neck: 34, thighs: [-92, -62], knees: [56, 26], left: [0.0, -0.2, 0.36], right: [-0.16, -0.1, 0.36] },   // over the arm onto the shoulder
  { t: 0.18, turn: 160, curl: 48, lean: -20, neck: 38, thighs: [-96, -80], knees: [104, 90], left: [-0.06, -0.3, 0.26], right: [-0.14, -0.26, 0.26] },   // across the back
  { t: 0.24, turn: 222, curl: 46, lean: -8, neck: 34, thighs: [-108, -98], knees: [122, 110], left: [-0.04, -0.34, 0.26], right: [-0.06, -0.34, 0.26] },
  { t: 0.30, turn: 284, curl: 40, lean: 4, neck: 24, thighs: [-112, -92], knees: [128, 112], left: [0.0, -0.32, 0.32], right: [0.0, -0.3, 0.34] },   // the seat, the feet coming under
  { t: 0.37, turn: 338, curl: 34, lean: 2, neck: 4, thighs: [-104, -72], knees: [112, 108], left: [0.08, -0.22, 0.4], right: [0.08, -0.2, 0.42] },   // onto the feet, still low
  { t: 0.46, turn: 372, curl: 20, lean: 0, neck: -8, thighs: [-66, -36], knees: [78, 70], left: [0.08, -0.2, 0.34], right: [0.08, -0.2, 0.34] },
  { t: ROLL_SEC, turn: 364, curl: 8, lean: 0, neck: 0, thighs: [-18, -8], knees: [26, 24], left: [0.04, -0.12, 0.32], right: [0.03, -0.15, 0.29] },
];
/** The trunk's axes turned `deg` forward (about the body's left-right line). */
const pitched = ([x, y, z]: readonly [number, number, number], deg: number, side: 1 | -1): [number, number, number] => {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [side * x, y * c - z * s, y * s + z * c];
};
const rollKeys = (hipsY: number, sec: number): PoseKey[] => ROLL.map((k): PoseKey => {
  const chest = k.turn + k.curl;
  return {
    t: (k.t * sec) / ROLL_SEC, hipsY,
    bones: { Hips: [k.turn, 0, k.lean], Spine: [k.curl, 0, 0], Neck: [k.neck, 0, 0], LeftUpLeg: [k.thighs[0], 0, 6], RightUpLeg: [k.thighs[1], 0, -6], LeftLeg: [k.knees[0], 0, 0], RightLeg: [k.knees[1], 0, 0] },
    handsRel: { Left: pitched(k.left, chest, -1), Right: pitched(k.right, chest, 1) },
    poles: { Left: pitched([0.8, -0.4, -0.3], chest, -1), Right: pitched([0.8, -0.4, -0.3], chest, 1) },
  };
});
const buildShoulderRoll = (scene: Scene, sk: Skeleton): AnimationGroup | null => settleOnFloor(buildPoseClip(scene, sk, 'karate_shoulder_roll', ROLL_SEC, rollKeys(-0.3, ROLL_SEC)), sk);
/** The same turn in the air, tucked, about the middle of the body: the dodge of a body that is off the ground. */
const buildAirTuck = (scene: Scene, sk: Skeleton): AnimationGroup | null => buildPoseClip(scene, sk, 'karate_air_tuck', 0.46, rollKeys(0, 0.46));

/** The quick sidestep: off the far leg, the hips low, the trunk over the way it goes, the guard up. `s`: +1 to the body's right, -1 left. */
const buildSideStep = (scene: Scene, sk: Skeleton, s: 1 | -1): AnimationGroup | null => {
  const legs = (lead: [number, number, number], leadKnee: number, push: [number, number, number], pushKnee: number): Record<string, [number, number, number]> => (s > 0
    ? { RightUpLeg: [lead[0], 0, lead[2]], RightLeg: [leadKnee, 0, 0], LeftUpLeg: [push[0], 0, push[2]], LeftLeg: [pushKnee, 0, 0] }
    : { LeftUpLeg: [lead[0], 0, -lead[2]], LeftLeg: [leadKnee, 0, 0], RightUpLeg: [push[0], 0, -push[2]], RightLeg: [pushKnee, 0, 0] });
  const guard = (dx: number, dy: number): PoseKey['hands'] => ({ Left: [-0.16 + dx, 1.32 + dy, 0.28], Right: [0.16 + dx, 1.3 + dy, 0.26] });
  return settleOnFloor(buildPoseClip(scene, sk, s > 0 ? 'karate_side_step_right' : 'karate_side_step_left', 0.36, [
    { t: 0, bones: { Hips: [8, 0, 0], Spine: [10, 0, 0], Neck: [0, 0, 0], ...legs([-26, 0, -6], 40, [-26, 0, 6], 40) }, hands: guard(0, 0), poles: ELBOWS, hipsY: -0.1 },
    { t: 0.07, bones: { Hips: [10, 0, -14 * s], Spine: [12, 0, -8 * s], Neck: [0, 0, 14 * s], ...legs([-44, 0, 26], 62, [-10, 0, 34], 12) }, hands: guard(0.06 * s, -0.04), poles: ELBOWS, hipsY: -0.16 },
    { t: 0.17, bones: { Hips: [12, 0, -8 * s], Spine: [12, 0, -4 * s], Neck: [0, 0, 8 * s], ...legs([-34, 0, -20], 46, [-30, 0, 16], 58) }, hands: guard(0.03 * s, -0.04), poles: ELBOWS, hipsY: -0.16 },
    { t: 0.26, bones: { Hips: [10, 0, 5 * s], Spine: [12, 0, 4 * s], Neck: [0, 0, -4 * s], ...legs([-32, 0, -14], 48, [-30, 0, 6], 46) }, hands: guard(-0.02 * s, -0.02), poles: ELBOWS, hipsY: -0.12 },
    { t: 0.36, ...READY },
  ]), sk);
};
/** The backstep: one hop away with the eyes and the guard still on the foe. */
const buildBackStep = (scene: Scene, sk: Skeleton): AnimationGroup | null => settleOnFloor(buildPoseClip(scene, sk, 'karate_back_step', 0.42, [
  { t: 0, bones: { Hips: [10, 0, 0], Spine: [12, 0, 0], Neck: [-4, 0, 0], LeftUpLeg: [-40, 0, 5], LeftLeg: [50, 0, 0], RightUpLeg: [-14, 0, -5], RightLeg: [44, 0, 0] }, hands: READY_HANDS, poles: ELBOWS, hipsY: -0.1 },
  { t: 0.08, bones: { Hips: [16, 0, 0], Spine: [16, 0, 0], Neck: [-14, 0, 0], LeftUpLeg: [-56, 0, 5], LeftLeg: [22, 0, 0], RightUpLeg: [10, 0, -5], RightLeg: [52, 0, 0] }, hands: { Left: [-0.18, 1.3, 0.36], Right: [0.18, 1.24, 0.3] }, poles: ELBOWS, hipsY: -0.12 },
  { t: 0.2, bones: { Hips: [18, 0, 0], Spine: [18, 0, 0], Neck: [-16, 0, 0], LeftUpLeg: [-58, 0, 5], LeftLeg: [38, 0, 0], RightUpLeg: [-14, 0, -5], RightLeg: [72, 0, 0] }, hands: { Left: [-0.18, 1.26, 0.34], Right: [0.18, 1.2, 0.28] }, poles: ELBOWS, hipsY: -0.18 },
  { t: 0.3, bones: { Hips: [14, 0, 0], Spine: [16, 0, 0], Neck: [-10, 0, 0], LeftUpLeg: [-50, 0, 5], LeftLeg: [54, 0, 0], RightUpLeg: [-22, 0, -5], RightLeg: [66, 0, 0] }, hands: { Left: [-0.17, 1.28, 0.32], Right: [0.17, 1.22, 0.27] }, poles: ELBOWS, hipsY: -0.15 },
  { t: 0.42, ...READY },
]), sk);

/** The shared duck and lean (authored/karate.ts) sink 14 and 12 cm through the floor. The same shapes, laid on it, under names of their own: the
 *  other fight modes keep theirs. */
const laid = (build: Builder, name: string): Builder => (scene, sk) => { const g = build(scene, sk); if (g) g.name = name; return settleOnFloor(g, sk); };

type Builder = (scene: Scene, sk: Skeleton) => AnimationGroup | null;
/** The clips of this file by name (fightBody builds them on an open-world fighter). */
export const FIGHT_MOVE_CLIPS: Readonly<Record<string, Builder>> = {
  karate_dash: buildDash, karate_cast_throw: buildCastThrow, karate_cast_push: buildCastPush, karate_cast_raise: buildCastRaise, karate_cast_hold: buildCastHold,
  karate_ground_roll: laid(buildCombatRoll, 'karate_ground_roll'), karate_ground_lean: laid(buildLeanDodge, 'karate_ground_lean'),
};
/** The dodges' own bodies (combat/dash.ts DODGE_FORMS): built only while `combat.dodgeFormsV1` is on. */
export const DODGE_FORM_CLIPS: Readonly<Record<string, Builder>> = {
  karate_shoulder_roll: buildShoulderRoll, karate_air_tuck: buildAirTuck, karate_back_step: buildBackStep,
  karate_side_step_left: (scene, sk) => buildSideStep(scene, sk, -1), karate_side_step_right: (scene, sk) => buildSideStep(scene, sk, 1),
};
