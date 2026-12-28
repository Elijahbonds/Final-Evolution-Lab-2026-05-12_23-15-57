// Football fills: jukes L/R, spin move, tackled fall.
// RE-AUTHORED as pose targets (ship pass 3, rung 1): degrees about the parent's
// bind axes, hands as world-axis metres from the root, fitted by the two-bone
// solver so the fills play on any body that passes Gate 0. The old Euler arm
// keys rotated about X — the arm's own axis on this rig — so the ball-carry arm
// never actually tucked.
import type { Scene, Skeleton, AnimationGroup } from '@babylonjs/core';
import { buildPoseClip, type Deg3 } from '../poseClip';
import { gaitKnees } from '../gait';
type V3 = [number, number, number];

const CARRY = { Right: [0.20, 1.12, 0.22] as V3, Left: [-0.28, 1.00, 0.18] as V3 };   // ball tucked high on the right, off arm ready to stiff-arm

export function buildJuke(scene: Scene, sk: Skeleton, dir: 'left' | 'right'): AnimationGroup | null {
  const s = dir === 'right' ? 1 : -1;
  const plant: Record<string, Deg3> = dir === 'right' ? { LeftUpLeg: [-8, 0, -6], RightUpLeg: [-70, 0, -6], RightLeg: [60, 0, 0] } : { RightUpLeg: [-8, 0, 6], LeftUpLeg: [-70, 0, 6], LeftLeg: [60, 0, 0] };
  return buildPoseClip(scene, sk, `football_juke_${dir}`, 0.4, [
    { t: 0,    bones: { Hips: [0, 0, 0],           Spine: [4, 0, 0],             LeftUpLeg: [-14, 0, 0], RightUpLeg: [-14, 0, 0] }, hands: CARRY },
    { t: 0.15, bones: { Hips: [0, 22 * s, 10 * s], Spine: [10, 18 * s, 8 * s],   ...plant },                                       hands: { Right: [0.22, 1.10, 0.20], Left: [-0.34 - 0.1 * s, 1.05, 0.30] } },   // knee up, off arm out
    { t: 0.4,  bones: { Hips: [0, 0, 0],           Spine: [4, 0, 0],             LeftUpLeg: [-14, 0, 0], RightUpLeg: [-14, 0, 0] }, hands: CARRY },
  ]);
}

export function buildSpinMove(scene: Scene, sk: Skeleton): AnimationGroup | null {
  // the hips turn a full circle; the hands stay tucked so they ride round with the body
  const k = (t: number, yaw: number, spine: V3) => ({ t, bones: { Hips: [0, yaw, 0] as V3, Spine: spine } });
  return buildPoseClip(scene, sk, 'football_spin_move', 0.55, [
    { ...k(0, 0, [8, 0, 0]),       hands: CARRY },
    k(0.18, 130, [14, 0, 6]),
    k(0.36, 260, [14, 0, 6]),
    { ...k(0.55, 360, [8, 0, 0]),  hands: CARRY },
  ]);
}

export function buildTackledFall(scene: Scene, sk: Skeleton): AnimationGroup | null {
  return buildPoseClip(scene, sk, 'football_tackled_fall', 0.6, [
    { t: 0,    bones: { Hips: [0, 0, 0], Spine: [4, 0, 0],     Neck: [0, 0, 0],   LeftUpLeg: [-14, 0, 4],  RightUpLeg: [-14, 0, -4] }, hands: CARRY, hipsY: 0 },
    // the hit: hands BRACE forward and low. SHARED-ANIM-BUS (2026-09-14): this key threw both wrists out to shoulder height
    // ([±0.40–0.45, 1.25–1.30, behind the root]) — a T for a frame at the moment of contact, and on the one-mesh scan body
    // the jacket stretched across the chest into the "purple melt" the eye caught mid-play.
    // LIE THE PELVIS, NOT THE SPINE (rig sweep, 2026-09-16). Both the hit and the landing held
    // `Hips: [0,0,0]` and bent only the SPINE, which is a backbend rather than a body going
    // down — so the legs kept hanging from an upright hip socket while hipsY drove them into
    // the turf. Measured on a fresh rig: the lowest ankle reached -0.691 with the hips at
    // 0.123, and nothing clamps it because football does not foot-plant. Same fault, same
    // shape, as the karate floor key.
    { t: 0.25, bones: { Hips: [-26, 0, 4], Spine: [-12, 0, 10],  Neck: [-6, 0, 0], LeftUpLeg: [-26, 0, 8],  RightUpLeg: [-22, 0, -6], LeftLeg: [44, 0, 0], RightLeg: [48, 0, 0] }, hands: { Right: [0.30, 1.02, 0.30], Left: [-0.34, 1.00, 0.30] }, hipsY: -0.10 },
    { t: 0.6,  bones: { Hips: [-74, 0, 8], Spine: [-8, 0, 14],  Neck: [14, 0, 0], LeftUpLeg: [-18, 0, 10], RightUpLeg: [-12, 0, -8], LeftLeg: [38, 0, 0], RightLeg: [32, 0, 0] }, hands: { Right: [0.55, 0.35, -0.40], Left: [-0.55, 0.35, -0.35] }, poles: { Left: [-0.3, 0.8, -0.4], Right: [0.3, 0.8, -0.4] }, hipsY: -0.74 },
  ]);
}

/** The CARRY run — the loco the rush plays between its jukes (MODE-STICK-FACE family, 2026-09-07). The shared 'run'
 *  pumped both arms with no ball; a carrier keeps the ball tucked high on the right (CARRY.Right — the same target the
 *  jukes and the spin hold, so a move flows out of the run and back) and pumps the OFF arm against its own leg. The
 *  legs are the base run's cadence (thigh ±42°, knee 18 + 22). */
export function buildCarryRun(scene: Scene, sk: Skeleton): AnimationGroup | null { return carryStride(scene, sk, 'football_carry_run'); }
/** ANIM-WIRING (2026-12-28): TRUCK! was a word over the same upright run. The carry's own stride, so it takes over in step: the shoulder
 *  lowered into the man, both arms round the ball, short and low. */
export function buildFootballTruck(scene: Scene, sk: Skeleton): AnimationGroup | null { return carryStride(scene, sk, 'football_truck', { spine: 8, yaw: 14, neck: -4, thigh: 44, knee: 18, hipsY: -0.13, wrap: true }); }   // (RunPosture's truck row leans the trunk 44 degrees over it)
/** ANIM-WIRING: the slingshot out of a blocker's hip: the body thrown forward, the knees driving high, the free arm pumping. */
export function buildFootballBurst(scene: Scene, sk: Skeleton): AnimationGroup | null { return carryStride(scene, sk, 'football_burst', { spine: 24, yaw: 0, neck: -18, thigh: 56, knee: 10, hipsY: -0.05, wrap: false }); }
interface CarryShape { spine: number; yaw: number; neck: number; thigh: number; knee: number; hipsY: number; wrap: boolean }
const CARRY_SHAPE: CarryShape = { spine: 8, yaw: 0, neck: -4, thigh: 42, knee: 0, hipsY: 0, wrap: false };
function carryStride(scene: Scene, sk: Skeleton, name: string, c: CarryShape = CARRY_SHAPE): AnimationGroup | null {
  const T = 0.6, N = 8; const keys = [];
  for (let k = 0; k <= N; k++) {
    const phi = (2 * Math.PI * k) / N, s = Math.sin(phi);
    const gait = gaitKnees(phi, 18, 22), kneeL = gait.L + c.knee, kneeR = gait.R + c.knee;   // MOVEMENT POLISH (2026-10-06): the knee folds on the forward swing (gait.ts)
    keys.push({
      t: (T * k) / N,
      bones: {
        Hips: [0, 5 * s, 0] as Deg3, Spine: [c.spine, c.yaw, 3 * s] as Deg3, Neck: [c.neck, -c.yaw * 0.7, 0] as Deg3,
        LeftUpLeg: [-c.thigh * s - c.knee * 0.5, 0, 0] as Deg3, RightUpLeg: [c.thigh * s - c.knee * 0.5, 0, 0] as Deg3,
        LeftLeg: [kneeL, 0, 0] as Deg3, RightLeg: [kneeR, 0, 0] as Deg3,
        LeftFoot: [-kneeL * 0.4 + 12.6 * s, 0, 0] as Deg3, RightFoot: [-kneeR * 0.4 - 12.6 * s, 0, 0] as Deg3,
      },
      // the left thigh leads when s > 0, so the left hand goes BACK (each arm against its own leg)
      hands: c.wrap ? { Right: [0.12, 0.98, 0.36] as V3, Left: [-0.04, 0.92, 0.40] as V3 }
        : { Right: c.spine > 8 ? [0.14, 1.00, 0.32] as V3 : CARRY.Right, Left: [-0.30, 0.92 + 0.08 * Math.abs(s), 0.12 - 0.34 * s] as V3 },
      poles: { Right: [0.6, -0.1, -0.5] as V3, Left: [-0.7, -0.2, -0.5] as V3 },
      ...(c.hipsY ? { hipsY: c.hipsY } : {}),
    });
  }
  return buildPoseClip(scene, sk, name, T, keys);
}

/**
 * The TOUCHDOWN SPIKE (SHARED-ANIM-BUS, 2026-09-14). The football tree's celebrate asked for `football_touchdown_spike`,
 * which only ever existed as an alias onto the karate `uppercut` — a boxer's rising punch as the score beat, both fists
 * up in front of the face, and on the scan body the jacket bunched into a purple blob. A spike is the ball arm cocking
 * up by the ear, then driving the ball into the turf in front; the off arm pumps, bent, at chest height. Nothing locks
 * out wide at shoulder height (LocoBus ARM_LIMITS.celebrate).
 */
export function buildTouchdownSpike(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const legs = (k: number): Record<string, Deg3> => ({ LeftUpLeg: [-14 - 10 * k, 0, 4], RightUpLeg: [-10, 0, -4], LeftLeg: [16 + 14 * k, 0, 0], RightLeg: [12, 0, 0] });
  return buildPoseClip(scene, sk, 'football_td_spike', 1.0, [
    { t: 0,    bones: { Hips: [0, 0, 0],   Spine: [4, 0, 0],    Neck: [-4, 0, 0], ...legs(0) }, hands: CARRY, hipsY: 0 },
    // cock: ball up by the right ear, chest opens
    { t: 0.22, bones: { Hips: [0, -10, 0], Spine: [-8, -14, 0], Neck: [-6, 0, 0], ...legs(0.3) }, hands: { Right: [0.24, 1.46, -0.02], Left: [-0.24, 1.08, 0.24] }, poles: { Right: [0.8, -0.3, -0.4] }, hipsY: 0.01 },
    // SPIKE: the ball arm drives down into the turf in front, the chest folds over it
    { t: 0.42, bones: { Hips: [0, 12, 0],  Spine: [30, 12, 0],  Neck: [-12, 0, 0], ...legs(1) }, hands: { Right: [0.22, 0.62, 0.42], Left: [-0.26, 1.02, 0.18] }, poles: { Right: [0.7, 0.2, -0.3] }, hipsY: -0.12 },
    // the pump: chest back up, off fist bent at the chest, ball hand low
    { t: 0.7,  bones: { Hips: [0, 0, 0],   Spine: [-6, 0, 0],   Neck: [-8, 0, 0], ...legs(0.4) }, hands: { Right: [0.26, 0.92, 0.18], Left: [-0.20, 1.26, 0.22] }, poles: { Left: [-0.7, -0.6, -0.2] }, hipsY: -0.02 },
    { t: 1.0,  bones: { Hips: [0, 0, 0],   Spine: [2, 0, 0],    Neck: [-4, 0, 0], ...legs(0) }, hands: { Right: [0.24, 0.96, 0.14], Left: [-0.22, 1.02, 0.12] }, hipsY: 0 },
  ]);
}

/**
 * The STIFF ARM (RECOGNISABLE, 2026-09-15). `football_stiff_arm` only ever existed as an alias onto the fighter's `jab`, at
 * 0.8×: a boxer's quick straight punch that came back to the chin. A stiff arm is the OFF arm driven out and LOCKED —
 * palm into the tackler's chest, held — while the ball stays tucked and the carrier leans into the shove with the
 * shoulder dipped. The hand's target sits past arm's reach so the solver straightens the elbow.
 */
export function buildStiffArm(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const lean = (k: number): Record<string, Deg3> => ({
    Hips: [0, -8 * k, 0], Spine: [4 + 12 * k, -14 * k, -4 * k], Neck: [-4 - 6 * k, 8 * k, 0],
    LeftUpLeg: [-14 - 16 * k, 0, 4], RightUpLeg: [-8 + 14 * k, 0, -4], LeftLeg: [16 + 14 * k, 0, 0], RightLeg: [12, 0, 0],
  });
  const shove = { Right: CARRY.Right, Left: [-0.30, 1.36, 0.60] as V3 };   // out past reach: the elbow locks
  return buildPoseClip(scene, sk, 'football_stiff_arm', 0.55, [
    { t: 0,    bones: lean(0),   hands: CARRY, hipsY: 0 },
    { t: 0.12, bones: lean(1),   hands: shove, poles: { Left: [-0.8, -0.3, 0.1] }, hipsY: -0.06 },
    { t: 0.38, bones: lean(1),   hands: { Right: CARRY.Right, Left: [-0.28, 1.34, 0.64] }, poles: { Left: [-0.8, -0.3, 0.1] }, hipsY: -0.06 },   // held into the tackler
    { t: 0.55, bones: lean(0),   hands: CARRY, hipsY: 0 },
  ]);
}

/**
 * The QUARTERBACK THROW (RECOGNISABLE, 2026-09-15). The football tree's `throw` played the stiff arm — i.e. the jab. A pass
 * is read by three shapes: the ball cocked BEHIND the ear with the front arm pointing downfield, the arm coming OVER THE
 * TOP as the hips open, and the follow-through down across the body with the back foot trailing.
 */
export function buildQbThrow(scene: Scene, sk: Skeleton): AnimationGroup | null {
  return buildPoseClip(scene, sk, 'football_throw', 0.8, [
    // set: ball in both hands at the chest
    { t: 0,    bones: { Hips: [0, 0, 0],   Spine: [6, 0, 0],    Neck: [-4, 0, 0], LeftUpLeg: [-10, 0, 4], RightUpLeg: [-10, 0, -4] }, hands: { Right: [0.10, 1.20, 0.26], Left: [-0.06, 1.18, 0.26] }, hipsY: 0 },
    // cock: body closed (turned to the throwing side), ball back past the ear, the front arm points at the target
    { t: 0.26, bones: { Hips: [0, 30, 0],  Spine: [-8, 24, 0],  Neck: [-6, -28, 0], LeftUpLeg: [-24, 0, 4], RightUpLeg: [8, 0, -4], LeftLeg: [10, 0, 0], RightLeg: [14, 0, 0] }, hands: { Right: [0.30, 1.56, -0.22], Left: [-0.30, 1.36, 0.46] }, poles: { Right: [0.9, -0.4, -0.2] }, hipsY: -0.04 },
    // release: hips open through, the arm high over the top in front
    { t: 0.42, bones: { Hips: [0, -18, 0], Spine: [12, -20, 0], Neck: [-8, 12, 0],  LeftUpLeg: [-32, 0, 4], RightUpLeg: [14, 0, -4], LeftLeg: [18, 0, 0], RightLeg: [10, 0, 0] }, hands: { Right: [0.16, 1.66, 0.46], Left: [-0.30, 1.02, 0.08] }, poles: { Right: [0.8, 0.2, -0.3] }, hipsY: -0.06 },
    // follow-through: the throwing hand finishes down across to the opposite hip, chest over the front knee
    { t: 0.62, bones: { Hips: [0, -30, 0], Spine: [26, -28, 0], Neck: [-14, 16, 0], LeftUpLeg: [-34, 0, 4], RightUpLeg: [22, 0, -4], LeftLeg: [22, 0, 0], RightLeg: [26, 0, 0] }, hands: { Right: [-0.14, 0.98, 0.36], Left: [-0.32, 0.96, -0.04] }, hipsY: -0.08 },
    { t: 0.8,  bones: { Hips: [0, -10, 0], Spine: [8, -8, 0],   Neck: [-6, 4, 0],   LeftUpLeg: [-14, 0, 4], RightUpLeg: [2, 0, -4] }, hands: { Right: [0.18, 1.02, 0.20], Left: [-0.20, 1.02, 0.18] }, hipsY: 0 },
  ]);
}

// ── ANIM-WIRING (2026-12-28): the beats the return announced and no body made ────────────────────────────────────────
/** THE CATCH: the kick came down into a man standing in his pre-snap idle. Both hands go up in front of the chest, take the ball at
 *  0.28 s and pull it into the tuck the carry holds. Staggered feet: he is often still moving under it. */
export function buildFootballCatch(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const legs = (k: number): Record<string, Deg3> => ({ LeftUpLeg: [-20 - 8 * k, 0, 4], RightUpLeg: [2, 0, -4], LeftLeg: [22 + 14 * k, 0, 0], RightLeg: [16, 0, 0] });
  const cup = { Right: [0.7, -0.7, 0.0] as V3, Left: [-0.7, -0.7, 0.0] as V3 };
  return buildPoseClip(scene, sk, 'football_catch', 0.5, [
    { t: 0,    bones: { Hips: [0, 0, 0], Spine: [4, 0, 0], Neck: [-10, 0, 0], ...legs(0) }, hands: { Right: [0.24, 1.00, 0.16], Left: [-0.24, 1.00, 0.16] }, hipsY: 0 },
    { t: 0.16, bones: { Hips: [0, 0, 0], Spine: [-4, 0, 0], Neck: [-20, 0, 0], ...legs(0.4) }, hands: { Right: [0.12, 1.44, 0.44], Left: [-0.12, 1.44, 0.44] }, poles: cup, hipsY: -0.03 },   // the basket, eyes up at it
    { t: 0.28, bones: { Hips: [0, 0, 0], Spine: [6, 0, 0], Neck: [-8, 0, 0], ...legs(1) }, hands: { Right: [0.10, 1.26, 0.38], Left: [-0.10, 1.26, 0.38] }, poles: cup, hipsY: -0.06 },     // the ball: the arms give with it
    { t: 0.5,  bones: { Hips: [0, 0, 0], Spine: [8, 0, 0], Neck: [-4, 0, 0], ...legs(0.3) }, hands: CARRY, hipsY: -0.02 },
  ]);
}
/** Seconds into football_catch where the ball is in the hands. */
export const FOOTBALL_CATCH_CONTACT_SEC = 0.28;

/** THE LEAD BLOCK: both hands punched into the chest and driven through, low, on choppy driving steps: the mode keeps the blocker moving at
 *  6 m/s, and the first version's planted base slid across the turf on straight legs (filmed). The blocker ran past the man he put down. */
export function buildFootballBlock(scene: Scene, sk: Skeleton): AnimationGroup | null {
  /** One driving step: `s` +1 = the left knee up and through, the right leg pushing behind; -1 the other way round. Wide, knees always bent. */
  const drive = (s: number): Record<string, Deg3> => ({ LeftUpLeg: [-26 - 34 * s, 0, 8], RightUpLeg: [-26 + 34 * s, 0, -8], LeftLeg: [52 + 22 * s, 0, 0], RightLeg: [52 - 22 * s, 0, 0] });
  const elbows = { Right: [0.8, -0.5, -0.1] as V3, Left: [-0.8, -0.5, -0.1] as V3 };
  const punch = { Right: [0.17, 1.18, 0.60] as V3, Left: [-0.17, 1.18, 0.60] as V3 };
  return buildPoseClip(scene, sk, 'football_block', 0.6, [
    { t: 0,    bones: { Hips: [0, 0, 0], Spine: [18, 0, 0], Neck: [-12, 0, 0], ...drive(-1) }, hands: { Right: [0.22, 1.02, 0.22], Left: [-0.22, 1.02, 0.22] }, poles: elbows, hipsY: -0.10 },
    { t: 0.13, bones: { Hips: [0, 0, 0], Spine: [30, 0, 0], Neck: [-22, 0, 0], ...drive(1) }, hands: punch, poles: elbows, hipsY: -0.17 },
    { t: 0.28, bones: { Hips: [0, 0, 0], Spine: [26, 0, 0], Neck: [-18, 0, 0], ...drive(-1) }, hands: { Right: [0.17, 1.26, 0.58], Left: [-0.17, 1.26, 0.58] }, poles: elbows, hipsY: -0.15 },
    { t: 0.43, bones: { Hips: [0, 0, 0], Spine: [20, 0, 0], Neck: [-14, 0, 0], ...drive(1) }, hands: { Right: [0.18, 1.34, 0.56], Left: [-0.18, 1.34, 0.56] }, poles: elbows, hipsY: -0.11 },   // driven up and through
    { t: 0.6,  bones: { Hips: [0, 0, 0], Spine: [12, 0, 0], Neck: [-8, 0, 0], ...drive(-1) }, hands: { Right: [0.24, 1.02, 0.18], Left: [-0.24, 1.02, 0.18] }, hipsY: -0.08 },
  ]);
}

/** THE WRAP: the tackler lunges, both arms close round the carrier's waist, and he goes down to a knee with him. He stood up straight
 *  beside the man he had just tackled; the same lunge closes on air when the carrier slips him. */
export function buildFootballWrap(scene: Scene, sk: Skeleton): AnimationGroup | null {
  const wide = { Right: [0.9, -0.2, -0.1] as V3, Left: [-0.9, -0.2, -0.1] as V3 };
  return buildPoseClip(scene, sk, 'football_wrap', 0.95, [
    { t: 0,    bones: { Hips: [0, 0, 0], Spine: [16, 0, 0], Neck: [-12, 0, 0], LeftUpLeg: [-30, 0, 6], RightUpLeg: [10, 0, -6], LeftLeg: [30, 0, 0], RightLeg: [30, 0, 0] }, hands: { Right: [0.34, 1.08, 0.26], Left: [-0.34, 1.08, 0.26] }, poles: wide, hipsY: -0.06 },
    { t: 0.14, bones: { Hips: [10, 0, 0], Spine: [28, 0, 0], Neck: [-24, 0, 0], LeftUpLeg: [-62, 0, 8], RightUpLeg: [22, 0, -6], LeftLeg: [58, 0, 0], RightLeg: [24, 0, 0] }, hands: { Right: [0.30, 0.94, 0.54], Left: [-0.30, 0.94, 0.54] }, poles: wide, hipsY: -0.22 },   // the lunge, arms open
    { t: 0.3,  bones: { Hips: [12, 0, 0], Spine: [32, 0, 0], Neck: [-26, 0, 0], LeftUpLeg: [-74, 0, 8], RightUpLeg: [8, 0, -6], LeftLeg: [80, 0, 0], RightLeg: [56, 0, 0] }, hands: { Right: [-0.02, 0.76, 0.48], Left: [0.02, 0.70, 0.46] }, poles: wide, hipsY: -0.34 },       // …closed
    { t: 0.6,  bones: { Hips: [6, 0, 0], Spine: [26, 0, 0], Neck: [-14, 0, 0], LeftUpLeg: [-82, 0, 8], RightUpLeg: [-2, 0, -6], LeftLeg: [92, 0, 0], RightLeg: [84, 0, 0] }, hands: { Right: [0.10, 0.62, 0.42], Left: [-0.14, 0.62, 0.38] }, poles: wide, hipsY: -0.42 },         // down on the back knee
    { t: 0.95, bones: { Hips: [0, 0, 0], Spine: [8, 0, 0], Neck: [-4, 0, 0], LeftUpLeg: [-22, 0, 5], RightUpLeg: [-6, 0, -5], LeftLeg: [28, 0, 0], RightLeg: [18, 0, 0] }, hands: { Right: [0.25, 0.92, 0.12], Left: [-0.25, 0.92, 0.12] }, hipsY: -0.05 },
  ]);
}
