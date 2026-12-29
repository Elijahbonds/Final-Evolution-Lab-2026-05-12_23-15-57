// THE OLD PRQ AND PLAY. PlayerProfile's eight numbers start as random seeds and rise by playing, and the games
// read their mean as a grade: how fast you run, how much health you have, which moves are open. With the real PRQ on none of that may
// come from a seed, so every game is handed what it already hands a guest: the middle grade, READY, at exactly 1.0 of everything.
//
// prq.realOn 0: each function returns what it was given, untouched. docs/PRQ-REAL-PLAN.md section 7 lists every place and what changes.
import { prqGrade, type PrqGrade } from '../prq';
import { prqRealOn } from './knob';

/** The score a guest plays at (components/games/guest-dunk-shell.tsx): READY, speed 1.0, no extra hang. */
export const NO_PRQ_SCORE = 50;

/** What a game is handed: the profile's own, or a guest's when the real PRQ is on. */
export const gradeForPlay = (g: PrqGrade): PrqGrade => (prqRealOn() ? prqGrade(NO_PRQ_SCORE) : g);
export const scoreForPlay = (prq: number): number => (prqRealOn() ? NO_PRQ_SCORE : prq);

/** The story's "PRQ 55+" gates. A body number must not open a door and a seed must not shut one, so when the real PRQ is on they stand open. */
export const scoreForGates = (prq: number): number => (prqRealOn() ? 100 : prq);

// THE OLD NUMBER ON SCREEN (docs/PRQ-REAL-PLAN.md section 9). A game's own canvas and its end screen printed it; with the real PRQ on they print
// nothing. The person's body rating stands in the game's header instead (components/games/game-shell.tsx).
/** The older games' corner line, "PRQ 52 · READY". */
export const oldPrqLine = (prq: number, word: string): string => (prqRealOn() ? '' : `PRQ ${Math.round(prq)} · ${word}`);
/** The grade word alone, where a game prints it without the number. */
export const oldPrqWord = (word: string): string => (prqRealOn() ? '' : word);
/** What a run added to the old PRQ. It is still saved; the end screen shows no tile for 0. */
export const oldPrqGain = (delta: number): number => (prqRealOn() ? 0 : delta);
