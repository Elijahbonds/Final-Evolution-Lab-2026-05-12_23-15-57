'use client';

// /play/city — lane/homes-cities (homes.visits, ships 0 = nothing of this is made, sent or drawn): your door and your party's doors.
// At your plot: one button opens your door to your party; a member's open door is one tap, and theirs to close. Every word is the page's own.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { DoorOpen, House } from 'lucide-react';
import { homesVisitsOn } from '@/lib/homes/knobs';
import { loadHome } from '@/lib/homes/save';
import { homeUi } from '@/lib/homes/ui';
import { HomeVisits, type VisitState } from '@/lib/homes/visits';
import { partyClient } from '@/lib/party/social/client';

const NONE: VisitState = { can: false, open: false, doors: [], asking: null, at: null, said: null };
const never = (): (() => void) => () => { /* nothing to hear */ };
const BTN = 'pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-sm font-bold';

export function HomeVisitBar({ homes, show }: { homes: boolean; /** nothing else is in the way (the door stays as it is while this is hidden) */ show: boolean }) {
  const [v, setV] = useState<HomeVisits | null>(null);
  useEffect(() => {
    if (!homes || !homesVisitsOn()) return;
    const one = new HomeVisits(partyClient(), () => loadHome().home, (doc) => homeUi.ask({ do: 'visit', doc })), h = setInterval(() => one.tick(), 1000);
    setV(one);
    return () => { clearInterval(h); one.dispose(); setV(null); };
  }, [homes]);
  const s = useSyncExternalStore(v?.subscribe ?? never, v?.getSnapshot ?? (() => NONE), () => NONE), ui = useSyncExternalStore(homeUi.subscribe, homeUi.getSnapshot, homeUi.getSnapshot);
  if (!v || !show || !s.can || ui.building || (!ui.at && !s.at)) return null;
  return (
    <div data-testid="home-visits" className="pointer-events-none flex flex-wrap items-center gap-2">
      {s.at ? <>
        <p className="rounded-full bg-fel-backdrop-75 px-4 py-2 text-sm font-bold text-white">{`You are at ${s.at.name}’s home`}</p>
        <button type="button" data-testid="home-visit-leave" onClick={() => v.leave()} className={`${BTN} bg-fel-them text-black`}><House aria-hidden className="h-4 w-4" /> Back to your home</button>
      </> : <>
        <button type="button" data-testid="home-door-party" aria-pressed={s.open} onClick={() => v.setOpen(!s.open)} className={`${BTN} ${s.open ? 'bg-fel-them text-black' : 'bg-fel-backdrop-75 text-white'}`}><DoorOpen aria-hidden className="h-4 w-4" /> {s.open ? 'Your door is open to your party' : 'Open your door to your party'}</button>
        {s.doors.map((d) => <button key={d.peer} type="button" data-testid="home-visit" disabled={!!s.asking} onClick={() => v.see(d.peer)} className={`${BTN} bg-fel-backdrop-75 text-white disabled:opacity-60`}>{s.asking === d.peer ? 'Knocking' : `Visit ${d.name}’s home`}</button>)}
      </>}
      {s.said && <p role="status" className="rounded-full bg-fel-backdrop-75 px-4 py-2 text-sm font-bold text-white">{s.said}</p>}
    </div>
  );
}
