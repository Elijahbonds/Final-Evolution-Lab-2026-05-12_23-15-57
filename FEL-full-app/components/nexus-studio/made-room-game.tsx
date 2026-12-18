'use client';

// lane/made-mp (WORLD-LOCATIONS-SPEC §4e Stage A): a player-made game on the party room's TV. The host match runs here (the test pad
// with every seat a pad: lib/nexus-studio/testPad.ts); each phone or pad drives its seat through lib/party/madeRoom.ts. Ends with the
// room's results card (onEnd), practice only: the result carries no session and the room posts nothing.

import { useEffect, useRef, useState } from 'react';
import type { GameProps } from '@/components/games/game-shell';
import { madeRoom } from '@/lib/party/madeRoom';
import { takeSeat } from '@/lib/controller-link/modeBridge';
import { createTestPad, type SeatInput } from '@/lib/nexus-studio/testPad';
import { viewOfMatch, type MadeView } from '@/lib/nexus-studio/madeSync';
import { MadeGameBoard } from './made-game-board';

export default function MadeRoomGame({ onEnd }: GameProps) {
  const cur = madeRoom.current();
  const [view, setView] = useState<MadeView | null>(null);
  const ended = useRef(false);
  useEffect(() => {
    if (!cur) return undefined;
    const def = cur.game.def;
    const run = createTestPad(def, Date.now() % 100000, { pads: cur.seats, seats: cur.seats, bots: false });
    let raf = 0, last = performance.now();
    const t0 = last;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      const input = new Map<number, SeatInput>();
      for (let s = 0; s < cur.seats; s++) input.set(s, takeSeat(madeRoom.pad(s)));
      const snap = run.step(dt, input);
      const r = run.result();
      setView(viewOfMatch(snap, def, r?.reason ?? null, r ? { winners: r.winners, winnerTeam: r.winnerTeam } : null));
      if (r && !ended.current) {
        ended.current = true;
        const top = Math.max(0, ...r.standings.map((s) => s.score));
        const who = r.winners.map((s) => cur.labels[s] ?? `P${s + 1}`).join(' & ');
        setTimeout(() => onEnd({ score: top, won: r.winners.length > 0, duration: (t - t0) / 1000, headline: who ? `${who} win${r.winners.length === 1 ? 's' : ''}` : 'Round over', outcome: 'practice' }), 2500);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [cur, onEnd]);
  if (!cur) return null;
  return (
    <div className="absolute inset-0" data-testid="made-room-game">
      <MadeGameBoard def={cur.game.def} view={view} mine={Array.from({ length: cur.seats }, (_, i) => i)} labels={cur.labels} />
    </div>
  );
}
