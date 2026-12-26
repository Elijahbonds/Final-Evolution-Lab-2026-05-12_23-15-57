'use client';

// lane/br-online: the online half of the battle royale's page (behind net.brOnline, which ships 0). The party's "Start together" and the pickup
// queue bring people here with a room and a seat in the address; this draws who is in, who is still loading, START NOW for whoever made the
// room, one line for whatever goes wrong, whom you watch once you are out, and the end for everyone. The match is lib/net/br.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PickupGameOffer } from '@/components/games/pickup-game';
import { loadAdventureSave } from '@/lib/babylon/adventure/save';
import { recallPlayerName } from '@/lib/party/playerName';
import { brRoomFromUrl, connectBr, type BrLink } from '@/lib/net/br/attach';
import { setBrLink } from '@/lib/net/br/current';
import { netBrOnline } from '@/lib/net/br/knobs';
import { brEnding, brView, type BrView } from '@/lib/net/br/lobby';
import type { ModePhase } from '@/lib/babylon';

const HERE = '/play/adventure-br';
const BTN = 'inline-flex min-h-[44px] items-center rounded px-5 py-2 text-sm font-bold';

/** Join the room in the address, if there is one and the switch is on. The mode reads the link when it loads, so this comes first. */
export function joinFromUrl(): { link: BrLink | null; noServer: boolean; quick: boolean } {
  const want = brRoomFromUrl(window.location.search);
  if (!want) return { link: null, noServer: false, quick: false };
  const url = process.env.NEXT_PUBLIC_NETD_URL;
  if (!url) return { link: null, noServer: true, quick: want.quick };
  const save = (() => { try { return loadAdventureSave({ now: Date.now() }).save; } catch { return null; } })();
  const phone = (() => { try { return window.matchMedia('(pointer: coarse)').matches; } catch { return false; } })();
  const link = connectBr({
    url, room: want.room, peer: want.peer, expected: want.expected, phone,
    name: want.quick ? undefined : recallPlayerName(),   // strangers see a seat number, friends the name they know from the party
    school: save?.player.school ?? null, speciesId: save?.partner?.creature?.speciesId ?? null,
  });
  setBrLink(link);
  return { link, noServer: false, quick: want.quick };
}

/** Keep the shared match going beside the page: its clockwork, this page's state, and what to draw (null: offline). */
export function useBrOnline(link: BrLink | null, phase: ModePhase, start: () => void): BrView | null {
  const [view, setView] = useState<BrView | null>(null);
  const at = useRef({ phase, start, seen: 0, handed: -Infinity, key: '' });
  at.current.phase = phase; at.current.start = start;
  useEffect(() => {
    if (!link) return;
    const o = link.online, r = at.current;
    const away = () => o.setHidden(document.hidden || r.phase === 'paused');
    const beat = () => {
      if (!o.ready && r.phase !== 'loading' && r.phase !== 'error') o.setReady();
      away();
      o.tick();
      if (o.phase !== 'gather' && r.phase === 'ready') r.start();   // the match has begun: no second START to press
      if (o.handovers !== r.seen) { r.seen = o.handovers; r.handed = Date.now(); }
      const v = brView(link, Date.now() - r.handed), key = JSON.stringify(v);
      if (key !== r.key) { r.key = key; setView(v); }
    };
    beat();
    const t = setInterval(beat, 200);
    document.addEventListener('visibilitychange', away);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', away); };
  }, [link]);
  return link ? view : null;
}

/** Offline start card, with the switch on: the two ways to play it with people. */
export function OnlineOffers() {
  if (!netBrOnline()) return null;
  return (
    <div className="flex flex-col items-center gap-1 text-center" data-testid="br-online-offers">
      <Link href="/party" className={`${BTN} border border-[#22d3ee] text-white`}>PLAY WITH FRIENDS</Link>
      <p className="max-w-[22rem] text-[12px] text-fel-white-60">Start a party, share its code or link, then Start together. Up to 6 of you, bots for the rest.</p>
      <PickupGameOffer modeId="adventure_br" />
    </div>
  );
}

function WaysOut({ quick }: { quick: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Link href={quick ? HERE : '/party'} className={`${BTN} bg-fel-cyan text-black`}>{quick ? 'FIND ANOTHER GAME' : 'BACK TO THE PARTY'}</Link>
      <a href={HERE} className={`${BTN} border border-fel-wire-25`}>PLAY AGAINST BOTS</a>
    </div>
  );
}

/** `?net=` on a site with no game server set. */
export function NoServer() {
  return (
    <Cover>
      <p role="alert" className="max-w-sm text-center text-base" data-testid="br-net-line">Can&apos;t reach the game server right now. You can still play against bots.</p>
      <WaysOut quick={false} />
    </Cover>
  );
}

function Cover({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-fel-backdrop-80 p-4" data-testid="br-lobby">{children}</div>;
}

/** Before the match, and when it cannot be joined at all. */
export function Lobby({ v, link, quick }: { v: BrView; link: BrLink; quick: boolean }) {
  if (v.dead) return <Cover><p role="alert" className="max-w-sm text-center text-base" data-testid="br-net-line">{v.line}</p><WaysOut quick={quick} /></Cover>;
  if (!v.lobby) return null;
  return (
    <Cover>
      <p className="text-[12px] tracking-[0.3em] text-fel-white-60" data-testid="br-lobby-count">{`${v.people} ${v.people === 1 ? 'PLAYER' : 'PLAYERS'} · ${v.bots} BOTS`}</p>
      <ul className="w-full max-w-xs space-y-1" aria-label="Who is in">
        {v.rows.map((r) => (
          <li key={r.seat} data-seat={r.seat} className={`flex min-h-[32px] items-center justify-between rounded px-3 text-sm ${r.status === 'BOT' ? 'bg-white/[0.03] text-fel-white-50' : 'bg-fel-wash-10'}`}>
            <span className="font-bold">{r.status === 'BOT' ? 'BOT' : r.name}{r.you ? ' (YOU)' : ''}</span>
            <span className={r.status === 'READY' ? 'text-[#22c55e]' : 'text-fel-white-60'}>{r.status === 'BOT' ? '' : r.status}</span>
          </li>
        ))}
      </ul>
      <p role="status" className="max-w-sm text-center text-sm text-fel-white-80" data-testid="br-net-line">{v.line}</p>
      {v.canStart && <button type="button" data-testid="br-start-now" onClick={(e) => { e.currentTarget.blur(); link.online.begin(); }} className={`${BTN} bg-fel-cyan text-black`}>START NOW</button>}
    </Cover>
  );
}

/** During the match: the one line, and whom you watch. */
export function OnlineHud({ v, watch, out, onNext }: { v: BrView; watch: string | null; out: number | null; onNext: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-12 z-10 flex flex-col items-center gap-2 pl-3 pr-[112px] sm:pr-3">
      {v.line && <p role="status" data-testid="br-net-line" className="rounded bg-fel-backdrop-70 px-3 py-1 text-center text-[12px] font-bold">{v.line}</p>}
      {watch && (
        <div className="pointer-events-auto flex items-center gap-3 rounded bg-fel-backdrop-70 py-1 pl-3 pr-1" data-testid="br-watch">
          <p className="text-[12px] font-bold">{out !== null ? `OUT · #${out} · ` : ''}WATCHING {watch}</p>
          <button type="button" onClick={(e) => { e.currentTarget.blur(); onNext(); }} className="min-h-[44px] rounded bg-fel-wash-15 px-4 text-[12px] font-bold">NEXT</button>
        </div>
      )}
    </div>
  );
}

/** The end screen's online half. */
export function OnlineEnding({ link, quick }: { link: BrLink; quick: boolean }) {
  const [e] = useState(() => brEnding(link));
  return (
    <>
      <p className="text-base font-bold" data-testid="br-winner">{e.winner} WON</p>
      <ol className="w-full max-w-xs space-y-1 text-left" aria-label="How everyone did" data-testid="br-standings">
        {e.rows.map((r) => <li key={r.name} className={`flex justify-between rounded px-3 py-1 text-sm ${r.you ? 'bg-fel-cyan/20' : 'bg-fel-wash-10'}`}><span className="font-bold">#{r.place} {r.name}{r.you ? ' (YOU)' : ''}</span><span>{r.kos} KO</span></li>)}
      </ol>
      <p className="text-[12px] text-fel-white-60">Online match · nothing found in a match carries out of it · no rewards</p>
      <WaysOut quick={quick} />
    </>
  );
}
