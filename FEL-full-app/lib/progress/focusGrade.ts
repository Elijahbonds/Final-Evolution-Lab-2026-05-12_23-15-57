/**
 * lib/progress/focusGrade.ts — quality pass 5, item #48: THE TEAMMATE GRADE AND THE FORM GRADE (owner, Dec 17: feedback only, no
 * extra rewards).
 *
 * The Performance Grade (lib/performance-grade, lane/perf-grade) already grades a whole run on one A+ to F scale. This is the
 * narrower read the plan names, built from the SAME parts, the same ramps and the same cut lines, so a B here means what a B means
 * there:
 *
 *   Teammate grade (3v3)                      how you played for the team: the Teammate part (assists, passes, an even share of the
 *                                             shots), Help defence and Overdrive. Your own shooting and the scoreboard are left out.
 *   Form grade (1v1, dunk contest, 3-point)   how you played, whatever the score said: every part of the mode's recipe but the
 *                                             scoreboard and the "against the rival / field" part.
 *
 * With it come the TOP 2 REASONS in plain words: the two parts that moved the grade most (weight × distance from the middle), each
 * said as what helped or what held the grade back, with what we saw ("3 assists, 6 passes").
 *
 * PAYS NOTHING, SENDS NOTHING. Pure: stats in, a grade out. It never writes to the stats it reads (the run the server is sent is
 * the mode's own, untouched), nothing here is posted, and no payout reads it. No new number: the parts, weights, ramps and cut
 * lines are lane/perf-grade's.
 *
 * assumption: which parts make each grade (the lists below) is this pass's reading of "Teammate" and "Form"; the plan names the
 * grades but not their parts.
 */
import { gradeFromComponents } from '@/lib/performance-grade/grade';
import { MODE_SPECS } from '@/lib/performance-grade/specs';
import type { ComponentScore, RunFacts, StatBag } from '@/lib/performance-grade/types';
import type { GradeLetter } from '@/lib/performance-grade/scale';

export type FocusKind = 'teammate' | 'form';

/** The parts of the mode's Performance Grade recipe each focus grade reads (ids from lib/performance-grade/specs.ts). */
export const FOCUS_PARTS: Readonly<Record<string, { kind: FocusKind; parts: readonly string[] }>> = {
  hoops3v3: { kind: 'teammate', parts: ['teammate', 'defence', 'overdrive'] },
  hoops1v1: { kind: 'form', parts: ['shooting', 'shotChoice', 'defence', 'timing', 'moves'] },
  threePoint: { kind: 'form', parts: ['rack', 'streak'] },
  dunkContest: { kind: 'form', parts: ['dunkMake', 'dunkChain'] },
};

/** How many reasons the card shows (the plan: "its top 2 plain reasons"). */
export const FOCUS_REASONS = 2;

export const FOCUS_COPY = {
  title: { teammate: 'Teammate grade', form: 'Form grade' } as Readonly<Record<FocusKind, string>>,
  about: {
    teammate: 'How you played for your team.',
    form: 'How you played, whatever the score.',
  } as Readonly<Record<FocusKind, string>>,
  helped: 'Helped',
  heldBack: 'To work on',
  noPay: 'For you only. It pays nothing.',
} as const;

export interface FocusReason {
  /** The part's id (lib/performance-grade/specs.ts). */
  id: string;
  /** The part lifted the grade (its value is at or above the middle) or held it back. */
  helped: boolean;
  /** The plain line: "Helped: Teammate, 3 assists, 6 passes" / "To work on: Shooting, 1 of 5 shots". */
  text: string;
  /** The "next time" line of a part that held the grade back (the Performance Grade's own tip), else null. */
  tip: string | null;
}

export interface FocusGrade {
  mode: string;
  kind: FocusKind;
  title: string;
  letter: GradeLetter;
  /** 0..100, to one decimal (the Performance Grade's rounding). */
  score: number;
  reasons: FocusReason[];
}

const reasonOf = (c: ComponentScore): FocusReason => {
  const helped = (c.value ?? 0) >= 0.5;
  const saw = c.saw ? `, ${c.saw}` : '';
  return { id: c.id, helped, text: `${helped ? FOCUS_COPY.helped : FOCUS_COPY.heldBack}: ${c.label}${saw}`, tip: helped ? null : c.tip };
};

/**
 * Pure: a focus grade from already-scored parts (the band-edge tests feed this directly). Parts with no value are left out, as the
 * Performance Grade leaves them out; null when nothing could be read.
 */
export function focusFromParts(mode: string, kind: FocusKind, parts: readonly ComponentScore[]): FocusGrade | null {
  const g = gradeFromComponents(mode, kind === 'teammate' ? 'team' : 'solo', parts);
  if (!g) return null;
  const reasons = [...g.components]
    .map((c, i) => ({ c, i, pull: c.weight * Math.abs((c.value ?? 0) - 0.5) }))
    .sort((a, b) => b.pull - a.pull || b.c.weight - a.c.weight || a.i - b.i)
    .slice(0, FOCUS_REASONS)
    .map(({ c }) => reasonOf(c));
  return { mode, kind, title: FOCUS_COPY.title[kind], letter: g.letter, score: g.score, reasons };
}

/**
 * Pure: this run's Teammate or Form grade, or null when the mode has none or the run reported too little to grade (the same
 * "enough" rule as the Performance Grade). `stats` is read, never changed.
 */
export function focusGrade(mode: string, stats: StatBag | undefined, run: RunFacts): FocusGrade | null {
  const focus = FOCUS_PARTS[mode];
  const spec = MODE_SPECS[mode];
  if (!focus || !spec) return null;
  const s = stats ?? {};
  if (!spec.enough(s, run)) return null;
  const parts = spec.components(s, run).filter((c) => focus.parts.includes(c.id));
  return focusFromParts(mode, focus.kind, parts);
}
