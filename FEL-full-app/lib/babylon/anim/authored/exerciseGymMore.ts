// The third batch of approved exercises that had no demo (lane/workout-moves, 2026-12-29): the exercise ball, the two bikes and the rower, and the common
// gym lifts still missing: the dip machine, the reverse pec deck, the one-hand hang and chin-up, the Jefferson squat, the wide-elbow row, the plate neck
// work, the donkey calf raise, the reverse hyperextension. Same conventions as exercise.ts (targets in the FINAL frame, `rel` from the posed shoulder);
// what a loop sits, lies or pushes on is drawn (lib/library/demo.ts PROP_SHAPES). Widely taught standards only.
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { REF_HIPS_Y, REF_HIP_JOINT_Y } from '../poseClip';
import { ANKLE, HANG_POLES, SEAT_Y, SEATED, STANCE, STAND, both, bothDir, lie, loop, rep, type Deg3, type ExKey, type Pair, type V3 } from './exerciseKit';
import { run, at } from './exerciseBody';
import { LIE_BACK, SUPINE } from './exerciseFloor';
import { BAR_BACK } from './exerciseStrength';
import { BAR_Y, DECLINE_LOW, DECLINE_TOP, pistol, pushVariant } from './exerciseProps';

type Pose = Omit<ExKey, 't'>;
type Builder = (scene: Scene, sk: Skeleton) => AnimationGroup | null;
const DROP = REF_HIPS_Y - REF_HIP_JOINT_Y, RAD = Math.PI / 180;
/** start → end range → start: seconds there, held, back, rested */
const two = (name: string, a: Pose, b: Pose, [go, hold, back, rest]: readonly [number, number, number, number]): [string, Builder] =>
  [name, (scene, sk) => run(scene, sk, name, go + hold + back + rest, [at(a, 0, true), at(b, go, true), at(b, go + hold, true), at(a, go + hold + back, true)], true)];
/** the hip joints at (y, z) with the trunk leaning `deg` forward (−90 is flat on the back) */
const hipAt = (y: number, z: number, deg: number): { hipsY: number; hipsZ: number } => ({ hipsY: y + DROP * Math.cos(deg * RAD) - REF_HIPS_Y, hipsZ: z + DROP * Math.sin(deg * RAD) - 0.011 });
const CROSSED: Pose = { rel: { Left: [0.16, 0.12, 0.10], Right: [-0.16, 0.12, 0.10] }, poles: bothDir(1, 0.3, 0) };

// ── the exercise ball ────────────────────────────────────────────────────────────────────────────────────────────────
/** The low back over the top of the ball, the feet flat: the ribs curl up toward the hips and lower back over the ball. */
const ballCrunch = (u: number): Pose => ({
  bones: { Hips: [-90 + 4 * u, 0, 0], Spine: [-8 + 26 * u, 0, 0], Spine1: [-6 + 20 * u, 0, 0], Neck: [12 + 2 * u, 0, 0] }, feet: both(0.17, ANKLE, 0.44), kneePoles: bothDir(0.1, 1, 0.6),
  rel: { Left: [0.12, 0.17, 0.10], Right: [-0.12, 0.17, 0.10] }, poles: bothDir(1, 0.3, 0), ...hipAt(0.61, 0.03, -90),
});
/** On the floor, the calves resting on the ball: the crunch. */
const legsOnBall = (u: number): Pose => ({
  bones: { Hips: [-84 + 4 * u, 0, 0], Spine: [18 * u, 0, 0], Spine1: [14 * u, 0, 0], Neck: [10 + 4 * u, 0, 0], LeftFoot: [10, 0, 0], RightFoot: [10, 0, 0] }, feet: both(0.12, 0.545, 0.44), kneePoles: bothDir(0.05, 1, -0.2),
  rel: { Left: [0.16, 0.20, 0.0], Right: [-0.16, 0.20, 0.0] }, poles: bothDir(1, 0, 0), hipsY: -0.82,
});
/** The shoulders on the ball, the feet flat: the hips sink and drive up until knees, hips and shoulders are one line. */
const ballBridge = (deg: number): Pose => {
  const sy = 0.60, sz = -0.47;
  return { bones: { Hips: [deg, 0, 0], Spine: [0, 0, 0], Neck: [8, 0, 0] }, feet: both(0.15, ANKLE, 0.42), kneePoles: bothDir(0.1, 1, 0.4), ...CROSSED, ...hipAt(sy - 0.49 * Math.cos(deg * RAD), sz - 0.49 * Math.sin(deg * RAD), deg) };
};

// ── the bikes and the rower ──────────────────────────────────────────────────────────────────────────────────────────
/** One turn of the pedals in 12 keys: each ankle on its circle, half a turn apart, the rest of the body still. */
function pedal(name: string, body: Pose, c: { y: number; z: number; r: number; x: number }, foot: (a: number) => number, knees: Pair): Builder {
  const N = 12, TURN = 0.9;
  const key = (i: number): ExKey => {
    const a = (2 * Math.PI * i) / N, P = (p: number): V3 => [0, c.y + c.r * Math.cos(p), c.z + c.r * Math.sin(p)], R = P(a), L = P(a + Math.PI);
    return { ...body, t: (TURN * i) / N, bones: { ...body.bones, RightFoot: [foot(a), 0, 0], LeftFoot: [foot(a + Math.PI), 0, 0] }, feet: { Left: [-c.x, L[1], L[2]], Right: [c.x, R[1], R[2]] }, kneePoles: knees };
  };
  return (scene, sk) => loop(scene, sk, name, TURN * 2, Array.from({ length: N * 2 }, (_, i) => ({ ...key(i % N), t: (TURN * i) / N })), { free: ['feet'] });
}
const UPRIGHT_BIKE: Pose = { bones: { Hips: [28, 0, 0], Spine: [4, 0, 0], Neck: [-24, 0, 0] }, handsAt: both(0.18, 1.13, 0.50), poles: bothDir(0.5, -1, -0.2), ...hipAt(1.01, -0.08, 28) };
const RECUMBENT: Pose = { bones: { Hips: [-22, 0, 0], Spine: [2, 0, 0], Neck: [12, 0, 0] }, handsAt: both(0.29, 0.55, -0.02), poles: bothDir(0.6, 0, -1), ...hipAt(0.54, -0.04, -22) };
/** The rower: from the knees up and the arms long, the legs push, then the trunk leans back, then the handle comes to the ribs; and back in the other
 *  order: the arms, the trunk, the knees. */
const rower: Builder = (scene, sk) => {
  const p = (hz: number, lean: number, pull: number): Pose => ({
    bones: { Hips: [lean, 0, 0], Spine: [2, 0, 0], Neck: [-lean * 0.5, 0, 0], LeftFoot: [-10, 0, 0], RightFoot: [-10, 0, 0] }, feet: both(0.10, 0.24, 0.66), kneePoles: bothDir(0.05, 1, 0.3),
    rel: { Left: [0.05 - 0.02 * pull, -0.05 - 0.23 * pull, 0.53 - 0.37 * pull], Right: [-0.05 + 0.02 * pull, -0.05 - 0.23 * pull, 0.53 - 0.37 * pull] }, poles: bothDir(0.4, -0.6 - 0.2 * pull, -0.5 * pull), ...hipAt(0.40, hz, lean),
  });
  const caught = p(0.20, 24, 0), pushed = p(-0.10, 14, 0), back = p(-0.13, -18, 0.25), done = p(-0.13, -22, 1);
  return run(scene, sk, 'ex_row_machine', 2.6, [at(caught, 0, true), at(p(0.05, 21, 0), 0.3), at(pushed, 0.55), at(back, 0.8), at(done, 1.0, true), at(done, 1.1, true), at(p(-0.13, -16, 0), 1.4), at(p(-0.12, 16, 0), 1.75), at(p(0.05, 22, 0), 2.15), at(caught, 2.5, true)], true);
};

// ── machines and the bar ─────────────────────────────────────────────────────────────────────────────────────────────
/** The arms open level with the shoulders, on the arc round them: 0 straight ahead, 90 straight out. */
const openArms = (deg: number): Pose => { const r = deg * RAD, z = 0.52 * Math.cos(r), x = 0.52 * Math.sin(r) - 0.06 * Math.cos(r); return { ...SEATED, bones: { ...SEATED.bones, Hips: [4, 0, 0] }, rel: { Left: [-x, -0.03, z], Right: [x, -0.03, z] }, poles: bothDir(Math.cos(r), -0.6, -Math.sin(r)), hipsY: SEAT_Y }; };
const rearDeck: Builder = (scene, sk) => run(scene, sk, 'ex_rear_pec_deck', 2.6, [at(openArms(4), 0, true), at(openArms(46), 0.45), at(openArms(88), 0.9, true), at(openArms(88), 1.15, true), at(openArms(46), 1.7), at(openArms(4), 2.3, true)], true);
/** one hand on the bar, the body hanging straight under it, the other arm at the side */
const oneHang = (y: number, bones: Record<string, Deg3> = {}, chin = false): Pose => ({
  bones: { Hips: [0, 0, 0], Spine: [0, 0, 0], Neck: [0, 0, 0], LeftUpLeg: [-10, 0, 2], RightUpLeg: [-10, 0, -2], LeftLeg: [22, 0, 0], RightLeg: [22, 0, 0], LeftFoot: [20, 0, 0], RightFoot: [20, 0, 0], ...bones },
  handsAt: { Right: [0.06, BAR_Y - 0.02, 0.02] }, rel: { Left: [-0.09, -0.52, 0.03] }, poles: { Left: HANG_POLES.Left, Right: chin ? [0.3, -0.5, 0.8] : [1, -0.4, 0] }, hipsY: y, hipsX: -0.07,
});
/** Astride the bar, one foot in front of it and one behind, a hand on it either side of the body: straight down and up. */
const jefferson = (y: number, lean: number): Pose => ({
  bones: { Hips: [lean, 0, 0], Spine: [0, 0, 0], Neck: [-lean * 0.5, 0, 0], LeftShoulder: [0, 0, -10], RightShoulder: [0, 0, 10], RightFoot: [y < -0.2 ? 10 : 0, 0, 0] }, feet: { Left: [-0.20, ANKLE, 0.20], Right: [0.20, ANKLE, -0.18] }, kneePoles: { Left: [-0.7, 0, 1], Right: [0.7, 0, 1] },
  rel: { Left: [0.17, -0.53, 0.15], Right: [-0.17, -0.53, -0.13] }, poles: { Left: [-1, -0.2, 0], Right: [1, 0, -0.3] }, hipsY: y,
});
const BENT: Pose = { bones: { Hips: [62, 0, 0], Spine: [2, 0, 0], Neck: [-26, 0, 0] }, feet: both(0.15, ANKLE, 0.06), kneePoles: bothDir(0.1, 0, 1), hipsY: -0.10, hipsZ: -0.14 };
/** On a bench with its head end high, the hands holding it behind the head: the knees come up to the chest and the hips curl off the pad. */
const headHigh = (u: number): Pose => ({
  bones: { Hips: [-72 + 16 * u, 0, 0], Spine: [-8 * u, 0, 0], Neck: [6, 0, 0], LeftUpLeg: [-62 - 58 * u, 0, 4], RightUpLeg: [-62 - 58 * u, 0, -4], LeftLeg: [84 + 18 * u, 0, 0], RightLeg: [84 + 18 * u, 0, 0] },
  handsAt: both(0.12, 0.98, -0.80), poles: bothDir(0.8, 0.8, 0.2), ...hipAt(0.60 + 0.03 * u, 0, -72 + 16 * u),
});
/** The sit-up with a bar: from the chest it is pressed as the trunk comes up, and is overhead when the body sits tall. */
const pressSitup: Builder = (scene, sk) => {
  const p = (deg: number, rel: V3, poles: Pair): Pose => ({ ...SUPINE, bones: { Hips: [deg, 0, 0], Spine: [deg > -80 && deg < -20 ? 12 : 4, 0, 0], Neck: [6, 0, 0] }, rel: { Left: [-rel[0], rel[1], rel[2]], Right: rel }, poles });
  const down = p(-86, [0.05, 0.16, 0.10], bothDir(0.8, -0.6, 0.6)), mid = p(-50, [0.05, 0.31, 0.21], bothDir(1, -0.5, 0.2)), up = p(-8, [0.04, 0.53, 0.02], bothDir(1, 0.1, -0.1));
  return run(scene, sk, 'ex_press_situp', 3.4, [at(down, 0, true), at(mid, 0.7), at(up, 1.35, true), at(up, 1.65, true), at(mid, 2.4), at(down, 3.1, true)], true);
};

// ── the neck, slow and small ─────────────────────────────────────────────────────────────────────────────────────────
/** On the back, the head past the end of the bench, a plate held on the forehead: the chin goes to the chest and back. The hands go with the head. */
const plateUp = (deg: number): Pose => { const s = Math.sin(deg * RAD); return { ...lie({}), bones: { Hips: [-90, 0, 0], Spine: [0, 0, 0], Neck: [deg, 0, 0] }, handsAt: both(0.13, 0.70 + 0.13 * s, -0.60 + 0.10 * s), poles: bothDir(1, 0.5, 0.8) }; };
/** Face down, the head past the end of the bench, a plate held on the back of the head: down and up again. */
const plateDown = (deg: number): Pose => ({
  bones: { Hips: [90, 0, 0], Spine: [0, 0, 0], Neck: [deg, 0, 0], LeftFoot: [50, 0, 0], RightFoot: [50, 0, 0] }, handsAt: both(0.09, 0.70 - 0.20 * Math.sin(deg * RAD), 0.60 + 0.05 * Math.cos(deg * RAD)), poles: bothDir(1, 0.2, -0.2), ...hipAt(0.56, 0.0, 90),
});
const harness = (deg: number): Pose => ({ ...SEATED, bones: { ...SEATED.bones, Hips: [34, 0, 0], Spine: [6, 0, 0], Neck: [deg, 0, 0] }, handsAt: both(0.21, 0.60, 0.42), poles: bothDir(0.8, -0.3, -0.6), hipsY: SEAT_Y });

// ── the calves, the shins, the hips ──────────────────────────────────────────────────────────────────────────────────
/** Bent over a bench with the balls of the feet on a step, the legs straight: the heels drop below it and rise. */
const donkey = (h: number, foot: number): Pose => ({ bones: { Hips: [84, 0, 0], Spine: [0, 0, 0], Neck: [-30, 0, 0], LeftFoot: [foot, 0, 0], RightFoot: [foot, 0, 0] }, feet: both(0.13, 0.20 + ANKLE + h, 0.08), kneePoles: bothDir(0.05, 0, 1), handsAt: both(0.21, 0.67, 0.68), poles: bothDir(0.8, 0.2, -0.4), ...hipAt(0.20 + 0.90 + h, 0.02, 84) });
/** The bar on the back, the heels on a low block: the toes drop, then lift as high as they go. */
const toes = (foot: number): Pose => ({ ...BAR_BACK, bones: { ...STAND, ...BAR_BACK.bones, LeftFoot: [foot, 0, 0], RightFoot: [foot, 0, 0] }, feet: both(0.12, 0.05 + ANKLE, 0.02), kneePoles: bothDir(0.05, 0, 1), hipsY: 0.045 });
/** On the back, the legs straight up under the bar: the hips push it up off the floor, a hand's height. */
const hipRaise = (h: number): Pose => ({ ...LIE_BACK, bones: { Hips: [-86 - 14 * h, 0, 0], Spine: [0, 0, 0], Neck: [10 + 8 * h, 0, 0] }, feet: both(0.11, 0.93 + 0.13 * h, 0.03 - 0.05 * h), kneePoles: bothDir(0, 0.2, 1), hands: both(0.30, 0.05, 0.0), hipsY: -0.84 + 0.13 * h });
/** On the back under the bar, the feet on it: the knees come down toward the chest and press it straight up. */
const barPress = (y: number): Pose => ({ ...LIE_BACK, bones: { Hips: [-88, 0, 0], Spine: [0, 0, 0], Neck: [10, 0, 0], LeftFoot: [-6, 0, 0], RightFoot: [-6, 0, 0] }, feet: both(0.15, y, 0.02), kneePoles: bothDir(0.45, 0.1, -1), hands: both(0.30, 0.05, 0.0), hipsY: -0.84 });
/** Face down on a high pad, the legs hanging off its end: they swing up behind until they are level with the trunk, and lower slowly. */
const hyper = (deg: number): Pose => ({ bones: { Hips: [88, 0, 0], Spine: [0, 0, 0], Neck: [-14, 0, 0], LeftUpLeg: [-deg, 0, 2], RightUpLeg: [-deg, 0, -2], LeftLeg: [deg * 0.12, 0, 0], RightLeg: [deg * 0.12, 0, 0], LeftFoot: [30, 0, 0], RightFoot: [30, 0, 0] }, handsAt: both(0.22, 0.86, 0.70), poles: bothDir(1, -0.4, 0.1), ...hipAt(0.98, -0.02, 88) });
/** The forearms on the wall, one leg long behind with the heel down: the hips move toward the wall and ease back. */
const wallLean = (u: number): Pose => ({
  bones: { Hips: [13 + 5 * u, 0, 0], Spine: [2, 0, 0], Neck: [-6, 0, 0] }, feet: { Left: [-0.12, ANKLE, 0.34], Right: [0.12, ANKLE, -0.28] }, kneePoles: { Left: [0, 0, 1], Right: [0, 0, 1] },
  handsAt: both(0.17, 1.54, 0.60), poles: bothDir(0.2, -1, 1), hipsY: -0.10 - 0.02 * u, hipsZ: 0.14 + 0.03 * u,
});

/** On the back, the legs long, the arms and the lower back flat on the floor: both straight legs rise to the ceiling and lower slowly to just above the floor. */
const legRaise = (deg: number): Pose => ({ ...LIE_BACK, bones: { Hips: [-90, 0, 0], Spine: [0, 0, 0], Neck: [10, 0, 0], LeftUpLeg: [-deg, 0, 2], RightUpLeg: [-deg, 0, -2], LeftLeg: [3, 0, 0], RightLeg: [3, 0, 0], LeftFoot: [-6, 0, 0], RightFoot: [-6, 0, 0] }, hands: both(0.30, 0.05, -0.02), poles: bothDir(0.6, 0.3, 0), hipsY: -0.84 });

export const GYM_MORE_BUILDERS: readonly [string, Builder][] = [
  two('ex_ball_crunch', ballCrunch(0), ballCrunch(1), [0.8, 0.3, 1.0, 0.3]), two('ex_crunch_ball_legs', legsOnBall(0), legsOnBall(1), [0.8, 0.3, 1.0, 0.3]), two('ex_bridge_ball', ballBridge(-62), ballBridge(-93), [0.9, 0.5, 1.1, 0.3]),
  two('ex_leg_raise_floor', legRaise(10), legRaise(82), [1.2, 0.3, 1.8, 0.3]),
  ['ex_pushup_ball', (scene, sk) => pushVariant(scene, sk, 'ex_pushup_ball', DECLINE_TOP, DECLINE_LOW)],
  ['ex_bike', pedal('ex_bike', UPRIGHT_BIKE, { y: 0.41, z: 0.10, r: 0.15, x: 0.14 }, (a) => 6 - 10 * Math.cos(a), bothDir(0, 0.2, 1))],
  ['ex_bike_recumbent', pedal('ex_bike_recumbent', RECUMBENT, { y: 0.42, z: 0.58, r: 0.14, x: 0.14 }, () => 0, bothDir(0, 1, 0.3))], ['ex_row_machine', rower],
  two('ex_dip_machine', { ...SEATED, handsAt: both(0.27, 0.80, 0.06), poles: bothDir(0.3, 0, -1), hipsY: SEAT_Y }, { ...SEATED, handsAt: both(0.26, 0.54, 0.08), poles: bothDir(0.3, 0, -1), hipsY: SEAT_Y }, [0.7, 0.3, 1.0, 0.3]),
  ['ex_rear_pec_deck', rearDeck],
  ['ex_hang_one', (scene, sk) => run(scene, sk, 'ex_hang_one', 3.0, [at(oneHang(0.26), 0, true), at(oneHang(0.26, { Spine1: [-2, 0, 0] }), 1.5, true)], true)],
  two('ex_chinup_one', oneHang(0.26, {}, true), oneHang(0.58, { Spine: [-4, 0, 0], Neck: [-8, 0, 0] }, true), [1.0, 0.3, 1.2, 0.3]),
  two('ex_jefferson_squat', jefferson(-0.02, 4), jefferson(-0.36, 14), [1.1, 0.2, 0.9, 0.4]),
  two('ex_rear_delt_row', { ...BENT, rel: both(0.08, -0.53, 0.0), poles: bothDir(1, 0, -0.2) }, { ...BENT, rel: both(0.20, -0.22, 0.06), poles: bothDir(1, 0.5, 0) }, [0.7, 0.3, 0.9, 0.3]),
  two('ex_reverse_crunch_decline', headHigh(0), headHigh(1), [0.8, 0.3, 1.0, 0.3]), ['ex_press_situp', pressSitup],
  two('ex_neck_plate_up', plateUp(-22), plateUp(24), [1.2, 0.3, 1.2, 0.4]), two('ex_neck_plate_down', plateDown(26), plateDown(-22), [1.2, 0.3, 1.2, 0.4]), two('ex_neck_harness', harness(24), harness(-34), [1.2, 0.3, 1.2, 0.4]),
  ['ex_pistol_bar', (scene, sk) => pistol(scene, sk, 'ex_pistol_bar', BAR_BACK.rel as Pair)],
  ['ex_donkey_calf', (scene, sk) => rep(scene, sk, 'ex_donkey_calf', donkey(-0.05, -20), donkey(0.065, 32), 0.7, 0.4, 0.9, 0.3, { pivot: true, palm: 0.64, free: ['feet'] })], ['ex_toe_raise_bar', (scene, sk) => rep(scene, sk, 'ex_toe_raise_bar', toes(6), toes(-17), 0.6, 0.4, 0.8, 0.3, { free: ['feet'] })],
  two('ex_hip_raise_bar', hipRaise(0), hipRaise(1), [0.7, 0.3, 0.9, 0.4]), two('ex_leg_press_bar', barPress(0.90), barPress(0.58), [1.1, 0.2, 0.9, 0.4]),
  two('ex_reverse_hyper', hyper(66), hyper(2), [0.9, 0.4, 1.2, 0.3]),
  ['ex_wall_calf_forearms', (scene, sk) => run(scene, sk, 'ex_wall_calf_forearms', 5.0, [at(wallLean(0), 0, true), at(wallLean(1), 1.5, true), at(wallLean(1), 3.5, true)], true)],
];
