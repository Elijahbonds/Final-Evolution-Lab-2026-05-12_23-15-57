// The fourth batch of approved exercises that had no demo (lane/workout-moves, 2026-12-29): the glute-ham raise, the bodyweight triceps press, three
// foam-roller spots, two more on the exercise ball, the decline bench's pullover and press-to-skull-crusher, the high-bench curl and a few holds and
// stretches. (The jerk balance is in exerciseOly.ts, the depth jump in exerciseSignature.ts.) Same conventions as exerciseGymMore.ts.
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { REF_HIPS_Y, REF_HIP_JOINT_Y } from '../poseClip';
import { ANKLE, SEAT_Y, SEATED, STANCE, STAND, both, bothDir, rep, type ExKey, type Pair, type V3 } from './exerciseKit';
import { run, at } from './exerciseBody';
import { SIDE, SUPINE, mirror, turn } from './exerciseFloor';
import { dip } from './exerciseProps';
import { decl } from './exerciseVariants';

type Pose = Omit<ExKey, 't'>;
type Builder = (scene: Scene, sk: Skeleton) => AnimationGroup | null;
const DROP = REF_HIPS_Y - REF_HIP_JOINT_Y, RAD = Math.PI / 180;
/** start → end range → start: seconds there, held, back, rested */
const two = (name: string, a: Pose, b: Pose, [go, hold, back, rest]: readonly [number, number, number, number]): [string, Builder] =>
  [name, (scene, sk) => run(scene, sk, name, go + hold + back + rest, [at(a, 0, true), at(b, go, true), at(b, go + hold, true), at(a, go + hold + back, true)], true)];
/** the hip joints at (y, z) with the trunk leaning `deg` forward (−90 is flat on the back) */
const hipAt = (y: number, z: number, deg: number): { hipsY: number; hipsZ: number } => ({ hipsY: y + DROP * Math.cos(deg * RAD) - REF_HIPS_Y, hipsZ: z + DROP * Math.sin(deg * RAD) - 0.011 });
const CROSSED: Pose = { rel: { Left: [0.20, -0.14, 0.17], Right: [-0.20, -0.14, 0.17] }, poles: bothDir(1, -0.5, 0.2) };
const pair = (x: number, y: number, z: number): Pair => ({ Left: [-x, y, z], Right: [x, y, z] });

/** Knees on the pad, ankles held: one straight line from the knees to the head, from level with the floor up to tall, and slowly back. */
const hamRaise = (deg: number): Pose => ({
  bones: { Hips: [deg, 0, 0], Spine: [0, 0, 0], Neck: [-deg * 0.12, 0, 0], LeftFoot: [30, 0, 0], RightFoot: [30, 0, 0] }, feet: both(0.11, 0.57, -0.42), kneePoles: bothDir(0, -0.4, 1),
  rel: { Left: [0.20, -0.14 * Math.cos(deg * RAD) - 0.17 * Math.sin(deg * RAD), 0.17 * Math.cos(deg * RAD) - 0.14 * Math.sin(deg * RAD)], Right: [-0.20, -0.14 * Math.cos(deg * RAD) - 0.17 * Math.sin(deg * RAD), 0.17 * Math.cos(deg * RAD) - 0.14 * Math.sin(deg * RAD)] },
  poles: bothDir(1, -0.5, 0), ...hipAt(0.57 + 0.422 * Math.cos(deg * RAD), 0.422 * Math.sin(deg * RAD), deg),
});
const HAM: readonly [number, number, boolean?][] = [[88, 0, true], [62, 0.55], [32, 1.0], [4, 1.5, true], [4, 1.8, true], [32, 2.5], [62, 3.1], [88, 3.8, true]];
/** Hands on a waist-high bar, the body one straight line leaning on it: the elbows fold until the forehead nears the bar, and press back out. */
const barLean = (deg: number, poles: Pair): Pose => ({
  bones: { Hips: [deg, 0, 0], Spine: [0, 0, 0], Neck: [-deg * 0.2, 0, 0], LeftFoot: [deg * 0.5, 0, 0], RightFoot: [deg * 0.5, 0, 0] }, feet: both(0.12, ANKLE + 0.05, -0.55), kneePoles: bothDir(0, 0, 1),
  handsAt: both(0.16, 0.95, 0.70), poles, ...hipAt(ANKLE + 0.05 + 0.84 * Math.cos(deg * RAD), -0.55 + 0.84 * Math.sin(deg * RAD), deg),
});

// ── the foam roller ──────────────────────────────────────────────────────────────────────────────────────────────────
/** On the hands, the shins on the roller: the knees come in under the hips and slide back, so it rolls from under the knee to the ankle. */
const shins = (u: number): Pose => {
  const kz = -0.12 + 0.13 * u;
  return { bones: { Hips: [94, 0, 0], Spine: [0, 0, 0], Neck: [-40, 0, 0], LeftFoot: [60, 0, 0], RightFoot: [60, 0, 0] }, feet: both(0.11, 0.18, kz - 0.42), kneePoles: bothDir(0, -1, 0.4), handsAt: both(0.18, 0.06, 0.47), poles: bothDir(0.6, 0.2, -0.5), ...hipAt(0.605, kz, 94) };
};
/** Seated, one foot on the roller: it rolls from the heel to the ball of the foot and back. */
const sole = (u: number): Pose => ({ ...SEATED, bones: { ...SEATED.bones, RightFoot: [6 * u, 0, 0] }, feet: { Left: [-0.19, ANKLE, 0.48], Right: [0.17, 0.13 + ANKLE, 0.36 + 0.11 * u] }, handsAt: both(0.20, 0.58, 0.34), poles: bothDir(0.7, -0.4, -0.5), hipsY: SEAT_Y });
/** On the back, the roller under the neck: the head turns slowly to one side and the other. */
const neckTurn = (deg: number): Pose => ({ ...SUPINE, bones: { ...SUPINE.bones, Neck: [-4, deg, 0] } });

// ── the exercise ball ────────────────────────────────────────────────────────────────────────────────────────────────
/** Kneeling behind the ball, the chest over it and the arms round it, breathing: the back rounds a little more on each breath out. */
const hug = (u: number): Pose => ({ bones: { Hips: [42 + 3 * u, 0, 0], Spine: [2 + 6 * u, 0, 0], Neck: [6 + 10 * u, 0, 0], LeftFoot: [60, 0, 0], RightFoot: [60, 0, 0] }, feet: both(0.15, 0.09, -0.44), kneePoles: bothDir(0.1, -1, 0.3), handsAt: both(0.28, 0.44, 0.55), poles: bothDir(1, 0, 0.1), ...hipAt(0.47, 0, 42) });
/** Hips over the ball, the toes on the floor: the trunk lowers round the ball and lifts to one straight line. */
const ballBack = (deg: number): Pose => {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  return { bones: { Hips: [deg, 0, 0], Spine: [0, 0, 0], Neck: [-10, 0, 0], LeftFoot: [-10, 0, 0], RightFoot: [-10, 0, 0] }, feet: both(0.17, 0.13, -0.62), kneePoles: bothDir(0, -0.4, 1), rel: { Left: [0.18, -0.12 * c - 0.18 * s, 0.18 * c - 0.12 * s], Right: [-0.18, -0.12 * c - 0.18 * s, 0.18 * c - 0.12 * s] }, poles: bothDir(1, -0.4, 0), ...hipAt(0.655, 0.02, deg) };
};

// ── benches ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** On the decline bench, the wide-held bar goes from over the chest back past the head on long arms, and returns. */
const overHead = (deg: number): Pose => decl(pair(0.12, 0.52 * Math.cos(deg * RAD), 0.03 - 0.52 * Math.sin(deg * RAD)), bothDir(1, -0.1, 0.4));
const closeUp = decl(pair(-0.03, 0.53, 0.02), bothDir(0.3, 0, 0.8)), closeLow = decl(pair(0.0, 0.16, 0.13), bothDir(0.5, -0.8, 0.4)), skull = decl(pair(-0.04, 0.24, -0.24), bothDir(0.15, 1, 0.3));
const pressSkull: Builder = (scene, sk) => run(scene, sk, 'ex_decline_press_skull', 4.4, [at(closeUp, 0, true), at(closeLow, 0.9, true), at(closeLow, 1.05, true), at(closeUp, 1.85, true), at(closeUp, 2.05, true), at(skull, 2.95, true), at(skull, 3.1, true), at(closeUp, 4.0, true)], true);
/** Face down along a high bench, the arms hanging off it: the curl. */
const highBench = (rel: Pair, poles: Pair): Pose => ({ bones: { Hips: [88, 0, 0], Spine: [0, 0, 0], Neck: [-12, 0, 0], LeftFoot: [50, 0, 0], RightFoot: [50, 0, 0], LeftUpLeg: [0, 0, 2], RightUpLeg: [0, 0, -2] }, rel, poles, ...hipAt(0.98, 0, 88) });

// ── holds, stretches, the throw ──────────────────────────────────────────────────────────────────────────────────────
/** Tall, the hands on the hips: a long breath out, the waist drawn in and held, and a breath back in. */
const drawIn = (u: number): Pose => ({ bones: { ...STAND, Spine: [2 * u, 0, 0], Spine1: [1.5 - 3 * u, 0, 0] }, feet: STANCE, rel: { Left: [-0.02, -0.40, 0.07], Right: [0.02, -0.40, 0.07] }, poles: bothDir(1, 0, -0.4), hipsY: 0 });
/** Sitting with the knees bent and the hands on the floor behind: the hips slide forward away from them. */
const slideOut = (u: number): Pose => ({ bones: { Hips: [-18 - 6 * u, 0, 0], Spine: [2, 0, 0], Neck: [8 + 6 * u, 0, 0] }, feet: both(0.16, ANKLE, 0.50), kneePoles: bothDir(0.1, 1, 0.3), handsAt: both(0.21, 0.055, -0.20), poles: bothDir(0.3, 0, -1), ...hipAt(0.105, 0.06 * u, -18 - 6 * u) });
/** On the back, the ball from the floor behind the head thrown up and forward in one quick move; the arms go back slowly. */
const lieThrow: Builder = (scene, sk) => {
  const p = (deg: number, l = 0.52): Pose => { const v: V3 = [0.09, l * Math.sin(deg * RAD) + 0.02, -l * Math.cos(deg * RAD)]; return { ...SUPINE, hands: undefined, rel: { Left: v, Right: [-v[0], v[1], v[2]] }, poles: bothDir(0.8, 0.4, 0.3) }; };
  return run(scene, sk, 'ex_supine_throw', 2.8, [at(p(6), 0, true), at(p(6), 0.4, true), at(p(58, 0.46), 0.56), at(p(112), 0.74, true), at(p(112), 1.1, true), at(p(58, 0.46), 1.7), at(p(6), 2.3, true)], true);
};

// ── the last ones a loop can honestly show (the fifth batch) ─────────────────────────────────────────────────────────
/** On the back, the soles together: the knees ease out toward the floor, wait, and come back a little. */
const soles = (u: number): Pose => ({ ...SUPINE, feet: both(0.06, 0.075, 0.40), kneePoles: bothDir(1, 0.75 - 0.55 * u, 0.1) });
/** On the side, the knees bent: the top arm goes from along the body up and over to long past the head. */
const sideReach: Builder = (scene, sk) => {
  const p = (h: V3, pole: V3): Pose => turn({ ...SIDE, hands: { ...SIDE.hands, Left: h }, poles: { ...SIDE.poles, Left: pole } });
  const a = p([0.12, 0.36, 0.08], [-0.3, 0.2, 1]), m = p([0.08, 0.84, -0.42], [0.3, 0.2, 1]), b = p([0.05, 0.26, -0.98], [0.2, 1, 0.3]);
  return run(scene, sk, 'ex_side_floor_reach', 6.0, [at(a, 0, true), at(m, 0.8), at(b, 1.6, true), at(b, 4.0, true), at(m, 4.8), at(a, 5.6, true)], true);
};
/** Face down over the ball, the hands on the floor: the straight legs float up level with the trunk, balance there, and lower. */
const ballFloat = (u: number): Pose => ({ bones: { Hips: [88, 0, 0], Spine: [0, 0, 0], Neck: [-14, 0, 0], LeftFoot: [58 - 16 * u, 0, 0], RightFoot: [58 - 16 * u, 0, 0] }, feet: both(0.13, 0.175 + 0.375 * u, -0.69 - 0.125 * u), kneePoles: bothDir(0, -0.4, 1), handsAt: both(0.21, 0.055, 0.50), poles: bothDir(0.6, 0.2, -0.5), ...hipAt(0.575, 0.0, 88) });
/** On hands and knees with one hand out on the ball: the chest sinks toward the floor and comes back. */
const ballChest = (u: number): Pose => ({ bones: { Hips: [88 + 9 * u, 0, 0], Spine: [0, 0, 0], Neck: [-30, 0, 0], LeftFoot: [60, 0, 0], RightFoot: [60, 0, 0] }, feet: both(0.13, 0.09, -0.42), kneePoles: bothDir(0.1, -1, 0.3), handsAt: { Left: [-0.21, 0.055, 0.47], Right: [0.62, 0.56, 0.50] }, poles: { Left: [-0.7, 0.2, -0.5], Right: [0.1, -0.2, -1] }, ...hipAt(0.505, 0, 88) });
/** Tall, both hands out in front holding the ball: the trunk turns to one side and the other, the arms going with it. */
const ballTurn = (s: number): Pose => {
  const r = 40 * s * RAD, w = (x: number): V3 => [x * Math.cos(r) + 0.44 * Math.sin(r), -0.12, -x * Math.sin(r) + 0.44 * Math.cos(r)];
  return { bones: { ...STAND, Spine: [2, 22 * s, 0], Spine1: [0, 18 * s, 0], Neck: [0, 4 * s, 0] }, feet: both(0.19, ANKLE, 0.06), rel: { Left: w(-0.02), Right: w(0.02) }, poles: bothDir(0.6, -1, 0), hipsY: -0.02 };
};
const ballTwist: Builder = (scene, sk) => run(scene, sk, 'ex_ball_twist', 4.0, [at(ballTurn(0), 0), at(ballTurn(1), 0.8, true), at(ballTurn(1), 1.1, true), at(ballTurn(0), 2.0), at(ballTurn(-1), 2.8, true), at(ballTurn(-1), 3.1, true)], true);
/** The long hammer from over one shoulder, over the top and down in front as the hips fold; then from the other shoulder. */
const sledge: Builder = (scene, sk) => {
  const legs: Pose = { feet: both(0.24, ANKLE, 0.04), kneePoles: bothDir(0.4, 0, 1) };
  const high: Pose = { ...legs, bones: { ...STAND, Hips: [-2, 0, 0], Spine: [0, 16, 0] }, rel: { Left: [0.30, 0.10, 0.20], Right: [-0.02, 0.26, 0.04] }, poles: { Left: [-0.6, -0.8, 0.4], Right: [1, -0.4, -0.2] }, hipsY: -0.02 };
  const over: Pose = { ...legs, bones: { ...STAND, Hips: [6, 0, 0], Spine: [2, 0, 0] }, rel: { Left: [0.12, 0.44, 0.20], Right: [-0.12, 0.44, 0.20] }, poles: bothDir(1, 0, 0.2), hipsY: -0.02 };
  const hit: Pose = { ...legs, bones: { Hips: [44, 0, 0], Spine: [10, 0, 0], Neck: [-20, 0, 0] }, rel: { Left: [0.13, -0.38, 0.33], Right: [-0.13, -0.38, 0.33] }, poles: bothDir(1, -0.2, -0.4), hipsY: -0.16, hipsZ: -0.10 };
  const up: Pose = { ...legs, bones: { Hips: [18, 0, 0], Spine: [4, 0, 0], Neck: [-8, 0, 0] }, rel: { Left: [0.13, -0.20, 0.38], Right: [-0.13, -0.20, 0.38] }, poles: bothDir(1, -0.4, 0), hipsY: -0.06 }, far = mirror(high);
  return run(scene, sk, 'ex_sledge_swing', 5.2, [at(high, 0, true), at(over, 0.34), at(hit, 0.64, true), at(hit, 0.95, true), at(up, 1.5), at(far, 2.3, true), at(far, 2.6, true), at(over, 2.94), at(hit, 3.24, true), at(hit, 3.55, true), at(up, 4.1), at(high, 4.9, true)], true);
};
/** Low and leaning forward, gliding from one leg to the other: the free leg pushes out long to the side, the opposite arm swings through. */
const skate: Builder = (scene, sk) => {
  const left: Pose = { bones: { Hips: [40, 0, 0], Spine: [4, 0, 0], Neck: [-24, 0, 0] }, feet: { Left: [-0.17, ANKLE, 0.10], Right: [0.60, ANKLE + 0.04, -0.12] }, kneePoles: { Left: [-0.1, 0, 1], Right: [0.4, 0, 1] }, rel: { Left: [-0.06, -0.38, -0.32], Right: [-0.16, -0.34, 0.34] }, poles: bothDir(0.6, -0.2, -0.6), hipsX: -0.13, hipsY: -0.24, hipsZ: -0.12 };
  const mid: Pose = { ...left, feet: both(0.17, ANKLE, 0.10), rel: both(0.06, -0.50, 0.02), kneePoles: bothDir(0.1, 0, 1), hipsX: 0 };
  return run(scene, sk, 'ex_skate_stride', 2.6, [at(left, 0, true), at(left, 0.25, true), at(mid, 0.8), at(mirror(left), 1.3, true), at(mirror(left), 1.55, true), at(mid, 2.1)], true);
};

export const GYM_REST_BUILDERS: readonly [string, Builder][] = [
  ['ex_glute_ham_raise', (scene, sk) => run(scene, sk, 'ex_glute_ham_raise', 4.1, HAM.map(([d, t, h]) => at(hamRaise(d), t, h)), true)],
  ['ex_bar_triceps', (scene, sk) => rep(scene, sk, 'ex_bar_triceps', barLean(38, bothDir(0.1, -1, -0.2)), barLean(48, bothDir(0.1, -1, -0.2)), 1.0, 0.2, 0.8, 0.4, { pivot: true })],
  two('ex_shin_smr', shins(0), shins(1), [1.6, 0.1, 1.6, 0.1]), two('ex_foot_smr', sole(0), sole(1), [1.4, 0.1, 1.4, 0.1]),
  ['ex_neck_smr', (scene, sk) => run(scene, sk, 'ex_neck_smr', 6.4, [at(neckTurn(0), 0, true), at(neckTurn(34), 1.4, true), at(neckTurn(34), 1.8, true), at(neckTurn(0), 3.2, true), at(neckTurn(-34), 4.6, true), at(neckTurn(-34), 5.0, true)], true)],
  two('ex_hug_ball', hug(0), hug(1), [2.0, 0.6, 2.0, 0.4]), two('ex_ball_back_ext', ballBack(112), ballBack(66), [1.0, 0.5, 1.3, 0.3]),
  two('ex_decline_pullover', overHead(0), overHead(74), [1.2, 0.2, 1.1, 0.4]), ['ex_decline_press_skull', pressSkull],
  two('ex_high_bench_curl', highBench(both(0.05, -0.53, 0.0), bothDir(0.2, 0, -1)), highBench(both(0.03, -0.24, 0.18), bothDir(0.2, -1, -0.2)), [0.8, 0.2, 1.0, 0.3]),
  two('ex_stomach_vacuum', drawIn(0), drawIn(1), [1.6, 2.4, 1.4, 0.6]), two('ex_seat_biceps_stretch', slideOut(0), slideOut(1), [1.6, 1.8, 1.4, 0.4]), ['ex_supine_throw', lieThrow],
  two('ex_supine_butterfly', soles(0), soles(1), [1.4, 2.4, 1.2, 0.4]), ['ex_side_floor_reach', sideReach], ['ex_ring_dip', (scene, sk) => dip(scene, sk, 'ex_ring_dip', false)],
  ['ex_ball_float', (scene, sk) => run(scene, sk, 'ex_ball_float', 4.2, [at(ballFloat(0), 0, true), at(ballFloat(0.45), 0.5), at(ballFloat(1), 1.1, true), at(ballFloat(1), 2.7, true), at(ballFloat(0.45), 3.3), at(ballFloat(0), 3.8, true)], true)], two('ex_ball_chest_stretch', ballChest(0), ballChest(1), [1.4, 2.2, 1.4, 0.4]), ['ex_ball_twist', ballTwist], ['ex_sledge_swing', sledge], ['ex_skate_stride', skate],
];
