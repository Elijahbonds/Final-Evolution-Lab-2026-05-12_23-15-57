'use client';

// quality pass 14 (audit Phase 12): the Reputation card. The city-wide step, the way to the next one IN WORDS (never the number),
// the places that know you, and your rivals with a link to the real game for the rematch. Behind rep.card (which needs
// rep.reputation): at 0 nothing is drawn and the device store is never read. Read-only: the card counts nothing.
//
// Built from the premium kit (components/ui/fel): Chip for the step and for the rematch link, EmptyNote for the two empty states.
// Phones: one column, no fixed widths; every link is 44 px tall. Not seen on a screen yet.
import { useEffect, useState } from 'react';
import { Chip, EmptyNote } from '@/components/ui/fel';
import { reputationSnapshot, subscribeReputation, type DeviceOpts, type ReputationView } from '@/lib/reputation';
import { REP_COPY } from '@/lib/reputation/lines';
import { reputationCardOn } from '@/lib/reputation/switches';
import { HYPE_COPY, hypeCardRows, type HypeCardRow } from '@/lib/hype';   // quality pass 15 (rep.hype, ships 0: no rows)

/** The card's markup from a view (the tests render this). */
export function ReputationCardView({ view, hype = [] }: { view: ReputationView; hype?: readonly HypeCardRow[] }) {
  return (
    <section data-testid="reputation-card" data-rep-tier={view.tier} className="mb-6 rounded-2xl border border-fel-wire-10 bg-white/[0.03] px-4 py-4 text-white">
      <h2 className="text-[16px] font-bold">{REP_COPY.title}</h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-[14px] text-fel-white-70">{REP_COPY.city}</span>
        <Chip tone="accent" testId="reputation-tier">{view.tierName}</Chip>
      </div>
      {view.words && <p data-rep-words className="mt-2 text-[14px] text-fel-white-80">{view.words}</p>}

      {hype.length > 0 && (
        <div data-rep-hype className="mt-5">
          <h3 className="text-[14px] font-bold text-fel-white-90">{HYPE_COPY.title}</h3>
          <ul className="mt-2 grid gap-3">
            {hype.map((r) => (
              <li key={r.id} data-rep-hype-event={r.id} data-rep-hype-stage={r.stage} className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-2"><Chip tone={r.stage === 'high' || r.stage === 'today' ? 'warning' : 'neutral'}>{r.stageWords}</Chip></div>
                <p className="mt-1 text-[14px] text-fel-white-80">{r.line}</p>
                <div className="mt-2"><Chip href={r.href} tone="accent" testId={`reputation-hype-${r.id}`}>{r.play}</Chip></div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-fel-white-60">{HYPE_COPY.how}</p>
        </div>
      )}

      <h3 className="mt-5 text-[14px] font-bold text-fel-white-90">{REP_COPY.places}</h3>
      {view.places.length === 0
        ? <div className="mt-2"><EmptyNote testId="reputation-no-places" line={REP_COPY.noPlaces} actionHref="/play" actionLabel={REP_COPY.findGame} /></div>
        : (
          <ul className="mt-2 grid gap-3" data-rep-places>
            {view.places.map((p) => (
              <li key={p.id} data-rep-place={p.id} data-rep-place-tier={p.tier} className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="min-w-0 text-[14px] font-bold text-white">{p.name}</span>
                  <Chip>{p.tierName}</Chip>
                </div>
                <p className="mt-1 text-[14px] text-fel-white-70">{p.away ? REP_COPY.away : p.words}</p>
              </li>
            ))}
          </ul>
        )}

      <h3 className="mt-5 text-[14px] font-bold text-fel-white-90">{REP_COPY.rivals}</h3>
      {view.rivals.length === 0
        ? <div className="mt-2"><EmptyNote testId="reputation-no-rivals" line={REP_COPY.noRivals} /></div>
        : (
          <ul className="mt-2 grid gap-4" data-rep-rivals>
            {view.rivals.map((r) => (
              <li key={r.id} data-rep-rival={r.id} data-rep-heat={r.heat} className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="min-w-0 text-[14px] font-bold text-white">{r.name}</span>
                  <Chip tone={r.heat >= 3 ? 'warning' : 'neutral'}>{r.heatName}</Chip>
                </div>
                <p className="mt-1 text-[14px] text-fel-white-70">{r.record}{r.last ? `. ${r.last}` : ''}</p>
                <p className="mt-1 text-[14px] text-fel-white-80">{r.line}</p>
                <div className="mt-2"><Chip href={r.href} tone="accent" testId={`reputation-rematch-${r.id}`}>{REP_COPY.rematch(r.venue)}</Chip></div>
              </li>
            ))}
          </ul>
        )}

      <p className="mt-4 text-[12px] text-fel-white-60">{REP_COPY.how}</p>
      <p className="mt-1 text-[12px] text-fel-white-60">{REP_COPY.onDevice}</p>
    </section>
  );
}

export function ReputationCard({ store, now }: DeviceOpts) {
  const on = reputationCardOn();
  // read on the device after mount (the server render and the first paint draw nothing: no hydration mismatch)
  const [view, setView] = useState<ReputationView | null>(null);
  const [hype, setHype] = useState<HypeCardRow[]>([]);   // quality pass 15: empty with rep.hype off
  useEffect(() => {
    if (!on) return;
    const opts: DeviceOpts | undefined = store === undefined && now === undefined ? undefined : { store, now };
    const read = () => { setView(reputationSnapshot(opts).view); setHype(hypeCardRows(opts)); };
    read();
    return subscribeReputation(read);
  }, [on, store, now]);
  if (!on || !view) return null;
  return <ReputationCardView view={view} hype={hype} />;
}
