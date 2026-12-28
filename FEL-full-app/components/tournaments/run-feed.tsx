'use client';

// quality pass 21 (audit Phase 14, third pass): the end card's tournament feed. GameShell mounts this in the end screen's
// side-card slot behind tourney.solo, beside pass 14's Reputation feed, and it learns a result the same way that one does: from
// the run GameShell already holds and the server's answer to it. It does two things:
//   1. COUNTS THE RUN as the player's next bracket game, once, when a tournament is being played in this game and the server
//      accepted and paid the run (lib/tournaments recordTournamentRun). A refused or unpaid run, a NO PLAY, a run with no
//      session id, or a game against a real player moves nothing. Kept on this device only. It pays nothing.
//   2. Shows what came of it: who went through, and the next game or how it ended, with a link back to the draw.
// It reads the result. It never changes a score, and nothing here is read by one.
import { useEffect, useState } from 'react';
import { Chip } from '@/components/ui/fel';
import { recordTournamentRun, type TourneyOpts, type TourneyOutcome, type TourneyRun } from '@/lib/tournaments';

/** What the end card knows about the server's answer (GameShell's recap), or null before it arrives. */
export interface TournamentRecap { noPlay?: boolean; unpaid?: string; sessionId?: string | null }

export interface TournamentRunFeedProps extends TourneyOpts {
  mode: string;
  run: { score: number; opponentScore?: number; won: boolean };
  recap: TournamentRecap | null;
  /** The opponent was a real player (an Arena duel): never a bracket game. */
  versusPlayer?: boolean;
}

/** Pure: the run as the feed reads it. Accepted only when the server answered, paid it, and gave it an id (pass 14's rule). */
export function runForTournament(mode: string, run: TournamentRunFeedProps['run'], recap: TournamentRecap | null, versusPlayer = false): TourneyRun {
  const accepted = !!recap && !recap.noPlay && !recap.unpaid && typeof recap.sessionId === 'string' && recap.sessionId.length > 0;
  return { mode, accepted, sessionId: recap?.sessionId ?? null, won: !!run.won, score: run.score, opponentScore: run.opponentScore ?? null, versusPlayer };
}

/** The note's markup from an outcome (the tests render this). */
export function TournamentRunNote({ outcome }: { outcome: TourneyOutcome }) {
  return (
    <div data-tournament-note data-tournament-done={outcome.done ? '1' : '0'} className="min-w-0 rounded-2xl border border-fel-wire-10 bg-white/[0.04] px-[0.7em] py-[0.55em]">
      <p className="text-[0.72em] font-bold uppercase tracking-[0.2em] text-fel-white-60">{outcome.tournament}</p>
      <p className="mt-[0.2em] text-[0.85em] font-bold text-fel-white-90">{outcome.line}</p>
      {outcome.after && <p className="mt-[0.2em] text-[0.85em] leading-snug text-fel-white-85">{outcome.after}</p>}
      <div className="mt-[0.4em] flex flex-wrap gap-2">
        {outcome.next && <Chip href={outcome.next.href} tone="accent">{outcome.next.label}</Chip>}
        <Chip href={outcome.back.href}>{outcome.back.label}</Chip>
      </div>
    </div>
  );
}

export function TournamentRunFeed({ mode, run, recap, versusPlayer, store, now, rep }: TournamentRunFeedProps) {
  const [shown, setShown] = useState<{ key: string; outcome: TourneyOutcome } | null>(null);
  const report = runForTournament(mode, run, recap, versusPlayer);
  const key = report.accepted && report.sessionId ? report.sessionId : null;
  useEffect(() => {
    if (!key) { setShown(null); return; }
    const opts: TourneyOpts | undefined = store === undefined && now === undefined && rep === undefined ? undefined : { store, now, rep };
    // one run counts once: the device remembers the run, so a second pass of this effect for the same run (a development
    // double mount) counts nothing and answers null. The note of the run that WAS counted is kept for that run.
    const outcome = recordTournamentRun(runForTournament(mode, run, recap, versusPlayer), opts);
    setShown((was) => (outcome ? { key, outcome } : was && was.key === key ? was : null));
    // the run's result is fixed once it has ended; the server's answer (key) is what arrives later
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, mode]);
  return shown && shown.key === key ? <TournamentRunNote outcome={shown.outcome} /> : null;
}
