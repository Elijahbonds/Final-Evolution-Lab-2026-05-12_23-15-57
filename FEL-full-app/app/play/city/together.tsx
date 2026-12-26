'use client';

// /play/city — lane/city-c10 (phase 10, Together; city.presence, ships 0): what the page shows of your party in the city.
//   * the friends' name chips over their figures (the mode places them: togetherUi);
//   * on a court with a party seat: who of your party is at the bench (the host's "Play with your party" seats them: togetherBenchStart),
//     and a friend playing that court's game now, with Watch (the existing receive-only seat, `w…`);
//   * at the Made-Game Portals: who of your party is in a portal game's room, and Join / Watch once made-game pages read a seat.
// With the knob at 0 none of this renders and nothing is asked of the party server. Every line is the page's own words: nothing typed
// by anyone is shown, so it is the same for a teen.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { Eye } from 'lucide-react';
import { cityPresenceOn, benchFriends, benchStart, doorPlaying, madeHrefs, madeOnPortal, togetherUi, watchHref } from '@/lib/adventure/city/cityPresence';
import { cityTogether } from '@/lib/adventure/city/cityTogether';
import { writeCityPartyMark } from '@/lib/adventure/city/cityLinks';
import { partyClient } from '@/lib/party/social/client';
import { isHost, type PartyState } from '@/lib/party/social/state';
import type { WatchOffer } from '@/lib/party/social/together';
import type { CityPortal } from '@/lib/adventure/city/cityLifeLinks';

/** city.presence, read on the client after mount (the feel panel lives in the browser). */
export function useTogetherOn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(cityPresenceOn()); }, []);
  return on;
}

const NOCHIPS: readonly never[] = [];
/** The friends' names over their figures. */
export function TogetherChips({ on }: { on: boolean }) {
  const chips = useSyncExternalStore(togetherUi.subscribe, togetherUi.getSnapshot, () => NOCHIPS);
  if (!on || !chips.length) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[5]">
      {chips.map((c) => (
        <span key={c.peer} data-testid="city-friend-chip" style={{ left: c.x, top: c.y }}
          className="absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full bg-fel-backdrop-70 px-2 py-0.5 text-xs font-bold text-fel-them">{c.name}</span>
      ))}
    </div>
  );
}

const list = (names: string[]): string => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
/** The friends at a ring, read twice a second while its card is up (their figures move; the store is the mode's). */
function useBench(on: boolean, at: readonly [number, number] | null): string[] {
  const [peers, setPeers] = useState<string[]>([]);
  useEffect(() => {
    if (!on || !at) { setPeers([]); return; }
    const read = () => { const t = cityTogether(); const next = t ? benchFriends(at, t.list()).map((r) => r.peer) : []; setPeers((p) => (p.join() === next.join() ? p : next)); };
    read();
    const h = setInterval(read, 500);
    return () => clearInterval(h);
  }, [on, at?.[0], at?.[1]]);   // eslint-disable-line react-hooks/exhaustive-deps
  return peers;
}

/** The host's Start together with the friends at this bench (only they are seated); false = the plain Start together (C2's). */
export function togetherBenchStart(spotId: string, at: readonly [number, number], mode: string): boolean {
  const t = cityTogether(), c = partyClient(), s = c.getState();
  if (!t || !t.available('city1') || !isHost(s) || !s.you) return false;
  const msg = benchStart(mode, s.you, benchFriends(at, t.list()).map((r) => r.peer));
  return !!msg && c.send(msg);
}

/** A party court's lines: who is at the bench, and a friend playing this court's game now (Watch). */
export function TogetherDoorLines({ on, spotId, at, party }: { on: boolean; spotId: string; at: readonly [number, number]; party: PartyState }) {
  const router = useRouter();
  const bench = useBench(on, at);
  const playing = on ? doorPlaying(spotId, party.members, party.you) : [];
  const [offer, setOffer] = useState<WatchOffer | null>(null);
  const key = playing.map((p) => p.peer).join();
  useEffect(() => {
    setOffer(null);
    const t = cityTogether();
    if (!on || !key || !t) return;
    let live = true;
    void t.askWatch().then((o) => { if (live && o && playing.some((p) => p.mode === o.mode)) setOffer(o); });
    return () => { live = false; };
  }, [on, key]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!on) return null;
  const names = new Map(party.members.map((m) => [m.peer, m.name]));
  const here = bench.map((p) => names.get(p)).filter((n): n is string => !!n);
  const host = party.members.find((m) => m.host);
  const watch = () => {
    if (!offer) return;
    writeCityPartyMark(spotId, offer.path, Date.now());
    router.push(watchHref(offer, spotId));
  };
  return (
    <>
      {here.length > 0 && (
        <p data-testid="city-bench" className="text-sm text-fel-white-80">
          {`At the bench: ${list(here)}. `}{isHost(party) ? 'Play with your party seats you and them.' : `${host?.name ?? 'Your host'} starts the run.`}
        </p>
      )}
      {playing.length > 0 && <p data-testid="city-playing-now" className="text-sm text-fel-white-80">{`${list(playing.map((p) => p.name))} ${playing.length > 1 ? 'are' : 'is'} playing now.`}</p>}
      {offer && (
        <button type="button" data-testid="city-watch" onClick={watch} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-fel-wire-30 px-4 text-base font-bold text-white">
          <Eye aria-hidden className="h-4 w-4" /> Watch {offer.title}
        </button>
      )}
    </>
  );
}

/** The Made-Game Portals: who of your party is in a lit portal's game room; Join and Watch once a made game's page reads a seat. */
export function TogetherPortalLines({ on, portals, party }: { on: boolean; portals: readonly CityPortal[]; party: PartyState }) {
  const router = useRouter();
  const t = on ? cityTogether() : null;
  useSyncExternalStore(t?.subscribe ?? noop, t?.getVersion ?? zero, zero);
  const made = t?.made() ?? null;
  if (!on || !made) return null;
  const rows = portals.map((p) => ({ p, names: madeOnPortal(p, made, party.members) })).filter((r) => r.names.length);
  if (!rows.length) return null;
  return (
    <>
      {rows.map(({ p, names }) => {
        const hrefs = madeHrefs(p.token, made, party.you, `w${made.id.slice(0, 6)}${(party.you ?? '').slice(-4)}`);
        return (
          <div key={p.token} data-testid="city-made-room" className="flex flex-col gap-1">
            <p className="text-sm text-fel-white-80">{`${list(names)} ${names.length > 1 ? 'are' : 'is'} playing ${p.title} now.`}</p>
            {hrefs ? (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" data-testid="city-made-join" onClick={() => { if (hrefs.join) router.push(hrefs.join); else if (p.def && p.ver) t?.joinMade(p.def, p.ver); }} className="min-h-[44px] rounded-xl bg-fel-them px-2 text-sm font-bold text-black">Join</button>
                <button type="button" data-testid="city-made-watch" onClick={() => router.push(hrefs.watch)} className="min-h-[44px] rounded-xl border border-fel-wire-30 px-2 text-sm font-bold">Watch</button>
              </div>
            ) : <p data-testid="city-made-soon" className="text-sm text-fel-white-60">Joining and watching made games online opens soon. Practice only: no session, no pay.</p>}
          </div>
        );
      })}
    </>
  );
}
const noop = (): (() => void) => () => {};
const zero = (): number => 0;
