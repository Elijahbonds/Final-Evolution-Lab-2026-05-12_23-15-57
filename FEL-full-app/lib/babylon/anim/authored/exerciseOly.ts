// The barbell clean and snatch families (DEMO-LOOPS-5, 2026-11-03): one parametric lift, read against the movement each entry
// was imported as (free-exercise-db): the start (the floor, below the knees, the hang at the hips), the pull (the second
// pull's triple extension and shrug), and how the bar is received — in the front rack (the clean) or locked out overhead
// on a wide grip (the snatch), at full depth, in a power (quarter) squat, or in a split; or not at all (the pull, the
// shrug). The clean and press and the clean and jerk carry on from the rack. Same kit and pipeline as the library's loops.
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { ANKLE, STAND, both, bothDir, mix, type ExKey, type Pair } from './exerciseKit';
import { run, at, outOfSplit } from './exerciseBody';

type Pose = Omit<ExKey, 't'>;
type Builder = (scene: Scene, sk: Skeleton) => AnimationGroup | null;
type Grip = 'clean' | 'snatch';
type Start = 'floor' | 'knee' | 'hang';
type Catch = 'full' | 'power' | 'split' | 'none' | 'shrug' | 'muscle';
type Then = 'press' | 'jerk' | null;

const FEET = both(0.15, ANKLE, 0.06);
const KNEES = bothDir(0.25, 0, 1);
/** both hands from the posed shoulders (Left +x is in toward the middle): the clean's grip just outside the legs, the
 *  snatch's wide */
const gripOf = (g: Grip, y: number, z: number): Pair => { const x = g === 'clean' ? 0.02 : -0.20; return { Left: [x, y, z], Right: [-x, y, z] }; };
const ELBOWS_OUT_BACK = bothDir(0.7, 0, -0.5);

/** the bar on the floor at the shins, the hips down, the back flat, the shoulders just in front of the bar */
const floor = (g: Grip): Pose => ({ bones: { Hips: [54, 0, 0], Spine: [2, 0, 0], Neck: [-30, 0, 0], LeftFoot: [-22, 0, 0], RightFoot: [-22, 0, 0] }, feet: FEET, kneePoles: KNEES, hands: both(g === 'clean' ? 0.24 : 0.44, 0.27, 0.14), poles: ELBOWS_OUT_BACK, hipsY: -0.42 });
/** the bar just below the knees (the first pull's end, the hang below the knees) */
const knee = (g: Grip): Pose => ({ bones: { Hips: [42, 0, 0], Spine: [2, 0, 0], Neck: [-24, 0, 0], LeftFoot: [-10, 0, 0], RightFoot: [-10, 0, 0] }, feet: FEET, kneePoles: KNEES, rel: g === 'clean' ? gripOf(g, -0.57, 0.08) : gripOf(g, -0.49, 0.215), poles: ELBOWS_OUT_BACK, hipsY: -0.17 });
/** the hang: the bar at the hips, the knees soft, the torso inclined a little forward */
const hangOf = (g: Grip): Pose => ({ bones: { Hips: [20, 0, 0], Spine: [2, 0, 0], Neck: [-12, 0, 0], LeftFoot: [-6, 0, 0], RightFoot: [-6, 0, 0] }, feet: FEET, kneePoles: KNEES, rel: g === 'clean' ? gripOf(g, -0.565, 0.09) : gripOf(g, -0.50, 0.18), poles: ELBOWS_OUT_BACK, hipsY: -0.07 });
/** the second pull's peak: hips, knees and ankles extended, up on the toes, the shoulders shrugged to the ears */
const extendOf = (g: Grip): Pose => ({ bones: { Hips: [-6, 0, 0], Spine: [-2, 0, 0], Neck: [0, 0, 0], LeftFoot: [26, 0, 0], RightFoot: [26, 0, 0] }, feet: both(0.15, ANKLE + 0.07, 0.04), kneePoles: KNEES, rel: gripOf(g, -0.44, 0.18), poles: bothDir(0.8, 0.2, -0.4), hipsY: 0.07 });
/** the elbows high and out, the bar riding up close to the body, the feet coming off the floor to move */
const pullOf = (g: Grip): Pose => ({ bones: { ...STAND, Hips: [0, 0, 0] }, feet: both(0.15, ANKLE + 0.03, 0.04), kneePoles: KNEES, rel: gripOf(g, g === 'clean' ? -0.01 : 0.06, 0.17), poles: bothDir(1, 0.6, 0), hipsY: 0.05 });

/** the receiving position: the bar racked on the front of the shoulders, elbows forward (the clean), or locked out overhead
 *  (the snatch); at full depth, in a quarter squat, or in a split */
function receivedOf(g: Grip, depth: 'full' | 'power' | 'split' | 'stand'): Pose {
  const rel: Pair = g === 'clean' ? { Left: [-0.03, -0.06, 0.15], Right: [0.03, -0.06, 0.15] } : gripOf('snatch', 0.52, -0.04);
  const poles = g === 'clean' ? bothDir(0.35, -0.9, 0.7) : bothDir(1, 0.1, -0.2);
  if (depth === 'split') return { bones: { Hips: [4, 0, 0], Spine: [0, 0, 0], Neck: [-6, 0, 0], RightFoot: [20, 0, 0] }, feet: { Left: [-0.15, ANKLE, 0.34], Right: [0.15, 0.13, -0.44] }, kneePoles: { Left: [-0.1, 0, 1], Right: [0, -1, 0.4] }, rel, poles, hipsY: -0.22 };
  if (depth === 'stand') return { bones: { ...STAND, Spine: [0, 0, 0] }, feet: FEET, kneePoles: KNEES, rel, poles, hipsY: 0 };
  const deep = depth === 'full';
  return { bones: { Hips: [deep ? 20 : 14, 0, 0], Spine: [2, 0, 0], Neck: [-10, 0, 0], LeftFoot: [deep ? -34 : -14, 0, 0], RightFoot: [deep ? -34 : -14, 0, 0] }, feet: both(0.19, ANKLE, 0.08), kneePoles: bothDir(0.35, 0, 1), rel, poles, hipsY: deep ? -0.42 : -0.15 };
}

/** `still`: the bar rests on blocks at the knee, so the lift starts from a dead stop and goes back to one. `bells`: a dumbbell in each hand, at the sides and
 *  then on the fronts of the shoulders. (lane/workout-moves) */
function lift(name: string, g: Grip, start: Start, how: Catch, then: Then = null, o: { still?: boolean; bells?: boolean } = {}): Builder {
  const grip = (g1: Grip, y: number, z: number): Pair => (o.bells ? { Left: [-0.11, y + 0.03, z - 0.02], Right: [0.11, y + 0.03, z - 0.02] } : gripOf(g1, y, z));
  const hang = (g1: Grip): Pose => ({ ...hangOf(g1), rel: g1 === 'clean' ? grip(g1, -0.565, o.bells ? 0.14 : 0.09) : grip(g1, -0.50, 0.18) }), extend = (g1: Grip): Pose => ({ ...planted(extendOf(g1), ANKLE + 0.07), rel: grip(g1, -0.44, o.bells ? 0.24 : 0.18) }), pullHigh = (g1: Grip): Pose => planted(o.bells ? { ...pullOf(g1), rel: grip(g1, -0.20, 0.12) } : pullOf(g1), ANKLE + 0.03);
  // (the feet stay on their spot, the heels up and down over the same toes: stepping out 4 cm they went through the floor)
  const planted = (p: Pose, y = ANKLE): Pose => (how !== 'split' ? { ...p, feet: both(0.15, y, 0.06) } : p);
  const received = (g1: Grip, depth: 'full' | 'power' | 'split' | 'stand'): Pose => planted(o.bells ? { ...receivedOf(g1, depth), rel: { Left: [-0.06, -0.08, 0.15], Right: [0.06, -0.08, 0.15] }, poles: bothDir(0.35, -1, 0.15) } : receivedOf(g1, depth));
  const low = (): Pose => (o.bells ? { ...knee(g), rel: grip(g, -0.56, 0.17) } : knee(g));
  const S = start === 'floor' ? (o.bells ? { ...floor(g), hands: both(0.32, 0.27, 0.16) } : how === 'muscle' ? { ...floor(g), hands: both(0.44, 0.29, 0.20) } : floor(g)) : start === 'knee' ? low() : hang(g);
  const keys: ExKey[] = [at(S, 0, true)];
  let t = 0;
  const add = (p: Pose, dt: number, hold = false) => { t += dt; keys.push(at(p, t, hold)); };
  if (o.still) add(S, 0.5, true);
  if (start === 'floor') add(low(), 0.55);
  if (start !== 'hang') add(hang(g), 0.3);
  if (how === 'shrug') {
    add({ ...hang(g), rel: grip(g, -0.49, 0.06), bones: { ...hang(g).bones, Neck: [-8, 0, 0] } }, 0.35, true);
    add(hang(g), 0.5, true);
    return (scene, sk) => run(scene, sk, name, t + 0.6, keys, true);
  }
  add(extend(g), 0.22, true);
  if (how === 'none') {
    add(extend(g), 0.25, true);
    if (start !== 'hang') add(low(), 0.8);
    return (scene, sk) => run(scene, sk, name, t + (start === 'floor' ? 0.9 : 0.8), keys, true);
  }
  add(pullHigh(g), 0.14);
  if (how === 'muscle') {
    add(received(g, 'stand'), 0.4, true);
  } else {
    // the turnover, solved at every quarter of the way: the elbows swing from out-and-up to under the bar on an arc. (One key
    // at each end left the whole swing to two frames: the elbow 0.3 m in 1/15 s while the hands hardly moved.)
    const hi = pullHigh(g), rc = received(g, how);
    for (let n = 1; n < 4; n++) {
      // (the pole turns evenly about the forearm's axis, which points forward here: from 31 deg above level to 55 deg under it.
      // A straight mix of the two poles left three quarters of the turn to the last key.)
      const u = n / 4, m0 = mix(hi, rc, u), up = how === 'split' ? 0.12 * Math.sin(Math.PI * u) : 0, lifted = (f: [number, number, number]): [number, number, number] => [f[0], f[1] + up, f[2]], m = up ? { ...m0, feet: { Left: lifted(m0.feet!.Left!), Right: lifted(m0.feet!.Right!) } } : m0, deg = g === 'clean' ? 31 - (how === 'power' ? (o.still ? 84 : start === 'hang' ? 82 : 78) : 86) * u : 31 - 25 * u, c = Math.cos((deg * Math.PI) / 180), sn = Math.sin((deg * Math.PI) / 180);
      add({ ...m, poles: bothDir(c, sn, g === 'clean' ? 0.25 * u : -0.2 * u) }, 0.05);
    }
    add(rc, 0.05, true);
    add(received(g, how), 0.35, true);
    if (how === 'split') { keys.push(...outOfSplit(rc, received(g, 'stand'), t, 0.95)); t += 0.95; } else add(received(g, 'stand'), how === 'full' ? 0.9 : 0.6, true);
  }
  add(received(g, 'stand'), 0.4, true);
  if (then === 'press') {
    add({ ...received('clean', 'stand'), rel: { Left: [0.0, 0.62, -0.02], Right: [0.0, 0.62, -0.02] }, poles: bothDir(1, 0.1, -0.1) }, 0.8, true);
    add({ ...received('clean', 'stand'), rel: { Left: [0.0, 0.62, -0.02], Right: [0.0, 0.62, -0.02] }, poles: bothDir(1, 0.1, -0.1) }, 0.3, true);
    add(received('clean', 'stand'), 0.8, true);
  } else if (then === 'jerk') {
    const over: Pair = { Left: [0.0, 0.60, -0.02], Right: [0.0, 0.60, -0.02] };
    add({ ...received('clean', 'stand'), bones: { Hips: [6, 0, 0], Spine: [0, 0, 0], LeftFoot: [-8, 0, 0], RightFoot: [-8, 0, 0] }, hipsY: -0.09 }, 0.45, true);
    const drive: Pose = { ...received('clean', 'stand'), bones: { ...STAND, LeftFoot: [16, 0, 0], RightFoot: [16, 0, 0] }, rel: { Left: [0.0, 0.24, 0.06], Right: [0.0, 0.24, 0.06] }, poles: bothDir(0.8, -0.3, 0.2), hipsY: 0.03 };
    const split: Pose = { ...receivedOf('clean', 'split'), rel: over, poles: bothDir(1, 0.1, -0.1) };
    add(drive, 0.2);
    // the split, keyed at every quarter of the step: the feet travel evenly, 16 cm off the floor at the middle (under that the toes dragged). (`run` lifts a
    // stepping foot 12 cm at the half-way key, which on a 0.22 s step stopped the foot in the air: 4 m/s, a halt, 3.5 m/s.)
    for (let n = 1; n < 4; n++) {
      const u = n / 4, m = mix(drive, split, u), up = 0.17 * Math.sin(Math.PI * u);
      add({ ...m, feet: { Left: [m.feet!.Left![0], m.feet!.Left![1] + up, m.feet!.Left![2]], Right: [m.feet!.Right![0], m.feet!.Right![1] + up, m.feet!.Right![2]] } }, 0.095);
    }
    add(split, 0.095, true);
    add(split, 0.35, true);
    keys.push(...outOfSplit(split, { ...received('clean', 'stand'), rel: over, poles: bothDir(1, 0.1, -0.1) }, t, 0.95)); t += 0.95;
    add(received('clean', 'stand'), 0.7, true);
  }
  // the bar back down to where it started (from overhead it comes down in front of the face, not through it)
  if (g === 'snatch') { add({ ...pullHigh(g), rel: grip(g, 0.10, 0.27), bones: { ...STAND, Hips: [2, 0, 0] }, feet: received(g, 'stand').feet, hipsY: -0.02 }, 0.42); add(hang(g), 0.42, true); } else add(hang(g), 0.8, true);
  if (start !== 'hang') add(low(), 0.5);
  return (scene, sk) => run(scene, sk, name, t + (start === 'floor' ? 0.7 : start === 'knee' ? 0.4 : 0.5), keys, true);
}

/** ex_bb_snatch_balance — the bar on the back of the shoulders, the snatch grip: a short dip and drive (the heave), then drop
 *  under it to the bottom of the overhead squat as the arms punch it to lockout; stand up; and the bar back down. */
const snatchBalance: Builder = (scene, sk) => {
  const back: Pair = { Left: [-0.22, 0.02, -0.10], Right: [0.22, 0.02, -0.10] };
  const top: Pose = { bones: { ...STAND, Hips: [2, 0, 0] }, feet: FEET, kneePoles: KNEES, rel: back, poles: bothDir(0.3, -1, -0.3), hipsY: 0 };
  const dip: Pose = { ...top, bones: { Hips: [8, 0, 0], Spine: [0, 0, 0], Neck: [-4, 0, 0], LeftFoot: [-10, 0, 0], RightFoot: [-10, 0, 0] }, hipsY: -0.09 };
  const pop: Pose = { ...top, bones: { ...STAND, LeftFoot: [14, 0, 0], RightFoot: [14, 0, 0] }, rel: { Left: [-0.21, 0.18, -0.08], Right: [0.21, 0.18, -0.08] }, poles: bothDir(1, 0.2, -0.3), hipsY: 0.03 };
  const low: Pose = { ...receivedOf('snatch', 'full'), feet: FEET };   // (the feet stay on their spots: 4 cm wider at the bottom, they slid there)
  return run(scene, sk, 'ex_bb_snatch_balance', 4.0, [
    at(top, 0, true), at(dip, 0.4, true), at(pop, 0.58), at(low, 0.95, true), at(low, 1.4, true),
    at(receivedOf('snatch', 'stand'), 2.3, true), at(receivedOf('snatch', 'stand'), 2.7, true), at(top, 3.5, true),
  ], true);
};

/** From the rack (lane/workout-moves, 2026-12-28): a short straight dip, a hard drive with the legs, and the bar finished overhead: pressed out on long
 *  legs (`push`), caught in a quarter squat (`power`), in a split (`split`), or only the dip and drive (`dip`). `behind`: from the upper back. */
function fromRack(name: string, how: 'push' | 'power' | 'full' | 'split' | 'dip', behind = false): Builder {
  const rel: Pair = behind ? { Left: [-0.17, -0.02, -0.08], Right: [0.17, -0.02, -0.08] } : { Left: [-0.03, -0.06, 0.15], Right: [0.03, -0.06, 0.15] };
  const rack: Pose = { ...receivedOf('clean', 'stand'), rel, ...(behind ? { poles: bothDir(0.3, -1, -0.3) } : {}) }, over: Pair = { Left: [0.0, 0.60, -0.02], Right: [0.0, 0.60, -0.02] }, long = bothDir(1, 0.1, -0.1);
  const dip: Pose = { ...rack, bones: { Hips: [4, 0, 0], Spine: [0, 0, 0], Neck: [-2, 0, 0] }, hipsY: -0.11 };
  const drive: Pose = { ...rack, bones: { ...STAND, LeftFoot: [16, 0, 0], RightFoot: [16, 0, 0] }, feet: both(0.15, ANKLE + 0.05, 0.06), rel: { Left: [-0.02, 0.24, behind ? -0.02 : 0.15], Right: [0.02, 0.24, behind ? -0.02 : 0.15] }, poles: bothDir(0.8, -0.3, 0.2), hipsY: 0.045 };
  const up: Pose = { ...receivedOf('clean', 'stand'), rel: over, poles: long };
  const keys: ExKey[] = [at(rack, 0, true), at(dip, 0.4, true)];
  let t = 0.6;
  if (how === 'dip') { keys.push(at({ ...rack, hipsY: 0.0 }, 0.75, true)); t = 1.2; }
  else {
    keys.push(at(drive, 0.62));
    if (how === 'push') { keys.push(at(up, 0.98, true), at(up, 1.4, true)); t = 1.4; }
    else {
      const c: Pose = { ...receivedOf('clean', how), rel: over, poles: long, feet: how !== 'split' ? FEET : { Left: [-0.15, ANKLE, 0.34], Right: [0.15, 0.14, -0.44] } };
      if (how === 'split') {   // the feet leave together; coming back, the front one steps in first, then the back one
        const fly: Pose = { ...c, bones: { ...STAND, RightFoot: [16, 0, 0] }, feet: { Left: [-0.15, ANKLE + 0.09, 0.31], Right: [0.15, 0.25, -0.40] }, rel: { Left: [0.0, 0.52, 0.0], Right: [0.0, 0.52, 0.0] }, hipsY: -0.10 };
        const front: Pose = { ...c, feet: { Left: FEET.Left, Right: c.feet!.Right }, hipsY: -0.12, hipsZ: -0.10 };
        keys.push(at({ ...fly, feet: { Left: [-0.15, ANKLE + 0.10, 0.08], Right: [0.15, ANKLE + 0.15, 0.04] }, rel: { Left: [0.0, 0.38, 0.04], Right: [0.0, 0.38, 0.04] }, hipsY: 0.0 }, 0.75), at({ ...fly, feet: { Left: [-0.15, ANKLE + 0.10, 0.24], Right: [0.15, 0.27, -0.20] }, rel: { Left: [0.0, 0.46, 0.02], Right: [0.0, 0.46, 0.02] }, hipsY: -0.05 }, 0.85), at(fly, 0.94), at(c, 1.05, true), at(c, 1.3, true), at({ ...c, feet: { Left: [-0.15, ANKLE + 0.07, 0.20], Right: c.feet!.Right }, hipsY: -0.16, hipsZ: -0.05 }, 1.5), at(front, 1.7, true), at({ ...front, feet: { Left: FEET.Left, Right: [0.15, 0.20, -0.18] }, hipsY: -0.05, hipsZ: -0.03 }, 2.0), at(up, 2.35, true), at(up, 2.55, true)); t = 2.55;
      } else { const d = how === 'full' ? 0.12 : 0; keys.push(at(c, 0.88 + d, true), at(c, 1.2 + d, true), at(up, 1.8 + 3 * d, true), at(up, 2.1 + 3 * d, true)); t = 2.1 + 3 * d; }
    }
    keys.push(at(rack, t + 0.8, true)); t += 1.3;
  }
  return (scene, sk) => run(scene, sk, name, t, keys, true);
}

/** ex_bb_jerk_balance — already in a short split, the bar at the forehead: the front foot steps out as the arms punch the bar to lockout, straight over
 *  the hips; the foot comes back and the bar comes down for the next. */
const jerkBalance: Builder = (scene, sk) => {
  const full: Pose = { ...receivedOf('clean', 'split'), rel: { Left: [0, 0.60, -0.02], Right: [0, 0.60, -0.02] }, poles: bothDir(1, 0.1, -0.1) };
  const half: Pose = { ...full, feet: { Left: [-0.15, ANKLE, 0.10], Right: full.feet!.Right }, rel: { Left: [-0.03, 0.22, 0.14], Right: [0.03, 0.22, 0.14] }, poles: bothDir(0.8, -0.5, 0.3), hipsY: -0.13, hipsZ: -0.10 };
  return run(scene, sk, 'ex_bb_jerk_balance', 3.4, [at(half, 0, true), at(half, 0.4, true), at(full, 0.78, true), at(full, 1.6, true), at(half, 2.5, true)], true);
};

export const OLY_BUILDERS: readonly [string, Builder][] = [
  ['ex_bb_push_press', fromRack('ex_bb_push_press', 'push')], ['ex_bb_push_press_behind', fromRack('ex_bb_push_press_behind', 'push', true)], ['ex_bb_power_jerk', fromRack('ex_bb_power_jerk', 'power')],
  ['ex_bb_jerk_balance', jerkBalance], ['ex_bb_squat_jerk', fromRack('ex_bb_squat_jerk', 'full')], ['ex_bb_split_jerk', fromRack('ex_bb_split_jerk', 'split')], ['ex_bb_jerk_dip', fromRack('ex_bb_jerk_dip', 'dip')],
  ['ex_bb_clean', lift('ex_bb_clean', 'clean', 'floor', 'full')],
  ['ex_bb_power_clean', lift('ex_bb_power_clean', 'clean', 'floor', 'power')],
  ['ex_bb_hang_clean', lift('ex_bb_hang_clean', 'clean', 'hang', 'full')],
  ['ex_bb_hang_clean_low', lift('ex_bb_hang_clean_low', 'clean', 'knee', 'full')],
  ['ex_bb_split_clean', lift('ex_bb_split_clean', 'clean', 'floor', 'split')],
  ['ex_bb_clean_pull', lift('ex_bb_clean_pull', 'clean', 'floor', 'none')],
  ['ex_bb_clean_shrug', lift('ex_bb_clean_shrug', 'clean', 'hang', 'shrug')],
  ['ex_bb_clean_press', lift('ex_bb_clean_press', 'clean', 'floor', 'power', 'press')],
  ['ex_bb_clean_jerk', lift('ex_bb_clean_jerk', 'clean', 'floor', 'full', 'jerk')],
  ['ex_bb_snatch', lift('ex_bb_snatch', 'snatch', 'floor', 'full')],
  ['ex_bb_power_snatch', lift('ex_bb_power_snatch', 'snatch', 'floor', 'power')],
  ['ex_bb_hang_snatch', lift('ex_bb_hang_snatch', 'snatch', 'hang', 'full')],
  ['ex_bb_hang_snatch_low', lift('ex_bb_hang_snatch_low', 'snatch', 'knee', 'full')],
  ['ex_bb_split_snatch', lift('ex_bb_split_snatch', 'snatch', 'floor', 'split')],
  ['ex_bb_snatch_pull', lift('ex_bb_snatch_pull', 'snatch', 'floor', 'none')],
  ['ex_bb_snatch_shrug', lift('ex_bb_snatch_shrug', 'snatch', 'hang', 'shrug')],
  ['ex_bb_muscle_snatch', lift('ex_bb_muscle_snatch', 'snatch', 'floor', 'muscle')],
  ['ex_bb_snatch_balance', snatchBalance],
  ['ex_bb_block_clean', lift('ex_bb_block_clean', 'clean', 'knee', 'full', null, { still: true })], ['ex_bb_block_power_clean', lift('ex_bb_block_power_clean', 'clean', 'knee', 'power', null, { still: true })],
  ['ex_bb_block_snatch', lift('ex_bb_block_snatch', 'snatch', 'knee', 'full', null, { still: true })], ['ex_bb_block_power_snatch', lift('ex_bb_block_power_snatch', 'snatch', 'knee', 'power', null, { still: true })],
  ['ex_bb_hang_power_clean', lift('ex_bb_hang_power_clean', 'clean', 'hang', 'power', null)], ['ex_db_clean', lift('ex_db_clean', 'clean', 'hang', 'power', null, { bells: true })],
];
