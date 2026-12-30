'use client';

// quality pass 14 (audit Phase 12): the end card's Reputation feed. GameShell mounts this in the end screen's side-card slot behind
// rep.reputation. It does two things:
//   1. COUNTS THE RUN, once, when the server's answer says it was accepted and paid (lib/reputation/feed.ts recordRun): a run the
//      server refused, an unpaid run, a NO PLAY or a run with no session id moves nothing. Kept on this device only. Pays nothing.
//   2. Shows what came of it, when there is something to say: the place moved up a step, or your rival has a line and a rematch
//      link to the real game. Otherwise it draws nothing.
import { useEffect, useState } from 'react';
import { Chip } from '@/components/ui/fel';
import { gradeForCard } from '@/components/games/perf-grade/grade-card';
import type { StatBag } from '@/lib/performance-grade/types';
import { recordRun, type DeviceOpts, type RunOutcome, type RunReport } from '@/lib/reputation';
import { bigStageToday } from '@/lib/hype';   // quality pass 15 (rep.hype, ships 0: never a big stage)

/** What the end card knows about the server's answer (GameShell's recap), or null before it arrives. */
export interface ReputationRecap { noPlay?: boolean; unpaid?: string; sessionId?: string | null }

export interface ReputationRunFeedProps extends DeviceOpts {
  mode: string;
  run: { score: number; opponentScore?: number; won: boolean; duration: number; stats?: StatBag };
  live: StatBag | null;
  recap: ReputationRecap | null;
  /** Count the run and draw nothing: the locked modes' end cards stay exactly as they were (lane/switch-on-2). */
  quiet?: boolean;
  /** The opponent was a real player (an Arena duel): no city rivalry moves. */
  versusPlayer?: boolean;
}

/** Pure: the run as the feed reads it. Accepted only when the server answered, paid it, and gave it an id. The quality is the
 *  Performance Grade as 0..1 (the grade is feedback only; it pays nothing either). */
export function runForReputation(mode: string, run: ReputationRunFeedProps['run'], live: StatBag | null, recap: ReputationRecap | null, versusPlayer = false): RunReport {
  const accepted = !!recap && !recap.noPlay && !recap.unpaid && typeof recap.sessionId === 'string' && recap.sessionId.length > 0;
  const grade = gradeForCard(mode, run, live);
  return {
    mode, accepted, sessionId: recap?.sessionId ?? null, won: !!run.won, score: run.score, opponentScore: run.opponentScore ?? null,
    quality: grade ? grade.score / 100 : null, versusPlayer,
  };
}

/** The note's markup from an outcome (the tests render this). */
export function ReputationRunNote({ outcome }: { outcome: RunOutcome }) {
  if (!outcome.stepUp && !outcome.rival) return null;
  return (
    <div data-reputation-note className="min-w-0 rounded-2xl border border-fel-wire-10 bg-white/[0.04] px-[0.7em] py-[0.55em]">
      {outcome.stepUp && <p data-rep-step-up className="text-[0.85em] font-bold text-fel-white-90">{outcome.stepUp}</p>}
      {outcome.rival && (
        <div data-rep-rival={outcome.rival.id} data-rep-heat={outcome.rival.heat} className={outcome.stepUp ? 'mt-[0.5em]' : ''}>
          <p className="text-[max(0.72em,12px)] font-bold uppercase tracking-[0.2em] text-fel-white-60">{outcome.rival.name}</p>
          <p className="mt-[0.2em] text-[0.85em] leading-snug text-fel-white-85">{outcome.rival.line}</p>
          {outcome.rival.rematch && <div className="mt-[0.4em]"><Chip href={outcome.rival.rematch.href} tone="accent">{outcome.rival.rematch.label}</Chip></div>}
        </div>
      )}
    </div>
  );
}

export function ReputationRunFeed({ mode, run, live, recap, quiet = false, versusPlayer, store, now }: ReputationRunFeedProps) {
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const report = runForReputation(mode, run, live, recap, versusPlayer);
  const key = report.accepted ? report.sessionId : null;
  useEffect(() => {
    if (!key) { setOutcome(null); return; }
    const opts: DeviceOpts | undefined = store === undefined && now === undefined ? undefined : { store, now };
    // quality pass 15: the venue's own game on the day of its big game is the big stage (pass 14's RunReport.stage; false with rep.hype 0)
    const out = recordRun({ ...runForReputation(mode, run, live, recap, versusPlayer), stage: bigStageToday(mode, opts) }, opts);
    // one run counts once: this effect runs once per accepted run (its session id), so a re-render counts nothing more
    setOutcome(out);
    // the run's stats are fixed once it has ended; the server's answer (key) is what arrives later
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, mode]);
  return outcome && !quiet ? <ReputationRunNote outcome={outcome} /> : null;
}
