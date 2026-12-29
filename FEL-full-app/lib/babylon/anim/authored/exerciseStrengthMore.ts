// The approved lifts that had no demo at all (lane/workout-moves, 2026-12-28, second batch): the seated good morning, the arms-out holds, the
// incline and behind-the-head triceps lifts, the hold-still neck and chest work, the floor-to-chest load, the yoke, the arc over the bench, the sissy
// squat. The block cleans and snatches and the dumbbell clean are in exerciseOly.ts, the one-arm side deadlift in exerciseStrength.ts. Same
// conventions as exercise.ts (targets in the FINAL frame, `rel` from the posed shoulder). Widely taught standards only.
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { REF_HIPS_Y, REF_HIP_JOINT_Y } from '../poseClip';
import { ANKLE, HANG_POLES, LOW_PLANK, INCLINED, INCLINE_Y, SEATED, SEAT_Y, STANCE, STAND, UPPER, both, bothDir, lie, mix, plank, type ExKey, type Pair, type V3 } from './exerciseKit';
import { FOREARM, at, run } from './exerciseBody';
import { POSITIONS, SIDE, turn } from './exerciseFloor';
import { lunge } from './exerciseLunge';
import { carry } from './exerciseAthletic';
import { BAR_BACK } from './exerciseStrength';

type Pose = Omit<ExKey, 't'>;
type Builder = (scene: Scene, sk: Skeleton) => AnimationGroup | null;
const DROP = REF_HIPS_Y - REF_HIP_JOINT_Y, RAD = Math.PI / 180;
/** start → end range → start: seconds there, held, back, rested */
const two = (name: string, a: Pose, b: Pose, [go, hold, back, rest]: readonly [number, number, number, number]): [string, Builder] =>
  [name, (scene, sk) => run(scene, sk, name, go + hold + back + rest, [at(a, 0, true), at(b, go, true), at(b, go + hold, true), at(a, go + hold + back, true)], true)];

// ── seated ───────────────────────────────────────────────────────────────────────────────────────────────────────────
/** the bar on the upper back, the trunk one flat piece from the hips forward and up again */
const seatHinge = (deg: number): Pose => ({ ...SEATED, ...BAR_BACK, bones: { ...SEATED.bones, ...BAR_BACK.bones, Hips: [deg, 0, 0], Neck: [-deg * 0.4, 0, 0] }, feet: both(0.24, ANKLE, 0.46), hipsY: SEAT_Y });
/** both hands on a short bar between the knees, the elbows braced on the inner thighs */
const seatLean: Pose = { ...SEATED, bones: { ...SEATED.bones, Hips: [32, 0, 0], Spine: [10, 0, 0], Neck: [-20, 0, 0] }, feet: both(0.32, ANKLE, 0.42), kneePoles: bothDir(0.6, 0.3, 1), hipsY: SEAT_Y };

// ── standing, the hands doing little or nothing ──────────────────────────────────────────────────────────────────────
const TALL: Pose = { bones: { ...STAND, Spine: [0, 0, 0] }, feet: STANCE, hipsY: 0 };
/** Pressing the head into the hands, the head not moving: the hands on the forehead, then on the back of the head. */
const neckFront: Builder = (scene, sk) => {
  const front: Pose = { ...TALL, rel: { Left: [0.12, 0.13, 0.17], Right: [-0.12, 0.13, 0.17] }, poles: bothDir(0.7, -0.5, 0.6) };
  const side: Pose = { ...TALL, rel: { Left: [-0.03, 0.15, 0.06], Right: [0.03, 0.15, 0.06] }, poles: bothDir(1, -0.2, 0.2) };
  const back: Pose = { ...TALL, rel: { Left: [0.08, 0.13, -0.09], Right: [-0.08, 0.13, -0.09] }, poles: bothDir(1, 0.1, 0.1) };
  return run(scene, sk, 'ex_neck_hold_front', 6.4, [at(front, 0, true), at(front, 2.2, true), at(side, 2.75), at(back, 3.3, true), at(back, 5.3, true), at(side, 5.85)], true);
};
/** The same against the side of the head: one hand, then the other. */
const neckSide: Builder = (scene, sk) => {
  const p = (s: 'Left' | 'Right' | null): Pose => {
    const rel: Pair = { Left: s === 'Left' ? [0.03, 0.12, 0.07] : [-0.07, -0.535, 0.03], Right: s === 'Right' ? [-0.03, 0.12, 0.07] : [0.07, -0.535, 0.03] };
    return { ...TALL, rel, poles: { Left: s === 'Left' ? [-1, -0.2, 0.2] : HANG_POLES.Left, Right: s === 'Right' ? [1, -0.2, 0.2] : HANG_POLES.Right } };
  };
  return run(scene, sk, 'ex_neck_hold_side', 6.8, [at(p('Right'), 0, true), at(p('Right'), 2.2, true), at(p(null), 3.0, true), at(p(null), 3.4, true), at(p('Left'), 4.2, true), at(p('Left'), 6.0, true), at(p(null), 6.4)], true);
};
const palms = (gap: number): Pose => ({ ...TALL, rel: { Left: [0.175 - gap, -0.17, 0.28], Right: [gap - 0.175, -0.17, 0.28] }, poles: bothDir(1, -0.25, 0) });

/** From the floor to the chest: a stone, a keg or a sandbag. The arms wrap it low, the legs and hips stand it up onto the thighs, and the hips drive it
 *  to the chest; down the same way. */
const groundLoad: Builder = (scene, sk) => {
  const feet = both(0.24, ANKLE, 0.06), kneePoles = bothDir(0.5, 0, 1), wrap = bothDir(0.9, -0.3, 0.1);
  const low: Pose = { bones: { Hips: [66, 0, 0], Spine: [10, 0, 0], Neck: [-30, 0, 0] }, feet, kneePoles, hands: both(0.17, 0.26, 0.26), poles: wrap, hipsY: -0.40, hipsZ: -0.20 };
  const lap: Pose = { bones: { Hips: [40, 0, 0], Spine: [12, 0, 0], Neck: [-20, 0, 0] }, feet, kneePoles, hands: both(0.17, 0.66, 0.34), poles: wrap, hipsY: -0.40, hipsZ: -0.16 };
  const chest: Pose = { bones: { Hips: [-4, 0, 0], Spine: [-2, 0, 0], Neck: [0, 0, 0] }, feet, kneePoles, rel: { Left: [0.10, -0.12, 0.34], Right: [-0.10, -0.12, 0.34] }, poles: wrap, hipsY: 0, hipsZ: 0.03 };
  return run(scene, sk, 'ex_ground_load', 5.0, [at(low, 0, true), at(low, 0.3, true), at(lap, 1.2, true), at(lap, 1.5, true), at(chest, 2.2, true), at(chest, 2.8, true), at(lap, 3.6), at(low, 4.6, true)], true);
};

// ── on the floor ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** From the forearm plank the hips lift to an upside-down V over the same elbows and toes, the legs and the back long. */
const pike = ((): Pose => {
  const LEG = 0.842, TRUNK = 0.49, ay = 0.195, az = -0.853, sy = 0.31, sz = 0.36;
  const d = Math.hypot(sz - az, sy - ay), a = (LEG * LEG + d * d - TRUNK * TRUNK) / (2 * d), h = Math.sqrt(LEG * LEG - a * a), ux = (sz - az) / d, uy = (sy - ay) / d;
  const hz = az + a * ux - h * uy, hy = ay + a * uy + h * ux, pitch = Math.atan2(sz - hz, sy - hy);
  return { ...FOREARM, bones: { ...FOREARM.bones, Hips: [pitch / RAD, 0, 0], Neck: [-6, 0, 0] }, hipsY: hy + DROP * Math.cos(pitch) - REF_HIPS_Y, hipsZ: hz + DROP * Math.sin(pitch) - 0.011 };
})();

/** The crunch, one shoulder at a time toward the opposite knee; the feet stay down. */
const obliqueCrunch: Builder = (scene, sk) => {
  const p = (up: number, turn: number): Pose => ({ bones: { Hips: [-84 + 4 * up, 0, 0], Spine: [16 * up, turn * 10, 0], Spine1: [13 * up, turn * 14, 0], Neck: [10 + 4 * up, 0, 0] }, feet: both(0.14, ANKLE + 0.02, 0.50), kneePoles: bothDir(0.1, 1, 0.2), rel: { Left: [0.16, 0.20, 0.0], Right: [-0.16, 0.20, 0.0] }, poles: bothDir(1, 0, 0), hipsY: -0.82 });
  return run(scene, sk, 'ex_oblique_crunch', 4.4, [at(p(0, 0), 0, true), at(p(1, 1), 0.8, true), at(p(1, 1), 1.1, true), at(p(0, 0), 1.9, true), at(p(0, 0), 2.2, true), at(p(1, -1), 3.0, true), at(p(1, -1), 3.3, true), at(p(0, 0), 4.1, true)], true);
};

// ── the sissy squat ──────────────────────────────────────────────────────────────────────────────────────────────────
/** On the balls of the feet, a hand on a post: the knees travel forward and down while knees, hips and shoulders stay one straight line leaning back. */
const sissy: Builder = (scene, sk) => {
  const p = (shin: number, back: number, heel: number): Pose => {
    const ay = ANKLE + heel, ky = ay + 0.42 * Math.cos(shin * RAD), kz = 0.02 + 0.42 * Math.sin(shin * RAD), hy = ky + 0.422 * Math.cos(back * RAD), hz = kz - 0.422 * Math.sin(back * RAD), a = -back * RAD;
    return { bones: { Hips: [-back, 0, 0], Spine: [0, 0, 0], Neck: [back * 0.35, 0, 0], LeftFoot: [heel * 260, 0, 0], RightFoot: [heel * 260, 0, 0] }, feet: both(0.13, ay, 0.02), kneePoles: bothDir(0.1, 0, 1), rel: { Left: [0.13, -0.17, 0.25] }, handsAt: { Right: [0.40, 1.0, 0.20] }, poles: { Left: [-0.6, -1, 0.2], Right: [0.8, -0.6, -0.3] }, hipsY: hy + DROP * Math.cos(a) - REF_HIPS_Y, hipsZ: hz + DROP * Math.sin(a) - 0.011 };
  };
  const top = p(4, 4, 0.06), low = p(58, 34, 0.09);
  return run(scene, sk, 'ex_sissy_squat', 3.2, [at(top, 0, true), at(p(33, 20, 0.075), 0.7), at(low, 1.4, true), at(low, 1.6, true), at(p(33, 20, 0.075), 2.2), at(top, 2.8, true)], true);
};

// ── on a bench ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** Flat on the back, a dumbbell in each hand: the long arms sweep out from the thighs, level with the bench, to over the head, and back. */
const worlds: Builder = (scene, sk) => {
  const p = (deg: number): Pose => { const r = deg * RAD, R = 0.53; return lie({ hands: both(0.175 + 0.03 + R * Math.sin(r), 0.60, -0.42 + R * Math.cos(r)), poles: bothDir(Math.cos(r) * 0.8 + 0.2, -0.8, -Math.sin(r)) }); };
  const deg = [6, 48, 90, 132, 168];
  return run(scene, sk, 'ex_around_world', 4.4, [...deg.map((d, i) => at(p(d), i * 0.45, i === 0 || i === 4)), at(p(168), 2.1, true), ...[132, 90, 48].map((d, i) => at(p(d), 2.55 + i * 0.45)), at(p(6), 4.0, true)], true);
};

// ── warm-ups and small lifts (the third batch) ───────────────────────────────────────────────────────────────────────
/** The long lunge with both hands down inside the front foot; that side's elbow sinks toward the instep; the same arm turns up to the ceiling; the hips
 *  slide back and the front leg goes long. */
const greatStretch: Builder = (scene, sk) => {
  const deep: Pose = { ...POSITIONS.spider[0], bones: { ...POSITIONS.spider[0].bones, Hips: [46, 0, 0], Spine: [10, 0, 0] }, hipsY: -0.52 }, split: Pose = { ...POSITIONS.halfsplit[0], feet: { Left: [deep.feet!.Left![0], ANKLE, deep.feet!.Left![2]], Right: deep.feet!.Right }, hands: both(0.24, 0.05, 0.16), hipsZ: -0.34 }, b = deep.bones!, R: V3 = deep.hands!.Right!, out = deep.poles!;
  const sink: Pose = { ...deep, bones: { ...b, Hips: [46, 0, 0], Spine: [16, 0, 0], Spine1: [10, 0, 0] }, hands: { Left: [-0.14, 0.05, 0.60], Right: R }, poles: { Left: [-0.3, -1, -0.4], Right: out.Right } };
  const open: Pose = { ...deep, bones: { ...b, Spine: [4, 16, 0], Spine1: [0, 26, 0], Neck: [-10, 30, 0] }, hands: { Right: R }, rel: { Left: [-0.18, 0.50, -0.02] }, poles: { Left: [-0.4, 0.2, -1], Right: out.Right } };
  return run(scene, sk, 'ex_great_stretch', 9.0, [at(deep, 0, true), at(sink, 1.0, true), at(sink, 1.8, true), at(deep, 2.6), at(open, 3.6, true), at(open, 4.6, true), at(deep, 5.5, true), at(split, 6.6, true), at(split, 7.7, true)], true);
};
/** Low in the push-up, the body slides over one hand, waits, and slides over the other; it never comes up. */
const wipers: Builder = (scene, sk) => {
  const p = (x: number): Pose => ({ ...LOW_PLANK, ...plank(0.26), hands: both(0.29, 0.05, 0.44), poles: bothDir(0.6, 0.4, -0.7), hipsX: x });
  return run(scene, sk, 'ex_wipers', 5.2, [at(p(0.10), 0, true), at(p(0.10), 1.6, true), at(p(-0.10), 2.6, true), at(p(-0.10), 4.2, true)], true);
};
/** On the side, the top arm long along the body: it swings up to point at the ceiling and comes back down slower. */
const sideRaise: Builder = (scene, sk) => {
  const p = (hand: V3): Pose => turn({ ...SIDE, hands: { ...SIDE.hands, Left: hand }, poles: { ...SIDE.poles, Left: [-0.3, 0.2, 1] } });
  return run(scene, sk, 'ex_side_lying_raise', 2.8, [at(p([0.12, 0.36, 0.08]), 0, true), at(p([0.10, 0.70, -0.04]), 0.45), at(p([0.04, 0.88, -0.34]), 0.8, true), at(p([0.04, 0.88, -0.34]), 1.0, true), at(p([0.10, 0.70, -0.04]), 1.75), at(p([0.12, 0.36, 0.08]), 2.5, true)], true);
};
/** Hands behind the head, sit deep with the chest up, and hop; land soft back in the squat. */
const frogHop: Builder = (scene, sk) => {
  const head: Pose = { rel: { Left: [0.09, 0.07, -0.09], Right: [-0.09, 0.07, -0.09] }, poles: bothDir(1, 0.1, 0.1) }, feet = both(0.20, ANKLE, 0.08), kneePoles = bothDir(0.6, 0, 1);
  const low: Pose = { bones: { Hips: [22, 0, 0], Spine: [2, 0, 0], Neck: [-10, 0, 0] }, feet, kneePoles, ...head, hipsY: -0.42, hipsZ: -0.03 };
  const tall: Pose = { bones: { ...STAND, LeftFoot: [24, 0, 0], RightFoot: [24, 0, 0] }, feet: both(0.20, ANKLE + 0.07, 0.08), kneePoles, ...head, hipsY: 0.05 };
  const air: Pose = { ...tall, bones: { ...STAND, LeftFoot: [30, 0, 0], RightFoot: [30, 0, 0] }, feet: both(0.19, ANKLE + 0.24, 0.05), hipsY: 0.17 };
  return run(scene, sk, 'ex_frog_hop', 1.7, [at(low, 0, true), at(low, 0.2, true), at(tall, 0.46), at(air, 0.64, true), at(tall, 0.84), at(low, 1.25, true)], true);
};
/** The bell round the head, and from behind the neck the arms go long overhead before it comes round the rest of the way. */
const haloReach: Builder = (scene, sk) => {
  const p = (deg: number): Pose => { const r = deg * RAD, x = 0.26 * Math.sin(r), z = 0.24 * Math.cos(r); return { ...TALL, rel: { Left: [x + 0.14, 0.14, z], Right: [x - 0.14, 0.14, z] }, poles: bothDir(1, -0.2, 0.2) }; };
  const back: Pose = { ...TALL, rel: { Left: [0.13, 0.16, -0.20], Right: [-0.13, 0.16, -0.20] }, poles: bothDir(0.35, 1, 0.3) }, up: Pose = { ...TALL, rel: { Left: [0.13, 0.52, 0.0], Right: [-0.13, 0.52, 0.0] }, poles: bothDir(0.35, 0.4, 1) };
  return run(scene, sk, 'ex_halo_reach', 4.6, [at(p(0), 0, true), at(p(90), 0.55), at(back, 1.1, true), at(up, 1.9, true), at(up, 2.2, true), at(back, 3.0, true), at(p(270), 3.6), at(p(360), 4.2, true)], true);
};
const ON_INCLINE = (rel: Pair, poles: Pair): Pose => ({ ...INCLINED, rel, poles, hipsY: INCLINE_Y });
const lat = UPPER.lateral;
const wide = (deg: number): Pose => ({ ...TALL, bones: { ...STAND, Spine: [deg, 0, 0] }, rel: both(0.53, -0.01, 0.08), poles: bothDir(0.1, -0.2, -1) });

export const STRENGTH_MORE_BUILDERS: readonly [string, Builder][] = [
  two('ex_good_morning_seat', seatHinge(4), seatHinge(52), [1.2, 0.2, 1.0, 0.4]),
  two('ex_concentration_bar', { ...seatLean, hands: both(0.09, 0.24, 0.42), poles: bothDir(0.7, 0.3, 0) }, { ...seatLean, hands: both(0.08, 0.60, 0.36), poles: bothDir(0.7, -0.4, 0) }, [0.8, 0.2, 1.0, 0.3]),
  // the lateral raise's own arc, only its first 40 degrees, quick and short
  two('ex_lateral_partial', lat.a, mix(lat.a, lat.b, 0.42), [0.45, 0.05, 0.5, 0.1]),
  ['ex_crucifix', (scene, sk) => run(scene, sk, 'ex_crucifix', 3.0, [at(wide(0), 0, true), at(wide(0.5), 1.5, true)], true)],
  ['ex_neck_hold_front', neckFront], ['ex_neck_hold_side', neckSide],
  ['ex_chest_squeeze', (scene, sk) => run(scene, sk, 'ex_chest_squeeze', 4.0, [at(palms(0.10), 0, true), at(palms(0.03), 0.6, true), at(palms(0.03), 3.0, true), at(palms(0.10), 3.6, true)], true)],
  ['ex_ground_load', groundLoad], ['ex_great_stretch', greatStretch], ['ex_wipers', wipers], ['ex_side_lying_raise', sideRaise], ['ex_frog_hop', frogHop], ['ex_halo_reach', haloReach],
  ['ex_reverse_lunge_turn', (scene, sk) => lunge(scene, sk, 'ex_reverse_lunge_turn', -0.82, { rel: { Left: [0.13, -0.17, 0.26], Right: [-0.13, -0.17, 0.26] }, poles: bothDir(0.5, -1, 0) }, -34)],
  ['ex_carry_yoke', (scene, sk) => carry(scene, sk, 'ex_carry_yoke', BAR_BACK)],
  two('ex_plank_pike', FOREARM, pike, [0.9, 0.3, 1.0, 0.3]),
  // from the forearms the elbows straighten over hands that stay where they are
  two('ex_plank_press_up', FOREARM, { ...FOREARM, ...plank(0.53), feet: FOREARM.feet, hands: FOREARM.hands, poles: bothDir(0.2, 0, -1) }, [0.8, 0.3, 1.1, 0.3]),
  ['ex_oblique_crunch', obliqueCrunch], ['ex_sissy_squat', sissy], ['ex_around_world', worlds],
  two('ex_incline_triceps', ON_INCLINE({ Left: [0.08, 0.52, -0.11], Right: [-0.08, 0.52, -0.11] }, bothDir(0.3, 0.6, 0.8)), ON_INCLINE({ Left: [0.08, 0.16, -0.36], Right: [-0.08, 0.16, -0.36] }, bothDir(0.3, 1, 0.2)), [1.0, 0.2, 0.9, 0.3]),
  two('ex_skull_behind', lie({ hands: both(0.12, 1.08, -0.52), poles: bothDir(0.2, 0.6, 0.6) }), lie({ hands: both(0.11, 0.70, -0.82), poles: bothDir(0.15, 1, 0.1) }), [1.0, 0.2, 0.9, 0.35]),
  two('ex_skull_chin', lie({ hands: both(0.12, 1.10, -0.46), poles: bothDir(0.2, 0.2, 1) }), lie({ hands: both(0.11, 0.80, -0.57), poles: bothDir(0.25, 0.5, 1) }), [0.9, 0.2, 0.9, 0.35]),
];
