// The big lifts that were shown with another lift's loop (lane/workout-moves, 2026-12-28): ten deadlifts played a Romanian deadlift that never
// reached the floor; front, goblet, dumbbell, sumo and box squats played the bodyweight squat; hammer and reverse curls an underhand one; close and
// wide push-ups the same push-up; the barbell lunge a lunge with the arms at the sides. Same conventions as exercise.ts (targets in the FINAL
// frame, `rel` from the posed shoulder). Widely taught standards only.
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { REF_HIPS_Y, REF_HIP_JOINT_Y } from '../poseClip';
import { ANKLE, HANG_POLES, HIGH_PLANK, KNEES_OUT, LOW_PLANK, PLANK_LOW, STANCE, STAND, UPPER, both, bothDir, loop, plank, rep, repOf, type Deg3, type ExKey, type Pair, type RepPair } from './exerciseKit';
import { lunge } from './exerciseLunge';

type Pose = Omit<ExKey, 't'>;
type Builder = (scene: Scene, sk: Skeleton) => AnimationGroup | null;
const at = (p: Pose, t: number, hold = false): ExKey => ({ ...p, t, ...(hold ? { hold: true } : {}) });

// ── the deadlift ─────────────────────────────────────────────────────────────────────────────────────────────────────
const ARM = 0.54, TRUNK = 0.49, DROP = REF_HIPS_Y - REF_HIP_JOINT_Y;   // shoulder to wrist, hip joint to shoulder, the hips bone over the joints
/** The weight starts on the floor and goes straight up over the middle of the feet: the arms long, the back flat, the knees opening first and the
 *  hips after, tall at the top; down the same way, the hips going back first. `x`: a hand's distance from the middle; `floor`: the wrist's height
 *  with the weight on the floor; `z`: how far in front of the ankles it hangs; `lean`: the trunk's lean at the floor, degrees. */
function deadlift(name: string, x: number, floor: number, z: number, lean: number, one = false): Builder {   // `one`: the weight is at the right side only, the left arm held out a little for balance
  const free: Pose = one ? { rel: { Left: [-0.26, -0.46, 0.06] }, poles: { Left: [-0.4, -0.3, -0.9], Right: HANG_POLES.Right } } : {}, held = (y: number, z1: number): Pose => (one ? { ...free, hands: { Right: [x, y, z1] } } : { hands: both(x, y, z1), poles: HANG_POLES });
  return (scene, sk) => {
    const feet = both(0.13, ANKLE, 0.07), kneePoles = bothDir(0.15, 0, 1);
    const pose = (y: number, deg: number): Pose => {
      const a = (deg * Math.PI) / 180, sy = y + Math.sqrt(ARM * ARM - (x - 0.175) ** 2), sz = z + 0.02;
      const hy = sy - TRUNK * Math.cos(a), hz = sz - TRUNK * Math.sin(a);
      return { bones: { Hips: [deg, 0, 0], Spine: [0, 0, 0], Neck: [-deg * 0.4, 0, 0] }, feet, kneePoles, ...held(y, z), hipsY: hy + DROP * Math.cos(a) - REF_HIPS_Y, hipsZ: hz + DROP * Math.sin(a) - 0.011 };
    };
    const top: Pose = { bones: { ...STAND, Hips: [0, 0, 0], Spine: [0, 0, 0] }, feet, kneePoles, ...held(1.40 - Math.sqrt(ARM * ARM - (x - 0.175) ** 2 - (x < 0.1 ? 0.03 : 0)), x < 0.1 ? 0.20 : z - 0.02), hipsY: 0, hipsZ: 0.02 };
    const down = pose(floor, lean), knee = pose(0.53, lean - 5), thigh = pose(0.69, lean * 0.66);
    return loop(scene, sk, name, 3.3, [
      at(down, 0, true), at(knee, 0.42), at(thigh, 0.66), at(top, 1.0, true), at(top, 1.4, true), at(thigh, 1.85), at(knee, 2.2), at(down, 2.8, true),
    ], { pivot: true });
  };
}

// ── squats, by what the arms hold and whether there is a box ─────────────────────────────────────────────────────────
const ARMS: Record<string, Pose> = {
  // the bar on the fronts of the shoulders, held there by crossed arms: each hand on the other shoulder, the elbows high and ahead
  front: { rel: { Left: [0.25, 0.02, 0.12], Right: [-0.25, 0.04, 0.15] }, poles: bothDir(0.5, 0.15, 1) },
  // the clean's rack: the bar on the collarbones, the hands just outside them, the elbows ahead (exerciseOly.ts receivedOf)
  clean: { rel: { Left: [-0.03, -0.06, 0.15], Right: [0.03, -0.06, 0.15] }, poles: bothDir(0.35, -0.9, 0.7) },
  // a bell in each hand resting at the fronts of the shoulders, the elbows down
  rack: { rel: { Left: [-0.06, -0.09, 0.15], Right: [0.06, -0.09, 0.15] }, poles: bothDir(0.35, -1, 0.15) },
  // one bell held up against the chest in both hands
  goblet: { rel: { Left: [0.12, -0.15, 0.20], Right: [-0.12, -0.15, 0.20] }, poles: bothDir(0.25, -1, 0) },
  // a bell in each hand at the sides
  db: { rel: both(0.07, -0.535, 0.02), poles: HANG_POLES },
  // one bell hanging between the legs
  low: { rel: { Left: [0.12, -0.50, 0.17], Right: [-0.12, -0.50, 0.17] }, poles: bothDir(1, -0.2, -0.4) },
  out: { rel: { Left: [0.13, -0.26, 0.30], Right: [-0.13, -0.26, 0.30] }, poles: bothDir(0.25, -1, -0.1) },
};
function squat(name: string, arms: keyof typeof ARMS, o: { box?: boolean; wide?: boolean } = {}): Builder {
  return (scene, sk) => {
    const x = o.wide ? 0.33 : o.box ? 0.23 : 0.19, feet = both(x, ANKLE, o.wide ? 0.05 : 0.10), kneePoles = o.wide ? bothDir(0.95, 0, 1) : KNEES_OUT;
    const upright = arms !== 'db' && arms !== 'out' && !o.box, lean = o.box ? 32 : upright ? 20 : 28;
    const top: Pose = { bones: { ...STAND, Hips: [2, 0, 0] }, feet, kneePoles, ...ARMS[arms], hipsY: o.wide ? -0.04 : 0 };
    const low: Pose = { bones: { Hips: [lean, 0, 0], Spine: [6, 0, 0], Neck: [-(lean + 6) * 0.5, 0, 0], LeftFoot: [-30, 0, 0], RightFoot: [-30, 0, 0] }, feet, kneePoles, ...ARMS[arms], hipsY: o.box ? -0.35 : o.wide ? -0.44 : -0.46, hipsZ: o.box ? -0.27 : o.wide ? -0.03 : -0.03 };
    return o.box ? rep(scene, sk, name, top, low, 1.2, 0.45, 0.9, 0.45, { pivot: true }) : rep(scene, sk, name, top, low, 1.1, 0.25, 0.9, 0.45, { pivot: true });
  };
}

// ── the same press or curl with another grip ─────────────────────────────────────────────────────────────────────────
const CLOSE_BENCH: RepPair = { a: { ...UPPER.bench.a, hands: both(0.16, 1.10, -0.44) }, b: { ...UPPER.bench.b, hands: both(0.17, 0.605, -0.30), poles: bothDir(0.35, -0.7, 0.5) }, t: [...UPPER.bench.t] };
const pushup = (name: string, x: number, top: number, polesTop: Pair, polesLow: Pair): Builder => (scene, sk) =>
  rep(scene, sk, name, { ...HIGH_PLANK, ...plank(top), hands: both(x, 0.05, 0.44), poles: polesTop }, { ...LOW_PLANK, ...plank(PLANK_LOW), hands: both(x, 0.05, 0.44), poles: polesLow }, 1.0, 0.25, 0.75, 0.4, { pivot: true });

/** The bar across the upper back, both hands on it (the weighted jump squat below uses it too). */
export const BAR_BACK: Pose = { bones: { LeftHand: [0, 0, -85] as Deg3, RightHand: [0, 0, -85] as Deg3 }, rel: { Left: [-0.17, -0.09, -0.05], Right: [0.17, -0.09, -0.05] }, poles: bothDir(0.3, -1, -0.3) };
/** ex_jump_bar (the weighted jump squat) — the bar held down on the back: a dip to half depth, straight up off the toes, and a soft landing on both feet. */
function jumpBar(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (bones: Record<string, Deg3>, up: number, hipsY: number, foot: number, hipsZ = 0): Pose => ({ ...BAR_BACK, bones: { ...STAND, ...bones, ...BAR_BACK.bones, LeftFoot: [foot, 0, 0], RightFoot: [foot, 0, 0] }, feet: both(0.15, ANKLE + up, 0.06), kneePoles: bothDir(0.2, 0, 1), hipsY, hipsZ });
  const stand = p({}, 0, 0, 0), dip = p({ Hips: [24, 0, 0], Spine: [4, 0, 0], Neck: [-14, 0, 0] }, 0, -0.27, -20, -0.06);
  const toes = p({ Hips: [12, 0, 0] }, 0.045, -0.07, 8), off = { ...p({ Hips: [2, 0, 0] }, 0.14, 0.10, 34), feet: both(0.15, ANKLE + 0.14, 0.04) }, down = p({ Hips: [6, 0, 0] }, 0.10, 0.07, -6);   // (exerciseBody.ts jump's take-off and landing)
  const air: Pose = { ...off, bones: { ...off.bones, LeftUpLeg: [-8, 0, 4], RightUpLeg: [-8, 0, -4], LeftLeg: [16, 0, 0], RightLeg: [16, 0, 0], LeftFoot: [22, 0, 0], RightFoot: [22, 0, 0] }, feet: undefined, kneePoles: undefined, hipsY: 0.17 };   // (the legs hang under the body)
  const land = p({ Hips: [18, 0, 0], Spine: [4, 0, 0], Neck: [-10, 0, 0] }, 0, -0.20, -15, -0.04);
  return loop(scene, sk, 'ex_jump_bar', 2.4, [{ ...stand, t: 0, hold: true }, { ...dip, t: 0.55, hold: true }, { ...toes, t: 0.685 }, { ...off, t: 0.78 }, { ...air, t: 0.98, hold: true }, { ...down, t: 1.2 }, { ...land, t: 1.4, hold: true }, { ...stand, t: 1.85, hold: true }]);
}

export const STRENGTH_BUILDERS: readonly [string, Builder][] = [
  ['ex_deadlift', deadlift('ex_deadlift', 0.21, 0.31, 0.165, 62)], ['ex_deadlift_trap', deadlift('ex_deadlift_trap', 0.30, 0.33, 0.10, 50)], ['ex_deadlift_side', deadlift('ex_deadlift_side', 0.30, 0.33, 0.08, 48, true)], ['ex_deadlift_kb', deadlift('ex_deadlift_kb', 0.06, 0.37, 0.12, 54)],
  ['ex_squat_front', squat('ex_squat_front', 'front')], ['ex_squat_clean_grip', squat('ex_squat_clean_grip', 'clean')], ['ex_squat_rack', squat('ex_squat_rack', 'rack')], ['ex_squat_goblet', squat('ex_squat_goblet', 'goblet')], ['ex_squat_db', squat('ex_squat_db', 'db')], ['ex_squat_sumo', squat('ex_squat_sumo', 'low', { wide: true })],
  ['ex_squat_box', squat('ex_squat_box', 'out', { box: true })], ['ex_squat_front_box', squat('ex_squat_front_box', 'front', { box: true })], ['ex_squat_goblet_box', squat('ex_squat_goblet_box', 'goblet', { box: true })], ['ex_squat_db_box', squat('ex_squat_db_box', 'db', { box: true })],
  ['ex_curl_hammer', (scene, sk) => repOf(scene, sk, 'ex_curl_hammer', UPPER.curl as RepPair)], ['ex_curl_reverse', (scene, sk) => repOf(scene, sk, 'ex_curl_reverse', UPPER.curl as RepPair)],
  ['ex_bench_press_close', (scene, sk) => repOf(scene, sk, 'ex_bench_press_close', CLOSE_BENCH)],
  ['ex_pushup_close', pushup('ex_pushup_close', 0.13, 0.530, bothDir(0.25, 0.2, -1), bothDir(0.25, 0.4, -1))], ['ex_pushup_wide', pushup('ex_pushup_wide', 0.40, 0.478, bothDir(1, 0.2, -0.3), bothDir(1, 0.5, -0.35))],
  // the bar held behind the thighs, the shoulders straight up and down (ex_shrug's own shrug)
  ['ex_shrug_behind', (scene, sk) => { const p = (y: number, up: number): Pose => ({ bones: { ...STAND, LeftShoulder: [0, 0, up], RightShoulder: [0, 0, -up] }, feet: STANCE, hands: both(0.24, y, -0.13), poles: bothDir(0.6, 0, -0.8), hipsY: 0, hipsZ: 0.02 }); return rep(scene, sk, 'ex_shrug_behind', p(0.85, 0), p(0.94, 24), 0.5, 0.4, 0.6, 0.3); }],
  // the bar in front of the thighs; up on the toes, and a jump, with the bar across the upper back (lane/workout-moves, 2026-12-29)
  ['ex_shrug_bar', (scene, sk) => { const p = (y: number, up: number): Pose => ({ bones: { ...STAND, LeftShoulder: [0, 0, up], RightShoulder: [0, 0, -up] }, feet: STANCE, hands: both(0.25, y, 0.15), poles: bothDir(0.6, 0, -0.8), hipsY: 0 }); return rep(scene, sk, 'ex_shrug_bar', p(0.85, 0), p(0.94, 24), 0.5, 0.4, 0.6, 0.3); }],
  ['ex_calf_raise_bar', (scene, sk) => { const p = (up: number): Pose => ({ ...BAR_BACK, bones: { ...STAND, ...BAR_BACK.bones, LeftFoot: [34 * up, 0, 0], RightFoot: [34 * up, 0, 0] }, feet: both(0.13, ANKLE + 0.09 * up, 0.045), kneePoles: bothDir(0.1, 0, 1), hipsY: 0.09 * up }); return rep(scene, sk, 'ex_calf_raise_bar', p(0), p(1), 0.6, 0.4, 0.8, 0.3); }],
  ['ex_jump_bar', jumpBar],
  ['ex_lunge_bar', (scene, sk) => lunge(scene, sk, 'ex_lunge_bar', 0.82, BAR_BACK)], ['ex_reverse_lunge_bar', (scene, sk) => lunge(scene, sk, 'ex_reverse_lunge_bar', -0.82, BAR_BACK)],
];
