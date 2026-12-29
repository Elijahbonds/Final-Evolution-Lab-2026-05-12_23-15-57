/**
 * lib/performance-grade/types.ts — the shapes the Performance Grade passes around (lane/perf-grade). Pure types.
 */
import type { GradeLetter } from './scale';

/** What a run reported: the mode's own end stats (SessionResult.stats), plus the few live tallies a mode adds for the grade only
 *  (live.ts). Numbers, strings and flags, exactly as the end card already holds them. */
export type StatBag = Record<string, number | string | boolean | undefined>;

/** The run's headline facts, as GameShell holds them (GameResult). */
export interface RunFacts {
  score: number;
  opponentScore?: number;
  won: boolean;
  /** Seconds. */
  duration: number;
}

export type GradeFamily = 'team' | 'duel' | 'solo' | 'combat' | 'race' | 'board' | 'party' | 'creative';

/** One part of a grade: what it is, how much it counts, and how the run did on it (0..1; null = this run had nothing to read). */
export interface ComponentScore {
  id: string;
  /** What the player reads: "Teammate", "Shooting" (a label: 8 words at most). */
  label: string;
  /** How much it counts, relative to the mode's other parts. */
  weight: number;
  /** 0..1, or null when the run reported nothing this part can read (it is left out and the others carry the grade). */
  value: number | null;
  /** What we saw, in a few words ("7 of 12 shots"). */
  saw: string;
  /** The "next time" line when this part held the grade back (a prompt: 14 words at most, never a "you failed"). */
  tip: string;
}

export interface PerformanceGrade {
  mode: string;
  family: GradeFamily;
  letter: GradeLetter;
  /** 0..100, the weighted parts. */
  score: number;
  /** Every part that was read, in the mode's order. */
  components: ComponentScore[];
  /** The 2–3 parts behind the grade: the ones that counted most. */
  top: ComponentScore[];
  /** The top 1–2 "next time" lines (the parts that held the grade back most). */
  tips: string[];
}

/** A mode's grade recipe. */
export interface ModeGradeSpec {
  family: GradeFamily;
  /** The run reported enough to grade (the mode's own end stats arrived and the run was played). */
  enough(s: StatBag, run: RunFacts): boolean;
  components(s: StatBag, run: RunFacts): ComponentScore[];
}
