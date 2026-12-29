// The stepping lunge (moved out of exercise.ts by lane/workout-moves, so the barbell lunge in exerciseStrength.ts can use it too).
import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { ANKLE, HANG_POLES, STAND, both, loop, mix, type Deg3, type ExKey, type Pair, type V3 } from './exerciseKit';

/** A stepping lunge: the left foot goes out `stepZ`, the hips travel with it, the body sinks straight down between the feet and drives back.
 *  At the bottom both knees are near square: the front shin upright over a flat foot, the back knee a hand off the floor under the hip, the back
 *  foot on its ball. (lane/workout-moves: the hips used to stay over the back foot, so the forward lunge sat back on a bent back leg with the
 *  front shin leaning away from it.) The same shape forward and back; only which foot moves differs. `held`: the arms, when they carry a bar on the back instead of hanging. `turn`: degrees
 *  the chest turns over the front leg at the bottom. */
export function lunge(scene: Scene, sk: Skeleton, name: string, stepZ: number, held?: Omit<ExKey, 't'>, turn = 0): AnimationGroup | null {
  const fwd = stepZ > 0, L = 0.42;   // the thigh and the shin are each this long
  const front: V3 = fwd ? [-0.12, ANKLE, 0.04 + stepZ] : [0.12, ANKLE, 0.04], back: V3 = fwd ? [0.12, 0.18, 0.04] : [-0.12, 0.18, 0.04 + stepZ];
  const pair = (f: V3, b: V3): Pair => (fwd ? { Left: f, Right: b } : { Left: b, Right: f });
  const home: Pair = both(0.12, ANKLE, 0.04), poles: Pair = fwd ? { Left: [-0.05, 0, 1], Right: [0.05, -0.5, 1] } : { Left: [-0.05, -0.5, 1], Right: [0.05, 0, 1] };
  const ankles = { LeftFoot: [0, 0, 0] as Deg3, RightFoot: [0, 0, 0] as Deg3 };
  const arms = (drop: number, z: number): Pair => both(0.24, 0.86 - drop, 0.05 + z), zLow = front[2] - L - 0.01;
  const stand: Omit<ExKey, 't'> = { bones: STAND, feet: home, hands: arms(0, 0), poles: HANG_POLES, hipsY: 0 };
  const at = (drop: number, z: number, lean: number): Omit<ExKey, 't'> => ({ bones: { ...STAND, ...ankles, Hips: [lean, 0, 0], Spine: [3, 0, 0] }, feet: pair(front, back), kneePoles: poles, hands: arms(drop, z), poles: HANG_POLES, hipsY: -drop, hipsZ: z });
  const land = at(0.12, zLow * 0.72, 3), low0 = at(0.40, zLow, 4), low = turn ? { ...low0, bones: { ...low0.bones, Spine: [3, turn * 0.4, 0] as Deg3, Spine1: [0, turn * 0.6, 0] as Deg3 } } : low0;
  // the step: the moving foot half-way and clear of the floor, the hips already on their way over
  // (`h`: how high; the foot comes down onto its spot from above it, and leaves it the same way)
  const air = (u: number, h = 0.13): Omit<ExKey, 't'> => ({ bones: { ...STAND, Hips: [2, 0, 0] }, feet: { Left: [-0.12, ANKLE + h, 0.04 + stepZ * u], Right: home.Right }, kneePoles: { Left: [-0.05, 0, 1], Right: [0.05, 0, 1] }, hands: arms(0.03, zLow * u * 0.6), poles: HANG_POLES, hipsY: -0.03, hipsZ: zLow * u * 0.6 });
  const u3 = (a: Omit<ExKey, 't'>, b: Omit<ExKey, 't'>, t0: number, t1: number): ExKey[] => [{ ...mix(a, b, 0.26), t: t0 + (t1 - t0) / 3 }, { ...mix(a, b, 0.74), t: t0 + ((t1 - t0) * 2) / 3 }];
  const carry = (k: ExKey): ExKey => (held ? { ...k, hands: undefined, rel: held.rel, poles: held.poles, bones: { ...k.bones, ...held.bones } } : k);
  return loop(scene, sk, name, 2.6, [
    { ...stand, t: 0, hold: true }, { ...air(0.5), t: 0.28 }, ...(fwd ? [] : [{ ...air(0.97, 0.14), t: 0.43 }]), { ...land, t: 0.55 }, ...u3(land, low, 0.55, 1.15),
    { ...low, t: 1.15, hold: true }, { ...low, t: 1.45, hold: true }, ...u3(low, land, 1.45, 1.80), { ...land, t: 1.80 }, ...(fwd ? [] : [{ ...air(0.97, 0.14), t: 1.90 }]), { ...air(0.5), t: 2.05 },
    { ...stand, t: 2.3, hold: true },
  ].map(carry));
}
