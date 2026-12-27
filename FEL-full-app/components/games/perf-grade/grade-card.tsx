'use client';

// PERFORMANCE GRADE — the end card (lane/perf-grade). Sits in the end screen's side-card slot (GameShell → EndScreen sideCards): the
// letter, the 2–3 parts that counted most (each with what we saw and its own bar), and ONE "next time" line. Keeps the run's grade as
// the mode's last on this device (lib/performance-grade/store.ts) and shows the one before it. Pays nothing, sends nothing.
//
// Phones: one column, no fixed widths, every line truncates or wraps inside the card; the end screen's column scrolls (its own rule).
import { useEffect, useMemo, useState } from 'react';
import { gradeRun, letterColor, PERF_COPY, type PerformanceGrade } from '@/lib/performance-grade';
import { keepGrade, lastGrade, type GradeStorage, type StoredGrade } from '@/lib/performance-grade/store';
import { withLiveTally } from '@/lib/performance-grade/live';
import type { RunFacts, StatBag } from '@/lib/performance-grade/types';

export interface PerfGradeCardProps {
  mode: string;
  /** The run as GameShell holds it (GameResult): score, opponentScore, won, duration, stats. */
  run: RunFacts & { stats?: StatBag };
  /** The mode's live tally read when the run ended (perfLiveSnapshot), or null. */
  live: StatBag | null;
  /** Tests and the rig: the device store (default: this browser's localStorage). */
  store?: GradeStorage | null;
  /** Tests and the rig: the clock the kept grade is stamped with. */
  now?: () => number;
}

/** The run's grade (pure; the card and the rig read the same function). */
export function gradeForCard(mode: string, run: PerfGradeCardProps['run'], live: StatBag | null): PerformanceGrade | null {
  return gradeRun(mode, withLiveTally(run.stats, live), { score: run.score, opponentScore: run.opponentScore, won: run.won, duration: run.duration });
}

export function PerfGradeCard({ mode, run, live, store, now = Date.now }: PerfGradeCardProps) {
  const grade = useMemo(() => gradeForCard(mode, run, live), [mode, run, live]);
  // the last grade is read once, before this run's is kept
  const [before] = useState<StoredGrade | null>(() => (store === undefined ? lastGrade(mode) : lastGrade(mode, store)));
  useEffect(() => {
    if (!grade) return;
    const g = { letter: grade.letter, score: grade.score, at: now() };
    if (store === undefined) keepGrade(mode, g); else keepGrade(mode, g, store);
  }, [grade, mode, store, now]);
  if (!grade) return null;
  const color = letterColor(grade.letter);
  return (
    <div data-perf-grade={grade.letter} data-perf-mode={mode} className="min-w-0 rounded-2xl border border-fel-wire-10 bg-white/[0.04] px-[0.7em] py-[0.55em]" style={{ boxShadow: `inset 0 0 0 1px ${color}22` }}>
      <div className="flex min-w-0 items-center gap-[0.7em]">
        <div aria-label={`${PERF_COPY.title}: ${grade.letter}`} className="fel-heading grid h-[2.6em] w-[2.6em] shrink-0 place-items-center rounded-xl border-2 text-[1.25em] font-bold leading-none" style={{ color, borderColor: `${color}99`, background: `${color}14` }}>
          {grade.letter}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-baseline gap-[0.5em]">
            <span className="truncate text-[0.72em] font-bold uppercase tracking-[0.2em] text-fel-white-60">{PERF_COPY.title}</span>
            {before && <span data-perf-last={before.letter} className="ml-auto shrink-0 text-[0.72em] text-fel-white-55">{PERF_COPY.lastTime(before.letter)}</span>}
          </div>
          <p data-perf-tip className="mt-[0.15em] text-[0.88em] leading-snug text-fel-white-85">{grade.tips[0]}</p>
        </div>
      </div>
      <ul className="mt-[0.45em] grid gap-[0.3em]" aria-label={PERF_COPY.behind}>
        {grade.top.map((p) => {
          const v = Math.round((p.value ?? 0) * 100);
          return (
            <li key={p.id} data-perf-part={p.id} className="grid min-w-0 grid-cols-[minmax(0,7.5em)_1fr] items-center gap-[0.5em] text-[0.8em]">
              <span className="truncate font-bold text-fel-white-80">{p.label}</span>
              <span className="flex min-w-0 items-center gap-[0.5em]">
                <span className="h-[0.35em] w-[3.5em] shrink-0 overflow-hidden rounded-full bg-fel-wash-10"><span className="block h-full rounded-full" style={{ width: `${v}%`, background: color }} /></span>
                <span className="min-w-0 truncate text-fel-white-55">{p.saw}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
