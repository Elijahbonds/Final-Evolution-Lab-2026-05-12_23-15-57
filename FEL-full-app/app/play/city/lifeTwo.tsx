'use client';

// /play/city — lane/city-c9 (phase 9 of docs/WORLD-LOCATIONS-SPEC.md §6, "Life II": time, routines, weather, vehicles). Every piece
// is behind its own switch (lib/adventure/city/cityTime.ts), read on the client after mount; each switch at 0 draws nothing here.
//   ClockChip       city.lifeTime: the city's clock and day part beside the place line; a tap opens "Today in the city" (the day
//                   part's routines, each a fast travel to its stop). Nothing is timed against you; nothing is scarce.
//   RideChip        city.vehicles: get on the board (flat ground outside) or get off the bike or board.
//   RackCardBody    a bike rack's card: take a bike, or leave it.
//   ErrandCardBody  the Laundromat, the Photo Booth, the Mailbox (city.lifeSpots): their real pages, one tap each. The Mailbox is
//                   read-only: your squads (GET /api/groups, signed in) and your party's state, both already the site's own reads.
// The city is never a step in front: every button opens its page directly, and the page's own gate decides.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Bike, Clock, Mail, X } from 'lucide-react';
import { cityUi } from '@/lib/adventure/city/cityUi';
import { cityHour, cityLifeSpotsOn, cityLifeTimeOn, cityPart, cityVehiclesOn, clockLabel, PART_NAME, routinesFor } from '@/lib/adventure/city/cityTime';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
import type { ErrandPlace } from '@/lib/adventure/city/cityErrands';
import { recordCityErrand } from '@/lib/reputation';   // quality pass 14: an errand run counts toward Reputation (rep.reputation, 0 = off)
import type { PartyState } from '@/lib/party/social/state';
import { cityOpensSplit } from '@/lib/adventure/city/cityClosedRooms';
import { SoonLines } from './soonLines';

export interface LifeTwoOn { clock: boolean; vehicles: boolean; spots: boolean }
const OFF: LifeTwoOn = { clock: false, vehicles: false, spots: false };

/** The switches, read on the client after mount (the feel panel lives in the browser). */
export function useLifeTwoOn(): LifeTwoOn {
  const [on, setOn] = useState<LifeTwoOn>(OFF);
  useEffect(() => { try { setOn({ clock: cityLifeTimeOn(), vehicles: cityVehiclesOn(), spots: cityLifeSpotsOn() }); } catch { setOn(OFF); } }, []);
  return on;
}

/** The city's hour, read again every 20 s (the light eases over minutes). */
function useCityHour(on: boolean): number | null {
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const read = () => setH(cityHour(window.location.search, new Date()));
    read();
    const t = window.setInterval(read, 20_000);
    return () => window.clearInterval(t);
  }, [on]);
  return h;
}

const chip = 'inline-flex min-h-[44px] items-center gap-1 rounded-full bg-black/60 px-3 text-base font-bold';

export function ClockChip({ on, stormside }: { on: boolean; stormside: boolean }) {
  const hour = useCityHour(on);
  const [open, setOpen] = useState(false);
  if (!on || hour === null) return null;
  const part = cityPart(hour);
  return (
    <>
      <button type="button" data-testid="city-clock" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`${PART_NAME[part]}, ${clockLabel(hour)}. Today in the city`} className={chip}>
        <Clock aria-hidden className="h-4 w-4" /> {clockLabel(hour)}
      </button>
      {open && (
        <div data-testid="city-today" className="absolute right-0 top-[3.25rem] w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-fel-wire-15 bg-black/85 p-3 backdrop-blur">
          <div className="flex items-center justify-between">
            <p className="text-base font-bold">Today in the city: {PART_NAME[part].toLowerCase()}</p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center"><X aria-hidden className="h-5 w-5" /></button>
          </div>
          <ul className="mt-1 flex flex-col gap-2">
            {routinesFor(part, stormside).map((r) => (
              <li key={`${r.place}:${r.line}`}>
                <button type="button" data-testid={`city-routine-${r.place}`} onClick={() => { setOpen(false); cityUi.travel(r.stop); }}
                  className="inline-flex min-h-[44px] w-full items-center rounded-xl border border-fel-wire-20 px-3 text-left text-sm font-bold">{r.line}</button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-fel-white-60">Whenever you like: nothing here runs out or waits for you.</p>
        </div>
      )}
    </>
  );
}

export function RideChip({ on }: { on: boolean }) {
  const ride = useSyncExternalStore(rideUi.subscribe, rideUi.getSnapshot, rideUi.getSnapshot);
  if (!on) return null;
  if (ride.ride !== 'none') return <button type="button" data-testid="city-ride-off" onClick={() => rideUi.request('none')} className={chip}><Bike aria-hidden className="h-4 w-4" /> Get off</button>;
  if (!ride.boardOk) return null;
  return <button type="button" data-testid="city-ride-board" onClick={() => rideUi.request('board')} className={chip}>Ride your board</button>;
}

export function RackCardBody() {
  const ride = useSyncExternalStore(rideUi.subscribe, rideUi.getSnapshot, rideUi.getSnapshot);
  const btn = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#facc15] px-4 text-base font-bold text-black';
  return (
    <>
      <p data-testid="city-rack-line" className="text-base text-fel-white-80">A bike for the streets and the bike path. Leave it at any rack, or just get off.</p>
      {ride.ride === 'bike'
        ? <button type="button" data-testid="city-rack-leave" onClick={() => rideUi.request('none')} className={btn}><Bike aria-hidden className="h-4 w-4" /> Leave the bike</button>
        : <button type="button" data-testid="city-rack-take" onClick={() => rideUi.request('bike')} className={btn}><Bike aria-hidden className="h-4 w-4" /> Take a bike</button>}
    </>
  );
}

interface Squad { id: string; name: string; kind: string }
/** The Mailbox's squads: GET /api/groups, read once while its card is up and you are signed in. Read-only. */
function useSquads(on: boolean): Squad[] | null {
  const [list, setList] = useState<Squad[] | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void fetch('/api/groups', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j: unknown) => {
      if (!live) return;
      const g = (j as { available?: boolean; groups?: unknown } | null);
      const rows = g?.available && Array.isArray(g.groups) ? g.groups : [];
      setList(rows.flatMap((x) => {
        const o = x as { id?: unknown; name?: unknown; kind?: unknown };
        return typeof o.id === 'string' && typeof o.name === 'string' ? [{ id: o.id, name: o.name.slice(0, 40), kind: typeof o.kind === 'string' ? o.kind : 'squad' }] : [];
      }).slice(0, 6));
    });
    return () => { live = false; };
  }, [on]);
  return list;
}

const PARTY_LINE: Readonly<Record<string, string>> = {
  live: 'You are in a party.', connecting: 'Joining a party.', reconnecting: 'Reconnecting to your party.', waiting: 'Waiting to be let into a party.',
};

export function ErrandCardBody({ place, signedIn, party, onOpen }: { place: ErrandPlace; signedIn: boolean; party: PartyState; onOpen: (href: string) => void }) {
  const mailbox = place.kind === 'mailbox';
  const squads = useSquads(mailbox && signedIn);
  const btn = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#facc15] px-4 text-base font-bold text-black';
  return (
    <>
      <p data-testid="city-errand-line" className="text-base text-fel-white-80">{place.line}</p>
      {mailbox && (
        <div data-testid="city-mailbox" className="flex flex-col gap-1 rounded-xl border border-fel-wire-15 p-2 text-sm">
          <p className="font-bold"><Mail aria-hidden className="mr-1 inline h-4 w-4" />Your squads</p>
          {!signedIn && <p className="text-fel-white-70">Sign in to see your squads.</p>}
          {signedIn && squads === null && <p className="text-fel-white-70">Checking…</p>}
          {signedIn && squads !== null && !squads.length && <p className="text-fel-white-70">No squads yet.</p>}
          {signedIn && squads?.map((s) => <p key={s.id} className="truncate">{s.name}</p>)}
          <p className="mt-1 font-bold">Your party</p>
          <p className="text-fel-white-70">{PARTY_LINE[party.status] ?? 'No party right now.'}{party.status === 'live' ? ` ${party.members.length} in it.` : ''}</p>
          {party.notice && <p className="text-fel-white-70">{party.notice}</p>}
        </div>
      )}
      <p data-testid="city-errand-note" className="text-sm text-fel-white-70">{place.note}</p>
      {/* owner 2026-12-26 ("Show 'Opens soon'"): a page in a room that is not open is a line, not a button */}
      {cityOpensSplit(place.opens).open.map((o, i) => (
        <button key={o.href} type="button" data-testid={i === 0 ? 'city-errand-open' : `city-errand-open-${i}`} onClick={() => { recordCityErrand(place.id, place.district); onOpen(o.href); }} className={btn}>{o.label}</button>
      ))}
      <SoonLines soon={cityOpensSplit(place.opens).soon} />
    </>
  );
}
