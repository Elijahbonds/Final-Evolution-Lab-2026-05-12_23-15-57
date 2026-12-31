'use client';

// quality pass 5, item #48: the Teammate grade (3v3) and the Form grade (1v1, dunk contest, 3-point) on the end card: the letter and
// its top 2 plain reasons. An added block in the end screen's side-card slot (GameShell → EndScreen sideCards); nothing on the end
// card is restyled. Behind progress.focusGrade (0 = nothing drawn). Pays nothing, sends nothing, stores nothing.
import { useMemo } from 'react';
import { letterColor } from '@/lib/performance-grade/scale';
import { withLiveTally } from '@/lib/performance-grade/live';
import type { RunFacts, StatBag } from '@/lib/performance-grade/types';
import { FOCUS_COPY, focusGrade, type FocusGrade } from '@/lib/progress/focusGrade';

export interface FocusGradeCardProps {
  mode: string;
  /** The run as GameShell holds it (GameResult). */
  run: RunFacts & { stats?: StatBag };
  /** The mode's live tally read when the run ended (perfLiveSnapshot), or null. */
  live: StatBag | null;
}

/** The run's focus grade, read the way the Performance Grade card reads its own (pure; the tests call this). */
export function focusForCard(mode: string, run: FocusGradeCardProps['run'], live: StatBag | null): FocusGrade | null {
  return focusGrade(mode, withLiveTally(run.stats, live), { score: run.score, opponentScore: run.opponentScore, won: run.won, duration: run.duration });
}

export function FocusGradeCard({ mode, run, live }: FocusGradeCardProps) {
  const grade = useMemo(() => focusForCard(mode, run, live), [mode, run, live]);
  if (!grade) return null;
  const color = letterColor(grade.letter);
  return (
    <div data-focus-grade={grade.letter} data-focus-kind={grade.kind} className="min-w-0 rounded-2xl border border-fel-wire-10 bg-white/[0.04] px-[0.7em] py-[0.55em]">
      <div className="flex min-w-0 items-center gap-[0.7em]">
        <div aria-label={`${grade.title}: ${grade.letter}`} className="fel-heading grid h-[2.6em] w-[2.6em] shrink-0 place-items-center rounded-xl border-2 text-[1.25em] font-bold leading-none" style={{ color, borderColor: `${color}99`, background: `${color}14` }}>
          {grade.letter}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[max(0.72em,12px)] font-bold uppercase tracking-[0.2em] text-fel-white-60">{grade.title}</p>
          <p className="mt-[0.15em] text-[0.88em] leading-snug text-fel-white-85">{FOCUS_COPY.about[grade.kind]}</p>
        </div>
      </div>
      <ul className="mt-[0.45em] grid gap-[0.3em] text-[0.85em] leading-snug">
        {grade.reasons.map((r) => (
          <li key={r.id} data-focus-reason={r.id} data-focus-helped={r.helped ? '1' : '0'} className="min-w-0 text-fel-white-80">
            {r.text}
            {r.tip && <span className="block text-fel-white-60">{r.tip}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-[0.4em] text-[max(0.75em,12px)] text-fel-white-55">{FOCUS_COPY.noPay}</p>
    </div>
  );
}
