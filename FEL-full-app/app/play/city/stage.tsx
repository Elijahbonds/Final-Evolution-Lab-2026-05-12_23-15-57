'use client';

// /play/city — Lanternside, the city shell (lane/city-shell, phase C1), on the real ModeHarness: mounts MODES.city (the Venice hub
// grown into the city, lib/babylon/modes/CityMode) and starts it as soon as it is ready (a place, not a match). Over the scene:
//   * the place line (the district you are in) and the Map button (the city map with fast travel, and the quick menu of modes);
//   * the walk-up card: a Venice court (its games in one tap, back to the city after), the boat and the Lamplit Gate (Venice's own
//     doors, unchanged), the Stonerise gate (the story, its own route), the Map Stone (the map);
//   * the touch deck with the floating stick on a phone; the pause screen when the page was hidden.
// Venice's own page (/play/venice) is untouched: this page reuses its stores and helpers, never its component.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Map as MapIcon, Play, Sailboat } from 'lucide-react';
import { runMode, InputBus, type ModePhase } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { PausedLayer } from '@/components/games/paused-layer';
import { hubUi, sidewaysPanelClass } from '@/lib/adventure/venice/hubUi';
import { MODE_INFO } from '@/lib/game-data';
import { coastEntryHref } from '@/lib/adventure/coast/door';
import { PIER_SPOT_ID } from '@/lib/adventure/venice/coastDoor';
import { STORY_PLAY_LABEL, STORY_SPOT_ID, storyEntryHref } from '@/lib/adventure/venice/storyDoor';
import { useCardKeys } from '../venice/wayfinding';
import { CITY_DISTRICTS, MAP_STONE, STONERISE_SPOT_ID } from '@/lib/adventure/city/cityLayout';
import { cityHrefFor, cityLaunchChoices, cityNavigationHref, stoneriseEntryHref, writeCityReturn } from '@/lib/adventure/city/cityReturn';
import { cityUi } from '@/lib/adventure/city/cityUi';
import { CityMap } from './map';

const MODE_KEY = 'city';
const AGENT_MARK = 'fel-city-agent';

export function CityStage({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busRef = useRef<InputBus | null>(null);
  const [phase, setPhase] = useState<ModePhase>('loading');
  const [err, setErr] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const ui = useSyncExternalStore(hubUi.subscribe, hubUi.getSnapshot, hubUi.getSnapshot);
  const city = useSyncExternalStore(cityUi.subscribe, cityUi.getSnapshot, cityUi.getSnapshot);
  const [sideways, setSideways] = useState('');
  useEffect(() => { setSideways(sidewaysPanelClass()); }, []);
  useEffect(() => { try { setTouch(window.matchMedia('(pointer: coarse)').matches); } catch { setTouch(false); } }, []);
  // a probe's run (?agent=1): the walk seams (window.__VENICE__, window.__CITY__), loopback hosts only (lib/agentRunHooks)
  useEffect(() => {
    try {
      const probe = new URLSearchParams(window.location.search).get('agent') === '1' || sessionStorage.getItem(AGENT_MARK) === '1';
      if (probe) { sessionStorage.setItem(AGENT_MARK, '1'); void import('@/lib/agentRunHooks').then((m) => m.setAgentRunHooksAllowed(true)); }
    } catch { /* not a probe */ }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const def = MODES[MODE_KEY];
    if (!canvas) return;
    if (!def) { setErr('the city is not registered'); return; }
    const bus = new InputBus();
    busRef.current = bus;
    let stop: (() => void) | null = null;
    let disposed = false;
    runMode(def, {
      canvas,
      input: bus,
      onPhase: (p, d) => {
        if (disposed) return;
        setPhase(p);
        if (p === 'error') setErr(String(d));
        if (p === 'ready') setTimeout(() => { if (!disposed) bus.emit({ t: 'button', btn: 'START', pressed: true }); }, 50);
      },
      onHud: () => {},
      guest: !signedIn,
      resultSink: async () => {},   // the city posts no session: the games it opens post their own
    }).then((s) => { if (disposed) s(); else stop = s; })
      .catch((e) => { if (!disposed) setErr(String(e?.message ?? e)); });
    return () => { disposed = true; stop?.(); };
  }, [signedIn]);

  // M opens and closes the map (a keyboard player's quick menu)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'm' || e.key === 'M') setMapOpen((v) => !v);
      else if (e.key === 'Escape') setMapOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const spot = ui.spot;
  const boat = spot?.id === PIER_SPOT_ID;
  const lamplit = spot?.id === STORY_SPOT_ID;
  const stonerise = spot?.id === STONERISE_SPOT_ID;
  const stone = spot?.id === MAP_STONE.id;
  const choices = spot && !boat && !lamplit && !stonerise && !stone ? cityLaunchChoices(spot, MODE_INFO) : [];
  const cardUp = !!spot && phase === 'playing' && !mapOpen;
  const district = CITY_DISTRICTS.find((d) => d.id === city.district);

  // every door leaves a way back: the browser's Back lands beside the place (the page reads ?spot=)
  const markBack = (id: string) => { try { window.history.replaceState(window.history.state, '', cityHrefFor(id)); } catch { /* history is a convenience */ } };
  const play = (href: string | undefined = choices[0]?.href) => {
    if (!spot || !href) return;
    writeCityReturn(spot.id, href, Date.now());
    markBack(spot.id);
    router.push(cityNavigationHref(href, signedIn));
  };
  const takeBoat = () => { markBack(PIER_SPOT_ID); router.push(coastEntryHref(PIER_SPOT_ID)); };
  const enterLamplit = () => { markBack(STORY_SPOT_ID); router.push(storyEntryHref()); };
  const enterStonerise = () => { const href = stoneriseEntryHref(); writeCityReturn(STONERISE_SPOT_ID, href, Date.now()); markBack(STONERISE_SPOT_ID); router.push(href); };
  const primary = () => (boat ? takeBoat() : lamplit ? enterLamplit() : stonerise ? enterStonerise() : stone ? setMapOpen(true) : play());
  useCardKeys(cardUp ? busRef.current : null, cardUp, primary, null);

  const btn = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#facc15] px-4 text-base font-bold text-black';
  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none outline-none" aria-label="Lanternside: walk the city; step into a gold ring to play" tabIndex={0} />
      {err && <p role="alert" className="absolute inset-x-4 top-[4.25rem] rounded-lg bg-black/80 p-3 text-base">The city did not load. {err}</p>}
      {phase === 'loading' && !err && <p className="absolute inset-x-0 top-1/2 text-center text-base text-white/80">Heading into Lanternside…</p>}
      {phase === 'playing' && (
        <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
          {district && <p data-testid="city-place" aria-live="polite" className="hidden rounded-full bg-black/60 px-3 py-2 text-base font-bold sm:block">{district.name}</p>}
          <button type="button" data-testid="city-map-open" onClick={() => setMapOpen(true)} aria-label="Open the city map"
            className="inline-flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-full bg-black/60 px-3 text-base font-bold">
            <MapIcon aria-hidden className="h-5 w-5" /> Map{!touch && <span className="ml-1 rounded border border-white/30 px-1 text-xs" aria-hidden>M</span>}
          </button>
        </div>
      )}
      {cardUp && spot && (
        <div data-testid="city-walkup" className={`absolute inset-x-4 top-[4.25rem] z-10 mx-auto max-w-sm ${sideways} rounded-2xl border border-white/15 bg-black/75 p-3 backdrop-blur`}>
          <p className="text-base font-bold">{spot.label.replace('[PLACEHOLDER] ', '')}</p>
          <div className="mt-2 flex flex-col gap-2">
            {boat && <button type="button" data-testid="city-boat" onClick={takeBoat} className={btn}><Sailboat aria-hidden className="h-4 w-4" /> Take the boat to the coast</button>}
            {lamplit && <button type="button" data-testid="city-lamplit" onClick={enterLamplit} className={btn}><BookOpen aria-hidden className="h-4 w-4" /> {STORY_PLAY_LABEL}</button>}
            {stonerise && <button type="button" data-testid="city-stonerise" onClick={enterStonerise} className={btn}><BookOpen aria-hidden className="h-4 w-4" /> {STORY_PLAY_LABEL}</button>}
            {stone && <button type="button" data-testid="city-stone" onClick={() => setMapOpen(true)} className={btn}><MapIcon aria-hidden className="h-4 w-4" /> Open the city map</button>}
            {choices.map((c, i) => (
              <button key={c.mode} type="button" data-testid={i === 0 ? 'city-play' : `city-play-${c.mode}`} onClick={() => play(c.href)} className={btn}>
                <Play aria-hidden className="h-4 w-4" /> {signedIn ? `Play ${c.label}` : `Sign in to play ${c.label}`}
              </button>
            ))}
          </div>
        </div>
      )}
      {mapOpen && phase === 'playing' && <CityMap district={city.district} onClose={() => setMapOpen(false)} />}
      {touch && busRef.current && phase === 'playing' && !mapOpen && <TouchOverlay bus={busRef.current} modeId={MODE_KEY} visible />}
      {phase === 'paused' && !err && <PausedLayer onResume={() => busRef.current?.emit({ t: 'button', btn: 'START', pressed: true })} modeId={MODE_KEY} />}
    </div>
  );
}
