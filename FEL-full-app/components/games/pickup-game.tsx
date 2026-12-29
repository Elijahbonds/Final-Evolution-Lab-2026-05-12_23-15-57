'use client';
// PICKUP GAMES (lane/hoops-online, 2026-12-08): the start card's "FIND A PICKUP GAME" for 1v1 and 3v3 — netd's quick-match queue
// (lib/net/quickMatch.ts). Drawn only with `net.quickMatch` on (it ships OFF) and a netd configured; verified adults only (netd checks).
import React, { useEffect, useRef, useState } from 'react';
import { QuickMatchClient, netQuickMatch, quickHref, quickRefusalLine, quickSocketUrl, type QuickStatus } from '@/lib/net/quickMatch';

export function PickupGameOffer({ modeId }: { modeId: 'onevone' | 'threevthree' | 'adventure_br' }) {
  const [shown, setShown] = useState(false);
  const [status, setStatus] = useState<QuickStatus>({ kind: 'idle' });
  const client = useRef<QuickMatchClient | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setShown(netQuickMatch() && !!quickSocketUrl() && !q.has('net') && !q.has('cup') && !q.has('sbs'));
    return () => client.current?.cancel();
  }, []);
  useEffect(() => {
    if (status.kind !== 'matched') return;
    // the room's first page runs the game (netd: first in holds it), so the h… seat goes now and everyone else a beat later
    const t = setTimeout(() => window.location.assign(quickHref(status.match)), status.match.seat && !status.match.seat.startsWith('h') ? 400 : 0);
    return () => clearTimeout(t);
  }, [status]);
  if (!shown) return null;
  const go = () => { client.current ??= new QuickMatchClient(setStatus); void client.current.find(modeId); };
  const line = status.kind === 'connecting' ? 'Joining the queue…'
    : status.kind === 'waiting' ? `${status.waiting} waiting${status.fillInMs !== null ? ` · bots fill the rest in ${Math.ceil(status.fillInMs / 1000)} s` : ''}`
      : status.kind === 'matched' ? (status.match.room ? `Found it — ${status.match.bots ? `${status.match.bots} bots fill the rest` : 'a full court'}` : 'Nobody else is around — you are on against the bots')
        : status.kind === 'refused' ? quickRefusalLine(status.reason)
          : status.kind === 'outdated' ? 'Pickup games need a server update.'
            : status.kind === 'error' ? "Can't reach the game server right now." : '';
  const searching = status.kind === 'connecting' || status.kind === 'waiting';
  return (
    <div className="mt-3 flex flex-col items-center gap-1" data-pickup-offer={modeId}>
      <button type="button" onClick={searching ? () => client.current?.cancel() : go}
        className="rounded-full border border-[#22d3ee] px-3 py-1 text-[12px] font-black tracking-wider text-fel-white-85 hover:bg-fel-wash-10">
        {searching ? 'STOP LOOKING' : 'FIND A PICKUP GAME'}
      </button>
      {line ? <p className="max-w-[22rem] text-center text-[12px] text-fel-white-60" data-pickup-line>{line}</p> : null}
    </div>
  );
}
