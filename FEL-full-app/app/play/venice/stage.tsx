'use client';

// /play/venice — the Venice hub on the real ModeHarness (VENICE V1). Mounts MODES.venice_hub and starts it as soon as it is
// ready (a place to walk, not a match: no START screen). Over the scene: the walk-up card when the player stands at a court
// (its game in one tap, and "Play with your party" for the party's host on the two courts with a party seat), the touch deck
// with the floating stick on a phone, and the party bar (the root layout's, on every page). Nothing else on screen.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { friendlyLoadError, logLoadError } from '@/lib/ui/friendlyErrors';
import { useRouter } from 'next/navigation';
import { BookOpen, Play, Sailboat, Users } from 'lucide-react';
import { runMode, InputBus, type ModePhase } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { showMovesOn } from '@/lib/babylon/adventure/host/showMovesOn';   // lane/open-fire (0 = jump and dash only, as before)
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { PausedLayer } from '@/components/games/paused-layer';
import { hubUi, sidewaysPanelClass, wayfindingOn } from '@/lib/adventure/venice/hubUi';
import { hubHrefFor, launchChoices, launchNavigationHref, PARTY_MODE_FOR_SPOT, veniceActivity, writeReturn, writeReturnForHref } from '@/lib/adventure/venice/hubReturn';
import { MODE_INFO } from '@/lib/game-data';
import { partyClient } from '@/lib/party/social/client';
import { isHost } from '@/lib/party/social/state';
import { FirstVisitHint, MiniMap, useCardKeys, useFirstVisitHint } from './wayfinding';
import { coastEntryHref } from '@/lib/adventure/coast/door';
import { PIER_SPOT_ID, VENICE_COAST_DOOR } from '@/lib/adventure/venice/coastDoor';
import { feel } from '@/lib/feel-panel/feel';
import { STORY_PLAY_LABEL, STORY_SPOT_ID, VENICE_STORY_DOOR, storyEntryHref } from '@/lib/adventure/venice/storyDoor';

const MODE_KEY = 'venice_hub';
const AGENT_MARK = 'fel-venice-agent';

export function VeniceStage({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busRef = useRef<InputBus | null>(null);
  const [phase, setPhase] = useState<ModePhase>('loading');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { logLoadError('Venice', err); }, [err]);
  const [touch, setTouch] = useState(false);
  const ui = useSyncExternalStore(hubUi.subscribe, hubUi.getSnapshot, hubUi.getSnapshot);
  const party = useSyncExternalStore(partyClient().subscribe, partyClient().getState, partyClient().getState);

  useEffect(() => { try { setTouch(window.matchMedia('(pointer: coarse)').matches); } catch { setTouch(false); } }, []);
  // phase 9 (venue.veniceWayfinding): the hint, the mini-map and the card's keys; read once on the client (0 = V1)
  const [wayfinding, setWayfinding] = useState(false);
  useEffect(() => { setWayfinding(wayfindingOn()); }, []);
  // the boat to the coast (venue.coastDoor), read once on the client like the wayfinding
  const [boatOn, setBoatOn] = useState(false);
  useEffect(() => { setBoatOn(feel('venue.coastDoor', VENICE_COAST_DOOR) >= 0.5); }, []);
  // lane/venice-arrival (venue.veniceSidewaysPanels): on a sideways phone the card sits in the top-left column, not over the player
  const [sideways, setSideways] = useState('');
  useEffect(() => { setSideways(sidewaysPanelClass()); }, []);
  // lane/story: the story gate (venue.storyDoor), read once on the client like the boat
  const [storyOn, setStoryOn] = useState(false);
  useEffect(() => { setStoryOn(feel('venue.storyDoor', VENICE_STORY_DOOR) >= 0.5); }, []);
  // a probe's run (?agent=1): the hub's walk seam (window.__VENICE__). lib/agentRunHooks honours it on a loopback host only.
  // The mark lasts the tab (sessionStorage), so a probe that goes hub → game → hub by the app's own links finds the seam again
  // (a game's session start resets the hook flag, and the way back carries no ?agent=1). Still loopback-only.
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
    if (!def) { setErr('the Venice hub is not registered'); return; }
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
      resultSink: async () => {},   // the hub posts no session: the games it opens post their own
    }).then((s) => { if (disposed) s(); else stop = s; })
      .catch((e) => { if (!disposed) setErr(String(e?.message ?? e)); });
    return () => { disposed = true; stop?.(); };
  }, [signedIn]);

  const spot = ui.spot;
  // the boat to the coast (venue.coastDoor): the pier end's card takes the boat instead of opening a game
  const boat = spot?.id === PIER_SPOT_ID;
  // lane/story: the story gate's card opens the Adventure's story (venue.storyDoor)
  const gate = spot?.id === STORY_SPOT_ID;
  const choices = spot && !boat && !gate ? launchChoices(spot, MODE_INFO) : [];
  const partyMode = spot ? PARTY_MODE_FOR_SPOT[spot.id] : undefined;
  const crowd = party.members.filter((m) => m.connected).length;
  const canPartyStart = !!partyMode && isHost(party) && crowd >= 2;
  const cardUp = !!spot && phase === 'playing';
  const [hint, dismissHint] = useFirstVisitHint(wayfinding && phase === 'playing', cardUp);

  const play = (href: string | undefined = choices[0]?.href) => {
    if (!spot || !href) return;
    // a court can offer more than one game (Court 3: Flight Night or Prove It; Court 4: Downtown or Game Night): the mark keeps
    // the page actually opened, so the end screen's way back still finds this court (cursor #616 / #620)
    writeReturnForHref(spot, href, Date.now());
    // the browser's Back from the game lands beside this court too (the hub reads ?spot=)
    try { window.history.replaceState(window.history.state, '', hubHrefFor(spot.id)); } catch { /* history is a convenience */ }
    router.push(launchNavigationHref(href, signedIn));
  };
  const takeBoat = () => {
    // the browser's Back from the coast lands at the boat too (the hub reads ?spot=), as a court's game does
    try { window.history.replaceState(window.history.state, '', hubHrefFor(PIER_SPOT_ID)); } catch { /* history is a convenience */ }
    router.push(coastEntryHref(PIER_SPOT_ID));
  };
  const enterStory = () => {
    // the browser's Back from the story lands at the gate too (the hub reads ?spot=), as the boat does
    try { window.history.replaceState(window.history.state, '', hubHrefFor(STORY_SPOT_ID)); } catch { /* history is a convenience */ }
    router.push(storyEntryHref());
  };
  const playParty = () => {
    if (!spot || !partyMode) return;
    writeReturn(spot, Date.now());
    try { window.history.replaceState(window.history.state, '', hubHrefFor(spot.id)); } catch { /* history is a convenience */ }
    // every member comes back here: the host's activity names the court before the start offer goes out (hubReturn, phase 2)
    const c = partyClient();
    c.setActivity(veniceActivity(spot.id));
    c.startTogether(partyMode);
  };
  useCardKeys(wayfinding ? busRef.current : null, wayfinding && cardUp, () => (boat ? takeBoat() : gate ? enterStory() : play()), canPartyStart ? playParty : null);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none outline-none" aria-label="Venice Beach: walk to a court to play" tabIndex={0} />
      {/* the way back is the loader's (loader.tsx): in the server's HTML from the first paint, not after this chunk loads */}
      {/* LANG-PASS L1: a friendly line and a tap to try again; the raw error goes to the console only */}
      {err && <button type="button" role="alert" onClick={() => window.location.reload()} className="absolute inset-x-4 top-[4.25rem] rounded-lg bg-fel-backdrop-80 p-3 text-left text-base">{friendlyLoadError('Venice')}</button>}
      {phase === 'loading' && !err && <p className="absolute inset-x-0 top-1/2 text-center text-base text-fel-white-80">Heading to the courts…</p>}
      {wayfinding && phase === 'playing' && <MiniMap active={spot?.id ?? null} boat={boatOn} story={storyOn} />}
      {hint && !cardUp && <FirstVisitHint onDismiss={dismissHint} touch={touch} />}
      {cardUp && (
        <div data-testid="venice-walkup" className={`absolute inset-x-4 ${wayfinding ? 'top-[9.25rem]' : 'top-[4.25rem]'} mx-auto max-w-sm ${sideways} rounded-2xl border border-fel-wire-15 bg-fel-backdrop-75 p-3 backdrop-blur`}>
          <p className="text-base font-bold">{spot.label.replace('[PLACEHOLDER] ', '')}</p>
          <div className="mt-2 flex flex-col gap-2">
            {boat && (
              <button type="button" data-testid="venice-boat" onClick={takeBoat}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black">
                <Sailboat aria-hidden className="h-4 w-4" /> Take the boat to the coast
                {wayfinding && !touch && <span className="ml-1 rounded border border-black/30 px-1 text-xs font-bold" aria-hidden>Enter · X</span>}
              </button>
            )}
            {gate && (
              <button type="button" data-testid="venice-story" onClick={enterStory}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black">
                <BookOpen aria-hidden className="h-4 w-4" /> {STORY_PLAY_LABEL}
                {wayfinding && !touch && <span className="ml-1 rounded border border-black/30 px-1 text-xs font-bold" aria-hidden>Enter · X</span>}
              </button>
            )}
            {choices.map((choice, index) => (
              <button key={choice.mode} type="button" data-testid={index === 0 ? 'venice-play' : `venice-play-${choice.mode}`} onClick={() => play(choice.href)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black">
                <Play aria-hidden className="h-4 w-4" /> {signedIn ? `Play ${choice.label}` : `Sign in to play ${choice.label}`}
                {index === 0 && wayfinding && !touch && <span className="ml-1 rounded border border-black/30 px-1 text-xs font-bold" aria-hidden>Enter · X</span>}
              </button>
            ))}
            {canPartyStart && (
              <button type="button" data-testid="venice-party" onClick={playParty}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-fel-wire-25 px-4 text-base font-bold text-white">
                <Users aria-hidden className="h-4 w-4" /> Play with your party
                {wayfinding && !touch && <span className="ml-1 rounded border border-fel-wire-30 px-1 text-xs font-bold" aria-hidden>Y</span>}
              </button>
            )}
          </div>
        </div>
      )}
      {touch && busRef.current && phase === 'playing' && <TouchOverlay bus={busRef.current} modeId={showMovesOn() ? 'adventure' : MODE_KEY} visible />}
      {/* lane/venice-arrival: a hidden page (a phone switched to another app) pauses the hub (ModeHarness onHidden), and the touch deck
          goes with 'playing' — the hub had no pause screen, so a phone came back to a frozen park with no controls. The one pause screen
          every game shows; its tap is a real press, which resumes (ModeHarness). */}
      {phase === 'paused' && !err && <PausedLayer onResume={() => busRef.current?.emit({ t: 'button', btn: 'START', pressed: true })} modeId={MODE_KEY} />}
    </div>
  );
}
