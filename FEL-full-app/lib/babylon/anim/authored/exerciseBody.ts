// Body-weight exercise loops (LIBRARY-ANATOMY-2, 2026-10-25): lunges that step sideways and behind, single-leg hinges, sit-ups
// and crunches, planks with a limb moving, burpees, sprint drills in place, jumps (tuck, star, split, one-leg), pogos and
// lateral hops, skater bounds, rope-jump footwork, and crawls (bear, leopard, crab).
//
// Owner decision (2026-10-25): coverage rises only with correct, authored loops. Travel is shown in place where the
// library's own entry is a drill done on the spot or across a few feet (a crawl, a skip, a run is the athlete's limbs
// doing it with the body held where the stage can see it — exercise.ts's `run` and ex_carry do the same); a hop or a
// bound that lands somewhere else carries the hips there and back (exerciseKit hipsX / hipsZ) so a planted foot stays put.
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { ANKLE, TOE_ANKLE, FOREARM_PLANK, PLANK_ANKLE, HIGH_PLANK, STAND, HANG, HANG_POLES, both, bothDir, loop, mix, type Deg3, type ExKey, type Pair, type V3 } from './exerciseKit';
import { KEEP } from './exerciseKeep';
import { LIE_BACK, SUPINE, turn } from './exerciseFloor';

type Pose = Omit<ExKey, 't'>;
type Side = 'Left' | 'Right';
type Builder = (scene: Scene, sk: Skeleton) => AnimationGroup | null;
export const other = (s: Side): Side => (s === 'Left' ? 'Right' : 'Left');
export const sx = (s: Side, x: number) => (s === 'Left' ? -x : x);

/** Keys at the given times, each move solved half-way too (a planted foot stays planted between two far-apart keys); a foot
 *  or hand that travels further than a step between two keys is lifted at the half-way key, not slid. */
/** about where a key's shoulder is (+x the body's right), from its hips and how far the trunk is pitched: near enough to swing an arm round */
const shoulderOf = (k: ExKey, s: 'Left' | 'Right'): V3 => {
  const b = k.bones ?? {}, a = (((b.Hips?.[0] ?? 0) + 0.7 * ((b.Spine?.[0] ?? 0) + (b.Spine1?.[0] ?? 0))) * Math.PI) / 180;
  return [(s === 'Left' ? -0.175 : 0.175) + (k.hipsX ?? 0), 0.91 + (k.hipsY ?? 0) + 0.49 * Math.cos(a), (k.hipsZ ?? 0) + 0.49 * Math.sin(a)];
};
/** The keys with one more half-way between each two. `line`: the half-way hands as they were before the arms swung (exerciseKeep.ts `mid`). */
export function dense(keys: ExKey[], dur: number, line = false): ExKey[] {
  const out: ExKey[] = [];
  keys.forEach((k, i) => {
    out.push(k);
    const n = keys[i + 1] ?? { ...keys[0], t: dur };
    const m: ExKey = { ...mix(k, n, 0.5), t: (k.t + n.t) / 2 };
    for (const s of ['Left', 'Right'] as const) {
      const lift = (a?: V3, b?: V3, c?: V3, h = 0.12): V3 | undefined => (a && b && c && Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.18 ? [c[0], Math.max(a[1], b[1]) + h, c[2]] : c);
      if (m.feet?.[s]) m.feet[s] = lift(k.feet?.[s], n.feet?.[s], m.feet[s]);
      // a hand is lifted only when it walks along the floor. In the air that threw every arm swing up 10 cm between two keys, half a metre in a frame:
      // there it swings round the shoulder, as far from it as the two keys are; and a key that says where the hand is in the room beside one that says
      // it from the shoulder is the same swing (half-way, one of the two was simply dropped)
      if (line) { if (m.hands?.[s]) m.hands[s] = lift(k.hands?.[s], n.hands?.[s], m.hands[s], 0.10); continue; }
      const A = shoulderOf(k, s), B = shoulderOf(n, s), ka = k.rel?.[s], na = n.rel?.[s], x = ka ? undefined : k.hands?.[s], y = na ? undefined : n.hands?.[s];
      if (x && y && Math.max(x[1], y[1]) < 0.3) { m.hands![s] = lift(x, y, m.hands![s], 0.10); continue; }
      if (!(x && y) && !(x && na) && !(ka && y)) continue;
      const p = x ? x.map((v, i) => v - A[i]) : ka!, q = y ? y.map((v, i) => v - B[i]) : na!, a = Math.hypot(...p), b = Math.hypot(...q), cos = (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (a * b || 1);
      if (x && y && (cos > 0.94 || cos < -0.86)) continue;   // (a small turn is a straight line, and half a turn has no middle)
      const M = shoulderOf(m, s), u = p.map((v, i) => v / (a || 1) + q[i] / (b || 1)), l = Math.hypot(...u) || 1;
      m.hands = { ...m.hands, [s]: u.map((v, i) => M[i] + (v / l) * ((a + b) / 2)) as V3 }; if (m.rel) { m.rel = { ...m.rel }; delete m.rel[s]; }
    }
    // (and the elbow points half-way between the two keys' ways, not at once the later one's)
    if (!line && k.poles && n.poles) m.poles = Object.fromEntries((['Left', 'Right'] as const).flatMap((s) => {
      const a = k.poles![s], b = n.poles![s]; if (!a || !b) return b ?? a ? [[s, b ?? a]] : [];
      const la = Math.hypot(...a) || 1, lb = Math.hypot(...b) || 1, c = a.map((v, i) => v / la + b[i] / lb) as V3; return [[s, Math.hypot(...c) > 0.7 ? c : b]];
    })) as Pair;
    out.push(m);
  });
  return out;
}
/** Standing up out of a split (left foot in front, the right behind on its ball): the front foot steps in, then the back one, each lifted off its own spot
 *  before it travels. Between the split and the stand alone, both feet dragged in together, 17 to 22 cm. (lane/workout-moves) */
export function outOfSplit(split: Omit<ExKey, 't'>, stand: Omit<ExKey, 't'>, t0: number, dt: number): ExKey[] {
  const L = split.feet!.Left!, R = split.feet!.Right!, l = stand.feet!.Left!, r = stand.feet!.Right!, on = (a: V3, b: V3, u: number, y: number): V3 => [a[0] + (b[0] - a[0]) * u, y, a[2] + (b[2] - a[2]) * u];
  const k = (u: number, w: number, Left: V3, Right: V3, heel: number, toe = 0): ExKey => { const m = mix(split, stand, w); return { ...m, t: t0 + dt * u, bones: { ...m.bones, LeftFoot: [toe, 0, 0], RightFoot: [heel, 0, 0] }, feet: { Left, Right }, hipsZ: (m.hipsZ ?? 0) - 0.09 * Math.sin(Math.PI * w) }; };
  const heel = split.bones?.RightFoot?.[0] ?? 20;
  return [k(0.1, 0.06, on(L, l, 0.04, ANKLE + 0.06), R, heel), k(0.21, 0.18, on(L, l, 0.52, ANKLE + 0.09), R, heel), k(0.34, 0.34, l, R, heel),
    k(0.45, 0.46, l, on(R, r, 0.02, R[1] + 0.08), heel), k(0.57, 0.62, l, on(R, r, 0.32, ANKLE + 0.15), heel * 0.7), k(0.69, 0.8, l, on(R, r, 0.66, ANKLE + 0.11), heel * 0.3), { ...stand, t: t0 + dt, hold: true }];
}
/** CLIP-FIX (2026-12-28): the keys with a PLAIN half-way key between each two — no lifted foot or hand (`dense` lifts one that
 *  travels over 0.18 m, 10 to 12 cm above both ends: right for a step on the floor, wrong for a limb already in the air), and
 *  the elbow poles half-way too (taken whole from the later key, an elbow swung out 0.17 m in two frames as the arms changed over). */
export function plainMids(keys: ExKey[], dur: number): ExKey[] {
  const mid = (a?: V3, b?: V3): V3 | undefined => (a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] : b ?? a);
  return keys.flatMap((k, i) => {
    const n = keys[i + 1] ?? { ...keys[0], t: dur };
    const L = mid(k.poles?.Left, n.poles?.Left), R = mid(k.poles?.Right, n.poles?.Right);
    return [k, { ...mix(k, n, 0.5), poles: { ...(L ? { Left: L } : {}), ...(R ? { Right: R } : {}) }, t: (k.t + n.t) / 2 }];
  });
}
export const run = (scene: Scene, sk: Skeleton, name: string, dur: number, keys: ExKey[], pivot = false) => loop(scene, sk, name, dur, dense(keys, dur, !!KEEP[name]?.some((x) => x === 'mid' || x === 'old')), { pivot });
export const at = (p: Omit<ExKey, 't'>, t: number, hold = false): ExKey => ({ ...p, t, ...(hold ? { hold: true } : {}) });

// ── lunges to the side and behind, the sumo pull, single-leg hinges ───────────────────────────────────────────────────
const CHEST_HANDS: Pair = { Left: [0.13, -0.24, 0.26], Right: [-0.13, -0.24, 0.26] };
const CHEST_POLES = bothDir(0.25, -1, -0.1);

/** ex_lateral_lunge — from standing, the right foot steps wide and the hips sit over it, the left leg long; push back. The
 *  hips travel with the step (they finish over the right foot), the left foot planted throughout. */
function lateralLunge(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const home: Pose = { bones: { ...STAND }, feet: { Left: [-0.45, ANKLE, 0.06], Right: [-0.19, ANKLE, 0.06] }, kneePoles: bothDir(0.1, 0, 1), rel: CHEST_HANDS, poles: CHEST_POLES, hipsY: 0, hipsX: -0.32 };
  const air: Pose = { ...home, feet: { Left: [-0.45, ANKLE, 0.06], Right: [0.20, ANKLE + 0.10, 0.06] }, hipsX: -0.18, hipsY: -0.04 };
  const low: Pose = { bones: { Hips: [30, 0, 0], Spine: [8, 0, 0], Neck: [-18, 0, 0], RightFoot: [-30, 0, 0], LeftFoot: [-6, 0, 0] }, feet: { Left: [-0.45, ANKLE, 0.06], Right: [0.60, ANKLE, 0.10] }, kneePoles: { Left: [0, 0, 1], Right: [0.5, 0, 1] }, rel: CHEST_HANDS, poles: CHEST_POLES, hipsY: -0.38, hipsX: 0.30 };
  return run(scene, sk, 'ex_lateral_lunge', 2.8, [at(home, 0, true), at(air, 0.4), at(low, 0.95, true), at(low, 1.35, true), at(air, 1.9), at(home, 2.3, true)]);
}

/** ex_curtsy_lunge — the right foot steps back and across behind the left, the hips drop, and the foot returns. */
function curtsyLunge(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const home: Pose = { bones: { ...STAND }, feet: both(0.12, ANKLE, 0.06), kneePoles: bothDir(0.1, 0, 1), rel: CHEST_HANDS, poles: CHEST_POLES, hipsY: 0 };
  const air: Pose = { ...home, feet: { Left: [-0.12, ANKLE, 0.06], Right: [-0.02, ANKLE + 0.10, -0.20] }, hipsY: -0.04 };
  const low: Pose = { bones: { Hips: [12, 0, 0], Spine: [4, 0, 0], Neck: [-6, 0, 0], RightFoot: [28, 0, 0], LeftFoot: [-16, 0, 0] }, feet: { Left: [-0.12, ANKLE, 0.10], Right: [-0.32, ANKLE + 0.05, -0.40] }, kneePoles: { Left: [-0.1, 0, 1], Right: [-0.3, -1, 0.3] }, rel: CHEST_HANDS, poles: CHEST_POLES, hipsY: -0.36, hipsX: -0.06 };
  return run(scene, sk, 'ex_curtsy_lunge', 2.6, [at(home, 0, true), at(air, 0.35), at(low, 0.9, true), at(low, 1.2, true), at(air, 1.75), at(home, 2.1, true)]);
}

/** ex_sumo_deadlift — feet wide and toes out, the hands hanging between the knees: hips down and back, up to standing. */
function sumoDeadlift(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const feet = both(0.32, ANKLE, 0.12), knees = bothDir(0.6, 0, 1);
  const top: Pose = { bones: { ...STAND }, feet, kneePoles: knees, rel: { Left: [0.10, -0.51, 0.15], Right: [-0.10, -0.51, 0.15] }, poles: HANG_POLES, hipsY: -0.02 };
  const low: Pose = { bones: { Hips: [44, 0, 0], Spine: [6, 0, 0], Neck: [-26, 0, 0], LeftFoot: [-18, 0, 0], RightFoot: [-18, 0, 0] }, feet, kneePoles: knees, rel: { Left: [0.12, -0.52, 0.09], Right: [-0.12, -0.52, 0.09] }, poles: HANG_POLES, hipsY: -0.34 };
  return run(scene, sk, 'ex_sumo_deadlift', 2.6, [at(top, 0, true), at(low, 1.0, true), at(low, 1.25, true), at(top, 2.1, true)], true);
}

/** ex_sl_rdl — the single-leg Romanian deadlift: standing on the left, the trunk tips forward as the right leg reaches long
 *  behind, one line from the head to the heel; the hands hang toward the floor. */
function slRdl(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const top: Pose = { bones: { ...STAND, RightUpLeg: [8, 0, 0], RightLeg: [28, 0, 0] }, feet: { Left: [-0.10, ANKLE, 0.06] }, kneePoles: { Left: [0, 0, 1] }, rel: { Left: [-0.09, -0.52, 0.08], Right: [0.09, -0.52, 0.08] }, poles: HANG_POLES, hipsY: 0 };
  const low: Pose = { bones: { Hips: [76, 0, 0], Spine: [2, 0, 0], Neck: [-34, 0, 0], RightUpLeg: [2, 0, 0], RightLeg: [4, 0, 0], RightFoot: [-10, 0, 0] }, feet: { Left: [-0.10, ANKLE, 0.06] }, kneePoles: { Left: [0, 0, 1] }, rel: { Left: [-0.07, -0.53, 0.04], Right: [0.07, -0.53, 0.04] }, poles: HANG_POLES, hipsY: -0.08, hipsZ: -0.10 };
  return run(scene, sk, 'ex_sl_rdl', 3.0, [at(top, 0, true), at(low, 1.2, true), at(low, 1.5, true), at(top, 2.6, true)], true);
}

/** ex_kickstand_rdl — the staggered (kickstand) hinge: the right foot back by the left heel, on its toes; the hinge is the
 *  left leg's. */
function kickstandRdl(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const feet: Pair = { Left: [-0.10, ANKLE, 0.16], Right: [0.14, ANKLE + 0.06, -0.10] };
  const top: Pose = { bones: { ...STAND, RightFoot: [32, 0, 0], LeftLeg: [6, 0, 0] }, feet, kneePoles: bothDir(0.1, 0, 1), rel: { Left: [-0.04, -0.515, 0.15], Right: [0.04, -0.515, 0.15] }, poles: HANG_POLES, hipsY: 0 };
  const low: Pose = { bones: { Hips: [62, 0, 0], Spine: [6, 0, 0], Neck: [-30, 0, 0], RightFoot: [36, 0, 0] }, feet, kneePoles: bothDir(0.1, 0, 1), rel: { Left: [-0.04, -0.53, 0.05], Right: [0.04, -0.53, 0.05] }, poles: HANG_POLES, hipsY: -0.10 };
  return run(scene, sk, 'ex_kickstand_rdl', 2.7, [at(top, 0, true), at(low, 1.1, true), at(low, 1.3, true), at(top, 2.3, true)], true);
}

// ── on the back: crunches, sit-ups, leg work ───────────────────────────────────────────────────────────────────────
const LEGS_TABLE: Record<string, Deg3> = { LeftUpLeg: [-90, 0, 4], RightUpLeg: [-90, 0, -4], LeftLeg: [90, 0, 0], RightLeg: [90, 0, 0] };
/** CLIP-FIX (2026-12-26, the knee rock's defect: exerciseFloor.ts kneeRockAt). SUPINE rests its ankles at ANKLE (0.095 m), half
 *  a centimetre over the foot planter's contact band (0.09). On the stage an ankle dipped into the band, the planter took the foot
 *  as stood on, and at the loop join it threw the knee to a standing leg's pole (sit-up 0.276 m, heel touch 0.259 m). The
 *  sit-up's and the heel touch's feet rest 2 cm higher, clear of the band, as the knee rock's do. */
const SUPINE_FEET_CLEAR: Pair = both(0.14, ANKLE + 0.02, 0.50);
const HEAD_HANDS = (curl: number): Pair => both(0.11, 0.18 + 0.14 * curl, -0.62 + 0.12 * curl);
const HEAD_POLES = bothDir(1, 0.3, 0);

/** ex_reverse_crunch — on the back, knees over the hips: the pelvis curls up off the floor, the knees toward the chest. */
function reverseCrunch(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const down: Pose = { ...LIE_BACK, bones: { ...LIE_BACK.bones, ...LEGS_TABLE } };
  const up: Pose = { ...LIE_BACK, bones: { ...LIE_BACK.bones, Hips: [-64, 0, 0], Spine: [-10, 0, 0], LeftUpLeg: [-118, 0, 4], RightUpLeg: [-118, 0, -4], LeftLeg: [105, 0, 0], RightLeg: [105, 0, 0] }, hipsY: -0.80 };
  return run(scene, sk, 'ex_reverse_crunch', 2.2, [at(down, 0, true), at(up, 0.8, true), at(up, 1.1, true)], true);
}

/** ex_situp / ex_situp_34 — knees bent, feet flat, the hands crossed on the chest: the trunk rolls up (to upright, or
 *  three-quarters of the way) and lowers. */
function situp(scene: Scene, sk: Skeleton, name: string, top: number): AnimationGroup | null {
  // CLIP-FIX (2026-12-26, class A: hand target in the trunk). The crossed wrists were keyed 5 to 9 cm in front of the spine line,
  // inside a chest that is ~11 cm deep there (in the trunk on 26% of the sit-up and 68% of the three-quarter one). Each pose's
  // wrists are moved out along the chest's own front at that lean, to ~13 cm: lying (front is up), half-way, and at the top
  // (`back`: how far short of upright the top is, 0 for the sit-up, 1 for the three-quarter).
  const back = Math.max(0, -top - 8) / 32;
  const down: Pose = { ...SUPINE, feet: SUPINE_FEET_CLEAR, rel: { Left: [0.16, 0.15, 0.06], Right: [-0.16, 0.15, 0.06] }, poles: bothDir(1, 0.3, 0) };
  const mid: Pose = { ...SUPINE, feet: SUPINE_FEET_CLEAR, bones: { Hips: [-70, 0, 0], Spine: [20, 0, 0], Neck: [16, 0, 0] }, rel: { Left: [0.16, 0.06, 0.175], Right: [-0.16, 0.06, 0.175] }, poles: bothDir(1, 0, 0) };
  const up: Pose = { ...SUPINE, feet: SUPINE_FEET_CLEAR, bones: { Hips: [top, 0, 0], Spine: [12, 0, 0], Neck: [0, 0, 0] }, rel: { Left: [0.16, -0.18 + 0.05 * back, 0.18 + 0.075 * back], Right: [-0.16, -0.18 + 0.05 * back, 0.18 + 0.075 * back] }, poles: bothDir(1, -0.4, 0) };
  return run(scene, sk, name, 2.8, [at(down, 0, true), at(mid, 0.55), at(up, 1.1, true), at(up, 1.4, true), at(mid, 1.95)], true);
}

/** ex_bicycle — on the back, the hands at the head: one knee drives in as the opposite elbow turns to meet it, the other
 *  leg long and off the floor, then the other side (bicycle / cross-body crunch / elbow to knee). */
function bicycle(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const side = (s: Side): Pose => ({
    ...LIE_BACK, bones: { ...LIE_BACK.bones, Spine: [22, sx(s, 20), 0], Spine1: [10, sx(s, 10), 0], Neck: [14, 0, 0], [`${s}UpLeg`]: [-112, 0, 0], [`${s}Leg`]: [104, 0, 0], [`${other(s)}UpLeg`]: [-38, 0, 0], [`${other(s)}Leg`]: [6, 0, 0] } as Record<string, Deg3>,
    hands: HEAD_HANDS(1), poles: HEAD_POLES,
  });
  return run(scene, sk, 'ex_bicycle', 1.6, [at(side('Left'), 0, true), at(side('Right'), 0.8, true)], true);
}

/** ex_heel_touch — on the back, knees bent, the shoulders just off the floor: the trunk bends side to side, each hand
 *  reaching down along the floor toward its heel. */
function heelTouch(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const side = (s: Side): Pose => ({
    ...SUPINE, feet: SUPINE_FEET_CLEAR, bones: { Hips: [-86, 0, 0], Spine: [16, 0, sx(s, -16)], Spine1: [6, 0, sx(s, -10)], Neck: [14, 0, 0] },
    // CLIP-FIX (2026-12-26, class A: hand target in the trunk). The hand that is NOT reaching was keyed on the body's midline
    // ([0.04, 0.20, -0.08]: 2.9 cm from the spine line, inside the belly, on half the loop). It lies along its own side on the
    // floor, drawn back a little as the trunk bends away from it.
    hands: { [s]: [sx(s, 0.34), 0.14, 0.20], [other(s)]: [sx(other(s), 0.31), 0.14, -0.10] } as Pair, poles: bothDir(0.6, 0.6, 0),
  });
  return run(scene, sk, 'ex_heel_touch', 1.6, [at(side('Left'), 0, true), at(side('Right'), 0.8, true)], true);
}

/** ex_flutter — on the back, the legs long and just off the floor, kicking small and fast up and down in turn. */
function flutter(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const kick = (u: number): Pose => ({ ...LIE_BACK, bones: { ...LIE_BACK.bones, Neck: [14, 0, 0], LeftUpLeg: [-22 - 14 * u, 0, 3], RightUpLeg: [-22 + 14 * u, 0, -3], LeftLeg: [4, 0, 0], RightLeg: [4, 0, 0], LeftFoot: [-14, 0, 0], RightFoot: [-14, 0, 0] }, hands: both(0.18, 0.04, -0.06), poles: bothDir(0.6, 0.3, 0) });
  return run(scene, sk, 'ex_flutter', 0.8, [at(kick(1), 0), at(kick(-1), 0.4)], true);
}

/** ex_toe_touch — on the back, the legs straight up: the shoulders curl off the floor and the hands reach up to the toes. */
function toeTouch(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const legs = { LeftUpLeg: [-88, 0, 3] as Deg3, RightUpLeg: [-88, 0, -3] as Deg3, LeftLeg: [2, 0, 0] as Deg3, RightLeg: [2, 0, 0] as Deg3 };
  const down: Pose = { ...LIE_BACK, bones: { ...LIE_BACK.bones, ...legs }, rel: { Left: [0.04, 0.50, 0.06], Right: [-0.04, 0.50, 0.06] }, poles: bothDir(1, 0, 0) };
  const up: Pose = { ...LIE_BACK, bones: { ...LIE_BACK.bones, ...legs, Spine: [26, 0, 0], Spine1: [10, 0, 0], Neck: [18, 0, 0] }, hands: both(0.08, 0.86, 0.10), poles: bothDir(1, 0, -0.3) };
  return run(scene, sk, 'ex_toe_touch', 2.0, [at(down, 0, true), at(up, 0.7, true), at(up, 1.0, true)], true);
}

/** ex_vup — from flat on the back, arms long overhead, the legs and trunk lift together to a V, the hands to the shins. */
function vup(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const flat: Pose = { ...LIE_BACK, bones: { ...LIE_BACK.bones, LeftUpLeg: [-2, 0, 3], RightUpLeg: [-2, 0, -3], LeftLeg: [2, 0, 0], RightLeg: [2, 0, 0], LeftFoot: [-10, 0, 0], RightFoot: [-10, 0, 0] }, hands: both(0.16, 0.08, -1.02), poles: bothDir(0.4, 1, 0) };
  const v: Pose = { ...LIE_BACK, bones: { Hips: [-42, 0, 0], Spine: [8, 0, 0], Neck: [6, 0, 0], LeftUpLeg: [-100, 0, 3], RightUpLeg: [-100, 0, -3], LeftLeg: [4, 0, 0], RightLeg: [4, 0, 0], LeftFoot: [-10, 0, 0], RightFoot: [-10, 0, 0] }, hands: both(0.12, 0.72, 0.30), poles: bothDir(1, -0.2, 0), hipsY: -0.835 };
  return run(scene, sk, 'ex_vup', 2.4, [at(flat, 0, true), at(v, 0.8, true), at(v, 1.1, true)], true);
}

/** ex_hollow (hold) / ex_hollow_tuck / ex_hollow_rock — on the back, the low back pressed down, the shoulders and legs off
 *  the floor, the arms long overhead (tucked: the knees in, the arms reaching forward); the rock rolls on that shape. */
const HOLLOW: Pose = { ...LIE_BACK, bones: { ...LIE_BACK.bones, Spine: [12, 0, 0], Spine1: [6, 0, 0], Neck: [16, 0, 0], LeftUpLeg: [-22, 0, 3], RightUpLeg: [-22, 0, -3], LeftLeg: [2, 0, 0], RightLeg: [2, 0, 0], LeftFoot: [-14, 0, 0], RightFoot: [-14, 0, 0] }, hands: both(0.14, 0.34, -0.98), poles: bothDir(0.4, 1, 0) };
const HOLLOW_TUCK: Pose = { ...HOLLOW, bones: { ...HOLLOW.bones, LeftUpLeg: [-96, 0, 3], RightUpLeg: [-96, 0, -3], LeftLeg: [100, 0, 0], RightLeg: [100, 0, 0] }, hands: both(0.16, 0.40, 0.20), poles: bothDir(1, 0, 0) };
const breathe = (p: Pose, d: number): Pose => ({ ...p, bones: { ...p.bones, Spine1: [((p.bones?.Spine1 ?? [0, 0, 0]) as Deg3)[0] - d, 0, 0] } });
function hollowHold(scene: Scene, sk: Skeleton, name: string, p: Pose): AnimationGroup | null {
  return loop(scene, sk, name, 3.2, [at(breathe(p, 0), 0, true), at(breathe(p, 2), 1.6, true)], { pivot: true });
}
function hollowRock(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const rock = (u: number): Pose => ({ ...HOLLOW, bones: { ...HOLLOW.bones, Hips: [-86 + 10 * u, 0, 0] }, hipsY: -0.84 + 0.02 * Math.abs(u) });
  return run(scene, sk, 'ex_hollow_rock', 1.2, [at(rock(1), 0, true), at(rock(-1), 0.6, true)], true);
}

/** ex_dead_bug_heel — the dead bug with the knees bent: one heel lowers to tap the floor and returns, then the other. */
function deadBugHeel(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const base: Pose = { ...LIE_BACK, bones: { ...LIE_BACK.bones, ...LEGS_TABLE }, hands: both(0.20, 1.48, 0.10), poles: bothDir(0.6, 0.2, 0), hipsY: -0.86 };
  const tap = (s: Side): Pose => ({ ...base, bones: { ...base.bones, [`${s}UpLeg`]: [-42, 0, 0], [`${s}Leg`]: [92, 0, 0] } });
  return run(scene, sk, 'ex_dead_bug_heel', 3.2, [at(base, 0, true), at(tap('Left'), 0.8, true), at(base, 1.6, true), at(tap('Right'), 2.4, true)], true);
}

// ── planks with a limb moving; side planks ──────────────────────────────────────────────────────────────────────────
export const FOREARM: Pose = { ...FOREARM_PLANK, feet: both(0.13, PLANK_ANKLE, -0.853) };
const HIGH: Pose = { ...HIGH_PLANK, feet: both(0.14, PLANK_ANKLE, -0.853) };
export const BEAR: Pose = { bones: { Hips: [88, 0, 0], Spine: [0, 0, 0], Neck: [-46, 0, 0], LeftFoot: [0, 0, 0], RightFoot: [0, 0, 0] }, feet: both(0.14, TOE_ANKLE + 0.04, -0.36), kneePoles: bothDir(0, -1, 0.3), hands: both(0.18, 0.05, 0.52), poles: bothDir(0.6, 0.2, -0.5), hipsY: -0.36 };
type PlankAct = 'leg' | 'reach' | 'knee' | 'tap';
/** A plank (`base`) holding still while one limb moves and returns, then the other side's. */
function plankAct(scene: Scene, sk: Skeleton, name: string, base: Pose, act: PlankAct): AnimationGroup | null {
  const handY = base.hands!.Left![1], handZ = base.hands!.Left![2], footZ = base.feet!.Left![2], footY = base.feet!.Left![1];
  const shoulderY = base === FOREARM ? 0.40 : base === BEAR ? 0.56 : 0.58;
  const move = (s: Side): Pose => {
    const o = other(s);
    switch (act) {
      case 'leg': return { ...base, feet: { [o]: base.feet![o], [s]: [sx(s, 0.14), footY + (base === BEAR ? 0.24 : 0.30), footZ - 0.06] } as Pair, kneePoles: { [o]: base.kneePoles![o], [s]: [0, -1, -0.2] } as Pair };
      case 'reach': return { ...base, hands: { [o]: base.hands![o], [s]: [sx(s, 0.16), shoulderY, handZ + 0.48] } as Pair, poles: { [o]: base.poles![o], [s]: [sx(s, 0.3), -1, 0] } as Pair };
      case 'knee': return { ...base, bones: { ...base.bones, Hips: [((base.bones!.Hips as Deg3)[0]) - 6, 0, 0] }, feet: { [o]: base.feet![o], [s]: [sx(s, 0.30), handY + 0.20, footZ + (base === BEAR ? 0.30 : 0.62)] } as Pair, kneePoles: { [o]: base.kneePoles![o], [s]: [sx(s, 0.9), 0.2, 0.6] } as Pair };
      case 'tap': return { ...base, hands: { [o]: base.hands![o], [s]: [sx(o, 0.04), base === BEAR ? 0.36 : 0.34, handZ - (base === BEAR ? 0.10 : 0.04)] } as Pair, poles: { [o]: base.poles![o], [s]: [sx(s, 1), 0, 0] } as Pair };
    }
  };
  const D = 2.4, q = D / 4;
  if (act === 'tap') {   // (the hand comes straight up off its spot, meets the front of the other shoulder from below, and goes back over its spot before it sets down)
    const up = (s: Side): Pose => ({ ...base, hands: { [other(s)]: base.hands![other(s)], [s]: [sx(s, 0.24), handY + 0.17, handZ - 0.03] } as Pair, poles: { [other(s)]: base.poles![other(s)], [s]: [sx(s, 1), 0.2, -0.6] } as Pair });
    return run(scene, sk, name, D, (['Left', 'Right'] as const).flatMap((s, i) => [at(base, i * 2 * q, true), at(up(s), (i * 2 + 0.36) * q), at(move(s), (i * 2 + 0.9) * q, true), at(move(s), (i * 2 + 1.1) * q, true), at(up(s), (i * 2 + 1.64) * q)]), true);
  }
  return run(scene, sk, name, D, [at(base, 0, true), at(move('Left'), q, true), at(base, 2 * q, true), at(move('Right'), 3 * q, true)], true);
}

/** The side plank: on the right forearm, the body one straight line tilted up from the feet, the top arm up (authored
 *  head toward −z like exerciseFloor's side-lying, and turned the same way to face the floor camera). */
export const SIDE_PLANK: Pose = {
  bones: { Hips: [0, -90, 90], Spine: [0, 0, -14], Spine1: [0, 0, -10], Neck: [0, 0, -4], LeftUpLeg: [0, 0, 0], RightUpLeg: [0, 0, 0], LeftLeg: [2, 0, 0], RightLeg: [2, 0, 0], LeftFoot: [-10, 0, 0], RightFoot: [-10, 0, 0] },
  feet: { Right: [0.02, 0.07, 0.84], Left: [-0.02, 0.17, 0.84] }, kneePoles: { Right: [1, 0, 0], Left: [1, 0, 0] },
  hands: { Right: [0.24, 0.07, -0.50], Left: [0.02, 0.98, -0.30] }, poles: { Right: [0, -1, 0.1], Left: [1, 0, 0] }, hipsY: -0.52,
};
function sidePlank(scene: Scene, sk: Skeleton, name: string, legLift: boolean): AnimationGroup | null {
  const p = SIDE_PLANK;
  const lift: Pose = { ...p, feet: { Right: p.feet!.Right, Left: [-0.02, 0.48, 0.80] } };
  if (!legLift) return loop(scene, sk, name, 3.0, [at(turn(breathe(p, 0)), 0, true), at(turn(breathe(p, 2)), 1.5, true)], { pivot: true });
  return run(scene, sk, name, 2.4, [at(turn(p), 0, true), at(turn(lift), 0.9, true), at(turn(lift), 1.3, true)], true);
}

// ── conditioning ────────────────────────────────────────────────────────────────────────────────────────────────────
const STANDING: Pose = { bones: { ...STAND }, feet: both(0.13, ANKLE, 0.08), kneePoles: bothDir(0.1, 0, 1), hands: HANG, poles: HANG_POLES, hipsY: 0 };
const SQUAT_DOWN: Pose = { bones: { Hips: [42, 0, 0], Spine: [18, 0, 0], Neck: [-26, 0, 0], LeftFoot: [-46, 0, 0], RightFoot: [-46, 0, 0] }, feet: both(0.16, ANKLE, 0.10), kneePoles: bothDir(0.35, 0, 1), hands: both(0.22, 0.05, 0.46), poles: bothDir(0.5, 0, -0.8), hipsY: -0.52 };
const PLANK_BACK: Pose = { ...HIGH_PLANK, hands: both(0.22, 0.05, 0.46) };
const AIR_UP: Pose = { bones: { Hips: [0, 0, 0], Spine: [-2, 0, 0], LeftUpLeg: [-4, 0, 4], RightUpLeg: [-4, 0, -4], LeftLeg: [4, 0, 0], RightLeg: [4, 0, 0], LeftFoot: [32, 0, 0], RightFoot: [32, 0, 0] }, hands: both(0.18, 2.12, 0.10), poles: bothDir(0.9, 0.1, -0.3), hipsY: 0.14 };
/** ex_squat_thrust — squat, hands to the floor, the feet jump back to a plank and in again, stand. ex_burpee adds the jump. */
function burpee(scene: Scene, sk: Skeleton, name: string, jump: boolean): AnimationGroup | null {
  // the feet jump back (and in) clear of the floor: a key half-way with them up and pointing, the hips held on the hands.
  // CLIP-FIX (2026-12-28, class B2): this key had the hips as low as the squat's (0.43 m) with the ankles 0.24 m up behind them,
  // which leaves the knees nowhere to go but the floor: they dropped 0.4 m in two frames and went 2 cm under it (5.3 to 7.5 m/s
  // in one frame), and the half-way keys either side carried the feet 12 cm higher still (`run` lifts a travelling foot). The
  // hips now pop up as the feet leave (0.55 m), the feet skim low (0.16 m) and the half-way keys are plain.
  const KICK: Pose = { ...PLANK_BACK, bones: { ...PLANK_BACK.bones, Hips: [56, 0, 0], LeftFoot: [0, 0, 0], RightFoot: [0, 0, 0] }, feet: both(0.13, 0.24, -0.46), kneePoles: bothDir(0, -0.6, 0.8), hipsY: -0.40 };
  const stand: Pose = { ...STANDING, feet: both(0.16, ANKLE, 0.10) };   // (as wide as the squat: 3 cm narrower at the top, they slid)
  const keys = [at(stand, 0, true), at(SQUAT_DOWN, 0.39, true), at(KICK, 0.68), at(PLANK_BACK, 0.86, true), at(PLANK_BACK, 1.05, true), at(KICK, 1.22), at(SQUAT_DOWN, 1.46, true)];
  const landed: Pose = { ...SQUAT_DOWN, bones: { ...SQUAT_DOWN.bones, Hips: [20, 0, 0], Spine: [8, 0, 0] }, hands: both(0.24, 0.90, 0.30), hipsY: -0.24 };
  if (jump) keys.push(at({ ...stand, hands: both(0.22, 1.40, 0.20), poles: bothDir(0.6, 0, -0.6), hipsY: -0.04 }, 1.75), at(AIR_UP, 2.0, true), at(landed, 2.3));
  const dur = jump ? 2.8 : 2.1;
  const d = dense(keys, dur);
  // CLIP-FIX (2026-12-29): the toes dragged 18 cm back before the feet had left the squat, and in again: each foot comes off over its own spot first.
  const mid = (t: number): number => d.findIndex((e) => Math.abs(e.t - t) < 1e-6);
  for (const t of [0.535, 0.77, 1.135, 1.34]) { const i = mid(t); d[i] = { ...d[i], feet: mix(d[i - 1], d[i + 1], 0.5).feet }; }
  // (leaving and reaching the squat the ankles ride 5 cm higher than the plain mix: the feet are turning over there, and at the
  // mix's 0.13 m the toes cut 4 cm into the floor)
  for (const t of [0.535, 1.34]) { const i = mid(t); d[i] = { ...d[i], feet: both(0.145, 0.23, -0.14) }; }
  for (const t of [0.456, 1.404]) { const m = mix(SQUAT_DOWN, d[mid(t < 1 ? 0.535 : 1.34)], 0.5); d.push(at({ ...m, bones: { ...m.bones, LeftFoot: [-50, 0, 0], RightFoot: [-50, 0, 0] }, feet: both(0.155, ANKLE + 0.10, 0.05), kneePoles: bothDir(0.3, -0.2, 1) }, t)); }
  d.sort((a, b) => a.t - b.t);
  if (jump) {
    // CLIP-FIX (2026-12-28, class B): half-way down from the jump `run` lifted the hands 10 cm ABOVE the overhead reach (a hand
    // travelling over 0.18 m is lifted like a stepping foot): they hung up there, then fell 0.9 m in three frames with the elbows
    // flung wide (10.8 m/s in one frame). An explicit half-way key: the hands coming down in front of the chest. And the same
    // on the way up from the floor: the hands were at head height (1.50 m) before the body had left the squat.
    d[mid(2.15)] = { ...d[mid(2.15)], hands: both(0.24, 1.40, 0.30), poles: bothDir(0.6, -0.4, -0.4) };
    d[mid(1.605)] = { ...d[mid(1.605)], hands: both(0.23, 0.62, 0.36) };
  }
  return loop(scene, sk, name, dur, d);
}

/** ex_seal_jack — the jumping jack with the arms straight out in front, clapping together and opening wide. */
function sealJack(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const closed: Pose = { bones: { ...STAND, Hips: [2, 0, 0] }, feet: both(0.10, ANKLE, 0.06), kneePoles: bothDir(0.1, 0, 1), rel: { Left: [0.15, -0.04, 0.50], Right: [-0.15, -0.04, 0.50] }, poles: bothDir(0.3, -1, 0), hipsY: -0.03 };
  const air = (spread: number, open: number): Pose => ({ bones: { ...STAND, LeftUpLeg: [0, 0, spread], RightUpLeg: [0, 0, -spread], LeftLeg: [4, 0, 0], RightLeg: [4, 0, 0], LeftFoot: [18, 0, 0], RightFoot: [18, 0, 0] }, rel: { Left: [0.15 - 0.6 * open, -0.04, 0.50 - 0.38 * open], Right: [-0.15 + 0.6 * open, -0.04, 0.50 - 0.38 * open] }, poles: bothDir(0.1, -1, -0.2), hipsY: 0.06 });
  const open: Pose = { bones: { ...STAND, Hips: [2, 0, 0] }, feet: both(0.36, ANKLE, 0.06), kneePoles: bothDir(0.3, 0, 1), rel: { Left: [-0.45, -0.04, 0.12], Right: [0.45, -0.04, 0.12] }, poles: bothDir(0.1, -1, -0.2), hipsY: -0.04 };
  return loop(scene, sk, 'ex_seal_jack', 1.0, [at(closed, 0), at(air(10, 0.5), 0.18), at(open, 0.36, true), at(open, 0.5), at(air(10, 0.5), 0.68), at(closed, 0.86, true)]);
}

// ── sprint drills in place ──────────────────────────────────────────────────────────────────────────────────────────
/** One running step in place: `s`'s knee up (or heel kicked up), the other foot on its ball, the opposite arm driving. */
export function stride(s: Side, legBones: Record<string, Deg3>, hop: number): Pose {
  const o = other(s);
  return {
    bones: { Hips: [4, 0, 0], Spine: [4, 0, 0], Neck: [-2, 0, 0], ...legBones, [`${o}Foot`]: [16, 0, 0] } as Record<string, Deg3>,
    feet: { [o]: [sx(o, 0.11), ANKLE + 0.03 + hop, 0.04] } as Pair, kneePoles: bothDir(0, 0, 1),
    rel: { [o]: [sx(o, -0.02), -0.16, 0.26], [s]: [sx(s, 0.0), -0.40, -0.18] } as Pair, poles: { [o]: [sx(o, 0.2), -1, 0.2], [s]: [sx(s, 0.2), -0.4, -1] } as Pair,
    hipsY: 0.02 + hop,
  };
}
export const kneeUp = (s: Side, h = 1): Record<string, Deg3> => ({ [`${s}UpLeg`]: [-84 * h, 0, 0], [`${s}Leg`]: [94 * h, 0, 0], [`${s}Foot`]: [10, 0, 0] });
const heelUp = (s: Side): Record<string, Deg3> => ({ [`${s}UpLeg`]: [6, 0, 0], [`${s}Leg`]: [132, 0, 0], [`${s}Foot`]: [40, 0, 0] });
export function inPlace(scene: Scene, sk: Skeleton, name: string, dur: number, poses: Pose[]): AnimationGroup | null {
  return run(scene, sk, name, dur, poses.map((p, i) => at(p, (dur * i) / poses.length)));
}
const highKnees = (scene: Scene, sk: Skeleton) => inPlace(scene, sk, 'ex_high_knees', 0.6, [stride('Left', kneeUp('Left'), 0.03), stride('Right', kneeUp('Right'), 0.03)]);
/** ex_butt_kicks — the run on the spot with the heels kicked to the seat.
 *  CLIP-FIX (2026-12-28, class B2): the kicking leg was keyed by bone angles and the standing foot by an ankle target. A half-way
 *  key takes a target only one of its two keys has from the LATER key, so the heel went up over 0.3 s and came down in 0.15 s:
 *  0.75 m in four frames (7.6 m/s in one). Both ankles are targets on every key now, on one smooth path: each foot swings for
 *  0.36 s (up to the seat and down) and stands for 0.24 s, the other side half a beat later. Same beat (0.6 s), same kick height
 *  (the ankle 0.84 m up, 0.27 m behind), same arms. (lane/workout-moves: the heel goes back and then up, on an arc. Straight up it drove the knee 30 cm
 *  forward and snapped it back under the hip in two frames at the top.) */
function buttKicks(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const D = 0.6, SWING = 0.18, N = 12;
  const L = stride('Left', {}, 0.02), R = stride('Right', {}, 0.02);
  const lift = (s: Side, t: number): number => {   // 0 on the floor, 1 with the heel at the seat
    let p = (((t - (s === 'Left' ? 0 : D / 2)) % D) + D) % D; if (p > D / 2) p -= D;
    return Math.abs(p) < SWING ? (1 + Math.cos((Math.PI * p) / SWING)) / 2 : 0;
  };
  const keys: ExKey[] = [];
  for (let i = 0; i < N; i++) {
    const t = (D * i) / N, p = t + D / 6 /* (the loop starts between two kicks, not at the top of one) */, w = (1 - Math.cos((2 * Math.PI * p) / D)) / 2, m = mix(L, R, w);
    const uL = lift('Left', p), uR = lift('Right', p);
    const foot = (s: Side, u: number): V3 => [sx(s, 0.11 - 0.02 * u), ANKLE + 0.05 + (0.84 - ANKLE - 0.05) * u, 0.04 - 0.31 * u - 0.18 * Math.sin(Math.PI * u)];
    const pole = (a: V3, b: V3): V3 => [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
    keys.push(at({
      ...m, bones: { ...m.bones, LeftFoot: [16 + 24 * uL, 0, 0], RightFoot: [16 + 24 * uR, 0, 0] },
      feet: { Left: foot('Left', uL), Right: foot('Right', uR) }, kneePoles: { Left: [0, -uL, 1 - 0.6 * uL], Right: [0, -uR, 1 - 0.6 * uR] },
      poles: { Left: pole(L.poles!.Left!, R.poles!.Left!), Right: pole(L.poles!.Right!, R.poles!.Right!) },
    }, t));
  }
  return loop(scene, sk, 'ex_butt_kicks', D, keys);
}
/** ex_a_skip / ex_power_skip — the skip: a knee drives up as the other foot hops (higher, and the arms bigger, for the power
 *  skip), the foot steps down, and the other side. */
function skip(scene: Scene, sk: Skeleton, name: string, hop: number, period = 1.2): AnimationGroup | null {
  const down = (s: Side): Pose => ({ ...stride(s, { [`${s}UpLeg`]: [-20, 0, 0], [`${s}Leg`]: [30, 0, 0] }, 0), feet: both(0.11, ANKLE, 0.04), hipsY: -0.02 });
  // CLIP-FIX (2026-12-28, class B2; the fast skip only): the raised leg was keyed by bone angles and the step down by ankle
  // targets, so the half-way key (which takes a target only one of its keys has from the later key) had the foot already down:
  // the knee fell in 0.1 s (7.0 m/s in one frame). The raised ankle gets a target too (where the angles put it: 0.51 m up,
  // 0.30 m ahead), and the half-way keys are plain mixes. The slower skips read clean and are left as they were.
  if (period < 1) {
    const up = (s: Side): Pose => { const p = stride(s, kneeUp(s), hop); return { ...p, feet: { ...p.feet, [s]: [sx(s, 0.09), 0.485 + hop, 0.30] } as Pair }; };
    const keys = [down('Right'), up('Left'), down('Left'), up('Right')].map((p, i) => at(p, (period * i) / 4));
    return loop(scene, sk, name, period, plainMids(keys, period));
  }
  return inPlace(scene, sk, name, period, [down('Right'), stride('Left', kneeUp('Left'), hop), down('Left'), stride('Right', kneeUp('Right'), hop)]);
}
/** ex_b_skip — the A-skip whose raised leg then reaches out long and paws back down under the hip. */
function bSkip(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const reach = (s: Side): Pose => ({ ...stride(s, { [`${s}UpLeg`]: [-74, 0, 0], [`${s}Leg`]: [12, 0, 0], [`${s}Foot`]: [-6, 0, 0] }, 0.05) });
  const down = (s: Side): Pose => ({ ...stride(s, { [`${s}UpLeg`]: [-14, 0, 0], [`${s}Leg`]: [20, 0, 0] }, 0), feet: both(0.11, ANKLE, 0.04), hipsY: -0.02 });
  return inPlace(scene, sk, 'ex_b_skip', 1.6, [stride('Left', kneeUp('Left'), 0.05), reach('Left'), down('Left'), stride('Right', kneeUp('Right'), 0.05), reach('Right'), down('Right')]);
}

// ── jumps ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** A two-foot jump (exercise.ts ex_jump's dip, drive and soft landing) with `flight` the shape held at the top. */
function jump(scene: Scene, sk: Skeleton, name: string, flight: Pose): AnimationGroup | null {
  const stand: Pose = { bones: { ...STAND }, feet: both(0.13, ANKLE, 0.08), kneePoles: bothDir(0.15, 0, 1), hands: HANG, poles: HANG_POLES, hipsY: 0 };
  const dip: Pose = { bones: { Hips: [24, 0, 0], Spine: [12, 0, 0], Neck: [-14, 0, 0], LeftFoot: [-22, 0, 0], RightFoot: [-22, 0, 0] }, feet: both(0.13, ANKLE, 0.08), kneePoles: bothDir(0.15, 0, 1), hands: both(0.26, 0.62, -0.30), poles: bothDir(0.3, 0.3, -0.9), hipsY: -0.28 };
  // (the take-off keeps its ankles on targets just off the floor: a free foot pointing as the hips rise put its toes through it)
  const off: Pose = { bones: { Hips: [0, 0, 0], Spine: [-2, 0, 0], LeftFoot: [34, 0, 0], RightFoot: [34, 0, 0] }, feet: both(0.13, ANKLE + 0.14, 0.06), kneePoles: bothDir(0.1, 0, 1), hands: both(0.20, 2.15, 0.12), poles: bothDir(0.9, 0.1, -0.3), hipsY: 0.10 };
  const land: Pose = { ...dip, bones: { ...dip.bones, Hips: [20, 0, 0], Spine: [10, 0, 0] }, hands: both(0.26, 0.70, 0.34), poles: HANG_POLES, hipsY: -0.22 };
  return loop(scene, sk, name, 2.2, [at(stand, 0, true), at(dip, 0.45, true), at({ ...mix(dip, off, 0.55), bones: { ...mix(dip, off, 0.55).bones, LeftFoot: [8, 0, 0], RightFoot: [8, 0, 0] }, feet: both(0.13, ANKLE + 0.045, 0.085), hands: both(0.30, 1.30, 0.42) }, 0.585), at(off, 0.68), at(flight, 0.9, true), at({ ...off, bones: { ...off.bones, LeftFoot: [-6, 0, 0], RightFoot: [-6, 0, 0] }, feet: both(0.13, ANKLE + 0.10, 0.085), hipsY: 0.07 }, 1.16), at(land, 1.36, true), at(stand, 1.85, true)]);
}
const TUCK: Pose = { bones: { Hips: [-4, 0, 0], Spine: [10, 0, 0], LeftUpLeg: [-108, 0, 6], RightUpLeg: [-108, 0, -6], LeftLeg: [118, 0, 0], RightLeg: [118, 0, 0], LeftFoot: [20, 0, 0], RightFoot: [20, 0, 0] }, hands: both(0.20, 1.26 + 0.28, 0.34), poles: bothDir(0.8, -0.4, 0), hipsY: 0.28 };
const STAR: Pose = { bones: { Hips: [0, 0, 0], Spine: [-2, 0, 0], LeftUpLeg: [0, 0, 30], RightUpLeg: [0, 0, -30], LeftLeg: [4, 0, 0], RightLeg: [4, 0, 0], LeftFoot: [30, 0, 0], RightFoot: [30, 0, 0] }, hands: both(0.72, 1.86 + 0.22, 0.06), poles: bothDir(0.3, 0.5, -0.8), hipsY: 0.22 };

/** ex_split_jump — from a split-squat bottom, jump and switch the legs in the air, land in the other split, and back. */
function splitJump(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const low = (front: Side): Pose => {
    const back = other(front);
    return { bones: { Hips: [4, 0, 0], Spine: [4, 0, 0], [`${back}Foot`]: [-6, 0, 0], [`${front}Foot`]: [-14, 0, 0] } as Record<string, Deg3>, feet: { [front]: [sx(front, 0.13), ANKLE, 0.30], [back]: [sx(back, 0.13), 0.15, -0.36] } as Pair, kneePoles: { [front]: [sx(front, 0.1), 0, 1], [back]: [0, -1, 0.3] } as Pair, rel: { [front]: [sx(front, 0.08), -0.40, -0.16], [back]: [sx(back, 0.06), -0.20, 0.26] } as Pair, poles: bothDir(0.2, -1, 0), hipsY: -0.40 };
  };
  const air: Pose = { bones: { Hips: [0, 0, 0], Spine: [0, 0, 0], LeftUpLeg: [-10, 0, 0], RightUpLeg: [-10, 0, 0], LeftLeg: [20, 0, 0], RightLeg: [20, 0, 0], LeftFoot: [20, 0, 0], RightFoot: [20, 0, 0] }, rel: { Left: [-0.08, -0.12, 0.30], Right: [0.08, -0.12, 0.30] }, poles: bothDir(0.2, -1, 0), hipsY: 0.10 };   // CLIP-FIX (2026-12-27): the sides were swapped (Left is -x): the hands crossed through the chest in the air
  // (the feet leave the floor straight up and come down straight onto their new spots: they were dragged half a metre along it)
  const off = (front: Side): Pose => { const p = low(front), up = (f?: V3): V3 => [f![0], f![1] + (f![2] < 0 ? 0.17 : 0.11), f![2] * 0.94]; return { ...air, bones: { ...air.bones, [`${other(front)}Foot`]: [8, 0, 0], [`${front}Foot`]: [4, 0, 0] } as Record<string, Deg3>, feet: { Left: up(p.feet!.Left), Right: up(p.feet!.Right) }, kneePoles: p.kneePoles, hipsY: 0.02 }; };
  const over: Pose = { ...air, feet: both(0.13, ANKLE + 0.17, 0.02), kneePoles: bothDir(0.1, 0, 1) };
  return loop(scene, sk, 'ex_split_jump', 2.2, [at(low('Left'), 0, true), at(low('Left'), 0.3, true), at(off('Left'), 0.5), at(over, 0.68), at(off('Right'), 0.86), at(low('Right'), 1.1, true), at(low('Right'), 1.4, true), at(off('Right'), 1.6), at(over, 1.78), at(off('Left'), 1.96)]);
}

/** ex_sl_jump — a one-leg vertical jump: on the left, the right knee up; dip, jump, land soft on the same foot. */
function slJump(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const free = { RightUpLeg: [-60, 0, 0] as Deg3, RightLeg: [98, 0, 0] as Deg3, RightFoot: [20, 0, 0] as Deg3 };
  const stand: Pose = { bones: { ...STAND, ...free }, feet: { Left: [-0.08, ANKLE, 0.06] }, kneePoles: bothDir(0, 0, 1), hands: HANG, poles: HANG_POLES, hipsY: 0 };
  const dip: Pose = { ...stand, bones: { Hips: [22, 0, 0], Spine: [10, 0, 0], Neck: [-12, 0, 0], LeftFoot: [-20, 0, 0], ...free }, hands: both(0.26, 0.66, -0.26), poles: bothDir(0.3, 0.3, -0.9), hipsY: -0.20 };
  const air: Pose = { bones: { Hips: [0, 0, 0], Spine: [-2, 0, 0], LeftUpLeg: [-4, 0, 0], LeftLeg: [4, 0, 0], LeftFoot: [30, 0, 0], RightUpLeg: [-70, 0, 0], RightLeg: [90, 0, 0], RightFoot: [20, 0, 0] }, hands: both(0.20, 2.0 + 0.18, 0.12), poles: bothDir(0.9, 0.1, -0.3), hipsY: 0.18 };
  const offFloor: Pose = { ...air, bones: { ...air.bones, LeftFoot: [4, 0, 0] }, feet: { Left: [-0.08, ANKLE + 0.11, 0.06] }, kneePoles: bothDir(0, 0, 1), hipsY: 0.10 };   // (straight up and down over its spot)
  return loop(scene, sk, 'ex_sl_jump', 2.2, [at(stand, 0, true), at(dip, 0.45, true), at(offFloor, 0.66), at(air, 0.8, true), at(offFloor, 1.02), at({ ...dip, hipsY: -0.16 }, 1.25, true), at(stand, 1.7)]);
}

/** Hops: two feet (or one) leaving and landing, `places` the spots they land on in turn (x, z offsets of the hips). */
export function hops(scene: Scene, sk: Skeleton, name: string, places: [number, number][], oneLeg: boolean, height: number, period: number): AnimationGroup | null {
  const keys: ExKey[] = [];
  const n = places.length;
  places.forEach(([x, z], i) => {
    const t = (period * i) / n;
    const feet: Pair = oneLeg ? { Left: [x - 0.08, ANKLE, z + 0.06] } : { Left: [x - 0.13, ANKLE, z + 0.08], Right: [x + 0.13, ANKLE, z + 0.08] };
    const free: Record<string, Deg3> = oneLeg ? { RightUpLeg: [-40, 0, 0], RightLeg: [76, 0, 0], RightFoot: [20, 0, 0] } : {};
    keys.push({ t, bones: { Hips: [8, 0, 0], Spine: [4, 0, 0], ...free, LeftFoot: [-10, 0, 0], ...(oneLeg ? {} : { RightFoot: [-10, 0, 0] }) }, feet, kneePoles: bothDir(0.1, 0, 1), rel: { Left: [0.0, -0.36, 0.14], Right: [0.0, -0.36, 0.14] }, poles: bothDir(0.3, -0.6, -0.6), hipsY: -0.10, hipsX: x, hipsZ: z, hold: true });
    const [nx, nz] = places[(i + 1) % n];
    keys.push({ t: t + period / n / 2, bones: { Hips: [2, 0, 0], Spine: [2, 0, 0], ...free, LeftUpLeg: [-6, 0, 0], LeftLeg: [10, 0, 0], LeftFoot: [26, 0, 0], ...(oneLeg ? {} : { RightUpLeg: [-6, 0, 0], RightLeg: [10, 0, 0], RightFoot: [26, 0, 0] }) }, rel: { Left: [0.0, -0.30, 0.18], Right: [0.0, -0.30, 0.18] }, poles: bothDir(0.3, -0.6, -0.6), hipsY: height, hipsX: (x + nx) / 2, hipsZ: (z + nz) / 2, ...(oneLeg ? { feet: { Left: [(x + nx) / 2 - 0.08, ANKLE + 0.09 + height, (z + nz) / 2 + 0.06] } as Pair, kneePoles: bothDir(0.1, 0, 1) }
      : x !== nx || z !== nz ? { feet: { Left: [(x + nx) / 2 - 0.13, ANKLE + 0.09 + height, (z + nz) / 2 + 0.08], Right: [(x + nx) / 2 + 0.13, ANKLE + 0.09 + height, (z + nz) / 2 + 0.08] } as Pair, kneePoles: bothDir(0.1, 0, 1) } : {}) });
  });
  return loop(scene, sk, name, period, keys);
}

/** ex_lateral_bound — the skater bound: from one leg to the other a body-width and more apart, landing soft on the outside
 *  leg with the other trailing behind it, the arms swinging across. */
function lateralBound(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const land = (s: Side): Pose => {
    const o = other(s), x = sx(s, 0.42);
    return {
      bones: { Hips: [26, sx(s, 10), 0], Spine: [10, 0, 0], Neck: [-12, 0, 0], [`${o}UpLeg`]: [18, 0, sx(o, -18)], [`${o}Leg`]: [70, 0, 0], [`${o}Foot`]: [30, 0, 0], [`${s}Foot`]: [-18, 0, 0] } as Record<string, Deg3>,
      feet: { [s]: [x + sx(s, 0.06), ANKLE, 0.06] } as Pair, kneePoles: { [s]: [sx(s, 0.2), 0, 1] } as Pair,
      rel: { [o]: [sx(o, -0.30), -0.30, 0.26], [s]: [sx(s, 0.06), -0.42, -0.18] } as Pair, poles: bothDir(0.3, -0.6, -0.6), hipsY: -0.30, hipsX: x,
    };
  };
  const air: Pose = { bones: { Hips: [8, 0, 0], Spine: [4, 0, 0], LeftUpLeg: [-14, 0, 6], RightUpLeg: [-14, 0, -6], LeftLeg: [30, 0, 0], RightLeg: [30, 0, 0], LeftFoot: [20, 0, 0], RightFoot: [20, 0, 0] }, rel: { Left: [0.0, -0.36, 0.10], Right: [0.0, -0.36, 0.10] }, poles: bothDir(0.3, -0.6, -0.6), hipsY: 0.26, hipsX: 0 };
  // the foot that pushes leaves the floor where it stood, and the one that lands comes down where it will stand (it was dragged half a metre)
  const off = (s: Side, out: number): Pose => { const p = land(s), f = p.feet![s]!; return { ...p, bones: { ...p.bones, Hips: [14, sx(s, 6), 0], [`${s}Foot`]: [24, 0, 0] } as Record<string, Deg3>, feet: { [s]: [f[0] - sx(s, 0.05), ANKLE + 0.15, f[2]] } as Pair, hipsY: 0.0, hipsX: sx(s, out) }; };
  return loop(scene, sk, 'ex_lateral_bound', 2.0, [at(land('Right'), 0, true), at(land('Right'), 0.33, true), at(off('Right', 0.24), 0.52), at(air, 0.67), at(off('Left', 0.30), 0.84), at(land('Left'), 1.0, true), at(land('Left'), 1.33, true), at(off('Left', 0.24), 1.52), at(air, 1.67), at(off('Right', 0.30), 1.84)]);
}

// ── rope jumping footwork (the hands turning the rope low at the hips, as exercise.ts ex_jump_rope) ─────────────────
type RopeStep = { feet: Pair; bones?: Record<string, Deg3>; hipsX?: number; hipsZ?: number };
/** A rope loop: each step is a contact (its feet), a turn of the rope between contacts; `turns` turns per contact (2: double under). */
function rope(scene: Scene, sk: Skeleton, name: string, steps: RopeStep[], hop: number, turns = 1): AnimationGroup | null {
  const per = 0.5, keys: ExKey[] = [];
  const hand = (a: number, lift: number): Pair => both(0.32 + 0.04 * Math.cos(a), 0.92 + 0.05 * Math.sin(a) + lift, 0.10 + 0.05 * Math.cos(a));
  steps.forEach((st, i) => {
    const t0 = i * per;
    keys.push({ t: t0, bones: { ...STAND, Hips: [3, 0, 0], ...(st.bones ?? {}) }, feet: st.feet, kneePoles: bothDir(0.1, 0, 1), hands: hand(0, -0.04), poles: bothDir(0.15, -0.4, -1), hipsY: -0.04, ...(st.hipsX ? { hipsX: st.hipsX } : {}), ...(st.hipsZ ? { hipsZ: st.hipsZ } : {}) });
    const n = steps[(i + 1) % steps.length];
    const mx = ((st.hipsX ?? 0) + (n.hipsX ?? 0)) / 2, mz = ((st.hipsZ ?? 0) + (n.hipsZ ?? 0)) / 2;
    for (const f of [0.25, 0.5, 0.75]) {
      const a = 2 * Math.PI * turns * f;
      keys.push({ t: t0 + per * f, bones: { ...STAND, LeftUpLeg: [-3, 0, 3], RightUpLeg: [-3, 0, -3], LeftLeg: [5, 0, 0], RightLeg: [5, 0, 0], LeftFoot: [24, 0, 0], RightFoot: [24, 0, 0], ...(st.bones ?? {}) }, hands: hand(a, hop * Math.sin(Math.PI * f)), poles: bothDir(0.15, -0.4, -1), hipsY: hop * Math.sin(Math.PI * f), ...(mx ? { hipsX: mx } : {}), ...(mz ? { hipsZ: mz } : {}) });
    }
  });
  return loop(scene, sk, name, steps.length * per, keys);
}
const TWO: Pair = both(0.13, ANKLE, 0.08);
const ONE = (s: Side): Pair => ({ [s]: [sx(s, 0.10), ANKLE, 0.06] }) as Pair;
const LIFTED = (s: Side, knee = false): Record<string, Deg3> => (knee ? kneeUp(s, 0.95) : { [`${s}UpLeg`]: [-14, 0, 0], [`${s}Leg`]: [60, 0, 0], [`${s}Foot`]: [20, 0, 0] });

// ── crawls (they travel: two steps out and two back) ─────────────────────────────────────────────────────────────────
/** A diagonal crawl: the right hand and left foot step forward together, then the other pair, each set down once and left there while the body passes over;
 *  then back the same way. CLIP-FIX (2026-12-29): in place, the pair that carries the body slid 29 cm along the floor under it. */
function crawl(scene: Scene, sk: Skeleton, name: string, base: Pose, stride: number, up1: [number, number] = [0.07, 0.05]): AnimationGroup | null {   // `up1`: how high a hand is carried, and a foot over that
  const dt = 0.75, rest = 0.2, z0 = -stride;   // (centred on the stage)
  const pose = (t: number, z: Record<Side, number>, up: Side | null, y: number, hold = false): ExKey => {   // `z`: the pair led by that side's hand
    const o = other('Left'), hand = (s: Side): V3 => { const v = base.hands![s]!; return [v[0], v[1] + (up === s ? y : 0), v[2] + z[s]]; }, foot = (s: Side): V3 => { const v = base.feet![s]!, p: Side = s === 'Left' ? o : 'Left'; return [v[0], v[1] + (up === p ? y + up1[1] : 0), v[2] + z[p]]; };
    return { ...base, t, ...(hold ? { hold: true } : {}), hands: { Left: hand('Left'), Right: hand('Right') }, feet: { Left: foot('Left'), Right: foot('Right') }, hipsZ: (base.hipsZ ?? 0) + (z.Left + z.Right) / 2 };
  };
  const z: Record<Side, number> = { Left: z0, Right: z0 }, keys: ExKey[] = [pose(0, z, null, 0, true)];
  let t = rest;
  keys.push(pose(t, z, null, 0, true));
  const steps: [Side, number][] = [['Right', z0 + stride], ['Left', z0 + 2 * stride], ['Right', z0 + 2 * stride], ['Left', z0 + stride], ['Right', z0], ['Left', z0]];
  steps.forEach(([s, to], n) => {
    const was = z[s], mid = (u: number): Record<Side, number> => ({ ...z, [s]: was + (to - was) * u }) as Record<Side, number>;
    keys.push(pose(t + dt * 0.28, mid(0.07), s, up1[0] - 0.015), pose(t + dt * 0.62, mid(0.6), s, up1[0])); z[s] = to; t += dt; keys.push(pose(t, z, null, 0, n === 2 || n === 5));
  });
  return run(scene, sk, name, t + rest, keys, true);
}
const LEOPARD: Pose = { ...BEAR, bones: { ...BEAR.bones, Neck: [-40, 0, 0] }, feet: both(0.20, TOE_ANKLE + 0.02, -0.40), hands: both(0.26, 0.05, 0.56), hipsY: -0.44 };
/** The crab: face up, hands on the floor behind, feet flat in front, the hips lifted off the floor. */
const CRAB: Pose = { bones: { Hips: [-48, 0, 0], Spine: [-6, 0, 0], Neck: [14, 0, 0] }, feet: both(0.17, ANKLE, 0.42), kneePoles: bothDir(0.2, 1, 0.4), hands: both(0.22, 0.05, -0.38), poles: bothDir(0.3, 0, -1), hipsY: -0.56 };
/** ex_crab_reach — from the crab, the hips drive up as one hand reaches up and over to the other side; back down; the other hand. */
function crabReach(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const reach = (s: Side): Pose => ({ ...CRAB, bones: { Hips: [-76, 0, 0], Spine: [-10, sx(s, -20), 0], Neck: [10, 0, 0] }, hands: { [other(s)]: CRAB.hands![other(s)], [s]: [sx(other(s), 0.30), 0.86, -0.48] } as Pair, hipsY: -0.48 });
  return run(scene, sk, 'ex_crab_reach', 3.2, [at(CRAB, 0, true), at(reach('Left'), 0.8, true), at(CRAB, 1.6, true), at(reach('Right'), 2.4, true)], true);
}

export const BODY_BUILDERS: readonly [string, Builder][] = [
  ['ex_lateral_lunge', lateralLunge], ['ex_curtsy_lunge', curtsyLunge], ['ex_sumo_deadlift', sumoDeadlift], ['ex_sl_rdl', slRdl], ['ex_kickstand_rdl', kickstandRdl],
  ['ex_reverse_crunch', reverseCrunch], ['ex_situp', (scene, sk) => situp(scene, sk, 'ex_situp', -8)], ['ex_situp_34', (scene, sk) => situp(scene, sk, 'ex_situp_34', -40)],
  ['ex_bicycle', bicycle], ['ex_heel_touch', heelTouch], ['ex_flutter', flutter], ['ex_toe_touch', toeTouch], ['ex_vup', vup],
  ['ex_hollow', (scene, sk) => hollowHold(scene, sk, 'ex_hollow', HOLLOW)], ['ex_hollow_tuck', (scene, sk) => hollowHold(scene, sk, 'ex_hollow_tuck', HOLLOW_TUCK)], ['ex_hollow_rock', hollowRock],
  ['ex_dead_bug_heel', deadBugHeel],
  ...(([['forearm', FOREARM], ['high', HIGH], ['bear', BEAR]] as const).flatMap(([n, b]) => (['leg', 'reach', 'knee'] as const).map((a): [string, Builder] => [`ex_plank_${n}_${a}`, (scene, sk) => plankAct(scene, sk, `ex_plank_${n}_${a}`, b, a)]))),
  ['ex_shoulder_tap', (scene, sk) => plankAct(scene, sk, 'ex_shoulder_tap', HIGH, 'tap')], ['ex_bear_tap', (scene, sk) => plankAct(scene, sk, 'ex_bear_tap', BEAR, 'tap')],
  ['ex_side_plank', (scene, sk) => sidePlank(scene, sk, 'ex_side_plank', false)], ['ex_side_plank_leg', (scene, sk) => sidePlank(scene, sk, 'ex_side_plank_leg', true)],
  ['ex_squat_thrust', (scene, sk) => burpee(scene, sk, 'ex_squat_thrust', false)], ['ex_burpee', (scene, sk) => burpee(scene, sk, 'ex_burpee', true)], ['ex_seal_jack', sealJack],
  ['ex_high_knees', highKnees], ['ex_butt_kicks', buttKicks], ['ex_a_skip', (scene, sk) => skip(scene, sk, 'ex_a_skip', 0.06)], ['ex_power_skip', (scene, sk) => skip(scene, sk, 'ex_power_skip', 0.22)], ['ex_b_skip', bSkip],
  // DEMO-LOOPS-8: the fast skip (low and quick: the step-hop barely leaves the floor)
  ['ex_fast_skip', (scene, sk) => skip(scene, sk, 'ex_fast_skip', 0.025, 0.8)],
  ['ex_tuck_jump', (scene, sk) => jump(scene, sk, 'ex_tuck_jump', TUCK)], ['ex_star_jump', (scene, sk) => jump(scene, sk, 'ex_star_jump', STAR)], ['ex_split_jump', splitJump], ['ex_sl_jump', slJump],
  ['ex_pogo_fb', (scene, sk) => hops(scene, sk, 'ex_pogo_fb', [[0, 0.12], [0, -0.12]], false, 0.10, 0.9)],
  ['ex_pogo_lat', (scene, sk) => hops(scene, sk, 'ex_pogo_lat', [[0.14, 0], [-0.14, 0]], false, 0.10, 0.9)],
  ['ex_pogo_sl', (scene, sk) => hops(scene, sk, 'ex_pogo_sl', [[0, 0], [0, 0]], true, 0.08, 0.9)],
  ['ex_lateral_hops', (scene, sk) => hops(scene, sk, 'ex_lateral_hops', [[0.24, 0], [-0.24, 0]], false, 0.18, 1.2)],
  ['ex_lateral_hops_sl', (scene, sk) => hops(scene, sk, 'ex_lateral_hops_sl', [[0.20, 0], [-0.20, 0]], true, 0.14, 1.3)],
  ['ex_lateral_bound', lateralBound],
  ['ex_rope_alt', (scene, sk) => rope(scene, sk, 'ex_rope_alt', [{ feet: ONE('Left'), bones: LIFTED('Right') }, { feet: ONE('Right'), bones: LIFTED('Left') }], 0.05)],
  ['ex_rope_highknee', (scene, sk) => rope(scene, sk, 'ex_rope_highknee', [{ feet: ONE('Left'), bones: LIFTED('Right', true) }, { feet: ONE('Right'), bones: LIFTED('Left', true) }], 0.06)],
  ['ex_rope_sl', (scene, sk) => rope(scene, sk, 'ex_rope_sl', [{ feet: ONE('Left'), bones: LIFTED('Right') }], 0.07)],
  ['ex_rope_side', (scene, sk) => rope(scene, sk, 'ex_rope_side', [{ feet: both(0.13, ANKLE, 0.08), hipsX: 0.12 }, { feet: both(0.13, ANKLE, 0.08), hipsX: -0.12 }].map((s) => ({ ...s, feet: Object.fromEntries(Object.entries(s.feet).map(([k, v]) => [k, [v[0] + s.hipsX, v[1], v[2]]])) as Pair })), 0.07)],
  ['ex_rope_fb', (scene, sk) => rope(scene, sk, 'ex_rope_fb', [{ feet: both(0.13, ANKLE, 0.20), hipsZ: 0.12 }, { feet: both(0.13, ANKLE, -0.04), hipsZ: -0.12 }], 0.07)],
  ['ex_rope_double', (scene, sk) => rope(scene, sk, 'ex_rope_double', [{ feet: TWO }], 0.18, 2)],
  ['ex_rope_boxer', (scene, sk) => rope(scene, sk, 'ex_rope_boxer', [{ feet: { Left: [-0.13, ANKLE, 0.08], Right: [0.15, ANKLE + 0.05, 0.04] }, bones: { RightFoot: [30, 0, 0] } }, { feet: { Right: [0.13, ANKLE, 0.08], Left: [-0.15, ANKLE + 0.05, 0.04] }, bones: { LeftFoot: [30, 0, 0] } }], 0.04)],
  ['ex_rope_scissor', (scene, sk) => rope(scene, sk, 'ex_rope_scissor', [{ feet: { Left: [-0.13, ANKLE, 0.22], Right: [0.13, ANKLE + 0.02, -0.10] } }, { feet: { Right: [0.13, ANKLE, 0.22], Left: [-0.13, ANKLE + 0.02, -0.10] } }], 0.07)],
  ['ex_rope_wide', (scene, sk) => rope(scene, sk, 'ex_rope_wide', [{ feet: both(0.30, ANKLE, 0.08) }, { feet: both(0.10, ANKLE, 0.08) }], 0.07)],
  ['ex_bear_crawl', (scene, sk) => crawl(scene, sk, 'ex_bear_crawl', BEAR, 0.22)],
  ['ex_leopard_crawl', (scene, sk) => crawl(scene, sk, 'ex_leopard_crawl', LEOPARD, 0.20, [0.055, 0.05])],
  ['ex_crab_walk', (scene, sk) => crawl(scene, sk, 'ex_crab_walk', CRAB, -0.13, [0.07, -0.01])],
  ['ex_crab_reach', crabReach],
];
