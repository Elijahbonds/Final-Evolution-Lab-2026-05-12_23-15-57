'use client';

// quality pass 21 (audit Phase 14, third pass): the Tournaments card on Train. Today's tournaments with an Enter control each;
// once entered, the draw, the table, and ONE link to the real game for the player's next game. Behind tourney.solo: at 0 nothing
// is drawn and the device store is never read.
//
// NOTHING HERE REACHES ANOTHER PERSON. Every opponent is a city roster character, nothing is typed, nothing is sent, and the
// only link is the real route of the venue's game. Nothing is paid, won or staked. components/tournaments/tournaments.test.tsx
// scans this folder.
//
// Phones: one column, no fixed widths; every control is 44 px tall. Not seen on a screen yet.
import { useEffect, useState } from 'react';
import { Chip } from '@/components/ui/fel';
import {
  enterTournament, leaveTournament, subscribeTourney, tournamentBoard, tournamentsOn,
  type ActiveView, type OfferView, type TournamentBoard, type TourneyOpts,
} from '@/lib/tournaments';
import { TOURNEY_COPY } from '@/lib/tournaments/lines';
import { BracketView, TableView } from './bracket';

const h3 = 'mt-5 text-[14px] font-bold text-fel-white-90';

function Offer({ o, onEnter }: { o: OfferView; onEnter?: (key: string) => void }) {
  return (
    <li data-tourney-offer={o.key} data-tourney-event={o.event ? '1' : '0'} className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="min-w-0 text-[14px] font-bold text-white">{o.name}</span>
        {o.event && <Chip tone="warning">{TOURNEY_COPY.bigGame}</Chip>}
        <Chip>{o.formatWords}</Chip>
      </div>
      <p className="mt-1 text-[14px] text-fel-white-70">{o.venue}. {TOURNEY_COPY.field(o.field)}. {o.formatHow}</p>
      {onEnter && (
        <button type="button" data-tourney-enter={o.key} onClick={() => onEnter(o.key)}
          className="fel-press mt-2 inline-flex min-h-11 items-center rounded-full border border-fel-wire-25 bg-white/[0.08] px-4 text-[14px] font-bold text-white hover:bg-white/[0.14]">
          {TOURNEY_COPY.enter}
        </button>
      )}
    </li>
  );
}

function Active({ a, onLeave }: { a: ActiveView; onLeave?: () => void }) {
  return (
    <div data-tourney-active={a.key} data-tourney-done={a.done ? '1' : '0'}>
      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
        <span className="min-w-0 text-[16px] font-bold text-white">{a.name}</span>
        {a.event && <Chip tone="warning">{TOURNEY_COPY.bigGame}</Chip>}
        <Chip>{a.formatWords}</Chip>
      </div>
      <p className="mt-1 text-[14px] text-fel-white-70">{a.venue}. {a.formatHow}</p>

      {a.ending && <p data-tourney-ending className="mt-3 text-[14px] font-bold text-fel-white-90">{a.ending}</p>}
      {a.next && (
        <div data-tourney-next className="mt-3">
          <p className="text-[14px] text-fel-white-85">{TOURNEY_COPY.yourGame(a.next.opponentName, a.next.round)}</p>
          <div className="mt-2"><Chip href={a.next.href} tone="accent" testId="tournament-play">{a.next.label}</Chip></div>
          <p className="mt-2 text-[12px] text-fel-white-60">{TOURNEY_COPY.playHow}</p>
        </div>
      )}

      {a.kind !== 'ladder' && <><h3 className={h3}>{TOURNEY_COPY.bracket}</h3><div className="mt-2"><BracketView rounds={a.rounds} /></div></>}
      {a.kind !== 'single' && <div className="mt-5"><TableView rows={a.table} heading={a.kind === 'ladder' ? TOURNEY_COPY.rungs : TOURNEY_COPY.table} /></div>}

      {!a.done && onLeave && (
        <div className="mt-4">
          <button type="button" data-tourney-leave onClick={() => onLeave()} className="inline-flex min-h-11 items-center text-[14px] font-bold text-fel-white-80 underline-offset-2 hover:underline">
            {TOURNEY_COPY.leave}
          </button>
          <p className="text-[12px] text-fel-white-60">{TOURNEY_COPY.leaveHow}</p>
        </div>
      )}
    </div>
  );
}

/** The card's markup from a board (the tests render this). */
export function TournamentCardView({ board, onEnter, onLeave }: { board: TournamentBoard; onEnter?: (key: string) => void; onLeave?: () => void }) {
  return (
    <section id="tournaments" data-testid="tournament-card" className="mb-6 rounded-2xl border border-fel-wire-10 bg-white/[0.03] px-4 py-4 text-white">
      <h2 className="text-[16px] font-bold">{TOURNEY_COPY.title}</h2>
      <p className="mt-1 text-[14px] text-fel-white-70">{TOURNEY_COPY.sub}</p>

      {board.active && <Active a={board.active} onLeave={onLeave} />}

      {board.offers.length > 0 && (
        <>
          <h3 className={h3}>{TOURNEY_COPY.open}</h3>
          <ul data-tourney-offers className="mt-2 grid gap-4">{board.offers.map((o) => <Offer key={o.key} o={o} onEnter={onEnter} />)}</ul>
        </>
      )}

      {board.past.length > 0 && (
        <>
          <h3 className={h3}>{TOURNEY_COPY.past}</h3>
          <ul data-tourney-past className="mt-2 grid gap-1">{board.past.map((p) => <li key={`${p.key}@${p.day}`} className="text-[14px] text-fel-white-70">{p.line}</li>)}</ul>
        </>
      )}

      <p className="mt-4 text-[12px] text-fel-white-60">{TOURNEY_COPY.standIn}</p>
      <p className="mt-1 text-[12px] text-fel-white-60">{TOURNEY_COPY.onDevice}</p>
    </section>
  );
}

export function TournamentCard({ store, now, rep }: TourneyOpts) {
  const on = tournamentsOn();
  // read on the device after mount (the server render and the first paint draw nothing: no hydration mismatch)
  const [board, setBoard] = useState<TournamentBoard | null>(null);
  const opts: TourneyOpts | undefined = store === undefined && now === undefined && rep === undefined ? undefined : { store, now, rep };
  useEffect(() => {
    if (!on) return;
    const read = () => setBoard(tournamentBoard(opts));
    read();
    return subscribeTourney(read);
    // the options are fixed for a mount (the page passes none)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, store, now, rep]);
  if (!on || !board) return null;
  return <TournamentCardView board={board} onEnter={(key) => { enterTournament(key, opts); }} onLeave={() => { leaveTournament(opts); }} />;
}
