/**
 * #22 One honest shot rule in the 3-point contest (behind `hoops.threePtSkillShotOn`, default OFF).
 *
 * - OFF: runs the existing `rimDecides` rate-model path unchanged.
 * - ON: runs `skillVerdict` (inside the green makes, outside misses, no dice draw) +
 *   `rimFromRelease` so the ring's visual matches the verdict. Power-ring bonus is
 *   dropped from the verdict (kept visual-only). `hoops.jumpGreenScale` stays 1.
 */
import type { Vector3 } from '@babylonjs/core';
import { SHOT_QUALITY_PCT, type ShotQuality } from '../core/BasketballCore';
import { rimDecides, type RimBias, type RimVerdict } from '../core/RimDecides';
import { rimFromRelease } from '../core/SharedShot';
import { skillVerdict } from '../hoops/rulebook';
import { threePtSkillShotOn } from '../hoops/phase4Switches';

export interface ThreePointShotIn {
  rim: Vector3;
  toShooter: Vector3;
  quality: ShotQuality;
  offsetSec: number;
  greenHalfSec: number;
  q01: number;
  bias: RimBias;
  powerBonus: number;
  rand?: () => number;
  serverOn?: boolean;
}

export interface ThreePointShotOut {
  verdict: RimVerdict;
  pct3: number;
  usedSkillRule: boolean;
}

export function resolveThreePointShot(input: ThreePointShotIn): ThreePointShotOut {
  const pct3 = Math.min(0.97, SHOT_QUALITY_PCT[input.quality] + (input.quality === 'good' ? input.powerBonus : 0));
  if (!threePtSkillShotOn(input.serverOn)) {
    return {
      verdict: rimDecides(
        input.rim,
        input.toShooter,
        pct3,
        input.q01,
        input.bias,
        input.rand,
      ),
      pct3,
      usedSkillRule: false,
    };
  }
  const sv = skillVerdict({
    quality: input.quality,
    offsetSec: input.offsetSec,
    halfSec: input.greenHalfSec,
    contest: 0,
    finish: false,
  });
  const made = sv.made;
  const verdict = rimFromRelease(
    input.rim,
    input.toShooter,
    made,
    sv.closeness,
    input.q01,
    input.bias,
    input.rand,
  );
  return {
    verdict,
    pct3,
    usedSkillRule: true,
  };
}
