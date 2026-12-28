// THE OWNER'S CALL, AS A COACH, ON THREE LIFTS (2026-12-26, docs/OWNER-DECISIONS.md). The open seed the library started
// from (scripts/library/import-seed.ts) lists some muscles differently; where it does, this wins, at every import:
//   squat               the glutes are a main muscle, beside the quads
//   Romanian deadlift   the glutes are a main muscle, and the calves do not light up
//   push-up             the triceps are a main muscle, beside the chest
// Not touched: holds and quad-only rehab (family knee-capacity, spanish-squat, isometric-capacity), sissy squats, jumps,
// mobility flows and squats inside another lift. assumption: a split, single-leg or hack squat is a squat. Pure.

import type { LibraryExercise } from '../../lib/library/types';
import type { MuscleId } from '../../lib/library/vocab';

type Row = Pick<LibraryExercise, 'name' | 'family' | 'primaryMuscles' | 'secondaryMuscles'>;
const SQUATS = new Set(['squat', 'single-leg-squat', 'leg-press-hack', 'lunge']);

const main = (r: Row, m: MuscleId): void => {
  if (!r.primaryMuscles.includes(m)) r.primaryMuscles = [...r.primaryMuscles, m];
  r.secondaryMuscles = r.secondaryMuscles.filter((x) => x !== m);
};

/** The same entry with the owner's muscles; one that already has them comes back unchanged. */
export function coachMuscles<T extends Row>(entry: T): T {
  const e = { ...entry };
  if (SQUATS.has(e.family) && /squat/i.test(e.name) && !/sissy/i.test(e.name)) main(e, 'glutes');
  if (/romanian/i.test(e.name)) {
    main(e, 'glutes');
    e.primaryMuscles = e.primaryMuscles.filter((m) => m !== 'calves');
    e.secondaryMuscles = e.secondaryMuscles.filter((m) => m !== 'calves');
  }
  if (e.family === 'push-up') main(e, 'triceps');
  return e;
}
