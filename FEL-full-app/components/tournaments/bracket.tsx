// quality pass 21 (audit Phase 14, third pass): the draw as markup. Rounds side by side on a wide screen and stacked on a phone,
// each game a small box with its two sides; and the table (or the ladder's rungs). Pure markup from a view: no state, no store,
// no link (the card owns the one link to the real game). Not seen on a screen yet.
import { TOURNEY_COPY } from '@/lib/tournaments/lines';
import type { MatchView, SideView, TableRow } from '@/lib/tournaments';

export interface BracketRound { index: number; heading: string; matches: readonly MatchView[] }

function Side({ s, state }: { s: SideView; state: MatchView['state'] }) {
  const tone = s.state === 'won' ? 'text-white font-bold' : s.state === 'lost' ? 'text-fel-white-50' : 'text-fel-white-85';
  return (
    <div data-bracket-side={s.id || 'open'} data-side-state={s.state} className={`flex min-w-0 items-center justify-between gap-2 text-[14px] ${tone}`}>
      <span className="min-w-0 truncate">
        {s.empty ? <span className="text-fel-white-50">{state === 'waiting' ? TOURNEY_COPY.waiting : '\u2013'}</span> : s.name}
        {s.you && <span className="ml-1 text-[12px] font-bold uppercase text-fel-white-60">{TOURNEY_COPY.youTag}</span>}
        {s.left && <span className="ml-1 text-[12px] text-fel-white-50">{TOURNEY_COPY.leftTag}</span>}
      </span>
      {s.points !== null && <span data-side-points className="shrink-0 tabular-nums">{s.points}</span>}
    </div>
  );
}

/** The rounds of a draw. A game with the player's next game in it is marked (`data-match-state="yours"`). */
export function BracketView({ rounds }: { rounds: readonly BracketRound[] }) {
  return (
    <div data-testid="tournament-bracket" className="grid gap-4 sm:grid-flow-col sm:auto-cols-fr">
      {rounds.map((r) => (
        <section key={r.index} data-bracket-round={r.index} className="min-w-0">
          <h4 className="text-[12px] font-bold uppercase tracking-wide text-fel-white-60">{r.heading}</h4>
          <ul className="mt-2 grid gap-2">
            {r.matches.map((m) => (
              <li key={m.id} data-bracket-match={m.id} data-match-state={m.state}
                className={`min-w-0 rounded-xl border px-3 py-2 ${m.state === 'yours' ? 'border-fel-wire-30 bg-white/[0.08]' : 'border-fel-wire-10 bg-white/[0.03]'}`}>
                <Side s={m.a} state={m.state} />
                <Side s={m.b} state={m.state} />
                {(m.how === 'bye' || m.how === 'walkover') && <p data-match-how={m.how} className="mt-1 text-[12px] text-fel-white-50">{m.how === 'bye' ? TOURNEY_COPY.bye : TOURNEY_COPY.forfeit}</p>}
                {m.state === 'open' && <p className="mt-1 text-[12px] text-fel-white-50">{TOURNEY_COPY.toPlay}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The table (or the ladder's rungs), best first. Words and whole counts of games: no rating, no points total. */
export function TableView({ rows, heading }: { rows: readonly TableRow[]; heading: string }) {
  return (
    <div data-testid="tournament-table">
      <h4 className="text-[12px] font-bold uppercase tracking-wide text-fel-white-60">{heading}</h4>
      <ol className="mt-2 grid gap-1">
        {rows.map((r) => (
          <li key={r.id} data-table-row={r.id} data-table-rank={r.rank} className={`flex min-w-0 items-center justify-between gap-2 text-[14px] ${r.you ? 'font-bold text-white' : 'text-fel-white-80'}`}>
            <span className="min-w-0 truncate">
              <span className="mr-2 tabular-nums text-fel-white-60">{r.rank}</span>{r.name}
              {r.left && <span className="ml-1 text-[12px] text-fel-white-50">{TOURNEY_COPY.leftTag}</span>}
            </span>
            <span className="shrink-0 text-[12px] text-fel-white-60">{TOURNEY_COPY.record(r.wins, r.losses)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
