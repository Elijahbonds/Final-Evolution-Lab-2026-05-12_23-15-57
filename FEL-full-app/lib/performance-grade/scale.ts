/**
 * lib/performance-grade/scale.ts — THE ONE GRADE SCALE (lane/perf-grade, owner 2026-12-17: "Put the teammate grade in the 1v1 mode too
 * so we can judge performance. Maybe we call the grade a performance grade across all modes.")
 *
 * Every mode grades on this scale, so a B in the 1v1 means what a B means in the kart. A run's grade is a score from 0 to 100 (the
 * weighted components, grade.ts) read through these cut lines. Pure: no DOM, no Babylon.
 *
 * TUNED (new, flagged in the lane report): the cut lines are this lane's. The calibration (bots.ts, specs.test.ts) holds a good bot run at
 * B or better (>= 75) and a passive one at D or worse (< 55) in every graded mode.
 */

export const GRADE_LETTERS = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'] as const;
export type GradeLetter = (typeof GRADE_LETTERS)[number];

/** The lowest score (0..100) that earns each letter, best first. F is everything under D's line. */
export const GRADE_CUTS: ReadonlyArray<readonly [GradeLetter, number]> = [
  ['A+', 95], ['A', 90], ['A-', 85], ['B+', 80], ['B', 75], ['B-', 70], ['C+', 65], ['C', 60], ['C-', 55], ['D', 45], ['F', 0],
];

/** The calibration lines (bots.ts): a good run grades at or above GOOD_LINE (B), a passive run under PASSIVE_LINE (C-), so D or F. */
export const GOOD_LINE = 75;
export const PASSIVE_LINE = 55;

export function letterFor(score100: number): GradeLetter {
  const s = Number.isFinite(score100) ? score100 : 0;
  for (const [letter, cut] of GRADE_CUTS) if (s >= cut) return letter;
  return 'F';
}

/** Where a letter sits on the scale: 0 = A+ … 10 = F (so "B or better" is rank <= rank('B')). */
export function letterRank(letter: GradeLetter): number {
  return GRADE_LETTERS.indexOf(letter);
}

/** The letter's colour family, the end card's palette (grade.ts in the end screen uses the same hues). */
export function letterColor(letter: GradeLetter): string {
  const head = letter[0];
  return head === 'A' ? '#00FF9D' : head === 'B' ? '#00E5FF' : head === 'C' ? '#E5E7EB' : head === 'D' ? '#FF7A2F' : '#FF8FA3';
}
