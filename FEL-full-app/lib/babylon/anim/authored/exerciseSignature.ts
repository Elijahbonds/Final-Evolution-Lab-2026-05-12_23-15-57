// The four signature programs' exercises that had no loop (DEMO-LOOPS, 2026-10-27): stances and holds, band and wall
// work, landings and sticks, single-leg balance, the start. Each is the movement its library entry describes, authored
// in the same kit as the library's 480 (exerciseKit: targets in the final frame, `rel` from the posed shoulder).
//
// Owner decision (2026-10-25, held 2026-10-27): authored loops only, never a wrong movement.
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { PLANK_ANKLE, PLANK_TOP, plank, ANKLE, TOE_ANKLE, STAND, HANG, HANG_POLES, SEATED, SEAT_Y, both, bothDir, mix, rep, type Deg3, type ExKey, type Pair, type V3, loop } from './exerciseKit';
import { run, at, sx, other, dense } from './exerciseBody';
import { SUPINE, PRONE } from './exerciseFloor';

type Pose = Omit<ExKey, 't'>;
type Side = 'Left' | 'Right';
type Builder = (scene: Scene, sk: Skeleton) => AnimationGroup | null;
const ON_HIPS: Pair = { Left: [0.04, -0.42, 0.08], Right: [-0.04, -0.42, 0.08] };
const HIPS_POLES = bothDir(1, -0.2, 0);
const WALL_FACE = 0.69;   // demo.ts PROP_SHAPES wall: the face in front
const WALL_BACK = -0.12;  // demo.ts PROP_SHAPES wallback: the face behind

// ── stances and holds ─────────────────────────────────────────────────────────────────────────────────────────────
/** ex_def_stance (defensive stance hold) — wide, low, the weight on the balls of the feet, the hands out wide and active;
 *  held, breathing. */
function defStance(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (b: number): Pose => ({ bones: { Hips: [22, 0, 0], Spine: [6 - b * 2, 0, 0], Neck: [-16, 0, 0], LeftFoot: [-14, 0, 0], RightFoot: [-14, 0, 0] }, feet: both(0.34, ANKLE + 0.01, 0.06), kneePoles: bothDir(0.35, 0, 1), rel: { Left: [-0.38, -0.12 + b * 0.02, 0.22], Right: [0.38, -0.12 + b * 0.02, 0.22] }, poles: bothDir(0.3, -1, 0), hipsY: -0.30 + b * 0.01 });
  return run(scene, sk, 'ex_def_stance', 3.0, [at(p(0), 0, true), at(p(1), 1.5, true)]);
}

/** ex_sl_balance / ex_sl_balance_head — standing on the left leg, the right foot lifted beside the left shin, the hands on
 *  the hips, the small sway of balancing; `head`: the head turns slowly to one side and the other. */
function slBalance(scene: Scene, sk: Skeleton, name: string, head: boolean): AnimationGroup | null {
  const p = (sway: number, turn: number): Pose => ({
    bones: { ...STAND, Hips: [2, 0, sway * 1.5], Neck: [0, turn * 45, 0], RightUpLeg: [-40, 0, -2], RightLeg: [70, 0, 0], RightFoot: [12, 0, 0] },
    feet: { Left: [-0.09, ANKLE, 0.06] }, kneePoles: { Left: [0, 0, 1] }, rel: ON_HIPS, poles: HIPS_POLES, hipsY: 0, hipsX: -0.07 + sway * 0.01,
  });
  return head
    ? run(scene, sk, name, 4.0, [at(p(0, 0), 0, true), at(p(1, 1), 1.0, true), at(p(0, 0), 2.0, true), at(p(-1, -1), 3.0, true)])
    : run(scene, sk, name, 3.0, [at(p(0, 0), 0), at(p(1, 0), 1.0), at(p(-1, 0), 2.0)]);
}

/** ex_seated_breathe (seated long-exhale breathing) — sitting tall on the bench, one hand on the belly, one on the ribs: a
 *  slow breath in (the ribs and belly widen) and a long breath out. */
function seatedBreathe(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (b: number): Pose => ({ ...SEATED, bones: { ...SEATED.bones, Spine: [-b * 3, 0, 0], Spine1: [-b * 2, 0, 0], Neck: [b * 2, 0, 0] }, rel: { Left: [0.10, -0.40, 0.18 + b * 0.02], Right: [-0.05, -0.30, 0.16 + b * 0.02] }, poles: bothDir(0.8, -0.6, 0), hipsY: SEAT_Y });
  return run(scene, sk, 'ex_seated_breathe', 6.0, [at(p(0), 0, true), at(p(1), 2.0, true), at(p(1), 2.4, true), at(p(0), 5.6, true)]);
}

/** ex_adductor_squeeze — on the back, knees bent, a ball between the knees (not drawn): the knees squeeze together and ease. */
function adductorSqueeze(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (sq: number): Pose => ({ ...SUPINE, feet: both(0.13, ANKLE, 0.50), kneePoles: bothDir(0.06 - sq * 0.08, 1, 0.2) });
  return run(scene, sk, 'ex_adductor_squeeze', 2.6, [at(p(0), 0, true), at(p(1), 0.6, true), at(p(1), 1.6, true), at(p(0), 2.2, true)]);
}

// ── bands and walls ───────────────────────────────────────────────────────────────────────────────────────────────
/** ex_band_row — standing tall, a band anchored in front: the arms reach long in front at chest height and row back to the
 *  ribs, the elbows close past the trunk, the shoulders back. */
function bandRow(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const base = { bones: { ...STAND, Hips: [4, 0, 0] as Deg3 }, feet: both(0.13, ANKLE, 0.10), kneePoles: bothDir(0.1, 0, 1), hipsY: -0.03 };
  const a: Pose = { ...base, rel: { Left: [0.08, -0.14, 0.50], Right: [-0.08, -0.14, 0.50] }, poles: bothDir(0.3, -1, 0) };
  const b: Pose = { ...base, rel: { Left: [0.04, -0.30, 0.08], Right: [-0.04, -0.30, 0.08] }, poles: bothDir(0.3, -0.3, -1) };
  return rep(scene, sk, 'ex_band_row', a, b, 0.7, 0.3, 0.9, 0.3);
}

/** ex_tke (band terminal knee extension) — the right foot a little forward, a band behind the knee (not drawn): the knee
 *  softens forward and snaps straight, the heel down. */
function tke(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (bend: number): Pose => ({ bones: { ...STAND, Hips: [4 + bend * 6, 0, 0], RightFoot: [-bend * 18, 0, 0] }, feet: { Right: [0.12, ANKLE, 0.20], Left: [-0.12, ANKLE + 0.03, -0.12] }, kneePoles: bothDir(0.05, 0, 1), rel: ON_HIPS, poles: HIPS_POLES, hipsY: -bend * 0.07, hipsZ: 0.04 + bend * 0.06 });
  return run(scene, sk, 'ex_tke', 1.8, [at(p(1), 0, true), at(p(0), 0.5, true), at(p(0), 0.9, true)]);
}

/** ex_lateral_walk (banded lateral walk) — a quarter squat, a band round the legs (not drawn): two steps to the right, the
 *  trailing foot never closing the gap, then two back to the left. */
function lateralWalk(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const sq = { bones: { Hips: [18, 0, 0] as Deg3, Spine: [4, 0, 0] as Deg3, Neck: [-12, 0, 0] as Deg3, LeftFoot: [-14, 0, 0] as Deg3, RightFoot: [-14, 0, 0] as Deg3 }, kneePoles: bothDir(0.2, 0, 1), rel: ON_HIPS, poles: HIPS_POLES, hipsY: -0.16 };
  const st = (lx: number, rx: number): Pose => ({ ...sq, feet: { Left: [lx, ANKLE, 0.08], Right: [rx, ANKLE, 0.08] }, hipsX: (lx + rx) / 2 });
  const W = 0.20, S = 0.22;
  const seq = [st(-W, W), st(-W, W + S), st(-W + S, W + S), st(-W + S, W + 2 * S), st(-W + 2 * S, W + 2 * S), st(-W + S, W + 2 * S), st(-W + S, W + S), st(-W, W + S)];
  return run(scene, sk, 'ex_lateral_walk', 4.0, seq.map((p, i) => at(p, i * 0.5)));
}

/** ex_back_wall_arm_raise — the back, head and arms on the wall behind, the elbows bent at the shoulders (a W): the arms
 *  slide up the wall overhead and back down, staying on it. */
function backWallArmRaise(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const base = { bones: { ...STAND, Spine: [0, 0, 0] as Deg3 }, feet: both(0.12, ANKLE, 0.10), kneePoles: bothDir(0.1, 0, 1), hipsY: -0.02 };
  const w: Pose = { ...base, handsAt: both(0.40, 1.48, WALL_BACK + 0.06), poles: bothDir(1, -0.6, -0.4) };
  const up: Pose = { ...base, handsAt: both(0.26, 2.02, WALL_BACK + 0.08), poles: bothDir(1, 0, -0.3) };
  return rep(scene, sk, 'ex_back_wall_arm_raise', w, up, 1.2, 0.3, 1.2, 0.4);
}

/** ex_wall_chin_tuck — the back and head against the wall: the chin draws straight back (a double chin), held, released. */
function wallChinTuck(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (tuck: number): Pose => ({ bones: { ...STAND, Spine: [0, 0, 0], Neck: [6 * tuck, 0, 0], Head: [8 * tuck, 0, 0] }, feet: both(0.12, ANKLE, 0.10), kneePoles: bothDir(0.1, 0, 1), hands: HANG, poles: HANG_POLES, hipsY: -0.02, hipsZ: -0.01 * tuck });
  return run(scene, sk, 'ex_wall_chin_tuck', 2.4, [at(p(0), 0, true), at(p(1), 0.6, true), at(p(1), 1.6, true)]);
}

/** ex_wall_slide_liftoff — facing the wall, the forearms on it: they slide up the wall, the hands lift a few centimetres off
 *  it at the top, back on, and slide down. */
function wallSlideLiftOff(scene: Scene, sk: Skeleton): AnimationGroup | null {
  // close enough that the forearms lie on the wall (the elbows on it too, the poles toward it)
  const base = { bones: { ...STAND, Hips: [4, 0, 0] as Deg3 }, feet: both(0.12, ANKLE, 0.44), kneePoles: bothDir(0.1, 0, 1), hipsY: -0.02, hipsZ: 0.34 };
  const low: Pose = { ...base, handsAt: both(0.20, 1.46, WALL_FACE - 0.04), poles: bothDir(0.3, -0.4, 1) };
  const high: Pose = { ...base, handsAt: both(0.22, 1.86, WALL_FACE - 0.04), poles: bothDir(0.3, -0.1, 1) };
  const off: Pose = { ...high, handsAt: both(0.24, 1.88, WALL_FACE - 0.10) };
  return run(scene, sk, 'ex_wall_slide_liftoff', 3.2, [at(low, 0, true), at(high, 1.0, true), at(off, 1.4, true), at(off, 1.7, true), at(high, 2.0, true), at(low, 2.9, true)]);
}

// ── landings and sticks ───────────────────────────────────────────────────────────────────────────────────────────
export const legs = (thigh: number, knee: number): Record<string, Deg3> => ({ LeftUpLeg: [thigh, 0, 4], RightUpLeg: [thigh, 0, -4], LeftLeg: [knee, 0, 0], RightLeg: [knee, 0, 0] });
/** The landing: hips back, knees over the toes, the arms forward — held (the stick). */
export const LANDED = (z: number, x = 0, y = 0): Pose => ({ bones: { Hips: [24, 0, 0], Spine: [10, 0, 0], Neck: [-12, 0, 0], LeftFoot: [-18, 0, 0], RightFoot: [-18, 0, 0] }, feet: { Left: [x - 0.14, ANKLE + y, z], Right: [x + 0.14, ANKLE + y, z] }, kneePoles: bothDir(0.15, 0, 1), rel: { Left: [0.06, -0.20, 0.32], Right: [-0.06, -0.20, 0.32] }, poles: bothDir(0.3, -1, 0), hipsY: -0.24 + y, hipsX: x, hipsZ: z - 0.12 });
export const STANDING = (z: number, x = 0, y = 0, lz = z, rz = z): Pose => ({ bones: { ...STAND }, feet: { Left: [x - 0.12, ANKLE + y, lz], Right: [x + 0.12, ANKLE + y, rz] }, kneePoles: bothDir(0.1, 0, 1), hands: { Left: [x - 0.24, 0.84 + y, z], Right: [x + 0.24, 0.84 + y, z] }, poles: HANG_POLES, hipsY: y, hipsX: x, hipsZ: z - 0.06 });
export const DIPPED = (z: number, y = 0): Pose => ({ bones: { Hips: [26, 0, 0], Spine: [12, 0, 0], Neck: [-14, 0, 0], LeftFoot: [-20, 0, 0], RightFoot: [-20, 0, 0] }, feet: both(0.13, ANKLE + y, z), kneePoles: bothDir(0.15, 0, 1), hands: { Left: [-0.26, 0.62 + y, z - 0.36], Right: [0.26, 0.62 + y, z - 0.36] }, poles: bothDir(0.3, 0.3, -0.9), hipsY: -0.28 + y, hipsZ: z - 0.10 });
/** Between the dip and the push: the arms come down past the hips and through in front, long, as they swing (lane/workout-moves: straight from
 *  behind the hips to over the head the hands cut past the shoulders and the elbows folded and turned over in a frame or two). */
export const SWING = (z: number, y = 0): Pose => ({ bones: { Hips: [21, 0, 0], Spine: [8, 0, 0], Neck: [-9, 0, 0], LeftFoot: [-10, 0, 0], RightFoot: [-10, 0, 0] }, feet: both(0.13, ANKLE + y, z), kneePoles: bothDir(0.15, 0, 1), hands: { Left: [-0.27, 0.70 + y, z + 0.16], Right: [0.27, 0.70 + y, z + 0.16] }, poles: bothDir(0.4, 0.1, -0.9), hipsY: -0.19 + y, hipsZ: z - 0.07 });
/** The push: the feet still down on their balls, the legs driving long, the arms swinging through (the take-off's last contact). */
export const PUSH = (z: number, y = 0): Pose => ({ bones: { Hips: [10, 0, 0], Spine: [2, 0, 0], LeftFoot: [12, 0, 0], RightFoot: [12, 0, 0] }, feet: both(0.13, ANKLE + 0.06 + y, z), kneePoles: bothDir(0.15, 0, 1), hands: { Left: [-0.24, 1.22 + y, z + 0.44], Right: [0.24, 1.22 + y, z + 0.44] }, poles: bothDir(0.6, -0.4, -0.3), hipsY: 0.0 + y, hipsZ: z + 0.02 });
export const FLIGHT = (z: number, y: number, x = 0): Pose => ({ bones: { Hips: [4, 0, 0], Spine: [0, 0, 0], ...legs(-30, 50), LeftFoot: [20, 0, 0], RightFoot: [20, 0, 0] }, hands: { Left: [x - 0.22, 1.60 + y, z + 0.30], Right: [x + 0.22, 1.60 + y, z + 0.30] }, poles: bothDir(0.9, 0.1, -0.3), hipsY: y, hipsX: x, hipsZ: z });
/** CLIP-FIX (2026-12-27, class B): the arms half-way from the dip to the push. Without this key the half-way pose was the straight
 *  mix of the two hand targets (back-and-low to forward-and-high), a line that runs past the shoulder: the arm folded up and
 *  flicked out again (hands 10 to 12 m/s in one frame, peaks of 16 to 17). An arm swing is an arc: the hands pass low, by the hips. */
export const THROUGH = (z: number, z2 = z, y = 0): Pose => ({ ...mix(DIPPED(z, y), PUSH(z2, y), 0.5), hands: { Left: [-0.25, 0.80 + y, z + 0.16], Right: [0.25, 0.80 + y, z + 0.16] }, poles: bothDir(0.3, 0.3, -0.9) });
/** Walking back from (x, z) to the start in short steps (the loop closes standing where it began). */
export function walkBack(z0: number, t0: number, step = 0.4, dt = 0.45, x0 = 0): ExKey[] {
  const keys: ExKey[] = [];
  const n = Math.max(1, Math.ceil(Math.hypot(z0, x0) / step));
  for (let i = 1; i <= n; i++) {
    const f = 1 - i / n, fPrev = 1 - (i - 1) / n;
    keys.push(at({ ...STANDING(z0 * f, x0 * f, 0, z0 * f, z0 * fPrev), hipsY: -0.03 }, t0 + (i - 0.5) * dt));   // (a step's length lower: the back knee snapped straight)
    keys.push(at(i === n ? STANDING(z0 * f, x0 * f) : { ...STANDING(z0 * f, x0 * f), hipsY: -0.04 }, t0 + i * dt, i === n));
  }
  return keys;
}

/** ex_box_jump — a two-foot dip and jump up onto the box in front (demo.ts PROP_SHAPES box), landing soft on top; stand
 *  tall, step back down, one foot then the other. */
function boxJump(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const top = 0.40, zb = 0.42, z0 = -0.14;   // (a shin's length off the box: the knees dipped into it)
  return run(scene, sk, 'ex_box_jump', 4.4, [
    at(STANDING(z0), 0, true), at(DIPPED(z0), 0.42, true), at(SWING(z0), 0.54), at(PUSH(z0), 0.66), at(FLIGHT(0.16, 0.42), 0.86), at(LANDED(zb, 0, top), 1.1, true), at(LANDED(zb, 0, top), 1.5, true),
    // (steps down backwards, one foot at a time, each straight down behind the box's edge: they went 10 cm through it)
    at(STANDING(zb, 0, top), 2.0, true), at({ ...STANDING(zb, 0, top), feet: { Left: [-0.12, ANKLE + top, zb], Right: [0.12, ANKLE + top + 0.08, 0.10] }, hipsY: top - 0.08, hipsZ: zb - 0.14 }, 2.42),
    at({ ...STANDING(zb, 0, top), feet: { Left: [-0.12, ANKLE + top, zb], Right: [0.12, ANKLE, -0.18] }, hipsY: top - 0.36, hipsZ: zb - 0.30 }, 3.0, true),
    at({ ...STANDING(z0), feet: { Left: [-0.12, ANKLE + top + 0.04, 0.02], Right: [0.12, ANKLE, -0.18] }, hipsY: 0, hipsZ: -0.16 }, 3.32), at({ ...STANDING(z0), feet: { Left: [-0.12, ANKLE + 0.14, -0.14], Right: [0.12, ANKLE, -0.18] }, hipsZ: -0.18 }, 3.55),
    at({ ...STANDING(z0), feet: { Left: [-0.12, ANKLE, z0], Right: [0.12, ANKLE, -0.18] }, hipsZ: -0.16 }, 3.82, true), at(STANDING(z0), 4.15, true),
  ]);
}

/** ex_broad_jump_stick — a two-foot dip and a long jump forward, the arms swinging through, landing on two feet and holding
 *  the stick; walk back. */
function broadJumpStick(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const d = 0.95;
  return run(scene, sk, 'ex_broad_jump_stick', 5.0, [
    at(STANDING(0), 0, true), at(DIPPED(0), 0.42, true), at(SWING(0), 0.53), at(PUSH(0.06), 0.64), at(FLIGHT(d * 0.45, 0.20), 0.84), at(LANDED(d), 1.1, true), at(LANDED(d), 1.9, true), at(STANDING(d), 2.3, true),
    ...walkBack(d, 2.3),
  ]);
}

/** A one-leg hop and stick: on the right leg, a dip, a hop of (dx, dz) landing on the same leg, held, then back. */
export function oneLegLand(s: Side, x: number, z: number, deep: number): Pose {
  const o = other(s);
  return { bones: { Hips: [22 + deep * 8, 0, 0], Spine: [8, 0, 0], Neck: [-12, 0, 0], [`${o}UpLeg`]: [-40 - deep * 12, 0, 0], [`${o}Leg`]: [92, 0, 0], [`${o}Foot`]: [20, 0, 0], [`${s}Foot`]: [-20, 0, 0] } as Record<string, Deg3>, feet: { [s]: [x + sx(s, 0.09), ANKLE, z] } as Pair, kneePoles: { [s]: [sx(s, 0.1), 0, 1] } as Pair, rel: { Left: [0.04, -0.22, 0.30], Right: [-0.04, -0.22, 0.30] }, poles: bothDir(0.3, -1, 0), hipsY: -0.20 - deep * 0.06, hipsX: x, hipsZ: z - 0.10 };
}
/** CLIP-FIX (2026-12-27, class B3): the one-leg push and air keyed their hands as points in the room (0.24 m out, 1.10 and 1.20 m
 *  up, 0.24 m ahead) while the landing before and after them keys the hands from the shoulders. A half-way key takes a target only
 *  one of its two keys has from the later key, so half-way into the push the arms were already there: the elbow jumped (4.7 to
 *  5.9 m/s in one frame). The same arms, keyed from the shoulders like the landing's, so the half-way key is half-way. */
const ONE_LEG_ARMS: Pair = { Left: [-0.06, -0.32, 0.26], Right: [0.06, -0.32, 0.26] };
/** The one-leg push: the stance foot still down on its ball, the leg driving long. */
function oneLegPush(s: Side, x: number, z: number): Pose {
  const o = other(s);
  return { bones: { Hips: [10, 0, 0], Spine: [2, 0, 0], [`${o}UpLeg`]: [-40, 0, 0], [`${o}Leg`]: [84, 0, 0], [`${o}Foot`]: [20, 0, 0], [`${s}Foot`]: [12, 0, 0] } as Record<string, Deg3>, feet: { [s]: [x + sx(s, 0.09), ANKLE + 0.06, z] } as Pair, kneePoles: { [s]: [sx(s, 0.1), 0, 1] } as Pair, rel: ONE_LEG_ARMS, poles: bothDir(0.6, -0.4, -0.4), hipsY: 0.0, hipsX: x, hipsZ: z - 0.04 };
}
function oneLegStand(s: Side, x: number, z: number): Pose {
  const o = other(s);
  return { bones: { ...STAND, [`${o}UpLeg`]: [-30, 0, 0], [`${o}Leg`]: [70, 0, 0], [`${o}Foot`]: [20, 0, 0] } as Record<string, Deg3>, feet: { [s]: [x + sx(s, 0.09), ANKLE, z] } as Pair, kneePoles: { [s]: [sx(s, 0.1), 0, 1] } as Pair, rel: { Left: [-0.06, -0.56, 0.04], Right: [0.06, -0.56, 0.04] }, poles: HANG_POLES, hipsY: 0, hipsX: x, hipsZ: z - 0.06 };   // (CLIP-FIX 2026-12-27: the hanging hands keyed from the shoulders too; they were points in the room, 0.24 m out and 0.86 m up)
}
function oneLegAir(s: Side, x: number, z: number): Pose {
  const o = other(s);
  return { bones: { Hips: [8, 0, 0], Spine: [2, 0, 0], [`${s}UpLeg`]: [-10, 0, 0], [`${s}Leg`]: [20, 0, 0], [`${s}Foot`]: [14, 0, 0], [`${o}UpLeg`]: [-40, 0, 0], [`${o}Leg`]: [80, 0, 0], [`${o}Foot`]: [20, 0, 0] } as Record<string, Deg3>, feet: { [s]: [x + sx(s, 0.09), ANKLE + 0.15, z - 0.12] } as Pair, kneePoles: { [s]: [sx(s, 0.1), 0, 1] } as Pair, rel: ONE_LEG_ARMS, poles: bothDir(0.6, -0.4, -0.4), hipsY: 0.12, hipsX: x, hipsZ: z };   // (the ankle named, so the half-way keys carry it across: it waited over its first spot and shot forward)
}
/** ex_sl_hop_stick — on the right leg: dip, hop forward, land on the same leg and hold the stick; step back. */
function slHopStick(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const d = 0.40;
  return run(scene, sk, 'ex_sl_hop_stick', 3.8, [
    at(oneLegStand('Right', 0, 0), 0, true), at(oneLegLand('Right', 0, 0, 0), 0.45, true), at(oneLegPush('Right', 0, 0), 0.58), at(oneLegAir('Right', 0, d / 2), 0.74), at(oneLegLand('Right', 0, d, 1), 0.95, true), at(oneLegLand('Right', 0, d, 1), 1.75, true),
    at(oneLegStand('Right', 0, d), 2.15, true), at({ ...STANDING(d), feet: { Left: [-0.12, ANKLE + 0.13, d], Right: [0.10, ANKLE, d] } }, 2.4), at(STANDING(d), 2.6, true), at(STANDING(d / 2, 0, 0, d / 2, d), 2.95), at(STANDING(0, 0, 0, 0, d / 2), 3.27), at({ ...STANDING(0), feet: { Left: [-0.12, ANKLE + 0.14, 0], Right: [0.10, ANKLE, 0] } }, 3.42), at(oneLegStand('Right', 0, 0), 3.62, true),
  ]);
}
/** ex_lateral_hop_stick — on the right leg, a hop sideways to the right, stick; then on the left leg a hop back, stick. */
function lateralHopStick(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const d = 0.40;
  return run(scene, sk, 'ex_lateral_hop_stick', 4.0, [
    at(oneLegStand('Right', 0, 0.04), 0, true), at(oneLegLand('Right', 0, 0.04, 0), 0.4, true), at(oneLegPush('Right', 0, 0.04), 0.52), at(oneLegAir('Right', d / 2, 0.04), 0.68), at(oneLegLand('Right', d, 0.04, 1), 0.9, true), at(oneLegLand('Right', d, 0.04, 1), 1.5, true),
    at(STANDING(0.04, d), 1.85, true), at(oneLegStand('Left', d - 0.02, 0.04), 2.18, true), at(oneLegLand('Left', d - 0.02, 0.04, 0), 2.45, true), at(oneLegPush('Left', d - 0.02, 0.04), 2.56), at(oneLegAir('Left', d / 2, 0.04), 2.72), at(oneLegLand('Left', 0.02, 0.04, 1), 2.95, true), at(oneLegLand('Left', 0.02, 0.04, 1), 3.2, true),
    at(oneLegStand('Left', 0.02, 0.04), 3.52, true), at({ ...mix(oneLegStand('Left', 0.02, 0.04), STANDING(0.04), 0.5), feet: { Left: [-0.09, ANKLE, 0.04], Right: [0.11, ANKLE + 0.17, 0.08] } }, 3.67), at(STANDING(0.04), 3.82, true),
  ]);
}
/** From standing in front of the low box back up onto it, in the keys from `t` on: the foot goes straight up before it goes over the edge, the toes held up. */
const backOnto = (z1: number, top: number, t: number): ExKey[] => [
    at({ ...STANDING(z1), feet: { Left: [-0.14, ANKLE, z1], Right: [0.14, ANKLE, z1] } }, t, true),
    // (the foot goes straight up in front of the box before it goes over it)
    at({ ...STANDING(z1), feet: { Left: [-0.14, ANKLE, z1], Right: [0.12, ANKLE + top + 0.12, 0.44] }, hipsZ: z1 - 0.10 }, t + 0.35), at({ ...STANDING(z1), feet: { Left: [-0.14, ANKLE, z1], Right: [0.12, ANKLE + top + 0.08, 0.20] }, bones: { ...STAND, RightFoot: [-45, 0, 0] }, hipsY: 0.05, hipsZ: 0.36 }, t + 0.55),
    at({ ...STANDING(z1), feet: { Left: [-0.14, ANKLE, z1], Right: [0.12, ANKLE + top + 0.015, 0.02] }, bones: { ...STAND, RightFoot: [-45, 0, 0] }, hipsY: 0.10, hipsZ: 0.30 }, t + 0.7, true), at({ ...STANDING(0, 0, top), feet: { Left: [-0.12, ANKLE + top + 0.10, 0.14], Right: [0.12, ANKLE + top + 0.01, 0] }, bones: { ...STAND, RightFoot: [-12, 0, 0] }, hipsY: 0.36, hipsZ: 0.06 }, t + 1.2), at(STANDING(0, 0, top), t + 1.5, true),
];
/** ex_drop_landing — standing on a low box (demo.ts PROP_SHAPES stepbox), step off forward (not a jump), land on both feet
 *  and stick; step back up. */
function dropLanding(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const top = 0.40, z1 = 0.52;
  // CLIP-FIX (2026-12-28, class B): half-way off the box `run` lifted the hands 10 cm ABOVE the flight's (a hand travelling over
  // 0.18 m is lifted like a stepping foot): 2.0 m up on a step-off, reached in five frames (7.0 m/s in one frame, peak 10.3).
  // The half-way key is the plain mix now: the hands come forward and up together.
  const keys = dense([
    at(STANDING(0, 0, top), 0, true),
    at({ ...STANDING(0, 0, top), bones: { ...STAND, RightUpLeg: [-34, 0, 0], RightLeg: [30, 0, 0] }, feet: { Left: [-0.12, ANKLE + top, 0] }, hipsZ: 0.02 }, 0.5, true),
    at(FLIGHT(z1 * 0.6, top - 0.10), 0.85), at(LANDED(z1), 1.1, true), at(LANDED(z1), 1.9, true), ...backOnto(z1, top, 2.3),
  ], 4.6);
  const i = keys.findIndex((e) => Math.abs(e.t - 0.675) < 1e-6);
  keys[i] = { ...keys[i], hands: both(0.23, 1.57, 0.30) };
  return loop(scene, sk, 'ex_drop_landing', 4.6, keys);
}
/** ex_depth_jump — step off the low box (not a jump), touch the floor and jump straight up at once; land soft, and step back onto the box. */
function depthJump(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const top = 0.40, z1 = 0.52;
  const keys = dense([
    at(STANDING(0, 0, top), 0, true),
    at({ ...STANDING(0, 0, top), bones: { ...STAND, RightUpLeg: [-34, 0, 0], RightLeg: [30, 0, 0] }, feet: { Left: [-0.12, ANKLE + top, 0] }, hipsZ: 0.02 }, 0.5, true),
    at(FLIGHT(z1 * 0.6, top - 0.10), 0.85), at(LANDED(z1), 1.1, true), at({ ...STANDING(z1), bones: { ...STAND, LeftFoot: [26, 0, 0], RightFoot: [26, 0, 0] }, feet: { Left: [-0.14, ANKLE + 0.07, z1], Right: [0.14, ANKLE + 0.07, z1] }, hipsY: 0.07 }, 1.36),
    at(FLIGHT(z1, 0.30), 1.60, true), at(LANDED(z1), 1.92, true), at(LANDED(z1), 2.5, true), ...backOnto(z1, top, 2.9),
  ], 5.0);
  const i = keys.findIndex((e) => Math.abs(e.t - 0.675) < 1e-6);
  keys[i] = { ...keys[i], hands: both(0.23, 1.57, 0.30) };
  return loop(scene, sk, 'ex_depth_jump', 5.0, keys, { free: ['feet'] });
}
/** ex_snap_down — tall on the toes, the arms up; snap down fast into the landing position (hips back, the arms swung back),
 *  held; and up. */
function snapDown(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const tall: Pose = { bones: { ...STAND, LeftFoot: [30, 0, 0], RightFoot: [30, 0, 0] }, feet: both(0.13, ANKLE + 0.08, 0.08), kneePoles: bothDir(0.1, 0, 1), hands: both(0.22, 2.06, 0.10), poles: bothDir(0.9, 0.1, -0.3), hipsY: 0.08 };
  const low: Pose = { ...DIPPED(0.08), hipsZ: -0.02 };
  // CLIP-FIX (2026-12-28, class B): the snap itself. `run`'s half-way key lifted the hands 10 cm ABOVE the overhead reach (a hand
  // travelling over 0.18 m is lifted like a stepping foot), so they hung up there and then fell 1.5 m in three frames with the
  // elbows flung wide (12.7 m/s in one frame, peak 15.3). The arms now swing down through the FRONT on an arc: three keys, the
  // hands ahead and high, ahead and low, then down past the hips.
  const arc = (u: number, y: number, z: number): Pose => ({ ...mix(tall, low, u), hands: both(0.24, y, z) });
  const keys = dense([at(tall, 0, true), at(tall, 0.5, true), at(low, 0.75, true), at(low, 1.6, true)], 2.6);
  keys.splice(3, 1, at(arc(0.25, 1.68, 0.61), 0.5625), at(arc(0.5, 0.99, 0.67), 0.625), at(arc(0.75, 0.60, 0.18), 0.6875));
  return loop(scene, sk, 'ex_snap_down', 2.6, keys);
}

// ── hinges, the start, the arms ───────────────────────────────────────────────────────────────────────────────────
/** ex_supported_sl_rdl — the single-leg RDL on the left leg with the right hand on a dowel planted beside (demo.ts
 *  PROP_SHAPES dowel); the left hand hangs. */
function supportedSlRdl(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const dowel: V3 = [0.42, 0, 0.20];
  const top: Pose = { bones: { ...STAND, RightUpLeg: [8, 0, 0], RightLeg: [28, 0, 0] }, feet: { Left: [-0.10, ANKLE, 0.06] }, kneePoles: { Left: [0, 0, 1] }, rel: { Left: [0.04, -0.50, 0.06] }, handsAt: { Right: [dowel[0], 0.98, dowel[2]] }, poles: bothDir(0.5, -0.6, -0.3), hipsY: 0 };
  const low: Pose = { bones: { Hips: [70, 0, 0], Spine: [2, 0, 0], Neck: [-32, 0, 0], RightUpLeg: [2, 0, 0], RightLeg: [4, 0, 0], RightFoot: [-10, 0, 0] }, feet: { Left: [-0.10, ANKLE, 0.06] }, kneePoles: { Left: [0, 0, 1] }, rel: { Left: [0.05, -0.52, 0.02] }, handsAt: { Right: [dowel[0], 0.72, dowel[2]] }, poles: bothDir(0.5, -0.6, -0.3), hipsY: -0.08, hipsZ: -0.10 };
  return run(scene, sk, 'ex_supported_sl_rdl', 3.0, [at(top, 0, true), at(low, 1.2, true), at(low, 1.5, true), at(top, 2.6, true)], true);
}
/** ex_hip_airplane — the single-leg hinge on the left leg, the right hand on the dowel: the pelvis turns open (the right hip
 *  up toward the ceiling) and back closed, square to the floor. */
function hipAirplane(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const dowel: V3 = [0.42, 0, 0.20];
  const p = (open: number): Pose => ({ bones: { Hips: [58, -open * 34, 0], Spine: [2, open * 6, 0], Neck: [-28, 0, 0], RightUpLeg: [-14, 0, 0], RightLeg: [60, 0, 0], RightFoot: [10, 0, 0] }, feet: { Left: [-0.10, ANKLE, 0.06] }, kneePoles: { Left: [0, 0, 1] }, rel: { Left: [0.05, -0.50, 0.02] }, handsAt: { Right: [dowel[0], 0.78, dowel[2]] }, poles: bothDir(0.5, -0.6, -0.3), hipsY: -0.08, hipsZ: -0.06 });
  return run(scene, sk, 'ex_hip_airplane', 3.0, [at(p(0), 0, true), at(p(1), 1.1, true), at(p(1), 1.5, true), at(p(0), 2.6, true)], true);
}
// each step in two keys, both feet on their own marks: down under the body with the other knee coming through, then long behind it off the toes (keyed by
// one foot at a time, the other was dragged half a metre along the floor and through it)
/** The arms of a running step: long behind it (`off`) the arm of the pushing side is in front, against the knee that comes through; under the body they pass. */
const stepArms = (s: Side, off: boolean): Pose => {
  const o = other(s), fwd = (k: Side): V3 => [sx(k, -0.02), -0.17, 0.26], back = (k: Side): V3 => [sx(k, 0.04), -0.38, -0.22], by = (k: Side, z: number): V3 => [sx(k, 0.07), -0.38, z];
  return { rel: (off ? { [s]: fwd(s), [o]: back(o) } : { [s]: by(s, 0.06), [o]: by(o, 0.10) }) as Pair, poles: bothDir(0.25, -0.6, -0.7) };
};
export const stepDown = (s: Side, z: number, high = 0.18, behind = 0.22): Pose => { const o = other(s); return { bones: { Hips: [30, 0, 0], Spine: [4, 0, 0], Neck: [-16, 0, 0], [`${o}Foot`]: [20, 0, 0], [`${s}Foot`]: [-16, 0, 0] } as Record<string, Deg3>, feet: { [s]: [sx(s, 0.11), ANKLE, z], [o]: [sx(o, 0.11), ANKLE + high, z - behind] } as Pair, kneePoles: bothDir(0.1, 0, 1), ...stepArms(s, false), hipsY: -0.12, hipsZ: z + 0.04 }; };
export const stepOff = (s: Side, z: number): Pose => { const o = other(s); return { bones: { Hips: [32, 0, 0], Spine: [4, 0, 0], Neck: [-18, 0, 0], [`${s}Foot`]: [30, 0, 0], [`${o}Foot`]: [-4, 0, 0] } as Record<string, Deg3>, feet: { [s]: [sx(s, 0.11), ANKLE + 0.09, z], [o]: [sx(o, 0.11), ANKLE + 0.18, z + 0.40] } as Pair, kneePoles: bothDir(0.1, 0, 1), ...stepArms(s, true), hipsY: -0.08, hipsZ: z + 0.32 }; };
/** ex_two_point_start — the two-point stance (the left foot forward, the weight on it, the trunk leaning, the right arm
 *  forward), then the drive: three hard, low steps out; walk back. */
function twoPointStart(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const set: Pose = { bones: { Hips: [36, 0, 0], Spine: [6, 0, 0], Neck: [-20, 0, 0], RightFoot: [20, 0, 0], LeftFoot: [-14, 0, 0] }, feet: { Left: [-0.12, ANKLE, 0.20], Right: [0.12, ANKLE + 0.06, -0.24] }, kneePoles: bothDir(0.1, 0, 1), rel: { Left: [0.02, -0.40, -0.18], Right: [-0.02, -0.18, 0.26] }, poles: bothDir(0.2, -0.6, -0.6), hipsY: -0.18, hipsZ: -0.02 };
  return run(scene, sk, 'ex_two_point_start', 5.2, [
    at(set, 0, true), at(set, 0.6, true), at(stepOff('Left', 0.20), 0.88), at(stepDown('Right', 0.62), 1.07), at(stepOff('Right', 0.62), 1.27), at(stepDown('Left', 1.10), 1.46), at(STANDING(1.10), 1.9, true),
    ...walkBack(1.10, 1.9, 0.38, 0.4), at(set, 4.9, true),
  ]);
}
/** ex_arm_swing (the standing sprint arm swing) — standing tall in a short split, the arms bent at right angles swinging
 *  from the shoulders: one hand up to the face as the other drives back past the hip. */
function armSwing(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (s: Side): Pose => {
    const o = other(s);
    return { bones: { ...STAND, Hips: [6, 0, 0] }, feet: { Left: [-0.12, ANKLE, 0.18], Right: [0.12, ANKLE + 0.04, -0.14] }, kneePoles: bothDir(0.1, 0, 1), rel: { [s]: [sx(s, 0.04), 0.08, 0.30], [o]: [sx(o, -0.02), -0.40, -0.24] } as Pair, poles: { [s]: [sx(s, 0.2), -1, 0.2], [o]: [sx(o, 0.2), -0.4, -1] } as Pair, hipsY: -0.02 };
  };
  return run(scene, sk, 'ex_arm_swing', 1.0, [at(p('Left'), 0), at(p('Right'), 0.5)]);
}

// ── on the floor and the bench ────────────────────────────────────────────────────────────────────────────────────
/** ex_prone_t — face down, the arms out to the sides in a T, the thumbs up: the arms lift off the floor, the shoulder
 *  blades squeezing, held, and lower. */
function proneT(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (lift: number): Pose => ({ ...PRONE, bones: { ...PRONE.bones, Neck: [-6 - lift * 6, 0, 0] }, hands: both(0.72, 0.05 + lift * 0.12, 0.30), poles: bothDir(0.2, 1, 0.2) });
  return run(scene, sk, 'ex_prone_t', 2.4, [at(p(0), 0, true), at(p(1), 0.7, true), at(p(1), 1.5, true)], true);
}
/** ex_incline_scap_push_up — the hands on a bench (demo.ts PROP_SHAPES handbench), the arms straight: the chest sinks
 *  between the shoulder blades and pushes away (the blades only, no elbow bend). */
function inclineScapPushup(scene: Scene, sk: Skeleton): AnimationGroup | null {
  // (one straight body from the toes, as ex_incline_pushup's; only the shoulders sink, 4 cm)
  const line = (sink: number): Pose => ({ ...plank(0.44 + PLANK_TOP - 0.02 - sink, PLANK_ANKLE, -0.66), handsAt: both(0.24, 0.47, 0.54), poles: bothDir(0.6, 0.2, -0.7) });
  return rep(scene, sk, 'ex_incline_scap_push_up', line(0), line(0.045), 0.7, 0.3, 0.7, 0.3, { pivot: true, palm: 0.44 });
}

// ── running a few steps, and stopping ─────────────────────────────────────────────────────────────────────────────
/** A running step forward: `s` foot landing at z, the other pushing off behind on its ball, the arms driving. */
export function runStep(s: Side, z: number, oz: number): Pose {
  const o = other(s);
  return { bones: { Hips: [20, 0, 0], Spine: [4, 0, 0], Neck: [-14, 0, 0], [`${s}Foot`]: [-6, 0, 0], [`${o}Foot`]: [26, 0, 0] } as Record<string, Deg3>, feet: { [s]: [sx(s, 0.11), ANKLE, z], [o]: [sx(o, 0.11), ANKLE + 0.09, oz] } as Pair, kneePoles: bothDir(0.1, 0, 1), rel: { [o]: [sx(o, -0.02), -0.16, 0.26], [s]: [sx(s, 0.0), -0.40, -0.18] } as Pair, poles: { [o]: [sx(o, 0.2), -1, 0.2], [s]: [sx(s, 0.2), -0.4, -1] } as Pair, hipsY: -0.06, hipsZ: (z + oz) / 2 + 0.06 };
}
/** The stick: a wide two-foot athletic stance, hips back and low, the chest over the knees, held. */
export const STICK = (z: number): Pose => ({ bones: { Hips: [30, 0, 0], Spine: [8, 0, 0], Neck: [-16, 0, 0], LeftFoot: [-22, 0, 0], RightFoot: [-22, 0, 0] }, feet: both(0.24, ANKLE, z), kneePoles: bothDir(0.25, 0, 1), rel: { Left: [-0.06, -0.24, 0.30], Right: [0.06, -0.24, 0.30] }, poles: bothDir(0.3, -1, 0), hipsY: -0.30, hipsZ: z - 0.14 });
/** Standing up out of the stick, the feet where they landed; and the stick's first foot down, the other still coming. */
const wide = (z: number): Pose => ({ ...STANDING(z), feet: both(0.24, ANKLE, z), kneePoles: bothDir(0.2, 0, 1), hipsY: -0.03 });
const firstFoot = (z: number): Pose => ({ ...STICK(z), bones: { ...STICK(z).bones, Hips: [14, 0, 0], RightFoot: [-26, 0, 0], LeftFoot: [6, 0, 0] }, feet: { Left: [-0.20, ANKLE + 0.12, z - 0.24], Right: [0.24, ANKLE + 0.035, z] }, hipsY: -0.14, hipsZ: z - 0.30 });
/** ex_decel_stick (decel to stick) — three quick running steps, then the brake: the feet land wide, the hips drop back and
 *  the stick is held; walk back. */
function decelStick(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const z0 = -0.50;
  return run(scene, sk, 'ex_decel_stick', 4.8, [
    at(STANDING(z0), 0, true), at({ ...STANDING(z0), bones: { ...STAND, Hips: [12, 0, 0], RightFoot: [6, 0, 0] }, feet: { Left: [-0.12, ANKLE, z0], Right: [0.12, ANKLE + 0.05, z0 + 0.01] }, hipsY: -0.05, hipsZ: z0 + 0.04 }, 0.2), at(stepOff('Left', z0), 0.42), at(stepDown('Right', z0 + 0.42), 0.55), at(stepOff('Right', z0 + 0.42), 0.73), at(stepDown('Left', z0 + 0.86), 0.9), at(stepOff('Left', z0 + 0.86), 1.07), at(firstFoot(z0 + 1.45), 1.24),
    at(STICK(z0 + 1.45), 1.46, true), at(STICK(z0 + 1.45), 2.1, true), at(wide(z0 + 1.45), 2.45, true),
    ...walkBack2(z0 + 1.45, z0, 2.45, true),
  ]);
}
/** ex_jump_stop — two running steps, a low hop off one foot, landing on BOTH feet at once in the athletic stance (the
 *  basketball jump stop), held; walk back. */
function jumpStop(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const z0 = -0.40;
  const hop: Pose = { bones: { Hips: [12, 0, 0], Spine: [4, 0, 0], ...legs(-24, 40), LeftFoot: [16, 0, 0], RightFoot: [16, 0, 0] }, rel: { Left: [-0.02, -0.26, 0.26], Right: [0.02, -0.26, 0.26] }, poles: bothDir(0.3, -1, 0), feet: { Left: [-0.18, ANKLE + 0.20, z0 + 1.03], Right: [0.18, ANKLE + 0.18, z0 + 1.06] }, kneePoles: bothDir(0.2, 0, 1), hipsY: 0.04, hipsZ: z0 + 1.02 };
  return run(scene, sk, 'ex_jump_stop', 4.6, [
    at(STANDING(z0), 0, true), at({ ...STANDING(z0), bones: { ...STAND, Hips: [12, 0, 0], RightFoot: [6, 0, 0] }, feet: { Left: [-0.12, ANKLE, z0], Right: [0.12, ANKLE + 0.05, z0 + 0.01] }, hipsY: -0.05, hipsZ: z0 + 0.04 }, 0.2), at(stepOff('Left', z0), 0.42), at(stepDown('Right', z0 + 0.42, 0.13, 0.16), 0.55), at(stepOff('Right', z0 + 0.42), 0.73), at(stepDown('Left', z0 + 0.84, 0.13, 0.16), 0.9), at({ ...stepDown('Left', z0 + 0.84, 0.13, 0.16), bones: { ...stepDown('Left', 0).bones, Hips: [20, 0, 0], LeftFoot: [14, 0, 0], RightFoot: [6, 0, 0] }, feet: { Left: [-0.12, ANKLE + 0.09, z0 + 0.84], Right: [0.14, ANKLE + 0.22, z0 + 0.92] }, hipsY: -0.02, hipsZ: z0 + 0.94 }, 1.03), at(hop, 1.16), at({ ...STICK(z0 + 1.24), bones: { ...STICK(z0 + 1.24).bones, Hips: [18, 0, 0] }, feet: both(0.24, ANKLE + 0.045, z0 + 1.24), hipsY: -0.12, hipsZ: z0 + 1.14 }, 1.32), at(STICK(z0 + 1.24), 1.48, true), at(STICK(z0 + 1.24), 2.1, true), at(wide(z0 + 1.24), 2.45, true),
    ...walkBack2(z0 + 1.24, z0, 2.45, true),
  ]);
}
/** Walk from z1 back to z0 in short steps, ending standing at z0 (closing the loop). */
function walkBack2(z1: number, z0: number, t0: number, fromWide = false): ExKey[] {   // `fromWide`: out of the stick's stance, each foot leaves it as it steps
  const keys: ExKey[] = [];
  const n = Math.max(1, Math.ceil(Math.abs(z1 - z0) / 0.4));
  for (let i = 1; i <= n; i++) {
    const zf = z1 + ((z0 - z1) * i) / n, zp = z1 + ((z0 - z1) * (i - 1)) / n;
    const half: Pose = { ...STANDING(zf, 0, 0, zf, zp), ...(fromWide ? { hipsY: -0.045 } : {}) };
    keys.push(at(fromWide && i === 1 ? { ...half, feet: { ...half.feet, Right: [0.24, ANKLE, zp] } } : half, t0 + (i - 0.5) * 0.45), at(fromWide && i < n ? { ...STANDING(zf), hipsY: -0.04 } : STANDING(zf), t0 + i * 0.45, i === n));
  }
  return keys;
}
/** ex_lateral_skip — skipping sideways: the right foot leads out, the left chases it in the air, three to the right and three
 *  back to the left, light on the balls of the feet, the arms swinging out and in. */
function lateralSkip(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const keys: ExKey[] = [];
  const W = 0.14, S = 0.34;
  const ground = (x: number, open: boolean): Pose => ({ bones: { Hips: [8, 0, 0], Spine: [2, 0, 0], LeftFoot: [8, 0, 0], RightFoot: [8, 0, 0] }, feet: { Left: [x - W - (open ? 0.08 : 0), ANKLE + 0.02, 0.06], Right: [x + W + (open ? 0.08 : 0), ANKLE + 0.02, 0.06] }, kneePoles: bothDir(0.2, 0, 1), rel: open ? { Left: [-0.30, -0.22, 0.10], Right: [0.30, -0.22, 0.10] } : { Left: [-0.04, -0.46, 0.06], Right: [0.04, -0.46, 0.06] }, poles: bothDir(0.6, -0.6, -0.2), hipsY: -0.06, hipsX: x });
  const air = (x: number): Pose => ({ bones: { Hips: [4, 0, 0], ...legs(-10, 20), LeftUpLeg: [-10, 0, 10], RightUpLeg: [-10, 0, -10], LeftFoot: [28, 0, 0], RightFoot: [28, 0, 0] }, rel: { Left: [-0.40, -0.10, 0.08], Right: [0.40, -0.10, 0.08] }, poles: bothDir(0.6, -0.6, -0.2), feet: { Left: [x - W, ANKLE + 0.24, 0.05], Right: [x + W, ANKLE + 0.24, 0.05] }, kneePoles: bothDir(0.2, 0, 1), hipsY: 0.14, hipsX: x });
  let t = 0, x = 0;
  const dir = [1, 1, 1, -1, -1, -1];
  keys.push(at(ground(0, false), 0, true)); t = 0.3;
  for (const d of dir) { keys.push(at(air(x + (d * S) / 2), t)); x += d * S; keys.push(at(ground(x, d > 0 ? false : false), t + 0.22)); t += 0.44; }
  return run(scene, sk, 'ex_lateral_skip', t + 0.2, keys);
}

// ── the Copenhagen, on the bench ──────────────────────────────────────────────────────────────────────────────────
/** The Copenhagen side plank, short lever (authored as exerciseBody's side plank: on the right forearm, the head toward
 *  −z, then turned to face the floor camera): the top (left) leg's knee on the bench (demo.ts PROP_SHAPES cphbench), its
 *  shin hanging past the edge; the bottom leg hanging free under it; the hips up in one line with the shoulders. `drop`
 *  lowers the hips toward the floor (the raise's bottom). */
function cph(drop: number): Pose {
  const hipsY = -0.50 - drop * 0.26;
  return {
    bones: { Hips: [0, -90, 90], Spine: [0, 0, -12 + drop * 10], Spine1: [0, 0, -8], Neck: [0, 0, -4], LeftFoot: [10, 0, 0], RightFoot: [-6, 0, 0] },
    feet: { Left: [-0.02, 0.16, 0.54], Right: [0.04, 0.10, 0.86 - drop * 0.06] }, kneePoles: { Left: [0.2, 1, 1], Right: [1, 0, 0] },
    hands: { Right: [0.24, 0.07, -0.50], Left: [0.06, 0.52 - drop * 0.12, 0.10] }, poles: { Right: [0, -1, 0.1], Left: [1, 0, 0] }, hipsY,
  };
}
const turnP = (p: Pose): Pose => {
  const pair = (q?: Pair): Pair | undefined => q && Object.fromEntries(Object.entries(q).map(([k, v]) => [k, [-v[0], v[1], -v[2]]])) as Pair;
  const hips = (p.bones?.Hips ?? [0, 0, 0]) as Deg3;
  return { ...p, bones: { ...p.bones, Hips: [hips[0], -hips[1], hips[2]] }, hands: pair(p.hands), rel: pair(p.rel), poles: pair(p.poles), feet: pair(p.feet), kneePoles: pair(p.kneePoles) };
};
/** ex_copenhagen_knee — the short-lever Copenhagen held, breathing. */
const copenhagenKnee = (scene: Scene, sk: Skeleton) => run(scene, sk, 'ex_copenhagen_knee', 3.0, [at(turnP(cph(0)), 0, true), at(turnP({ ...cph(0), hipsY: -0.47 }), 1.5, true)], true);
/** ex_copenhagen_raise_knee — the short-lever Copenhagen raise: the hips lower toward the floor and drive back up. */
const copenhagenRaise = (scene: Scene, sk: Skeleton) => run(scene, sk, 'ex_copenhagen_raise_knee', 2.4, [at(turnP(cph(0)), 0, true), at(turnP(cph(1)), 0.9, true), at(turnP(cph(1)), 1.1, true)], true);

// ── on the foam roller (demo.ts PROP_SHAPES roller, rollerseat) ───────────────────────────────────────────────────
/** ex_calf_smr — sitting, the hands on the floor behind, the hips lifted: both calves on the roller, the body slides
 *  forward and back so the roller travels from the ankles to below the knees. */
function calfSmr(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (u: number): Pose => ({
    bones: { Hips: [-52, 0, 0], Spine: [12, 0, 0], Neck: [20, 0, 0], LeftFoot: [-4, 0, 0], RightFoot: [-4, 0, 0] },
    feet: both(0.11, 0.21, 0.86 + u * 0.14), kneePoles: bothDir(0, 1, 0.2), handsAt: both(0.22, 0.06, -0.19), poles: bothDir(0.3, 0, -1), hipsY: -0.72, hipsZ: u * 0.14,
  });
  return run(scene, sk, 'ex_calf_smr', 3.0, [at(p(0), 0, true), at(p(1), 1.4, true)], true);
}
/** ex_piriformis_smr — sitting on the roller, the hands on the floor behind, the right ankle crossed over the left knee (a
 *  figure four), leaning a little onto the right hip: small rolls forward and back. */
function piriformisSmr(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const p = (u: number): Pose => ({
    bones: { Hips: [-40, 0, -6], Spine: [10, 0, 0], Neck: [16, 0, 0], RightFoot: [0, 0, 0] },
    feet: { Left: [-0.14, ANKLE, 0.49], Right: [-0.06, 0.53, 0.36 + u * 0.06] }, kneePoles: { Left: [-0.1, 1, 0.4], Right: [1, 0.3, 0.2] }, handsAt: both(0.31, 0.06, -0.24), poles: bothDir(0.3, 0, -1), hipsY: -0.70, hipsZ: u * 0.06,
  });
  return run(scene, sk, 'ex_piriformis_smr', 2.4, [at(p(0), 0, true), at(p(1), 1.2, true)], true);
}

// ── shooting and finishing (the ball is not drawn: the stage says so, demo.ts isBallClip) ──────────────────────────
export const SET_POINT: Pair = { Right: [0.14, 1.62, 0.22], Left: [0.02, 1.60, 0.26] };
export const RELEASE: Pair = { Right: [0.14, 2.02, 0.44], Left: [0.04, 1.80, 0.32] };
export const AT_CHEST: Pair = { Right: [0.12, 1.16, 0.28], Left: [-0.06, 1.16, 0.30] };
export const SHOOT_POLES: Pair = { Right: [0.5, -1, 0.1], Left: [-0.8, -0.4, 0] };
/** The shooter's stance: feet hip-width, the right a half step ahead, knees soft. */
export const shooter = (hands: Pair, dip: number, toes: number, o: Partial<Pose> = {}): Pose => ({
  bones: { Hips: [6 + dip * 14, 0, 0], Spine: [2, 0, 0], Neck: [-6 - dip * 4, 0, 0], LeftFoot: [-dip * 18 + toes * 30, 0, 0], RightFoot: [-dip * 18 + toes * 30, 0, 0] },
  feet: { Left: [-0.13, ANKLE + toes * 0.08, 0.04], Right: [0.13, ANKLE + toes * 0.08, 0.14] }, kneePoles: bothDir(0.12, 0, 1),
  hands, poles: SHOOT_POLES, hipsY: -dip * 0.14 + toes * 0.08, ...o,
});
/** ex_set_shot (the free throw) — set, the ball at the chest; a knee dip; up through the legs onto the toes as the ball
 *  goes up past the forehead and the shooting arm extends, the wrist snapping; the follow-through held; down. `oneHand`:
 *  the guide hand stays off at the side (one-hand form shooting). */
function setShot(scene: Scene, sk: Skeleton, name: string, oneHand: boolean): AnimationGroup | null {
  const guide = (p: Pair): Pair => (oneHand ? { Right: p.Right, Left: [-0.24, 0.86, 0.08] } : p);
  return run(scene, sk, name, 3.2, [
    at(shooter(guide(AT_CHEST), 0, 0), 0, true), at(shooter(guide(AT_CHEST), 1, 0), 0.55, true), at(shooter(guide(SET_POINT), 0.4, 0.3), 0.85), at(shooter(guide(RELEASE), 0, 1), 1.05, true),
    at(shooter(guide(RELEASE), 0, 1), 1.75, true), at(shooter(guide(AT_CHEST), 0, 0), 2.6, true),
  ]);
}
export const JUMP_LEGS = { LeftUpLeg: [-8, 0, 4] as Deg3, RightUpLeg: [-8, 0, -4] as Deg3, LeftLeg: [10, 0, 0] as Deg3, RightLeg: [10, 0, 0] as Deg3, LeftFoot: [30, 0, 0] as Deg3, RightFoot: [30, 0, 0] as Deg3 };
/** The jumper's flight: legs long under the body, the ball released at the top. */
export const jumpShotAir = (z: number, y: number, hands: Pair): Pose => ({ bones: { Hips: [2, 0, 0], Spine: [0, 0, 0], Neck: [-6, 0, 0], ...JUMP_LEGS }, hands: { Right: [hands.Right![0], hands.Right![1] + y, hands.Right![2] + z], Left: [hands.Left![0], hands.Left![1] + y, hands.Left![2] + z] }, poles: SHOOT_POLES, hipsY: y, hipsZ: z });
const shiftZ = (p: Pose, z: number): Pose => {
  const f = (q?: Pair): Pair | undefined => q && Object.fromEntries(Object.entries(q).map(([k, v]) => [k, [v[0], v[1], v[2] + z]])) as Pair;
  return { ...p, feet: f(p.feet), hands: f(p.hands), hipsZ: (p.hipsZ ?? 0) + z };
};
/** A shooter's stance `p` leaving the floor (`y`: how far the hips have risen) or about to touch it: each foot over its own spot, clear of the floor.
 *  A foot blended straight from its place on the floor to the air dragged along it first. */
const clearOf = (p: Pose, up: number, y: number, hands: Pair, foot = 18): Pose => ({
  ...p, bones: { ...p.bones, Hips: [4, 0, 0], Spine: [0, 0, 0], LeftFoot: [foot, 0, 0], RightFoot: [foot, 0, 0] }, hands, hipsY: y,
  feet: Object.fromEntries((['Left', 'Right'] as const).map((s) => [s, [p.feet![s]![0], ANKLE + up, p.feet![s]![2]]])) as Pair,
});
/** From the stance `p` back `dz`, the right foot and then the left, each lifted (`run` lifts a travelling foot), into `home`. */
const stepBack = (p: Pose, home: Pose, dz: number, t: number): ExKey[] => [
  at({ ...p, feet: { Left: p.feet!.Left!, Right: home.feet!.Right! }, hipsY: -0.05, hipsZ: (p.hipsZ ?? 0) + dz * 0.5 }, t + 0.4), at({ ...home, hipsZ: (home.hipsZ ?? 0) - dz * 0.1 }, t + 0.8, true),
];
/** ex_catch_shoot_hop — a small two-foot hop forward into the catch (hands at the chest, landing in the dip), then straight
 *  up into the jump shot, released at the top; land, step back. */
function catchShootHop(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const z0 = -0.20, z1 = 0.10, down: Pair = { Right: [0.24, 0.92, 0.10], Left: [-0.24, 0.92, 0.10] };
  const home = shiftZ(shooter(down, 0.3, 0), z0), dip = shiftZ(shooter(AT_CHEST, 1, 0), z1), tall = shiftZ(shooter(down, 0, 0), z1), rise = shiftZ(shooter(SET_POINT, 0.2, 0.6, { feet: { Left: [-0.13, ANKLE + 0.055, 0.055], Right: [0.13, ANKLE + 0.055, 0.155] } }), z1);
  const reach = (y: number): Pair => shiftZ({ hands: { Right: [0.20, y, 0.40], Left: [-0.20, y, 0.42] } } as Pose, z0).hands!;
  return run(scene, sk, 'ex_catch_shoot_hop', 4.2, [
    at(home, 0, true), at({ ...home, bones: { ...home.bones, Hips: [16, 0, 0] }, hipsY: -0.12, hipsZ: z0 + 0.02 }, 0.2), at({ ...clearOf(home, 0.14, 0.06, reach(1.14), 10), hipsZ: z0 + 0.10 }, 0.35), at(clearOf(shiftZ(home, (z1 - z0) / 2), 0.18, 0.10, reach(1.20), 10), 0.46),
    at(clearOf(dip, 0.12, 0.02, dip.hands!, -10), 0.58), at(dip, 0.7, true),
    at(rise, 0.88), at(clearOf(rise, 0.16, 0.12, shiftZ({ hands: { Right: [0.14, 1.90, 0.32], Left: [0.03, 1.78, 0.30] } } as Pose, z1).hands!, 30), 1.0), at(jumpShotAir(z1, 0.22, RELEASE), 1.1, true), at(jumpShotAir(z1, 0.22, RELEASE), 1.25, true),
    at(clearOf(tall, 0.08, 0.03, shiftZ({ hands: RELEASE } as Pose, z1).hands!, 6), 1.43), at(shiftZ(shooter(RELEASE, 0.8, 0), z1), 1.56, true), at(tall, 2.25, true),
    ...stepBack(tall, home, z0 - z1, 2.4), at(home, 3.5, true),
  ]);
}
/** ex_pullup_jumper — two dribbles with the right hand from the stance (the ball not drawn: the hand pushes down at the
 *  hip and rises), the gather (both hands to the ball), the dip, and the jump shot released at the top; land. */
function pullupJumper(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const drib = (down: boolean): Pose => shooter({ Right: [0.30, down ? 0.62 : 0.86, 0.26], Left: [-0.30, 1.06, 0.30] }, 0.8, 0, { poles: { Right: [0.6, -0.2, -0.6], Left: [-1, -0.3, 0.2] } });
  return run(scene, sk, 'ex_pullup_jumper', 3.8, [
    at(drib(false), 0, true), at(drib(true), 0.25), at(drib(false), 0.5), at(drib(true), 0.75), at(drib(false), 1.0),
    at(shooter({ Right: [0.20, 1.02, 0.24], Left: [0.02, 1.04, 0.26] }, 1, 0), 1.3, true), at(shooter({ Right: [0.18, 1.30, 0.30], Left: [0.02, 1.31, 0.32] }, 0.7, 0.2), 1.43), at(shooter(SET_POINT, 0.3, 0.6), 1.56), at(clearOf(shooter(SET_POINT, 0.3, 0.6), 0.16, 0.12, { Right: [0.14, 1.90, 0.32], Left: [0.03, 1.78, 0.30] }, 30), 1.66), at(jumpShotAir(0, 0.22, RELEASE), 1.78, true), at(jumpShotAir(0, 0.22, RELEASE), 1.9, true),
    at(clearOf(shooter(RELEASE, 0, 0), 0.07, 0.03, RELEASE, 12), 2.08), at(shooter(RELEASE, 0.8, 0), 2.21, true), at(drib(false), 3.2, true),
  ]);
}
/** ex_power_layup — a dribble stride into a two-foot jump stop (the ball high and tight at the chin, both hands), then up
 *  off both feet, the ball carried up and laid off the glass with the right hand at the top; land, walk back. */
function powerLayup(scene: Scene, sk: Skeleton): AnimationGroup | null {
  // CLIP-FIX (2026-12-29): the right foot was put down narrow and slid out to the stop, both slid together again under the take-off, and the way back was a
  // slide. The right foot is now planted where it stops, the left comes in beside it, and every foot leaves and meets the floor over its own spot.
  const z0 = -0.40, zs = 0.20, W = 0.19;
  const wide: Pair = both(W, ANKLE, zs + 0.02), chin: Pair = { Right: [0.12, 0.96, zs + 0.36], Left: [-0.06, 0.96, zs + 0.38] }, low: Pair = { Right: [0.24, 0.92, zs + 0.10], Left: [-0.24, 0.92, zs + 0.10] };
  const home = shiftZ(shooter({ Right: [0.30, 0.86, 0.26], Left: [-0.30, 1.06, 0.30] }, 0.5, 0), z0);
  const stop: Pose = { bones: { Hips: [28, 0, 0], Spine: [8, 0, 0], Neck: [-12, 0, 0], LeftFoot: [-22, 0, 0], RightFoot: [-22, 0, 0] }, feet: wide, kneePoles: bothDir(0.2, 0, 1), hands: chin, poles: bothDir(0.6, -0.6, -0.2), hipsY: -0.28, hipsZ: zs - 0.10 };
  const up: Pose = { bones: { Hips: [-2, 0, 0], Spine: [-2, 0, 0], ...JUMP_LEGS }, hands: { Right: [0.18, 2.44 + 0.28, zs + 0.30], Left: [-0.04, 1.96 + 0.28, zs + 0.24] }, poles: SHOOT_POLES, hipsY: 0.28, hipsZ: zs + 0.04 };
  const stride: Pose = { bones: { Hips: [16, 0, 0], Spine: [4, 0, 0], Neck: [-10, 0, 0], LeftFoot: [-10, 0, 0], RightFoot: [-6, 0, 0] }, feet: { Left: [-0.13, ANKLE + 0.07, z0 + 0.14], Right: wide.Right! }, kneePoles: bothDir(0.1, 0, 1), hands: { Right: [0.30, 0.66, zs + 0.18], Left: [-0.26, 1.02, zs + 0.06] }, poles: bothDir(0.6, -0.4, -0.4), hipsY: -0.14, hipsZ: zs - 0.24 };
  const rise: Pose = { ...shiftZ(shooter(chin, 0.3, 0.6), zs), feet: both(W, ANKLE + 0.05, zs + 0.03), hands: { Right: [0.14, 1.42, zs + 0.32], Left: [-0.06, 1.42, zs + 0.33] } }, tall: Pose = { ...shiftZ(shooter({}, 0, 0), zs), feet: wide, hands: low };
  return run(scene, sk, 'ex_power_layup', 4.6, [
    at(home, 0, true), at(stride, 0.42), at({ ...stride, feet: { Left: [-0.14, ANKLE + 0.14, z0 + 0.16], Right: wide.Right! }, hipsZ: zs - 0.17 }, 0.53), at({ ...stop, bones: { ...stop.bones, Hips: [22, 0, 0], LeftFoot: [-10, 0, 0] }, feet: { Left: [-W, ANKLE + 0.09, zs - 0.02], Right: wide.Right! }, hipsY: -0.2 }, 0.7), at(stop, 0.82, true), at(stop, 1.05, true),
    at(rise, 1.25), at(clearOf(rise, 0.18, 0.13, { Right: [0.17, 2.10, zs + 0.36], Left: [-0.05, 1.86, zs + 0.32] }, 30), 1.37), at(up, 1.52, true), at(up, 1.64, true),
    at(clearOf({ ...rise, feet: wide }, 0.08, 0.02, { Right: [0.18, 1.90, zs + 0.38], Left: [-0.08, 1.56, zs + 0.36] }, 10), 1.85), at({ ...stop, hands: { Right: [0.16, 1.22, zs + 0.36], Left: [-0.12, 1.14, zs + 0.36] } }, 1.99, true), at(tall, 2.5, true),
    ...stepBack(tall, home, z0 - zs, 2.6), at(home, 3.8, true),
  ]);
}
/** ex_jab_crossover — from the triple threat (the ball at the right hip), a quick jab of the right foot forward and back,
 *  then the crossover step: the right foot steps across in front of the left, the ball swung low across the body to the
 *  left hip, the shoulder dipping into the drive; back to the threat. */
function jabCrossover(scene: Scene, sk: Skeleton): AnimationGroup | null {
  // ANIM-FIX (2026-12-26): the hands were keyed at z 0.10 to 0.28 in the final frame, but the trunk is pitched 28 to 38° over
  // dropped hips, so at hand height the spine itself is at z 0.13 to 0.25: both wrists sat inside the trunk for the whole
  // loop (5 to 9 cm from the spine line; the front view showed no hands at all, the side view showed them out of the back).
  // The ball is now held in FRONT of the trunk: at the right hip pocket in the threat, swung low to the outside of the
  // left knee in the crossover, the two wrists a ball apart (0.24 m).
  const threat = (o: Partial<Pose> = {}): Pose => ({ bones: { Hips: [22, 0, 0], Spine: [6, 0, 0], Neck: [-14, 0, 0], LeftFoot: [-20, 0, 0], RightFoot: [-20, 0, 0] }, feet: { Left: [-0.16, ANKLE, 0.02], Right: [0.16, ANKLE, 0.08] }, kneePoles: bothDir(0.2, 0, 1), hands: { Right: [0.36, 0.86, 0.36], Left: [0.14, 0.88, 0.46] }, poles: bothDir(0.6, -0.6, -0.2), hipsY: -0.22, ...o });
  const jab = threat({ feet: { Left: [-0.16, ANKLE, 0.02], Right: [0.18, ANKLE, 0.42] }, bones: { Hips: [26, 0, 0], Spine: [6, 0, 0], Neck: [-14, 0, 0], LeftFoot: [-26, 0, 0], RightFoot: [-10, 0, 0] }, hipsZ: 0.10 });
  const cross = threat({ feet: { Left: [-0.16, ANKLE, 0.02], Right: [-0.30, ANKLE, 0.44] }, bones: { Hips: [30, 18, 0], Spine: [8, 10, 0], Neck: [-14, -10, 0], LeftFoot: [-24, 0, 0], RightFoot: [-16, 0, 0] }, hands: { Right: [-0.16, 0.72, 0.56], Left: [-0.38, 0.72, 0.46] }, hipsX: -0.12, hipsZ: 0.14, hipsY: -0.24 });
  // the swing between the two: the ball low and out in front of the knees, half-way across (a straight line from hip to hip
  // would carry the wrists back through the belly)
  const sweep: Pose = { ...mix(threat(), cross, 0.5), hands: { Right: [0.10, 0.68, 0.60], Left: [-0.13, 0.70, 0.56] } };
  return run(scene, sk, 'ex_jab_crossover', 3.0, [at(threat(), 0, true), at(jab, 0.35, true), at(threat(), 0.75, true), at(sweep, 0.98), at(cross, 1.2, true), at(cross, 1.6, true), at(sweep, 2.0), at(threat(), 2.4, true)]);
}

export const SIGNATURE_BUILDERS: [string, Builder][] = [
  ['ex_def_stance', defStance], ['ex_sl_balance', (scene, sk) => slBalance(scene, sk, 'ex_sl_balance', false)], ['ex_sl_balance_head', (scene, sk) => slBalance(scene, sk, 'ex_sl_balance_head', true)],
  ['ex_seated_breathe', seatedBreathe], ['ex_adductor_squeeze', adductorSqueeze],
  ['ex_band_row', bandRow], ['ex_tke', tke], ['ex_lateral_walk', lateralWalk], ['ex_back_wall_arm_raise', backWallArmRaise], ['ex_wall_chin_tuck', wallChinTuck], ['ex_wall_slide_liftoff', wallSlideLiftOff],
  ['ex_box_jump', boxJump], ['ex_broad_jump_stick', broadJumpStick], ['ex_sl_hop_stick', slHopStick], ['ex_lateral_hop_stick', lateralHopStick], ['ex_drop_landing', dropLanding], ['ex_depth_jump', depthJump], ['ex_snap_down', snapDown],
  ['ex_supported_sl_rdl', supportedSlRdl], ['ex_hip_airplane', hipAirplane], ['ex_two_point_start', twoPointStart], ['ex_arm_swing', armSwing],
  ['ex_prone_t', proneT], ['ex_incline_scap_push_up', inclineScapPushup],
  ['ex_decel_stick', decelStick], ['ex_jump_stop', jumpStop], ['ex_lateral_skip', lateralSkip],
  ['ex_copenhagen_knee', copenhagenKnee], ['ex_copenhagen_raise_knee', copenhagenRaise],
  ['ex_calf_smr', calfSmr], ['ex_piriformis_smr', piriformisSmr],
  ['ex_set_shot', (scene, sk) => setShot(scene, sk, 'ex_set_shot', false)], ['ex_form_shot_one', (scene, sk) => setShot(scene, sk, 'ex_form_shot_one', true)],
  ['ex_catch_shoot_hop', catchShootHop], ['ex_pullup_jumper', pullupJumper], ['ex_power_layup', powerLayup], ['ex_jab_crossover', jabCrossover],
];
