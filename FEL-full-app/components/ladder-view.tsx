'use client';

// LadderView — pass 5 phase 4: the player-facing mastery ladder. Three things the vision asked to be FELT:
// where you stand this week (LadderSeason / LadderEntry), how the last seasons went, and your PRQ grade trend.
// Everything on screen comes from /api/ladder/enter (GET), /api/ladder/results (GET) and /api/profile.
//
// LADDER-FINALIZE-BLOCK-1 (owner 2026-11-09: "pay no prizes until it's fixed"): while LADDER_ENTRIES_TIED_TO_RUNS is
// false (lib/ladder-payouts.ts) no prize pool, prize or Lab Credit amount is shown anywhere on the ladder; one neutral
// line says prizes are paused. The APIs stop sending the amounts too, so nothing else can show them.
import { useEffect, useState } from 'react';
import { Trophy, TrendingUp, Medal, Loader2 } from 'lucide-react';
import { readPrqDisplay, type PrqDisplay } from '@/lib/prq-display';
import { prqRealOn } from '@/lib/prq-real/knob';
import { readBodyWho, type BodyWho } from '@/lib/prq-real/mark';
import { BodyMarkLine, useBodyMark } from '@/components/prq-real/mark';
import { ladderPrizesShown, LADDER_PRIZES_PAUSED_LINE } from '@/lib/ladder-payouts';

export interface Entry { userId?: string; name?: string; bestScore: number; rank?: number; isMe?: boolean }
export interface Season { id: string; weekStart: string; weekEnd?: string; mode: string; prizePool?: number; finalized?: boolean; prizesPaused?: boolean }
export interface Past { id: string; weekStart: string; mode: string; prizePool?: number; winners: { rank: number; name: string; bestScore: number; prize?: number; isMe?: boolean }[] }

export function LadderView() {
  const [current, setCurrent] = useState<{ season: Season | null; entries: Entry[] } | null>(null);
  const [past, setPast] = useState<Past[]>([]);
  const [prq, setPrq] = useState<PrqDisplay | null>(null);   // QA P0-01: the measured PRQ, never the seeded profile number
  const [body, setBody] = useState<BodyWho | null>(null);   // PRQ-REAL: at prq.realOn 1 your own body rating stands here, nobody else's
  const real = prqRealOn(), mark = useBodyMark(body);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let live = true;
    Promise.all([
      fetch('/api/ladder/enter').then((r) => (r.ok ? r.json() : { season: null, entries: [] })),
      fetch('/api/ladder/results').then((r) => (r.ok ? r.json() : { seasons: [] })),
      fetch('/api/profile').then((r) => (r.ok ? r.json() : null)),
    ]).then(([cur, res, prof]) => {
      if (!live) return;
      setCurrent({ season: cur?.season ?? null, entries: (cur?.entries ?? []).map((e: Entry, i: number) => ({ ...e, rank: i + 1 })) });
      setPast(res?.seasons ?? []);
      setPrq(prof ? readPrqDisplay(prof) : null);
      if (prqRealOn()) setBody(readBodyWho(prof));
      setState('ready');
    }).catch(() => { if (live) setState('error'); });
    return () => { live = false; };
  }, []);

  return (
    <main className="mx-auto max-w-[900px] px-4 py-6">
      {/* VISUAL-PASS-3: on a 390 px phone the title and the PRQ badge shared one line and both broke in two ("MASTERY / LADDER",
          "PRQ — · NOT / MEASURED"). Each keeps to one line now; when both do not fit, the badge goes under the title. */}
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="fel-heading whitespace-nowrap text-3xl font-bold">MASTERY LADDER</h1>
        {real && <BodyMarkLine mark={mark} ask />}
        {!real && prq && (
          <div className="flex items-center gap-2 whitespace-nowrap font-mono text-sm" style={{ color: prq.color }}>
            <TrendingUp className="h-4 w-4" /> {prq.badge}
          </div>
        )}
      </div>
      {state === 'loading' && <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-fel-cyan" /></div>}
      {state === 'error' && <p className="text-fel-white-60">The ladder could not load. Try again in a moment.</p>}
      {state === 'ready' && <LadderBoard current={current} past={past} />}
    </main>
  );
}

/**
 * The ready ladder: this week's board and the recent seasons. Pure (no fetch), so a test renders exactly what a player
 * sees. `prizesShown` defaults to the server's rule (lib/ladder-payouts.ts); while it is false no pool, prize or LC
 * amount is drawn, and the paused line is.
 */
export function LadderBoard({ current, past, prizesShown = ladderPrizesShown() }: {
  current: { season: Season | null; entries: Entry[] } | null; past: Past[]; prizesShown?: boolean;
}) {
  const me = current?.entries.find((e) => e.isMe);
  const pool = (n: number | undefined, tail: string) => (prizesShown && typeof n === 'number' ? ` · ${n.toLocaleString('en-US')} ${tail}` : '');
  return (
    <>
          <section className="mb-8 rounded-lg border border-fel-wire-10 bg-white/[0.03] p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-fel-white-50">
              <Trophy className="h-4 w-4 text-fel-gold" /> This week{current?.season ? ` · ${current.season.mode}${pool(current.season.prizePool, 'LC pool')}` : ''}
            </div>
            {!prizesShown && <p data-ladder-prizes="paused" className="mb-3 font-mono text-xs text-fel-white-50">{LADDER_PRIZES_PAUSED_LINE}</p>}
            {!current?.season ? (
              <p className="text-fel-white-60">No season is open this week yet. Play a ranked mode and enter from Practice Duels to open it.</p>
            ) : current.entries.length === 0 ? (
              <p className="text-fel-white-60">The board is empty. The first entry sets the bar.</p>
            ) : (
              <ol className="divide-y divide-white/5">
                {current.entries.slice(0, 20).map((e) => (
                  <li key={`${e.userId ?? e.name}-${e.rank}`} className={`flex items-center justify-between py-2 font-mono text-sm ${e.isMe ? 'text-fel-cyan' : 'text-fel-white-80'}`}>
                    <span className="flex items-center gap-3"><span className="w-6 text-right text-fel-white-50">{e.rank}</span>{e.name ?? 'Anon'}{e.isMe ? ' · you' : ''}</span>
                    <span className="tabular-nums">{e.bestScore.toLocaleString('en-US')}</span>
                  </li>
                ))}
              </ol>
            )}
            {me && <p className="mt-3 font-mono text-xs text-fel-white-50">Your standing: #{me.rank} of {current?.entries.length}</p>}
          </section>
          <section>
            <div className="mb-3 flex items-center gap-2 text-xs font-mono fel-face-app uppercase tracking-wider text-fel-white-50"><Medal className="h-4 w-4 text-fel-violet" /> Recent seasons</div>
            {past.length === 0 ? <p className="text-fel-white-60">No season has finalized yet.</p> : (
              <div className="grid gap-3 sm:grid-cols-2">
                {past.map((s) => (
                  <div key={s.id} className="rounded-lg border border-fel-wire-10 bg-white/[0.03] p-3">
                    <div className="mb-2 font-mono text-xs text-fel-white-50">{new Date(s.weekStart).toLocaleDateString()} · {s.mode}{pool(s.prizePool, 'LC')}</div>
                    <ol className="space-y-1 font-mono text-sm">
                      {s.winners.map((w) => (<li key={w.rank} className="flex justify-between text-fel-white-80"><span>#{w.rank} {w.name}{w.isMe ? ' · you' : ''}</span><span className="tabular-nums">{w.bestScore.toLocaleString('en-US')}{prizesShown && typeof w.prize === 'number' ? ` · +${w.prize} LC` : ''}</span></li>))}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </section>
    </>
  );
}
