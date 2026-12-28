// FIGHT MOVES (lane/fight-moves, 2026-12-28): the Adventure fighter's own body shapes, for what the clip library had no shape for: the
// ground dash and the four ways a spell leaves the hands. Pose clips (anim/poseClip): they fit any body. They are not in the spawn's table:
// adventure/combat/fightBody.ts builds them on the bodies that fight in the open world, so no other mode pays for them.
//
// Every cast clip has ONE release moment (fightLook SPELL_POSE.releaseSec): the hands are where the spell leaves on that frame.
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { buildPoseClip, type PoseKey } from '../poseClip';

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

/** The clips of this file by name (fightBody builds them on an open-world fighter). */
export const FIGHT_MOVE_CLIPS: Readonly<Record<string, (scene: Scene, sk: Skeleton) => AnimationGroup | null>> = {
  karate_dash: buildDash, karate_cast_throw: buildCastThrow, karate_cast_push: buildCastPush, karate_cast_raise: buildCastRaise, karate_cast_hold: buildCastHold,
};
