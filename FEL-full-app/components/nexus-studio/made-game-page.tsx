'use client';

// lane/made-mp (WORLD-LOCATIONS-SPEC §4e Stage B/C): an approved made game's page (/play/shared/[token], its made branch). It reads its
// netd seat from the link a portal's Join or Watch made (`?net=<room>&peer=<seat>`, lib/adventure/city/cityPresence.ts madeHrefs) when
// MADE_NET_SEAT is on and the app has a netd (NEXT_PUBLIC_NETD_URL); otherwise it is the game on this screen, with bots in the other
// seats. A Report button, as on a shared venue (the made game's door keeps the report path, NEXUS-ROADMAP §3.2).

import { useMemo } from 'react';
import { sanitizeModeDef } from '@/lib/nexus-studio/modeDef';
import { MadeGamePlay, type MadeNetSeat } from './made-game-play';

export function MadeGamePage({ def: raw, ver, title, maker, net, peer, netSeat }: {
  def: unknown; ver: number; title: string; maker: string; net: string | null; peer: string | null; netSeat: boolean;
}) {
  const def = useMemo(() => sanitizeModeDef(raw), [raw]);
  const seat: MadeNetSeat | null = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_NETD_URL;
    if (!netSeat || !url || !net || !peer || !/^[A-Za-z0-9_-]{1,64}$/.test(net) || !/^[A-Za-z0-9_-]{1,32}$/.test(peer)) return null;
    return { url, room: net, peer };
  }, [netSeat, net, peer]);
  if (!def) return null;
  return <MadeGamePlay def={def} ver={ver} title={title} maker={maker} net={seat} />;
}
