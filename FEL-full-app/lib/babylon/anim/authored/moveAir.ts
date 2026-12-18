// MOVEMENT DEPTH (2026-12-17, owner: "Not doing sonic flips anywhere, better movement, better jump animations, responsive movement,
// not just 1 speed 1 animation but different intensities") — the runner's gears and the runner's air.
//
// A jog and a sprint with pumping arms; a running take-off off one leg; the way up, the long stride through the middle and the way
// down; a light landing and a heavy one; and the open shapes an air trick holds instead of a somersault. The hands are keyed FROM THE
// SHOULDER (poseClip handsRel), so a leaning chest carries its arms.
import type { Scene, Skeleton, AnimationGroup } from '@babylonjs/core';
import { buildPoseClip, type Deg3, type PoseKey } from '../poseClip';
import { gaitKnees } from '../gait';
import { runArmPose } from '../runArm';

type V3 = [number, number, number];
/** The reference arm's two bones (m): poseClip's REF_ARM_LEN 0.54, split as the hero's is. */
const UPPER = 0.28, FORE = 0.26;

interface Gait { sec: number; thigh: number; kneeBase: number; kneeAmp: number; spine: number; sway: number; bob: number; arm: number; /** The whole swing carried this far forward (deg): a sprint reaches. */ lead: number }
/** [TUNE] A jog is short, upright and loose; a sprint is long, forward and driven. */
export const JOG_GAIT: Gait = { sec: 0.7, thigh: 31, kneeBase: 16, kneeAmp: 24, spine: 5, sway: 3, bob: 0.018, arm: 0, lead: 8 };
export const RUN_GAIT: Gait = { sec: 0.6, thigh: 41, kneeBase: 16, kneeAmp: 33, spine: 9, sway: 4, bob: 0.024, arm: 0.5, lead: 10 };
export const SPRINT_GAIT: Gait = { sec: 0.5, thigh: 50, kneeBase: 16, kneeAmp: 42, spine: 13, sway: 5, bob: 0.028, arm: 1, lead: 13 };

/** One run cycle: the thighs swing, each knee folds as its thigh comes through, and each arm goes with the opposite leg. */
function gaitKeys(g: Gait): PoseKey[] {
  const N = 12, keys: PoseKey[] = [];
  for (let k = 0; k <= N; k++) {
    const phi = (2 * Math.PI * k) / N, s = Math.sin(phi), knee = gaitKnees(phi, g.kneeBase, g.kneeAmp);
    const l = runArmPose(-s, g.arm, UPPER, FORE).hand, r = runArmPose(s, g.arm, UPPER, FORE).hand;
    keys.push({
      t: (g.sec * k) / N,
      bones: {
        Hips: [0, g.sway * 1.2 * s, 0], Spine: [g.spine, 0, 0], Spine2: [0, -g.sway * 1.6 * s, 0], Neck: [-g.spine * 0.5, 0, 0],
        LeftUpLeg: [-g.thigh * s - g.lead, 0, 2], RightUpLeg: [g.thigh * s - g.lead, 0, -2], LeftLeg: [knee.L, 0, 0], RightLeg: [knee.R, 0, 0],
        LeftFoot: [-knee.L * 0.35 + g.thigh * 0.3 * s, 0, 0], RightFoot: [-knee.R * 0.35 - g.thigh * 0.3 * s, 0, 0],
      },
      handsRel: { Left: [-l.x, l.y, l.z], Right: [r.x, r.y, r.z] },
      poles: { Left: [-0.35, -0.2, -1], Right: [0.35, -0.2, -1] },
      hipsY: -g.bob * (1 - Math.cos(2 * phi)) / 2,
    });
  }
  return keys;
}
export const buildJog = (scene: Scene, sk: Skeleton): AnimationGroup | null => buildPoseClip(scene, sk, 'freerun_jog', JOG_GAIT.sec, gaitKeys(JOG_GAIT));
export const buildRun = (scene: Scene, sk: Skeleton): AnimationGroup | null => buildPoseClip(scene, sk, 'freerun_run', RUN_GAIT.sec, gaitKeys(RUN_GAIT));
export const buildSprint = (scene: Scene, sk: Skeleton): AnimationGroup | null => buildPoseClip(scene, sk, 'freerun_sprint', SPRINT_GAIT.sec, gaitKeys(SPRINT_GAIT));

interface Shape { spine: number; neck?: number; twist?: number; legs: { L: Deg3; l: number; R: Deg3; r: number; toe?: number }; left: V3; right: V3; hipsY?: number }
const key = (t: number, s: Shape): PoseKey => ({
  t,
  bones: {
    Hips: [0, 0, 0], Spine: [s.spine, 0, 0], Spine2: [0, s.twist ?? 0, 0], Neck: [s.neck ?? -s.spine * 0.4, 0, 0],
    LeftUpLeg: s.legs.L, LeftLeg: [s.legs.l, 0, 0], RightUpLeg: s.legs.R, RightLeg: [s.legs.r, 0, 0],
    LeftFoot: [s.legs.toe ?? 12, 0, 0], RightFoot: [s.legs.toe ?? 12, 0, 0],
  },
  handsRel: { Left: s.left, Right: s.right },
  poles: { Left: [-0.7, -0.4, -0.6], Right: [0.7, -0.4, -0.6] },
  hipsY: s.hipsY ?? 0,
});
/** A held shape that breathes: out to `b` and back, so the loop has no seam. */
const hold = (name: string, sec: number, a: Shape, b: Shape) => (scene: Scene, sk: Skeleton): AnimationGroup | null =>
  buildPoseClip(scene, sk, name, sec, [key(0, a), key(sec / 2, b), key(sec, a)]);
const shot = (name: string, sec: number, ks: [number, Shape][]) => (scene: Scene, sk: Skeleton): AnimationGroup | null =>
  buildPoseClip(scene, sk, name, sec, ks.map(([t, s]) => key(t, s)));
const breathe = (s: Shape, o: Partial<Shape>): Shape => ({ ...s, ...o });

// ── the air ──────────────────────────────────────────────────────────────────────────────────────
/** On the way up off a run: the lead knee driven, the trail leg still long behind, the opposite arm punched up. */
const RISE: Shape = { spine: 2, legs: { L: [-72, 0, 3], l: 84, R: [22, 0, -3], r: 22, toe: 22 }, left: [-0.14, -0.22, -0.30], right: [0.06, 0.16, 0.38] };
/** Through the middle: a long open stride, the arms spread to balance it. */
const LEAP: Shape = { spine: 8, legs: { L: [-62, 0, 4], l: 34, R: [40, 0, -4], r: 48, toe: 20 }, left: [-0.30, -0.10, -0.26], right: [0.22, 0.02, 0.40] };
/** On the way down: the legs come together under him and reach, the arms out wide and low, the eyes on the floor. */
const FALL: Shape = { spine: 12, neck: 8, legs: { L: [-34, 0, 6], l: 40, R: [-14, 0, -6], r: 34, toe: 6 }, left: [-0.40, 0.04, 0.10], right: [0.40, 0.00, 0.14] };
/** The long drop: the same, wider, the arms circling for balance. */
const DROP: Shape = { spine: 16, neck: 12, legs: { L: [-44, 0, 9], l: 58, R: [-22, 0, -9], r: 52, toe: 4 }, left: [-0.42, 0.18, -0.06], right: [0.40, 0.10, 0.16] };
/** A flying kick at a target: the lead leg straight out, the other folded under, the guard up. */
const KICK: Shape = { spine: -12, neck: 8, legs: { L: [-92, 0, 2], l: 6, R: [-28, 0, -6], r: 96, toe: 0 }, left: [-0.16, -0.02, 0.28], right: [0.18, -0.14, 0.16] };
/** The twist: tall and narrow, the ankles close, the arms wrapped in at the ribs. An upright turn, not a ball. */
const TWIST: Shape = { spine: 2, twist: 14, legs: { L: [-16, 0, -2], l: 22, R: [2, 0, 2], r: 16, toe: 28 }, left: [0.10, -0.16, 0.24], right: [-0.10, -0.22, 0.22] };
/** The star: everything open. */
const STAR: Shape = { spine: -6, legs: { L: [-12, 0, 34], l: 8, R: [-12, 0, -34], r: 8, toe: 24 }, left: [-0.42, 0.26, 0.04], right: [0.42, 0.26, 0.04] };

export const buildRise = hold('freerun_rise', 0.8, RISE, breathe(RISE, { spine: 4, right: [0.06, 0.12, 0.40] }));
export const buildLeap = hold('freerun_leap', 0.9, LEAP, breathe(LEAP, { spine: 10, left: [-0.32, -0.04, -0.24], right: [0.26, -0.04, 0.38] }));
export const buildFall = hold('freerun_fall', 0.8, FALL, breathe(FALL, { left: [-0.40, 0.12, 0.04], right: [0.40, 0.08, 0.06] }));
export const buildDrop = hold('freerun_drop', 0.6, DROP, breathe(DROP, { left: [-0.40, 0.06, 0.18], right: [0.42, 0.20, -0.06] }));
export const buildAirKick = hold('freerun_kick', 0.6, KICK, breathe(KICK, { spine: -14 }));
export const buildTwist = hold('freerun_twist', 0.6, TWIST, breathe(TWIST, { twist: 18 }));
export const buildStar = hold('freerun_star', 0.6, STAR, breathe(STAR, { left: [-0.42, 0.30, 0.02], right: [0.42, 0.30, 0.02] }));

// ── the beats ────────────────────────────────────────────────────────────────────────────────────
/** Off one leg at a run: a short dip on the plant leg, then the knee and the far arm drive up into RISE. */
export const buildTakeoff = shot('freerun_takeoff', 0.26, [
  [0, { spine: 12, legs: { L: [10, 0, 3], l: 62, R: [-20, 0, -3], r: 36, toe: 4 }, left: [-0.16, -0.30, 0.22], right: [0.16, -0.30, -0.26], hipsY: -0.05 }],
  [0.12, { spine: 6, legs: { L: [-48, 0, 3], l: 88, R: [10, 0, -3], r: 12, toe: 24 }, left: [-0.15, -0.32, -0.10], right: [0.12, -0.12, 0.34] }],
  [0.26, RISE],
]);
/** A small jump coming down on the run: a soft knee, no crouch, straight back into the stride. */
export const buildLandLight = shot('freerun_land_light', 0.22, [
  [0, FALL],
  [0.08, { spine: 14, legs: { L: [-36, 0, 4], l: 54, R: [-16, 0, -4], r: 44, toe: -4 }, left: [-0.26, -0.28, 0.12], right: [0.24, -0.30, 0.16], hipsY: -0.07 }],
  [0.22, { spine: 8, legs: { L: [-20, 0, 2], l: 26, R: [4, 0, -2], r: 24, toe: 0 }, left: [-0.14, -0.36, -0.14], right: [0.12, -0.26, 0.24], hipsY: -0.015 }],
]);
/** A big drop: deep into the legs, a hand down to the floor, a beat there, and up. */
export const buildLandHeavy = shot('freerun_land_heavy', 0.62, [
  [0, DROP],
  [0.10, { spine: 34, neck: -18, legs: { L: [-84, 0, 10], l: 118, R: [-58, 0, -12], r: 116, toe: -20 }, left: [-0.34, -0.10, -0.24], right: [0.10, -0.50, 0.12], hipsY: -0.40 }],
  [0.24, { spine: 38, neck: -24, legs: { L: [-92, 0, 10], l: 126, R: [-64, 0, -12], r: 124, toe: -22 }, left: [-0.36, -0.02, -0.22], right: [0.10, -0.51, 0.12], hipsY: -0.45 }],
  [0.62, { spine: 10, legs: { L: [-18, 0, 4], l: 28, R: [-8, 0, -4], r: 24, toe: -4 }, left: [-0.18, -0.42, 0.10], right: [0.18, -0.42, 0.10], hipsY: -0.03 }],
]);

/** Every clip this file adds, by name. */
export const MOVE_AIR_CLIPS: readonly [string, (scene: Scene, sk: Skeleton) => AnimationGroup | null][] = [
  ['freerun_jog', buildJog], ['freerun_run', buildRun], ['freerun_sprint', buildSprint], ['freerun_takeoff', buildTakeoff], ['freerun_rise', buildRise],
  ['freerun_leap', buildLeap], ['freerun_fall', buildFall], ['freerun_drop', buildDrop], ['freerun_kick', buildAirKick],
  ['freerun_twist', buildTwist], ['freerun_star', buildStar], ['freerun_land_light', buildLandLight], ['freerun_land_heavy', buildLandHeavy],
];
