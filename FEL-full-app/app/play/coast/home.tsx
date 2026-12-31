'use client';

// /play/coast — lane/homes-cities (homes.coast, ships 0 = nothing of this is drawn): your second home's cards and its build tool, the same ones as in the
// city (app/play/city/homeLayer.tsx). While it is not yours yet (homes.unlocks 1), standing on its ground says what earns it.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { HomeBuildLayer, HomeCardBody, HomeChip, useHomes } from '@/app/play/city/homeLayer';
import { USES } from '@/lib/homes/uses';
import { COAST_PLOT } from '@/lib/homes/coastPlot';
import { homesCoastOn, homesUnlocksOn } from '@/lib/homes/knobs';
import { mayHave } from '@/lib/homes/unlocks';
import { homeUi } from '@/lib/homes/ui';
import { zonePos } from '@/lib/adventure/coast/zoneWayfinding';
import { readDeviceStory } from '@/lib/worldLife/worlds';

export interface CoastHomeUi { on: boolean; build: boolean; building: boolean; card: boolean; indoors: boolean; seated: boolean }
export function useCoastHome(signedIn: boolean): CoastHomeUi {
  const [coast, setCoast] = useState(false); useEffect(() => { setCoast(homesCoastOn()); }, []);
  const h = useHomes(signedIn, false), ui = useSyncExternalStore(homeUi.subscribe, homeUi.getSnapshot, homeUi.getSnapshot), on = coast && h.on;
  return { on, build: on && h.build, building: on && h.building, card: on && !h.building && !!ui.useAt, indoors: h.indoors, seated: on && h.seated };
}
export function CoastHomeLayer({ home, signedIn, touch, open }: { home: CoastHomeUi; signedIn: boolean; touch: boolean; open: (href: string, game: boolean) => void }) {
  const ui = useSyncExternalStore(homeUi.subscribe, homeUi.getSnapshot, homeUi.getSnapshot), pos = useSyncExternalStore(zonePos.subscribe, zonePos.getSnapshot, zonePos.getSnapshot);
  if (!home.on) return null;
  if (home.building) return <HomeBuildLayer account={false} />;
  if (!ui.ready) {
    const here = pos && COAST_PLOT.protects(pos.x, pos.z), need = here ? mayHave('coast', { flags: readDeviceStory()?.flags ?? null, weeks: homeUi.weeks }, homesUnlocksOn(), false) : null;
    return need && !need.open ? <p role="status" data-testid="coast-home-locked" className="absolute inset-x-4 top-[7.25rem] z-10 mx-auto max-w-sm rounded-2xl bg-fel-backdrop-75 p-3 text-center text-base text-white">{need.line}</p> : null;
  }
  const use = ui.useAt ? USES[ui.useAt] : null;
  return (
    <>
      {ui.at && !use && <div className="absolute inset-x-0 top-3 z-10 flex justify-center"><HomeChip build={home.build} /></div>}
      {use && (
        <section data-testid="coast-home-card" aria-label={ui.live?.name ?? use.title} className={`absolute inset-x-4 z-10 mx-auto flex max-w-sm gap-2 rounded-2xl border border-fel-wire-15 bg-fel-backdrop-75 p-3 backdrop-blur ${ui.live?.seated ? `${touch ? 'bottom-[14.75rem] landscape:bottom-2' : 'bottom-6'} items-center justify-between` : 'top-[4.25rem] flex-col'}`}>
          <p className="text-base font-bold text-white">{ui.live?.name ?? use.title}</p>
          <HomeCardBody inside={home.indoors} build={home.build} signedIn={signedIn} onOpen={open} />
        </section>
      )}
    </>
  );
}
