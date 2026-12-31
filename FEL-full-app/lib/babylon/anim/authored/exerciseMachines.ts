// THE MACHINE'S OWN MOVEMENT (lane/workout-moves, owner 2026-12-31: "Make all the movements accurate to the type of machines they'd use"). The library
// showed a machine exercise with the free-weight loop nearest to it. A machine decides the path: a guided (Smith) bar only goes straight up and down, a
// stepper's foot rides a pedal, a crunch machine has the triceps on its pads. These loops keep to that path. What the body sits in, pushes and pulls is
// drawn by lib/library/rigs.ts. Same conventions as exercise.ts (targets in the FINAL frame, `rel` from the posed shoulder, Left is −x).
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { ANKLE, ELBOWS_OUT, HANG_POLES, SEATED, SEAT_Y, STANCE, STAND, both, bothDir, incline, lie, loop, rep, seat, type Deg3, type ExKey, type Pair, type V3 } from './exerciseKit';
import { at, other, run, sx } from './exerciseBody';
import { carry } from './exerciseAthletic';
import { BAR_BACK } from './exerciseStrength';
import { CALF_STEP, decl } from './exerciseVariants';

type Pose = Omit<ExKey, 't'>;
type Side = 'Left' | 'Right';
type Builder = (scene: Scene, sk: Skeleton) => AnimationGroup | null;
const two = (name: string, a: Pose, b: Pose, [go, hold, back, rest]: readonly [number, number, number, number]): [string, Builder] => [name, (scene, sk) => rep(scene, sk, name, a, b, go, hold, back, rest)];

// ── the guided bar: one line straight up and down, `z` never changes ───────────────────────────────────────────────────
/** How far in front of (+) or behind (−) the hips each guided lift's bar runs, m. rigs.ts stands the rails on the same line. */
export const SMITH_Z = { bench: -0.38, close: -0.36, incline: -0.20, decline: -0.31, press: 0.17, row: 0.30, rdl: 0.17, upright: 0.20, clean: 0.17 } as const;
const bar = (x: number, y: number, z: number): Pick<ExKey, 'handsAt'> => ({ handsAt: both(x, y, z) });
const WIDE = bothDir(0.7, -0.6, 0.05), CLOSE = bothDir(0.25, -0.9, 0.3);
const PRESS_UP = bothDir(0.5, -1, 0.2);

/** Under the guided bar with the feet a little ahead of it: the hips sit back and down, the chest stays tall, the bar does not travel. `u` 0 up, 1 down. */
const smithSquat = (u: number): Pose => ({
  bones: { ...(u ? {} : STAND), ...BAR_BACK.bones, Hips: [20 * u, 0, 0], Spine: [4 * u, 0, 0], Neck: [-12 * u, 0, 0], LeftFoot: [-24 * u, 0, 0], RightFoot: [-24 * u, 0, 0] },
  feet: both(0.18, ANKLE, 0.20), kneePoles: bothDir(0.35, 0, 1), rel: BAR_BACK.rel, poles: BAR_BACK.poles, hipsY: -0.02 - 0.44 * u, hipsZ: 0.0 - 0.175 * u,
});
/** One leg out in front, the other bends all the way: the bar holds the balance, so the trunk stays taller than in the free one. */
const smithPistol = (u: number): Pose => ({
  bones: { ...BAR_BACK.bones, Hips: [24 * u, 0, 0], Spine: [10 * u, 0, 0], Neck: [-14 * u, 0, 0], RightUpLeg: [-44 - 76 * u, 0, 0], RightLeg: [10 - 4 * u, 0, 0], RightFoot: [-10, 0, 0], LeftFoot: [-34 * u, 0, 0] },
  feet: { Left: [-0.08, ANKLE, 0.14] }, kneePoles: { Left: [0, 0, 1] }, rel: BAR_BACK.rel, poles: BAR_BACK.poles, hipsY: -0.01 - 0.56 * u, hipsZ: 0.0 - 0.215 * u,
});
const smithRow = (y: number, u: number): Pose => ({
  bones: { Hips: [48, 0, 0], Spine: [4, 0, 0], Neck: [-24, 0, 0], LeftLeg: [18, 0, 0], RightLeg: [18, 0, 0] }, feet: both(0.14, ANKLE, 0.18), kneePoles: bothDir(0.1, 0, 1), ...bar(0.21, y, SMITH_Z.row), poles: u ? bothDir(0.4, 0.5, -0.8) : ELBOWS_OUT, hipsY: -0.08,
});
const smithHinge = (u: number): Pose => ({
  bones: { Hips: [66 * u, 0, 0], Spine: [2, 0, 0], Neck: [-22 * u, 0, 0], ...(u ? {} : { LeftLeg: [6, 0, 0] as Deg3, RightLeg: [6, 0, 0] as Deg3 }) }, feet: both(0.13, ANKLE, 0.07), kneePoles: bothDir(0.1, 0, 1),
  ...bar(0.22, 0.90 - 0.36 * u, SMITH_Z.rdl), poles: HANG_POLES, hipsY: -0.11 * u, hipsZ: 0.02 - 0.22 * u,
});
/** On the balls of the feet on a block, the heels dropping below it: `arms` hold the guided bar on the back or the pads' handles. */
const calfOnBlock = (name: string, arms: Pose): Builder => (scene, sk) => {
  const p = (up: boolean): Pose => ({
    ...arms, bones: { ...STAND, ...arms.bones, LeftFoot: [up ? 34 : -20, 0, 0], RightFoot: [up ? 34 : -20, 0, 0] },
    feet: both(0.13, up ? CALF_STEP + ANKLE + 0.09 : CALF_STEP + ANKLE - 0.05, 0.08), kneePoles: bothDir(0.1, 0, 1), hipsY: up ? CALF_STEP + 0.09 : CALF_STEP - 0.05,
  });
  return rep(scene, sk, name, p(false), p(true), 0.7, 0.4, 0.8, 0.35, { free: ['feet'] });
};
const uprightOne = (y: number, u: number): Pose => ({ bones: { ...STAND }, feet: STANCE, handsAt: { Right: [0.19, y, SMITH_Z.upright] }, hands: { Left: [-0.24, 0.84, 0.06] }, poles: { Right: u ? [1, 0.5, 0] : [1, -0.2, -0.2], Left: [-0.2, -0.3, -0.9] }, hipsY: 0 });

/** ex_smith_clean — from the thighs the hips snap tall and the shoulders shrug, the elbows come up and through, and the bar lands on the fronts of the
 *  shoulders over soft knees. The rails keep it on one line, so the body moves round the bar and not the bar round the body. */
const smithClean: Builder = (scene, sk) => {
  const feet = both(0.15, ANKLE, 0.07), z = SMITH_Z.clean, kneePoles = bothDir(0.15, 0, 1);
  const hang: Pose = { bones: { Hips: [30, 0, 0], Spine: [4, 0, 0], Neck: [-14, 0, 0], LeftFoot: [-8, 0, 0], RightFoot: [-8, 0, 0] }, feet, kneePoles, ...bar(0.20, 0.80, z), poles: ELBOWS_OUT, hipsY: -0.08, hipsZ: -0.12 };
  const tall: Pose = { bones: { ...STAND, LeftShoulder: [0, 0, 18], RightShoulder: [0, 0, -18] }, feet, kneePoles, ...bar(0.20, 0.97, z), poles: ELBOWS_OUT, hipsY: 0.0, hipsZ: 0.0 };
  const pull: Pose = { ...tall, ...bar(0.20, 1.18, z), poles: bothDir(1, 0.4, 0), hipsY: -0.02 };
  const rack: Pose = { bones: { Hips: [8, 0, 0], Spine: [0, 0, 0], Neck: [-4, 0, 0], LeftFoot: [-14, 0, 0], RightFoot: [-14, 0, 0] }, feet, kneePoles, ...bar(0.20, 1.27, z), poles: bothDir(0.3, -0.7, 1), hipsY: -0.12, hipsZ: -0.02 };
  const stand: Pose = { bones: { ...STAND }, feet, kneePoles, ...bar(0.20, 1.38, z), poles: bothDir(0.3, -0.7, 1), hipsY: 0 };
  return run(scene, sk, 'ex_smith_clean', 3.6, [at(hang, 0, true), at(hang, 0.35, true), at(tall, 0.65), at(pull, 0.82), at(rack, 1.0, true), at(stand, 1.5, true), at(stand, 1.9, true), at({ ...pull, hipsY: -0.02 }, 2.4), at(tall, 2.7), at(hang, 3.25, true)]);
};

/** ex_smith_lunge_jump (the lunge sprint) — under the guided bar in a split stance: sink, drive off the floor, swap the legs in the air, land in the other
 *  split. The bar stays on the back and the trunk stays tall. */
const smithLungeJump: Builder = (scene, sk) => {
  const low = (front: Side): Pose => { const back = other(front); return {
    bones: { ...BAR_BACK.bones, Hips: [2, 0, 0], Spine: [2, 0, 0], [`${front}Foot`]: [-14, 0, 0], [`${back}Foot`]: [-6, 0, 0] } as Record<string, Deg3>, feet: { [front]: [sx(front, 0.13), ANKLE, 0.27], [back]: [sx(back, 0.13), 0.15, -0.34] } as Pair,
    kneePoles: { [front]: [sx(front, 0.1), 0, 1], [back]: [0, -1, 0.3] } as Pair, rel: BAR_BACK.rel, poles: BAR_BACK.poles, hipsY: -0.30 }; };
  const air: Pose = { bones: { ...BAR_BACK.bones, Hips: [0, 0, 0], Spine: [0, 0, 0], LeftFoot: [20, 0, 0], RightFoot: [20, 0, 0] }, feet: both(0.13, ANKLE + 0.13, 0.0), kneePoles: bothDir(0.1, 0, 1), rel: BAR_BACK.rel, poles: BAR_BACK.poles, hipsY: 0.07 };
  const off = (front: Side): Pose => { const p = low(front), up = (f?: V3): V3 => [f![0], f![1] + (f![2] < 0 ? 0.17 : 0.11), f![2] * 0.95]; return { ...air, bones: { ...air.bones, [`${other(front)}Foot`]: [8, 0, 0], [`${front}Foot`]: [4, 0, 0] } as Record<string, Deg3>, feet: { Left: up(p.feet!.Left), Right: up(p.feet!.Right) }, kneePoles: p.kneePoles, hipsY: 0.0 }; };
  return loop(scene, sk, 'ex_smith_lunge_jump', 2.6, [at(low('Left'), 0, true), at(low('Left'), 0.4, true), at(off('Left'), 0.63), at(air, 0.80), at(off('Right'), 0.97), at(low('Right'), 1.25, true), at(low('Right'), 1.7, true), at(off('Right'), 1.93), at(air, 2.10), at(off('Left'), 2.27)]);
};

// ── seated and standing machines ───────────────────────────────────────────────────────────────────────────────────────
/** The handles of the shoulder pads: the fists just in front of the shoulders, the elbows down. */
const PAD_HANDLES: Pose = { rel: { Left: [-0.03, 0.02, 0.17], Right: [0.03, 0.02, 0.17] }, poles: bothDir(0.4, -1, 0.1) };
/** Seated in the crunch machine, the backs of the arms on its pads, a handle by each ear: the ribs come down toward the hips and the pads with them. */
const crunchSeat = (u: number): Pose => ({ ...SEATED, bones: { ...SEATED.bones, Hips: [2 + 4 * u, 0, 0], Spine: [22 * u, 0, 0], Spine1: [22 * u, 0, 0], Neck: [10 * u, 0, 0] }, rel: { Left: [-0.02, 0.17, 0.20], Right: [0.02, 0.17, 0.20] }, poles: bothDir(0.25, -0.5, 1), hipsY: SEAT_Y });

// ── the machines the legs keep turning ─────────────────────────────────────────────────────────────────────────────────
/** A loop of `n` keys round a circle, played twice: `f` says the body at angle `a`. */
const round = (name: string, turn: number, f: (a: number) => Pose, n = 12): Builder => (scene, sk) => loop(scene, sk, name, turn * 2, Array.from({ length: n * 2 }, (_, i) => ({ ...f((2 * Math.PI * (i % n)) / n), t: (turn * i) / n })), { free: ['feet', 'hands'] });
/** ex_elliptical — standing on the two foot plates, each foot on a long flat loop, the heel lifting at the back of it; the handles swing the other way round:
 *  the arm pushes as its own foot goes back. */
const elliptical = round('ex_elliptical', 1.2, (a) => {
  const foot = (p: number): V3 => [0, 0.30 + 0.065 * Math.cos(p), 0.04 + 0.19 * Math.sin(p)], R = foot(a), L = foot(a + Math.PI), pitch = (p: number) => 6 - 12 * Math.sin(p);
  return { bones: { Hips: [6, 0, 0], Spine: [2, 0, 0], Neck: [-6, 0, 0], RightFoot: [pitch(a), 0, 0], LeftFoot: [pitch(a + Math.PI), 0, 0] }, feet: { Left: [-0.12, L[1], L[2]], Right: [0.12, R[1], R[2]] }, kneePoles: bothDir(0.05, 0, 1),
    handsAt: { Left: [-0.23, 1.32, 0.40 - 0.10 * Math.sin(a + Math.PI)], Right: [0.23, 1.32, 0.40 - 0.10 * Math.sin(a)] }, poles: bothDir(0.6, -1, -0.2), hipsY: 0.155, hipsZ: 0.02 };
});
/** ex_stair_climber — the two-pedal stepper: one pedal sinks under the straightening leg as the other comes up, short even steps, the hands light on the rails. */
const stairClimber = round('ex_stair_climber', 1.2, (a) => {
  const y = (p: number) => 0.28 + 0.095 * Math.cos(p);
  return { bones: { Hips: [10, 0, 0], Spine: [2, 0, 0], Neck: [-10, 0, 0] }, feet: { Left: [-0.12, y(a + Math.PI), 0.10], Right: [0.12, y(a), 0.10] }, kneePoles: bothDir(0.05, 0, 1), handsAt: both(0.30, 1.16, 0.34), poles: bothDir(0.5, -0.6, -0.8), hipsX: -0.02 * Math.cos(a), hipsY: 0.13, hipsZ: -0.02 };
}, 8);
/** The step mill's stairs come down toward the body: rise and run of one step, and how far one is carried while a foot stands on it. */
export const STEP_MILL = { rise: 0.20, run: 0.25, y: 0.18, z: -0.10 } as const;
/** ex_step_mill — an escalator of real steps: the foot steps up onto the next one, takes the weight and rides it down and back while the other steps up. */
const stepMill = round('ex_step_mill', 1.5, (a) => {
  const foot = (p: number): V3 => {   // the first half of the turn it stands on a step that carries it down and back, the second it lifts to the one two up
    const u = (((p / (2 * Math.PI)) % 1) + 1) % 1, { rise, run, y, z } = STEP_MILL, top = { y: y + 2 * rise, z: z + 2 * run };
    if (u < 0.56) { const s = u / 0.56; return [0, top.y - (top.y - y) * s, top.z - (top.z - z) * s]; }
    const s = (u - 0.56) / 0.44, e = s * s * (3 - 2 * s); return [0, y + (top.y - y) * e + 0.12 * Math.sin(Math.PI * s), z + (top.z - z) * e - 0.05 * Math.sin(Math.PI * s)];
  };
  const R = foot(a), L = foot(a + Math.PI), pitch = (f: V3) => (f[2] < 0.02 ? 14 : 0);
  return { bones: { Hips: [8, 0, 0], Spine: [2, 0, 0], Neck: [-8, 0, 0], RightFoot: [pitch(R), 0, 0], LeftFoot: [pitch(L), 0, 0] }, feet: { Left: [-0.11, L[1] + ANKLE, L[2]], Right: [0.11, R[1] + ANKLE, R[2]] }, kneePoles: bothDir(0.05, 0, 1), handsAt: both(0.32, 1.42, 0.36), poles: bothDir(0.5, -0.6, -0.8), hipsY: 0.30, hipsZ: 0.03 };
}, 16);
/** ex_air_bike — the fan bike: the pedals turn and the two long handles go with them, one arm pushing as the other pulls. */
const airBike = round('ex_air_bike', 0.9, (a) => {
  const c = { y: 0.41, z: 0.10, r: 0.15 }, P = (p: number): V3 => [0, c.y + c.r * Math.cos(p), c.z + c.r * Math.sin(p)], R = P(a), L = P(a + Math.PI), foot = (p: number) => 6 - 10 * Math.cos(p);
  return { bones: { Hips: [14, 0, 0], Spine: [4, 0, 0], Neck: [-12, 0, 0], RightFoot: [foot(a), 0, 0], LeftFoot: [foot(a + Math.PI), 0, 0] }, feet: { Left: [-0.14, L[1], L[2]], Right: [0.14, R[1], R[2]] }, kneePoles: bothDir(0, 0.2, 1),
    handsAt: { Left: [-0.24, 1.20, 0.36 + 0.10 * Math.sin(a)], Right: [0.24, 1.20, 0.36 - 0.10 * Math.sin(a)] }, poles: bothDir(0.7, -0.8, -0.2), hipsY: 0.0, hipsZ: -0.10 };
});

// ── the sled, the strongman's implements ───────────────────────────────────────────────────────────────────────────────
/** ex_carry_zercher (Conan's wheel) — the wheel's arm lies in the crooks of the elbows, the hands locked together in front of the chest: tall, short steps. */
const ZERCHER: Pose = { rel: { Left: [0.12, -0.28, 0.24], Right: [-0.12, -0.28, 0.24] }, poles: bothDir(0.4, -1, 0.6), bones: { Hips: [-3, 0, 0] } };
/** ex_sled_harness — the straps over the shoulders, the sled behind: the whole body leans into it and walks. */
const HARNESS: Pose = { rel: { Left: [0.05, -0.20, 0.20], Right: [-0.05, -0.20, 0.20] }, poles: bothDir(0.5, -1, -0.2), bones: { Hips: [20, 0, 0], Neck: [-12, 0, 0] } };
/** ex_sled_press_walk (the forward drag with press) — facing away from the sled, a handle at each shoulder, leaning into the straps: step, press both
 *  handles straight out ahead, bring them back, step again; two steps forward and two back. */
const sledPressWalk: Builder = (scene, sk) => {
  const bent: Pick<Pose, 'rel' | 'poles'> = { rel: { Left: [-0.05, -0.12, 0.14], Right: [0.05, -0.12, 0.14] }, poles: bothDir(0.6, -0.8, -0.3) }, long: Pick<Pose, 'rel' | 'poles'> = { rel: { Left: [0.0, 0.02, 0.52], Right: [0.0, 0.02, 0.52] }, poles: bothDir(0.7, -0.7, 0) };
  const p = (l: number, r: number, arms: Pick<Pose, 'rel' | 'poles'>, lift: Partial<Record<Side, number>> = {}): Pose => ({
    bones: { Hips: [20, 0, 0], Spine: [2, 0, 0], Neck: [-14, 0, 0], LeftFoot: [lift.Left ? 6 : l < r ? 14 : -4, 0, 0], RightFoot: [lift.Right ? 6 : r < l ? 14 : -4, 0, 0] },
    feet: { Left: [-0.12, ANKLE + (lift.Left ?? (l < r ? 0.035 : 0)), l], Right: [0.12, ANKLE + (lift.Right ?? (r < l ? 0.035 : 0)), r] }, kneePoles: bothDir(0.08, 0, 1), ...arms, hipsY: -0.07, hipsZ: (l + r) / 2 - 0.03 });
  const S = 0.17;
  return run(scene, sk, 'ex_sled_press_walk', 5.6, [
    at(p(-S, S - 0.34, bent), 0, true), at(p(0, -S, bent, { Left: 0.08 }), 0.3), at(p(S, -S, bent), 0.6, true), at(p(S, -S, long), 1.05, true), at(p(S, -S, long), 1.25, true), at(p(S, -S, bent), 1.6, true),
    at(p(S, S, bent, { Right: 0.08 }), 1.9), at(p(S, 3 * S, bent), 2.2, true), at(p(S, 3 * S, long), 2.65, true), at(p(S, 3 * S, long), 2.85, true), at(p(S, 3 * S, bent), 3.2, true),
    at(p(S, S, bent, { Right: 0.08 }), 3.6), at(p(S, -S, bent), 4.0, true), at(p(0, -S, bent, { Left: 0.08 }), 4.5), at(p(-S, -S, bent), 5.0, true)]);
};
/** ex_tire_flip — chest and hands low on the tire, the hips down: drive it up with the legs, step in, and the hands turn over to push it past upright; then it
 *  is let down on the same path. (assumption: a real set goes on up the field; a loop has to come back to where it began.) */
export const TIRE = { across: 1.10, thick: 0.34, far: 1.62 } as const;
const tireFlip: Builder = (scene, sk) => {
  const rim = (deg: number, x = 0.24): Pair => { const r = (deg * Math.PI) / 180, l = TIRE.across - 0.02; return both(x, 0.09 + l * Math.sin(r), TIRE.far - l * Math.cos(r) - 0.03); };
  const low: Pose = { bones: { Hips: [58, 0, 0], Spine: [2, 0, 0], Neck: [-30, 0, 0], LeftFoot: [4, 0, 0], RightFoot: [4, 0, 0] }, feet: both(0.17, ANKLE, 0.0), kneePoles: bothDir(0.4, 0, 1), handsAt: rim(4), poles: bothDir(0.6, 0, -0.8), hipsY: -0.42, hipsZ: -0.22 };
  const drive: Pose = { bones: { Hips: [40, 0, 0], Spine: [0, 0, 0], Neck: [-18, 0, 0], LeftFoot: [6, 0, 0], RightFoot: [6, 0, 0] }, feet: both(0.17, ANKLE, 0.0), kneePoles: bothDir(0.25, 0, 1), handsAt: rim(30), poles: bothDir(0.6, -0.4, -0.6), hipsY: -0.14, hipsZ: -0.10 };
  const step: Pose = { bones: { Hips: [18, 0, 0], Spine: [0, 0, 0], Neck: [-10, 0, 0], LeftFoot: [2, 0, 0], RightFoot: [18, 0, 0] }, feet: { Left: [-0.15, ANKLE, 0.42], Right: [0.15, ANKLE + 0.05, 0.02] }, kneePoles: bothDir(0.15, 0, 1), handsAt: rim(56), poles: bothDir(0.7, -0.8, -0.2), hipsY: -0.10, hipsZ: 0.20 };
  const push: Pose = { bones: { Hips: [16, 0, 0], Spine: [2, 0, 0], Neck: [-8, 0, 0], LeftFoot: [0, 0, 0], RightFoot: [22, 0, 0] }, feet: { Left: [-0.15, ANKLE, 0.86], Right: [0.15, ANKLE + 0.06, 0.44] }, kneePoles: bothDir(0.12, 0, 1), handsAt: rim(84), poles: bothDir(0.7, -0.8, -0.2), hipsY: -0.08, hipsZ: 0.72 };
  const lift = (p: Pose, f: Partial<Record<Side, V3>>): Pose => ({ ...p, feet: { ...p.feet, ...f } });
  const mid: Pose = { ...push, bones: { ...push.bones, RightFoot: [4, 0, 0] }, feet: { Left: [-0.15, ANKLE, 0.42], Right: [0.15, ANKLE, 0.44] }, handsAt: rim(70), hipsZ: 0.38 };
  const stepL = lift({ ...step, bones: { ...step.bones, RightFoot: [6, 0, 0] }, handsAt: rim(44), hipsZ: 0.04 }, { Left: [-0.15, ANKLE + 0.09, 0.22], Right: [0.16, ANKLE, 0.0] }), closeR = lift({ ...step, handsAt: rim(63), hipsZ: 0.32 }, { Right: [0.15, ANKLE + 0.10, 0.24] }), outL = lift({ ...push, handsAt: rim(78), hipsZ: 0.56 }, { Left: [-0.15, ANKLE + 0.08, 0.64] });
  // (one foot at a time, each lifted over its own spot and set down on the next)
  return run(scene, sk, 'ex_tire_flip', 6.6, [at(low, 0, true), at(low, 0.45, true), at(drive, 1.1), at(stepL, 1.4), at(step, 1.7), at(closeR, 1.95), at(mid, 2.2), at(outL, 2.5), at(push, 2.8, true), at(push, 3.35, true), at(outL, 3.7), at(mid, 4.05), at(closeR, 4.35), at(step, 4.65), at(stepL, 4.95), at(drive, 5.3), at(low, 6.1, true)]);
};
/** ex_circus_bell — one thick-handled dumbbell from the floor: both hands bring it to the shoulder, then one arm presses it overhead with a dip of the
 *  knees, the other arm out for balance; back to the shoulder and down. */
const circusBell: Builder = (scene, sk) => {
  const feet = both(0.18, ANKLE, 0.08), kneePoles = bothDir(0.3, 0, 1);
  const low: Pose = { bones: { Hips: [52, 0, 0], Spine: [8, 0, 0], Neck: [-26, 0, 0], LeftFoot: [-14, 0, 0], RightFoot: [-14, 0, 0] }, feet, kneePoles, hands: { Right: [0.05, 0.30, 0.30], Left: [-0.05, 0.36, 0.30] }, poles: bothDir(0.8, 0, -0.6), hipsY: -0.32, hipsZ: -0.14 };
  const lap: Pose = { bones: { Hips: [16, 0, 0], Spine: [4, 0, 0], Neck: [-8, 0, 0], LeftFoot: [-6, 0, 0], RightFoot: [-6, 0, 0] }, feet, kneePoles, hands: { Right: [0.12, 1.02, 0.30], Left: [0.0, 1.04, 0.32] }, poles: bothDir(0.9, -0.3, -0.3), hipsY: -0.06, hipsZ: -0.03 };
  const rack: Pose = { bones: { ...STAND, Spine: [-2, 0, 0] }, feet, kneePoles, rel: { Right: [0.05, 0.03, 0.17], Left: [0.16, 0.00, 0.24] }, poles: { Right: [0.5, -1, 0.3], Left: [-0.8, -0.8, 0.2] }, hipsY: 0 };
  const dip: Pose = { ...rack, bones: { Hips: [6, 0, 0], Spine: [-4, 0, 0], LeftFoot: [-14, 0, 0], RightFoot: [-14, 0, 0] }, rel: { Right: [0.05, 0.03, 0.17], Left: [-0.18, -0.36, 0.20] }, poles: { Right: [0.5, -1, 0.3], Left: [-0.6, -0.6, -0.6] }, hipsY: -0.10 };
  const top: Pose = { bones: { ...STAND, Spine: [0, 0, 4] }, feet, kneePoles, rel: { Right: [0.0, 0.53, 0.02], Left: [-0.42, -0.16, 0.12] }, poles: { Right: [1, 0, -0.2], Left: [-0.4, -1, -0.2] }, hipsY: 0 };
  return run(scene, sk, 'ex_circus_bell', 6.4, [at(low, 0, true), at(low, 0.35, true), at(lap, 1.1), at(rack, 1.7, true), at(rack, 2.0, true), at(dip, 2.35, true), at(top, 3.0, true), at(top, 3.6, true), at({ ...rack, hipsY: -0.03 }, 4.3, true), at(lap, 4.9), at(low, 5.8, true)]);
};

export const MACHINE_BUILDERS: readonly [string, Builder][] = [
  ['ex_carry_zercher', (scene, sk) => carry(scene, sk, 'ex_carry_zercher', ZERCHER)],
  two('ex_smith_bench', lie({ ...bar(0.25, 1.01, SMITH_Z.bench), poles: bothDir(0.7, -0.5, 0) }), lie({ ...bar(0.25, 0.61, SMITH_Z.bench), poles: WIDE }), [1.0, 0.2, 0.9, 0.35]),
  two('ex_smith_bench_close', lie({ ...bar(0.17, 1.01, SMITH_Z.close), poles: CLOSE }), lie({ ...bar(0.17, 0.62, SMITH_Z.close), poles: CLOSE }), [1.0, 0.2, 0.9, 0.35]),
  two('ex_smith_incline', incline({ ...bar(0.25, 1.36, SMITH_Z.incline), poles: bothDir(0.7, -0.3, 0.1) }), incline({ ...bar(0.25, 1.02, SMITH_Z.incline), poles: bothDir(0.7, -0.7, 0.2) }), [1.0, 0.2, 0.9, 0.35]),
  two('ex_smith_decline', { ...decl({ Left: [0, 0, 0], Right: [0, 0, 0] }, bothDir(0.7, -0.5, 0)), rel: undefined, ...bar(0.25, 1.02, SMITH_Z.decline) }, { ...decl({ Left: [0, 0, 0], Right: [0, 0, 0] }, WIDE), rel: undefined, ...bar(0.25, 0.71, SMITH_Z.decline) }, [1.0, 0.2, 0.9, 0.35]),
  two('ex_smith_press', seat({ ...bar(0.23, 0.98, SMITH_Z.press), poles: PRESS_UP }), seat({ ...bar(0.23, 1.48, SMITH_Z.press), poles: bothDir(1, -0.1, -0.1) }), [1.0, 0.25, 1.0, 0.35]),
  two('ex_smith_squat', smithSquat(0), smithSquat(1), [1.2, 0.25, 1.0, 0.45]),
  two('ex_smith_pistol', smithPistol(0), smithPistol(1), [1.2, 0.3, 1.1, 0.4]),
  two('ex_smith_row', smithRow(0.71, 0), smithRow(0.98, 1), [0.7, 0.3, 0.9, 0.3]),
  two('ex_smith_rdl', smithHinge(0), smithHinge(1), [1.1, 0.2, 1.0, 0.4]),
  two('ex_smith_upright_one', uprightOne(0.90, 0), uprightOne(1.32, 1), [0.8, 0.2, 0.9, 0.3]),
  ['ex_smith_clean', smithClean], ['ex_smith_lunge_jump', smithLungeJump],
  ['ex_smith_calf', calfOnBlock('ex_smith_calf', BAR_BACK)], ['ex_machine_calf', calfOnBlock('ex_machine_calf', PAD_HANDLES)],
  two('ex_ab_machine', crunchSeat(0), crunchSeat(1), [0.9, 0.35, 1.1, 0.3]),
  ['ex_elliptical', elliptical], ['ex_stair_climber', stairClimber], ['ex_step_mill', stepMill], ['ex_air_bike', airBike],
  ['ex_sled_harness', (scene, sk) => carry(scene, sk, 'ex_sled_harness', HARNESS, { low: 0.05 })], ['ex_sled_press_walk', sledPressWalk],
  ['ex_tire_flip', tireFlip], ['ex_circus_bell', circusBell],
];
