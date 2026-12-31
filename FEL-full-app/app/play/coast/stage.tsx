'use client';

// /play/coast — the Coast & Islands on the real ModeHarness (phases A and B). Mounts MODES.coast_zone and starts it as soon as it is
// ready (a place to walk, not a match: no START screen). Over the scene: the way back to Venice (the corner link, always), the creature
// log (its button in the other corner, its panel on a tap), a short note when a creature goes in the log, the boat's card when the
// player stands at the boat on the dock, the touch deck with the floating stick on a phone, and the party bar (the root layout's).

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { friendlyLoadError, logLoadError } from '@/lib/ui/friendlyErrors';
import { useRouter } from 'next/navigation';
import { BookOpen, Gem, Map as MapIcon, PawPrint, Play, ScrollText, Ship, X } from 'lucide-react';
import { runMode, InputBus, type ModePhase } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { showMovesOn } from '@/lib/babylon/adventure/host/showMovesOn';   // lane/open-fire (0 = jump and dash only, as before)
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { TravelHint, useTravelDeck } from '@/components/adventure/travel-deck';   // lane/travel (travel.flow, 0)
import { worldSeamsOn } from '@/lib/adventure/world/seam';
import { worldStage } from '@/lib/adventure/world/stage';
import { WorldMap } from '@/components/adventure/world-map';   // lane/travel (world.seams, ships 0)
import { stopAddress, type GoId } from '@/lib/adventure/world/worldMap';
import { cityStoryHref } from '@/lib/adventure/city/cityReturn';
import { cityUi } from '@/lib/adventure/city/cityUi';
import { STORY_SPOT_ID } from '@/lib/adventure/venice/storyDoor';
import { STORY_NAMES } from '@/lib/babylon/adventure/story/names';
import { sanctuaryCoastDoorOn, sanctuaryHrefFrom } from '@/lib/sanctuary/door';
import { noteDue, zoneUi } from '@/lib/adventure/coast/zoneUi';
import { logCount } from '@/lib/adventure/coast/creatureLog';
import { launchHref, writeReturn } from '@/lib/adventure/coast/spotReturn';
import { questById } from '@/lib/adventure/coast/zoneQuests';
import { CoastMiniMap } from './wayfinding';
import { CoastMagicBar } from './magic';   // lane/world-change
import type { SportSpot, Townsperson } from '@/lib/adventure/coast/zoneTown';
import { CoastHomeLayer, useCoastHome } from './home';   // lane/homes-cities (homes.coast, ships 0)
import { CoastEventPrompt } from './eventPrompt';   // quality pass 25 (coast.events, ships 0: draws nothing)
import { CoastGateCard } from '@/lib/sanctuary/CoastGateCard';   // lane/sanctuary-finish: the Sanctuary's gate sign card

/** How long the "new in your log" note stays up (ms). */
const NOTE_MS = 3500;

const MODE_KEY = 'coast_zone';
/** The probe mark Venice's page sets (app/play/venice/stage.tsx AGENT_MARK): the same tab's probe seam on the coast too. */
const AGENT_MARK = 'fel-venice-agent';

export function CoastStage({ signedIn, back }: { signedIn: boolean; back: string }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busRef = useRef<InputBus | null>(null);
  const [phase, setPhase] = useState<ModePhase>('loading');
  const travelDeck = useTravelDeck(showMovesOn());   // lane/travel
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { logLoadError('The coast', err); }, [err]);
  const [touch, setTouch] = useState(false);
  const ui = useSyncExternalStore(zoneUi.subscribe, zoneUi.getSnapshot, zoneUi.getSnapshot);
  const [logOpen, setLogOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);
  const [questNote, setQuestNote] = useState<typeof ui.questNote>(null);
  // The note's clock starts when the screen can show it (it renders only while playing), once per note. The beach net's quest
  // finishes in the zone's LOAD (the arrival back from the game), so a clock started then could run out before play began.
  const questShownAt = useRef(0);
  useEffect(() => {
    const n = ui.questNote;
    if (!noteDue(n, phase === 'playing', questShownAt.current)) return;
    questShownAt.current = n.at;
    setQuestNote(n);
    const t = setTimeout(() => setQuestNote(null), NOTE_MS);
    return () => { clearTimeout(t); setQuestNote(null); };
  }, [ui.questNote, phase]);
  // sea glass (coast.seaGlass): a short note each time a piece is picked up
  const [glassNote, setGlassNote] = useState<number | null>(null);
  const glassAt = ui.finds?.last?.at ?? 0, glassN = ui.finds?.last?.n ?? 0;
  useEffect(() => {
    if (!glassAt) return;
    setGlassNote(glassN);
    const t = setTimeout(() => setGlassNote(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [glassAt, glassN]);
  const [note, setNote] = useState<typeof ui.sighting>(null);
  useEffect(() => {
    if (!ui.sighting) return;
    setNote(ui.sighting);
    const t = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [ui.sighting]);

  useEffect(() => {
    try { setTouch(window.matchMedia('(pointer: coarse)').matches); } catch { setTouch(false); }
  }, []);
  // a probe's run (?agent=1, or a tab a Venice probe marked: the round trip Venice → coast → Venice by the app's own links):
  // the zone's walk seam (window.__COAST__). lib/agentRunHooks honours it on a loopback host only, as Venice's does.
  useEffect(() => {
    try {
      const probe = new URLSearchParams(window.location.search).get('agent') === '1' || sessionStorage.getItem(AGENT_MARK) === '1';
      if (!probe) return;
      sessionStorage.setItem(AGENT_MARK, '1');
      void Promise.all([import('@/lib/agentRunHooks'), import('@/lib/babylon/modes/CoastZoneMode')]).then(([h, m]) => {
        h.setAgentRunHooksAllowed(true);
        (window as unknown as { __COAST__?: unknown }).__COAST__ = { state: m.coastProbe, drive: m.coastProbeDrive, spot: () => zoneUi.getSnapshot().spot?.id ?? null };
      });
    } catch { /* not a probe */ }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const def = MODES[MODE_KEY];
    if (!canvas) return;
    if (!def) { setErr('the Coast is not registered'); return; }
    // lane/travel (world.seams, ships 0): the place lives on the lasting stage, so flying to the next one changes the page and not the picture
    if (worldSeamsOn()) {
      const stage = worldStage();
      busRef.current = stage.bus;
      return stage.attach('coast', canvas.parentElement!, canvas.nextSibling, {
        guest: !signedIn, onPhase: (p, d) => { setPhase(p); if (p === 'error') setErr(String(d)); }, go: (href) => router.push(href), warm: (href) => router.prefetch(href),
      });
    }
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
        // a place, not a match: walk in at once (next tick: the harness takes a press only once it is in 'ready')
        if (p === 'ready') setTimeout(() => { if (!disposed) bus.emit({ t: 'button', btn: 'START', pressed: true }); }, 50);
      },
      onHud: () => {},
      guest: !signedIn,
      resultSink: async () => {},   // the zone posts no session
    }).then((s) => { if (disposed) s(); else stop = s; })
      .catch((e) => { if (!disposed) setErr(String(e?.message ?? e)); });
    return () => { disposed = true; stop?.(); };
  }, [signedIn]);

  const spot = ui.spot, home = useCoastHome(signedIn);   // lane/homes-cities: `home` is all false with homes.coast 0
  const count = logCount(ui.log);
  const sport = spot?.kind === 'sport' ? (spot as SportSpot) : null;
  const person = spot?.kind === 'person' ? (spot as Townsperson) : null;
  const personQuest = person?.questId ? ui.quests.find((q) => q.id === person.questId) ?? null : null;
  const questsDone = ui.quests.filter((q) => q.state === 2).length, questsTaken = ui.quests.filter((q) => q.state >= 1).length;
  const playSport = () => { if (!sport) return; writeReturn(sport, Date.now()); router.push(launchHref(sport)); };
  // lane/travel (world.seams): the one map, on the same key as in the city (M)
  const oneMap = worldSeamsOn(), [mapOpen, setMapOpen] = useState(false);
  useEffect(() => {
    if (!oneMap) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'm' || e.key === 'M') { setLogOpen(false); setQuestsOpen(false); setMapOpen((v) => !v); } else if (e.key === 'Escape') setMapOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [oneMap]);
  const goPlace = (id: GoId) => {
    setMapOpen(false);
    if (id === 'sanctuary') { if (!worldStage().ferry('sanctuary')) router.push(sanctuaryHrefFrom('coast')); return; }
    if (id === 'story') { router.push(cityStoryHref(STORY_SPOT_ID)); return; }
    if (id === 'coast') return;
    // a stop in the city: the boat's haze, and you step out there; a Coast opened on its own goes by the page
    const stop = id.slice(5);
    if (worldStage().ferry('city')) cityUi.travel(stop); else router.push(stopAddress(stop));
  };
  const panelOpen = logOpen || questsOpen || mapOpen || home.building || home.card;
  // riding (coast.rideRule): the pad's D-pad down / the keyboard's 2 is the Adventure's mount button; this is the same press
  const pressRide = () => {
    const bus = busRef.current;
    if (!bus) return;
    bus.emit({ t: 'dpad', dir: 'down', pressed: true });
    setTimeout(() => bus.emit({ t: 'dpad', dir: 'down', pressed: false }), 80);
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none outline-none" aria-label="The Coast: walk the beach and the islands" tabIndex={0} />
      {/* the way back to Venice is the loader's (loader.tsx): on screen before this stage has loaded */}
      {/* LANG-PASS L1: a friendly line and a tap to try again; the raw error goes to the console only */}
      {err && <button type="button" role="alert" onClick={() => window.location.reload()} className="absolute inset-x-4 top-[7.25rem] rounded-lg bg-fel-backdrop-80 p-3 text-left text-base">{friendlyLoadError('The coast')}</button>}
      {phase === 'loading' && !err && <p className="absolute inset-x-0 top-1/2 text-center text-base text-fel-white-80">Sailing to the coast…</p>}
      {phase === 'playing' && !logOpen && !questsOpen && <CoastHomeLayer home={home} signedIn={signedIn} touch={touch} open={(href, game) => router.push(game && !signedIn ? `/login?next=${encodeURIComponent(href)}` : href)} />}{/* lane/homes-cities */}
      {phase === 'playing' && !home.building && ui.log.length > 0 && (
        <button type="button" data-testid="coast-log-open" onClick={() => { setQuestsOpen(false); setLogOpen(true); }} aria-label={`Creature log, ${count.seen} of ${count.total} found`}
          className="absolute right-3 top-3 z-10 inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold text-white">
          <BookOpen aria-hidden className="h-5 w-5" /> Log {count.seen}/{count.total}
        </button>
      )}
      {phase === 'playing' && !home.building && !home.card && ui.quests.length > 0 && (
        <button type="button" data-testid="coast-quests-open" onClick={() => { setLogOpen(false); setQuestsOpen(true); }} aria-label={`Quests, ${questsDone} of ${questsTaken} taken done`}
          className="absolute right-3 top-[3.75rem] z-10 inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold text-white">
          <ScrollText aria-hidden className="h-5 w-5" /> Quests {questsDone}/{questsTaken}
        </button>
      )}
      {phase === 'playing' && !panelOpen && !spot && !person && <CoastMiniMap quests={ui.quests} />}
      {phase === 'playing' && ui.finds && !panelOpen && (
        <p data-testid="coast-glass" aria-label={`Sea glass, ${ui.finds.found} of ${ui.finds.total} found`}
          className="absolute left-3 top-[7.25rem] max-[479px]:top-[3.75rem] z-10 inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold text-white">
          <Gem aria-hidden className="h-5 w-5 text-[#5eead4]" /> {ui.finds.found}/{ui.finds.total}
        </p>
      )}
      {glassNote !== null && ui.finds && !spot && !panelOpen && phase === 'playing' && (
        <p role="status" data-testid="coast-glass-note" className="absolute inset-x-4 top-[13.5rem] max-[479px]:top-[15.25rem] mx-auto max-w-sm rounded-2xl bg-fel-backdrop-75 p-3 text-center text-base text-white">
          {glassNote >= ui.finds.total ? <>You found <b>all {ui.finds.total}</b> pieces of sea glass!</> : <>Sea glass: <b>{glassNote} of {ui.finds.total}</b></>}
        </p>
      )}
      {ui.ride && !spot && phase === 'playing' && !panelOpen && (ui.ride === 'sea' ? (
        <p role="status" data-testid="coast-ride-sea" className="absolute right-3 top-[7rem] z-10 rounded-full bg-fel-backdrop-60 px-3 py-2 text-base font-bold text-white">Ride to shore to get off</p>
      ) : (
        <button type="button" data-testid="coast-ride" onClick={pressRide} aria-label={ui.ride === 'can' ? 'Ride your partner' : 'Get off your partner'}
          className="absolute right-3 top-[7rem] z-10 inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-full bg-fel-them px-3 text-base font-bold text-black">
          <PawPrint aria-hidden className="h-5 w-5" /> {ui.ride === 'can' ? 'Ride' : 'Get off'}
        </button>
      ))}
      {questNote && !spot && !panelOpen && phase === 'playing' && (
        <p role="status" data-testid="coast-quest-note" className="absolute inset-x-4 top-[17rem] mx-auto max-w-sm rounded-2xl bg-fel-backdrop-75 p-3 text-center text-base text-white">
          Quest done: <b>{questNote.title.replace('[PLACEHOLDER] ', '')}</b>
        </p>
      )}
      {oneMap && phase === 'playing' && !panelOpen && (
        <button type="button" data-testid="coast-map-open" onClick={() => setMapOpen(true)} aria-label="Open the map of every place"
          className="absolute right-[8.25rem] top-3 z-10 inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold text-white">
          <MapIcon aria-hidden className="h-5 w-5" /> <span className="max-[359px]:hidden">Map</span>{!touch && <span className="ml-1 rounded border border-fel-wire-30 px-1 text-xs" aria-hidden>M</span>}
        </button>
      )}
      {mapOpen && phase === 'playing' && <WorldMap here="coast" doors={{ sanctuary: sanctuaryCoastDoorOn(), story: STORY_NAMES.mode }} onGo={goPlace} onClose={() => setMapOpen(false)} />}
      {questsOpen && (
        <section role="dialog" aria-label="Quests" data-testid="coast-quests"
          className="absolute inset-x-4 top-[4.25rem] z-20 mx-auto max-h-[calc(100dvh-9rem)] max-w-sm overflow-y-auto rounded-2xl border border-fel-wire-15 bg-black/85 p-4 backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Quests</h2>
            <button type="button" data-testid="coast-quests-close" onClick={() => setQuestsOpen(false)} aria-label="Close the quests"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-fel-wash-10 text-white">
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1 text-base text-fel-white-80">{questsTaken ? `${questsDone} of ${questsTaken} done.` : 'Talk to the people in town to take a quest.'}</p>
          <ul className="mt-3 flex flex-col gap-2">
            {ui.quests.map((q) => (
              <li key={q.id} data-testid={`coast-quest-${q.id}`} className="rounded-xl bg-fel-wash-5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-bold">{q.state > 0 ? q.title.replace('[PLACEHOLDER] ', '') : 'Not taken yet'}</span>
                  {q.state > 0 && <span className="rounded-full bg-fel-them px-2 py-0.5 text-sm font-bold text-black">{q.state === 2 ? 'Done' : 'Taken'}</span>}
                </div>
                <p className="text-base text-fel-white-75">{q.state > 0 ? q.ask : 'Someone in town has a job for you.'}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {note && !spot && !panelOpen && phase === 'playing' && (
        <p role="status" data-testid="coast-log-note" className="absolute inset-x-4 top-[7.25rem] mx-auto max-w-sm rounded-2xl bg-fel-backdrop-75 p-3 text-center text-base text-white">
          {note.level === 2 ? 'You met' : 'New in your log:'} <b>{note.name.replace('[PLACEHOLDER] ', '')}</b>
        </p>
      )}
      {logOpen && (
        <section role="dialog" aria-label="Creature log" data-testid="coast-log"
          className="absolute inset-x-4 top-[4.25rem] z-20 mx-auto max-h-[calc(100dvh-9rem)] max-w-sm overflow-y-auto rounded-2xl border border-fel-wire-15 bg-black/85 p-4 backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">Creature log</h2>
            <button type="button" data-testid="coast-log-close" onClick={() => setLogOpen(false)} aria-label="Close the log"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-fel-wash-10 text-white">
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1 text-base text-fel-white-80">{count.seen} of {count.total} found, {count.met} met. Walk close to a creature to log it.</p>
          <ul className="mt-3 flex flex-col gap-2">
            {ui.log.map((e) => (
              <li key={e.id} data-testid={`coast-log-${e.id}`} className="rounded-xl bg-fel-wash-5 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-bold">{e.level > 0 ? e.name.replace('[PLACEHOLDER] ', '') : 'Not found yet'}</span>
                  {e.level > 0 && <span className="rounded-full bg-fel-them px-2 py-0.5 text-sm font-bold text-black">{e.level === 2 ? 'Met' : 'Seen'}</span>}
                </div>
                <p className="text-base text-fel-white-75">{e.where}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {sport && phase === 'playing' && !panelOpen && (
        <div data-testid="coast-sport" className="absolute inset-x-4 top-[7.25rem] mx-auto max-w-sm rounded-2xl border border-fel-wire-15 bg-fel-backdrop-75 p-3 backdrop-blur">
          <p className="text-base font-bold">{sport.label.replace('[PLACEHOLDER] ', '')}</p>
          {ui.played.includes(sport.id) && <p data-testid="coast-played" className="mt-0.5 text-base text-fel-white-80">You have played here.</p>}
          <button type="button" data-testid="coast-play" onClick={playSport}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black">
            <Play aria-hidden className="h-4 w-4" /> Play {sport.game}
          </button>
        </div>
      )}
      {person && phase === 'playing' && !panelOpen && (
        <div data-testid="coast-person" className="absolute inset-x-4 top-[7.25rem] mx-auto max-w-sm rounded-2xl border border-fel-wire-15 bg-fel-backdrop-75 p-3 backdrop-blur">
          <p className="text-base font-bold">{person.name.replace('[PLACEHOLDER] ', '')}</p>
          <p className="mt-1 text-base text-fel-white-85">{personQuest?.state === 2 ? questById(personQuest.id)?.thanks : personQuest?.state === 1 ? personQuest.ask : person.hello}</p>
          {personQuest && personQuest.state === 0 && (
            <button type="button" data-testid="coast-take-quest" onClick={() => zoneUi.takeQuest(personQuest.id)}
              className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black">
              <ScrollText aria-hidden className="h-4 w-4" /> Take the quest
            </button>
          )}
        </div>
      )}
      {spot?.kind === 'venice' && phase === 'playing' && !panelOpen && (
        <div data-testid="coast-boat" className="absolute inset-x-4 top-[7.25rem] mx-auto max-w-sm rounded-2xl border border-fel-wire-15 bg-fel-backdrop-75 p-3 backdrop-blur">
          <p className="text-base font-bold">{spot.label.replace('[PLACEHOLDER] ', '')}</p>
          <button type="button" data-testid="coast-to-venice" onClick={() => { if (!(worldSeamsOn() && worldStage().ferry('city'))) router.push(back); }}
            className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black">
            <Ship aria-hidden className="h-4 w-4" /> Back to Venice
          </button>
        </div>
      )}
      {/* lane/sanctuary-finish (sanctuary.coastDoorOn): at the Sanctuary's gate sign by the Landing, its card (none with the switch off) */}
      <CoastGateCard show={phase === 'playing' && !panelOpen && !spot} />
      {/* lane/world-change (world.change): the spells the Coast lends you (nothing with the switch off) */}
      {phase === 'playing' && !panelOpen && <CoastMagicBar touch={touch} />}
      <CoastEventPrompt on={phase === 'playing' && !panelOpen && !spot} />{/* quality pass 25 */}
      {touch && busRef.current && phase === 'playing' && !mapOpen && !home.building && <TouchOverlay bus={busRef.current} modeId={showMovesOn() ? 'adventure' : MODE_KEY} visible overrides={travelDeck} />}
      {phase === 'playing' && !panelOpen && !spot && !person && <TravelHint press={(d) => busRef.current?.emit({ t: 'button', btn: 'R1', pressed: d })} below on={busRef.current?.gamepadActive ? 'pad' : touch ? 'touch' : 'keys'} />}{/* lane/travel */}
    </div>
  );
}
