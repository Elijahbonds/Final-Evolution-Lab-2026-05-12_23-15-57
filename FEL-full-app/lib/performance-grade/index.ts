/**
 * lib/performance-grade — THE PERFORMANCE GRADE (lane/perf-grade, owner 2026-12-17). One scale for every mode (scale.ts), each mode's
 * weighted parts (specs.ts), the pure grade (grade.ts), the live tally (live.ts), the last grade on this device (store.ts) and the
 * switches (switches.ts). The end card and the HUD chip are components/games/perf-grade/.
 */
import { gradeFromComponents } from './grade';
import { MODE_SPECS } from './specs';
import type { PerformanceGrade, RunFacts, StatBag } from './types';

export { GRADE_LETTERS, GRADE_CUTS, letterFor, letterRank, letterColor, GOOD_LINE, PASSIVE_LINE } from './scale';
export type { GradeLetter } from './scale';
export { gradeFromComponents, ramp, weightedScore, TIP_BELOW, KEEP_GOING_TIP } from './grade';
export { MODE_SPECS, NOT_GRADED, TIPS } from './specs';
export type { ComponentScore, PerformanceGrade, RunFacts, StatBag, GradeFamily, ModeGradeSpec } from './types';

/** The words the card and the chip use (one place, screened by copy.test.ts; the same for every age). */
export const PERF_COPY = {
  title: 'Performance grade',
  chip: 'GRADE',
  behind: 'What counted',
  lastTime: (letter: string) => `Last time: ${letter}`,
  noPay: 'For you only. It pays nothing.',
} as const;

/** This run's Performance Grade, or null when the mode has no recipe or the run reported too little to grade. Pure. */
export function gradeRun(mode: string, stats: StatBag | undefined, run: RunFacts): PerformanceGrade | null {
  const spec = MODE_SPECS[mode];
  if (!spec) return null;
  const s = stats ?? {};
  if (!spec.enough(s, run)) return null;
  return gradeFromComponents(mode, spec.family, spec.components(s, run));
}
