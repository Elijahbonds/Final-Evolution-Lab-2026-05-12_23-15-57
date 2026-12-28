// One curve from "how you compare" to a 60-to-99 rating (docs/PRQ-REAL-PLAN.md section 1). Pure.
//
//   z = how far from the middle of your age and sex, in spreads (standard deviations), better = positive
//   rating = 75 + 24 × z / 2.326 above the middle, 75 + 15 × z / 2.326 below it, held to 60..99
//
// Anchors: the middle 75 · better than 75 % 82 · 84 % 85 · 90 % 88 · 95 % 92 · the top 1 % 99 · the bottom 1 % 60.

export const RATING_MIN = 60;
export const RATING_MID = 75;
export const RATING_MAX = 99;
/** z of the 99th percentile: where the curve ends on both sides. */
export const Z_END = 2.326;

/** The share of people below z on a bell curve, 0..100 (Abramowitz and Stegun 26.2.17, error under 1e-7). */
export function pctFromZ(z: number): number {
  const a = Math.abs(z), t = 1 / (1 + 0.2316419 * a);
  const tail = (Math.exp((-a * a) / 2) / Math.sqrt(2 * Math.PI))
    * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return 100 * (z >= 0 ? 1 - tail : tail);
}

export function ratingFromZ(z: number): number {
  if (!Number.isFinite(z)) throw new Error('ratingFromZ: not a number');
  if (z >= Z_END) return RATING_MAX;
  const r = RATING_MID + (z >= 0 ? RATING_MAX - RATING_MID : RATING_MID - RATING_MIN) * (z / Z_END);
  // 99 is kept for the top 1 %: rounding never reaches it
  return Math.min(RATING_MAX - 1, Math.max(RATING_MIN, Math.round(r)));
}
