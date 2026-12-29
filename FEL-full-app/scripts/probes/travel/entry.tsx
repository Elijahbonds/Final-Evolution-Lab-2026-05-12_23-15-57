// lane/travel: the city or the coast as the page mounts it (the REAL mode through runMode, no Next), with the page's own touch deck and hint line
// over it, for film.mjs. Bundled by ../hoops-gap/build.mjs with ENTRY=../travel/entry.tsx. ?feel={..} sets knobs, ?touch=1 draws the deck.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { runMode, InputBus } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { TravelHint, useTravelDeck } from '@/components/adventure/travel-deck';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
import { travelUi } from '@/lib/adventure/travel/travel';
import { cityLifeTwoPlan } from '@/lib/adventure/city/cityLifeTwo';
import { cityDoorsLive } from '@/lib/adventure/city/cityLife';
import { cityDoorsOn } from '@/lib/adventure/city/cityUi';
import { withLifeDrained } from '@/lib/adventure/city/cityLifePlaces';
import { clearAt } from '@/lib/adventure/city/cityServices';
import { cityRamps } from '@/lib/adventure/travel/cityRamps';
import { citySpots } from '@/lib/babylon/modes/CityMode';

const W = window as unknown as Record<string, unknown> & { __phase?: string };
const q = new URLSearchParams(window.location.search);
setAgentRunHooksAllowed(true);
W.React = React;   // esbuild's classic JSX: the page's components import no React of their own
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
const bus = new InputBus();
W.__bus = bus; W.__rideUi = rideUi; W.__travelUi = travelUi;
/** The kickers by the rule the mode uses (the "today" side has none, so the film knows where they would stand). */
W.__ramps = () => {
  const doors = withLifeDrained(cityDoorsLive(cityDoorsOn()));
  const clear = (x: number, z: number) => clearAt(x, z, doors);
  const p = cityLifeTwoPlan({ doors, routineDoors: [], rings: citySpots(doors).map((s) => s.at), clear });
  return cityRamps(p.racks, clear, [...citySpots(doors), ...p.spots].map((s) => s.at));
};

function Page({ mode }: { mode: string }) {
  const [phase, setPhase] = useState('loading');
  const deck = useTravelDeck();
  useEffect(() => {
    void runMode(MODES[mode], {
      canvas: document.getElementById('c') as HTMLCanvasElement, location: readCourtLocation(), input: bus, guest: true,
      onPhase: (ph: string, d?: unknown) => { W.__phase = ph; setPhase(ph); if (ph === 'error') W.__err = String(d); },
      onHud: () => {}, resultSink: async () => {},
    } as never).catch((e) => { W.__err = String(e); });
  }, [mode]);
  if (phase !== 'playing') return null;
  return q.get('touch') ? <><TouchOverlay bus={bus} modeId={mode} visible overrides={deck} /><TravelHint on="touch" /></> : <TravelHint on="keys" />;
}
const el = document.createElement('div');
el.style.cssText = 'position:fixed;inset:0;color:#fff';
document.body.appendChild(el);
createRoot(el).render(<Page mode={q.get('mode') ?? 'city'} />);
