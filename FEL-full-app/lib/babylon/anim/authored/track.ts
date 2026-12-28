// THE TRACK (ANIM-WIRING, 2026-12-28): what a sprinter does that is not running. The straight has starting blocks, a starter and a gun,
// and both runners stood upright over the blocks until GO; "DIP!" was a word at the tape. Three shapes, solved like every authored clip:
//   track_marks  on your marks: the rear knee at the ground, the hands behind the line (a held loop, a slow breath)
//   track_set    set: the hips over the shoulders, the weight on the hands
//   track_stumble  two taps on one side: the trunk pitches, the arms go out, one long catching step (a one-shot)
//   track_dip    the dip at the tape: the chest thrown forward and down, both arms flung back, out of a running stride (a one-shot)
// The feet sit where racing/sprintDressing puts the pads (0.27 m and 0.62 m behind the line).
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { buildPoseClip } from '../poseClip';

type Deg3 = [number, number, number]; type V3 = [number, number, number];
export const TRACK_DIP_SEC = 0.45, TRACK_STUMBLE_SEC = 0.5;

const crouch = (hips: number, spine: number, neck: number, front: number, frontKnee: number, rear: number, rearKnee: number): Record<string, Deg3> => ({
  Hips: [hips, 0, 0], Spine: [spine, 0, 0], Neck: [neck, 0, 0],
  LeftUpLeg: [front, 0, 3], LeftLeg: [frontKnee, 0, 0], RightUpLeg: [rear, 0, -3], RightLeg: [rearKnee, 0, 0], LeftFoot: [-18, 0, 0], RightFoot: [-26, 0, 0],
});
const LINE = { Left: [-0.24, 0.09, 0.44] as V3, Right: [0.24, 0.09, 0.44] as V3 };
const BACK = { Left: [-0.6, 0.4, -0.6] as V3, Right: [0.6, 0.4, -0.6] as V3 };

export function buildTrackMarks(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const key = (t: number, d: number) => ({ t, bones: crouch(50, 27 + d, -20, -90, 123, -34, 80), hands: LINE, poles: BACK, hipsY: -0.47 });
  return buildPoseClip(scene, sk, 'track_marks', 1.6, [key(0, 0), key(0.8, 3), key(1.6, 0)]);
}
export function buildTrackSet(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const key = (t: number, d: number) => ({ t, bones: crouch(56, 41 + d, -28, -92, 105, -46, 77), hands: LINE, poles: BACK, hipsY: -0.36 });
  return buildPoseClip(scene, sk, 'track_set', 1.2, [key(0, 0), key(0.6, 1.5), key(1.2, 0)]);
}
const legs = (l: number, lk: number, r: number, rk: number): Record<string, Deg3> => ({ LeftUpLeg: [l, 0, 2], LeftLeg: [lk, 0, 0], RightUpLeg: [r, 0, -2], RightLeg: [rk, 0, 0] });
export function buildTrackStumble(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const out = { Left: [-0.9, 0.2, -0.3] as V3, Right: [0.9, 0.2, -0.3] as V3 };
  return buildPoseClip(scene, sk, 'track_stumble', TRACK_STUMBLE_SEC, [
    { t: 0,    bones: { Hips: [0, 0, 0], Spine: [12, 0, 0], Neck: [-4, 0, 0], ...legs(-46, 60, 10, 40) }, hands: { Left: [-0.24, 0.98, -0.12], Right: [0.24, 1.16, 0.26] }, hipsY: -0.03 },
    { t: 0.14, bones: { Hips: [10, 0, 0], Spine: [36, 8, 0], Neck: [-18, 0, 0], ...legs(-34, 84, -8, 52) }, hands: { Left: [-0.62, 1.16, 0.18], Right: [0.58, 1.02, 0.30] }, poles: out, hipsY: -0.12 },
    { t: 0.3,  bones: { Hips: [6, 0, 0], Spine: [30, -6, 0], Neck: [-16, 0, 0], ...legs(8, 40, -62, 58) }, hands: { Left: [-0.58, 1.00, 0.10], Right: [0.62, 1.20, 0.12] }, poles: out, hipsY: -0.12, hold: true },
    { t: TRACK_STUMBLE_SEC, bones: { Hips: [0, 0, 0], Spine: [12, 0, 0], Neck: [-4, 0, 0], ...legs(-44, 58, 10, 42) }, hands: { Left: [-0.24, 0.98, -0.12], Right: [0.24, 1.16, 0.26] }, hipsY: -0.03 },
  ]);
}
export function buildTrackDip(scene: Scene, sk: Skeleton): AnimationGroup | null {
  return buildPoseClip(scene, sk, 'track_dip', TRACK_DIP_SEC, [
    { t: 0,    bones: { Hips: [0, 0, 0], Spine: [10, 0, 0], Neck: [-4, 0, 0], ...legs(-48, 62, 14, 40) }, hands: { Left: [-0.24, 0.98, -0.14], Right: [0.22, 1.18, 0.28] }, hipsY: -0.03 },
    { t: 0.15, bones: { Hips: [12, 0, 0], Spine: [44, 0, 0], Neck: [-10, 0, 0], ...legs(-52, 30, 6, 26) }, hands: { Left: [-0.40, 1.02, -0.42], Right: [0.40, 1.02, -0.42] }, poles: { Left: [-0.7, 0.3, 0.2], Right: [0.7, 0.3, 0.2] }, hipsY: -0.08, hold: true },
    { t: 0.28, bones: { Hips: [10, 0, 0], Spine: [40, 0, 0], Neck: [-12, 0, 0], ...legs(-20, 24, -30, 60) }, hands: { Left: [-0.42, 0.98, -0.38], Right: [0.42, 0.98, -0.38] }, poles: { Left: [-0.7, 0.3, 0.2], Right: [0.7, 0.3, 0.2] }, hipsY: -0.07 },
    { t: TRACK_DIP_SEC, bones: { Hips: [0, 0, 0], Spine: [12, 0, 0], Neck: [-4, 0, 0], ...legs(8, 44, -46, 58) }, hands: { Left: [-0.22, 1.16, 0.24], Right: [0.24, 0.98, -0.12] }, hipsY: -0.03 },
  ]);
}
