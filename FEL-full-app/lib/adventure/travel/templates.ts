/**
 * WHAT TRAVEL READS FROM A PLACE (lane/travel; the seam agreed in docs/TRAVEL-PLAN.md section 3): strips, ramps, docks and roads are
 * building templates that carry this shape, whoever placed them. Travel reads the shape and nothing else. Pure.
 */
import { ramp, type RampPiece } from '@/lib/babylon/adventure/world/pieces';

export interface TravelPiece {
  id: string;
  kind: 'strip' | 'ramp' | 'dock' | 'road';
  /** The middle of its foot (m). */
  at: readonly [number, number, number];
  /** The way it runs (a ramp: the way up). Radians, 0 = +z. The sim's ground has straight ramps only, so a ramp takes quarter turns. */
  yaw: number;
  length: number;
  width: number;
  /** A ramp's lip above its foot (m). */
  rise?: number;
}

/** Which way a quarter turn runs: along x or z, and up toward the max or the min side. */
export function rampRun(p: Pick<TravelPiece, 'yaw'>): { axis: 'x' | 'z'; up: 1 | -1 } {
  const s = Math.round(Math.sin(p.yaw)), c = Math.round(Math.cos(p.yaw));
  return s !== 0 ? { axis: 'x', up: s > 0 ? 1 : -1 } : { axis: 'z', up: c >= 0 ? 1 : -1 };
}

/** A ramp as the ground the sim walks. */
export function rampGround(p: TravelPiece): RampPiece {
  const { axis, up } = rampRun(p), [x, y, z] = p.at, L = p.length / 2, W = p.width / 2, hi = y + (p.rise ?? 0);
  return axis === 'x'
    ? ramp(p.id, x - L, x + L, z - W, z + W, 'x', up > 0 ? y : hi, up > 0 ? hi : y)
    : ramp(p.id, x - W, x + W, z - L, z + L, 'z', up > 0 ? y : hi, up > 0 ? hi : y);
}
