// THE FLYING BODY (lane/travel, 2026-12-28; the owner's film showed one falling pose for every way of flying). Three shapes that read at a
// glance on a phone, original to this game: the hover, the cruise and the bank (a left and a right, mirrored). The movement view lays the
// body along the flight and rolls it (adventure/movement look.poseTiltFor); a clip here only shapes it, upright, in the body's own frame.
//   hover   tall and at ease on the air: one knee up, the other leg long under him, the arms low and open, breathing slowly
//   cruise  an arrow: chest open, chin up to look where he goes, the arms swept back, the legs long with one a little bent
//   bank    the arm on the inside of the turn reaches down and out into it, the other stays swept back, the legs scissor
import type { Scene, Skeleton, AnimationGroup } from '@babylonjs/core';
import { buildPoseClip, type Deg3, type PoseKey } from '../poseClip';

type V3 = [number, number, number];
/** One side's limbs: the arm from its shoulder (reference arm, m), the thigh and the knee (deg). x is outward for both sides. */
export interface Side { hand: V3; thigh: Deg3; knee: number; toe: number }
export interface FlyShape { spine: Deg3; chest?: Deg3; neck: Deg3; left: Side; right: Side; hipsY?: number }

export const flyKey = (t: number, s: FlyShape): PoseKey => ({
  t,
  bones: {
    Hips: [0, 0, 0], Spine: s.spine, Spine2: s.chest ?? [0, 0, 0], Neck: s.neck,
    LeftUpLeg: [s.left.thigh[0], s.left.thigh[1], s.left.thigh[2]], LeftLeg: [s.left.knee, 0, 0], LeftFoot: [s.left.toe, 0, 0],
    RightUpLeg: [s.right.thigh[0], -s.right.thigh[1], -s.right.thigh[2]], RightLeg: [s.right.knee, 0, 0], RightFoot: [s.right.toe, 0, 0],
  },
  handsRel: { Left: [-s.left.hand[0], s.left.hand[1], s.left.hand[2]], Right: [...s.right.hand] },
  poles: { Left: [-0.6, -0.3, -0.7], Right: [0.6, -0.3, -0.7] },
  hipsY: s.hipsY ?? 0,
});
const flip = (d: Deg3): Deg3 => [d[0], -d[1], -d[2]];
/** The same shape seen in a mirror. */
export const mirrored = (s: FlyShape): FlyShape => ({ ...s, spine: flip(s.spine), ...(s.chest ? { chest: flip(s.chest) } : {}), neck: flip(s.neck), left: s.right, right: s.left });
/** Out to `b` and back, so the loop has no seam. */
const loop = (name: string, sec: number, a: FlyShape, b: FlyShape) => (scene: Scene, sk: Skeleton): AnimationGroup | null =>
  buildPoseClip(scene, sk, name, sec, [flyKey(0, a), flyKey(sec / 2, b), flyKey(sec, a)]);

export const HOVER: FlyShape = {
  spine: [-3, 0, 0], neck: [6, 0, 0],
  left: { hand: [0.24, -0.40, 0.14], thigh: [-44, 0, 6], knee: 74, toe: 26 },
  right: { hand: [0.28, -0.38, 0.04], thigh: [-4, 0, 5], knee: 16, toe: 34 },
};
const HOVER_IN: FlyShape = {
  spine: [0, 0, 0], neck: [3, 0, 0], hipsY: -0.05,
  left: { hand: [0.30, -0.34, 0.16], thigh: [-36, 0, 7], knee: 62, toe: 30 },
  right: { hand: [0.33, -0.32, 0.06], thigh: [-10, 0, 6], knee: 26, toe: 30 },
};
export const CRUISE: FlyShape = {
  spine: [-8, 0, 0], chest: [-6, 0, 0], neck: [-34, 0, 0],
  left: { hand: [0.14, -0.46, -0.20], thigh: [10, 0, 2], knee: 8, toe: 42 },
  right: { hand: [0.14, -0.46, -0.20], thigh: [4, 0, 2], knee: 24, toe: 42 },
};
const CRUISE_IN: FlyShape = {
  ...CRUISE, spine: [-10, 0, 0], left: { ...CRUISE.left, hand: [0.17, -0.45, -0.18], thigh: [7, 0, 2], knee: 14 }, right: { ...CRUISE.right, hand: [0.17, -0.45, -0.18], thigh: [8, 0, 2], knee: 16 },
};
/** Turning right (right side down): the right arm out into the turn. */
const BANK_R: FlyShape = {
  spine: [-6, 0, -10], chest: [-4, 10, 0], neck: [-28, 14, 0],
  left: { hand: [0.12, -0.44, -0.24], thigh: [14, 0, 4], knee: 34, toe: 40 },
  right: { hand: [0.44, -0.18, 0.12], thigh: [-8, 0, 4], knee: 12, toe: 42 },
};
const BANK_R_IN: FlyShape = { ...BANK_R, spine: [-8, 0, -12], right: { ...BANK_R.right, hand: [0.45, -0.13, 0.10] }, left: { ...BANK_R.left, knee: 26 } };

export const FLIGHT_CLIPS: readonly [string, (scene: Scene, sk: Skeleton) => AnimationGroup | null][] = [
  ['freerun_fly_hover', loop('freerun_fly_hover', 2.4, HOVER, HOVER_IN)],
  ['freerun_fly_cruise', loop('freerun_fly_cruise', 1.2, CRUISE, CRUISE_IN)],
  ['freerun_fly_bank_right', loop('freerun_fly_bank_right', 1.2, BANK_R, BANK_R_IN)],
  ['freerun_fly_bank_left', loop('freerun_fly_bank_left', 1.2, mirrored(BANK_R), mirrored(BANK_R_IN))],
];
