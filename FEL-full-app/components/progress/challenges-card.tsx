'use client';

// quality pass 5, item #50: the day's and the week's challenges on the end card, with progress. An added block in the end screen's
// side-card slot; nothing restyled. Behind progress.challenges (0 = nothing drawn, nothing read, nothing stored).
//
// The run is counted here, once, when the server's answer says it was accepted and paid (lib/progress/challenges.ts countRun): a run
// the server refused, an unpaid run, a NO PLAY or a run with no session id moves nothing. Progress is kept on this device only.
// Pays nothing.
import { useEffect, useState } from 'react';
import { withLiveTally } from '@/lib/performance-grade/live';
import type { StatBag } from '@/lib/performance-grade/types';
import {
  CHALLENGE_COPY, challengeView, countRun, readChallengeState, writeChallengeState,
  type ChallengeRun, type ChallengeState, type ChallengeStorage, type ChallengeView,
} from '@/lib/progress/challenges';

/** What the end card knows about the server's answer (GameShell's recap), or null before it arrives. */
export interface ChallengeRecap { noPlay?: boolean; unpaid?: string; sessionId?: string | null }

export interface ChallengesCardProps {
  mode: string;
  run: { score: number; stats?: StatBag };
  live: StatBag | null;
  recap: ChallengeRecap | null;
  /** Count the run and draw nothing: the locked modes' end cards stay exactly as they were (lane/switch-on-2). */
  quiet?: boolean;
  /** Tests: the device store and the clock. */
  store?: ChallengeStorage | null;
  now?: () => number;
}

/** Pure: the run as the counter reads it. Accepted only when the server answered, paid it, and gave it an id. */
export function runForChallenges(mode: string, run: ChallengesCardProps['run'], live: StatBag | null, recap: ChallengeRecap | null): ChallengeRun {
  const accepted = !!recap && !recap.noPlay && !recap.unpaid && typeof recap.sessionId === 'string' && recap.sessionId.length > 0;
  return { mode, accepted, sessionId: recap?.sessionId ?? null, score: run.score, stats: withLiveTally(run.stats, live) };
}

function Row({ c }: { c: ChallengeView }) {
  const pct = Math.round((c.progress / c.target) * 100);
  return (
    <li data-challenge={c.id} data-challenge-done={c.done ? '1' : '0'} className="min-w-0">
      <div className="flex min-w-0 items-baseline gap-[0.5em]">
        <span className="min-w-0 flex-1 text-fel-white-85">{c.text}</span>
        <span className="shrink-0 font-bold text-fel-white-70">{c.done ? CHALLENGE_COPY.done : `${c.progress} of ${c.target}`}</span>
      </div>
      <div className="mt-[0.2em] h-[0.35em] overflow-hidden rounded-full bg-fel-wash-10" role="progressbar" aria-valuemin={0} aria-valuemax={c.target} aria-valuenow={c.progress} aria-label={c.text}>
        <span className="block h-full rounded-full bg-fel-cyan" style={{ width: `${pct}%` }} />
      </div>
    </li>
  );
}

export function ChallengesCard({ mode, run, live, recap, quiet = false, store, now = Date.now }: ChallengesCardProps) {
  // read on the device after mount (the server render and the first paint draw nothing: no hydration mismatch)
  const [state, setState] = useState<ChallengeState | null>(null);
  const accepted = runForChallenges(mode, run, live, recap);
  const key = accepted.accepted ? accepted.sessionId : null;
  useEffect(() => {
    const t = now();
    const before = store === undefined ? readChallengeState(t) : readChallengeState(t, store);
    const next = countRun(before, runForChallenges(mode, run, live, recap), t).state;
    if (next !== before) { if (store === undefined) writeChallengeState(next); else writeChallengeState(next, store); }
    setState(next);
    // the run's stats are fixed once it has ended; the server's answer (key) is what arrives later
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, mode]);
  if (!state || quiet) return null;
  const view = challengeView(state, now());
  if (!view.daily.length && !view.weekly.length) return null;
  return (
    <div data-challenges className="min-w-0 rounded-2xl border border-fel-wire-10 bg-white/[0.04] px-[0.7em] py-[0.55em]">
      <p className="text-[max(0.72em,12px)] font-bold uppercase tracking-[0.2em] text-fel-white-60">{CHALLENGE_COPY.title}</p>
      <p className="mt-[0.35em] text-[max(0.75em,12px)] font-bold text-fel-white-55">{CHALLENGE_COPY.daily}</p>
      <ul className="mt-[0.2em] grid gap-[0.4em] text-[0.85em] leading-snug">{view.daily.map((c) => <Row key={c.id} c={c} />)}</ul>
      <p className="mt-[0.5em] text-[max(0.75em,12px)] font-bold text-fel-white-55">{CHALLENGE_COPY.weekly}</p>
      <ul className="mt-[0.2em] grid gap-[0.4em] text-[0.85em] leading-snug">{view.weekly.map((c) => <Row key={c.id} c={c} />)}</ul>
      <p className="mt-[0.4em] text-[max(0.75em,12px)] text-fel-white-55">{CHALLENGE_COPY.noPay}</p>
    </div>
  );
}
