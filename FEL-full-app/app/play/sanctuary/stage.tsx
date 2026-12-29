'use client';

// /play/sanctuary — the partner's home garden on the real ModeHarness (slices 1–2, docs/SANCTUARY-PLAN.md). Mounts MODES.sanctuary and
// walks in at once (a place, not a match). Over the garden: the way out (the loader's corner link), the fruit you carry, the card of the
// creature you are next to (its name, mood, hearts and fullness, and Pet / Play / Feed, plus Follow me for your partner), a short note
// after a care press, the partner picker for a player who has none yet, and the touch deck on a phone.
// Keys on a keyboard: E pet, Q play, 1 2 3 feed the red, blue or gold fruit, F follow me.
// lane/sanctuary-finish (slice 5, sanctuary.exhibitionsOn): your partner's card starts a Garden run [PLACEHOLDER]; a banner while it runs,
// the finish order after (a win: a ribbon on the partner card, and nothing else).

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { Dumbbell, Flag, Footprints, Heart, IdCard, Map as MapIcon, PawPrint, Sparkles, X } from 'lucide-react';
import { runMode, InputBus, type ModePhase } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { worldSeamsOn } from '@/lib/adventure/world/seam';   // lane/travel
import { worldStage } from '@/lib/adventure/world/stage';
import { WorldMap } from '@/components/adventure/world-map';
import { NO_TRAVEL, travelUi } from '@/lib/adventure/travel/travel';
import { useTravelDeck } from '@/components/adventure/travel-deck';
import { STORY_NAMES } from '@/lib/babylon/adventure/story/names';
import { goFromGarden, type GoId } from '@/lib/adventure/world/worldMap';
import { sailTo } from '@/lib/adventure/world/sail';
import { cityUi } from '@/lib/adventure/city/cityUi';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { sanctuaryUi, type CareNote, type RaceView } from '@/lib/sanctuary/ui';
import { RACE_LABEL } from '@/lib/sanctuary/exhibition';
import { LookPicker } from '@/lib/sanctuary/LookPicker';
import { RebirthPanel } from '@/lib/sanctuary/RebirthPanel';
import { MOOD_LABEL, HEARTS_MAX } from '@/lib/sanctuary/care';
import { FRUIT_COLOR, FRUIT_KINDS, FRUIT_LABEL, type FruitKind } from '@/lib/sanctuary/layout';
import { PartnerPicker } from '@/components/adventure/PartnerPicker';
import { loadStorySave, savePartnerPick, type PartnerPick, type Who } from '@/lib/babylon/adventure/story/party';
import { partnerSlotChoices } from '@/lib/babylon/adventure/partner/identity';
import { readLocalLook } from '@/lib/creator/localLook';
import { trainedWithText, trainedWithUi, type TrainedWith } from '@/lib/sanctuary/trainDay';   // lane/rewards-c (R4)
import { sanctuaryHintBottom } from '@/lib/ui/sanctuaryHint';   // lane/fel-quality-phase1 T1.3 (ui.sanctuaryHintLift, ships 0 = as before)

const MODE_KEY = 'sanctuary';
const NOTE_MS = 2200;
/** lane/rewards-c (R4): how long the "trained with you" line shows after the partner's training day lands. (new) */
const TRAINED_MS = 4000;
const bare = (t: string) => t.replace(/\[PLACEHOLDER\] /g, ''); // LANG-PASS B23: every marker, not only the first (a name and its line both carry one)

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/** lane/sanctuary-finish (slice 5, sanctuary.exhibitionsOn): the Garden run's one-line banner while it is on. */
function raceLine(r: RaceView): string {
  const label = bare(RACE_LABEL);
  if (r.phase === 'gather') return `${label}: to the start line`;
  if (r.phase === 'count') return `${label}: ${r.count}`;
  const lead = r.order[0], mine = r.order.findIndex((o) => o.partner);
  return `${lead ? `${lead.name} leads` : label}${mine > 0 ? ` · yours ${ordinal(mine + 1)} of ${r.order.length}` : ''}`;
}

function noteText(n: CareNote, name: string): string {
  if (n.outcome === 'cooldown') return `${name} needs a moment.`;
  if (n.outcome === 'full') return `${name} is full. Your fruit is saved for later.`;
  if (n.outcome === 'asleep') return `${name} is asleep. A pet will wake them.`;
  if (n.outcome === 'noFruit') return 'No fruit of that kind. Pick some from the trees.';
  if (n.outcome === 'noRoom') return 'No room to throw here. Try the open grass.';
  return n.action === 'feed' ? `${name} loved that.` : n.action === 'pet' ? `${name} is happy.` : `${name} is off after the ball!`;
}

export function SanctuaryStage({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busRef = useRef<InputBus | null>(null);
  const [phase, setPhase] = useState<ModePhase>('loading');
  const [err, setErr] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);
  const [mount, setMount] = useState(0);
  const [picking, setPicking] = useState(false);
  const [who, setWho] = useState<Who>({ signedIn });
  const [slots, setSlots] = useState<{ id: string; label: string }[]>([]);
  const ui = useSyncExternalStore(sanctuaryUi.subscribe, sanctuaryUi.getSnapshot, sanctuaryUi.getSnapshot);
  const [note, setNote] = useState<CareNote | null>(null);
  const [picked, setPicked] = useState<FruitKind | null>(null);
  const [cardOpen, setCardOpen] = useState(false);
  const [newName, setNewName] = useState('');

  useEffect(() => { try { setTouch(window.matchMedia('(pointer: coarse)').matches); } catch { setTouch(false); } }, []);
  useEffect(() => {
    if (!ui.note) return;
    setNote(ui.note);
    const t = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [ui.note]);
  // lane/rewards-c (R4, rewards.trainDayPartner): the "trained with you" line, once a visit, for a few seconds
  const trainedNow = useSyncExternalStore(trainedWithUi.subscribe, trainedWithUi.getSnapshot, () => null);
  const [trained, setTrained] = useState<TrainedWith | null>(null);
  useEffect(() => {
    if (!trainedNow) return;
    setTrained(trainedNow);
    const t = setTimeout(() => setTrained(null), TRAINED_MS);
    return () => clearTimeout(t);
  }, [trainedNow]);
  useEffect(() => {
    if (!ui.picked) return;
    setPicked(ui.picked.kind);
    const t = setTimeout(() => setPicked(null), NOTE_MS);
    return () => clearTimeout(t);
  }, [ui.picked]);

  // who is here (the save policy for a partner picked in the garden), and their Creator looks for a character partner
  useEffect(() => {
    let off = false;
    (async () => {
      let closet: unknown = null;
      if (signedIn) { try { const r = await fetch('/api/v1/closet', { cache: 'no-store' }); if (r.ok) closet = await r.json(); } catch { closet = null; } }
      if (off) return;
      setWho({ signedIn, closet });
      let local: { face?: unknown } | null = null;
      try { local = readLocalLook() as { face?: unknown } | null; } catch { local = null; }
      try { setSlots(partnerSlotChoices(closet as never, local)); } catch { setSlots([]); }
    })();
    return () => { off = true; };
  }, [signedIn]);

  // a probe's run (?agent=1): the garden's walk seam (window.__SANCTUARY__), honoured on a loopback host only (lib/agentRunHooks)
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).get('agent') !== '1') return;
      void Promise.all([import('@/lib/agentRunHooks'), import('@/lib/babylon/modes/SanctuaryMode')]).then(([h, m]) => {
        h.setAgentRunHooksAllowed(true);
        (window as unknown as { __SANCTUARY__?: unknown }).__SANCTUARY__ = { state: m.sanctuaryProbe, drive: m.sanctuaryProbeDrive };
      });
    } catch { /* not a probe */ }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const def = MODES[MODE_KEY];
    if (!canvas) return;
    if (!def) { setErr('the Sanctuary is not registered'); return; }
    // lane/travel (world.seams, ships 0): the garden lives on the lasting stage, so flying or sailing on changes the page and not the picture
    if (worldSeamsOn()) {
      const stage = worldStage();
      busRef.current = stage.bus;
      if (mount > 0) stage.restart('sanctuary');   // your partner was picked: walk back in with it
      return stage.attach('sanctuary', canvas.parentElement!, canvas.nextSibling, {
        guest: !signedIn, onPhase: (p, d) => { setPhase(p); if (p === 'error') setErr(String(d)); }, go: (href) => router.push(href), warm: (href) => router.prefetch(href),
      });
    }
    const bus = new InputBus();
    busRef.current = bus;
    let stop: (() => void) | null = null;
    let disposed = false;
    setPhase('loading');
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
      resultSink: async () => {},   // the garden posts no session: no XP, no currency
    }).then((s) => { if (disposed) s(); else stop = s; })
      .catch((e) => { if (!disposed) setErr(String(e?.message ?? e)); });
    return () => { disposed = true; stop?.(); };
  }, [signedIn, mount]);

  // keys on a keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || picking || cardOpen || (e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'e') sanctuaryUi.pet();
      else if (k === 'q') sanctuaryUi.play();
      else if (k === 't') sanctuaryUi.train();   // lane/finish-p6 (sanctuary.trainOn): the mode ignores it with the switch off
      else if (k === 'f') sanctuaryUi.toggleFollow();
      else if (k === '1' || k === '2' || k === '3') sanctuaryUi.feed(FRUIT_KINDS[Number(k) - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picking, cardOpen]);

  // lane/travel (world.seams): the one map, on the same key as in the city and on the Coast, and the flyer's buttons
  const oneMap = worldSeamsOn(), [mapOpen, setMapOpen] = useState(false), deck = useTravelDeck(false);
  const aloft = useSyncExternalStore(travelUi.subscribe, travelUi.getSnapshot, () => NO_TRAVEL).way === 'fly';   // the walker's hint waits until you are down
  useEffect(() => {
    if (!oneMap) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return;
      if (e.key === 'm' || e.key === 'M') setMapOpen((v) => !v); else if (e.key === 'Escape') setMapOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [oneMap]);
  const goPlace = (id: GoId) => {
    setMapOpen(false);
    const g = goFromGarden(id);
    if (g.sail && sailTo(g.sail)) { if (g.stop) cityUi.travel(g.stop); return; }
    if (g.href) router.push(g.href);
  };

  const pick = (p: PartnerPick) => {
    const { save } = loadStorySave(Date.now());
    const r = savePartnerPick(save, p, { now: Date.now(), who });
    setPicking(false);
    if (!r) { setErr('that partner could not be made'); return; }
    setMount((m) => m + 1);   // walk back in with your partner
  };

  const near = ui.near;
  const playing = phase === 'playing';
  // lane/sanctuary-finish: the Garden run — a one-line banner while it runs, the finish order once it is done
  const race = ui.race;
  const racing = !!race && race.phase !== 'done';
  const raceDone = !!race && race.phase === 'done';
  const total = ui.basket.red + ui.basket.blue + ui.basket.gold;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      <canvas key={mount} ref={canvasRef} className="absolute inset-0 h-full w-full touch-none outline-none" aria-label="The Sanctuary: your partner's home garden" tabIndex={0} />
      {err && <p role="alert" className="absolute inset-x-4 top-[4.25rem] rounded-lg bg-fel-backdrop-80 p-3 text-base">The Sanctuary did not load. {err}</p>}
      {phase === 'loading' && !err && <p className="absolute inset-x-0 top-1/2 text-center text-base text-fel-white-80">Opening the garden gate…</p>}
      {playing && ui.careOn && (
        <div data-testid="sanctuary-basket" aria-label={`Fruit you carry: ${total}`}
          className="absolute right-3 top-3 z-10 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold">
          {FRUIT_KINDS.map((k) => (
            <span key={k} className="inline-flex items-center gap-1" title={bare(FRUIT_LABEL[k])}>
              <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full" style={{ background: FRUIT_COLOR[k] }} />{ui.basket[k]}
            </span>
          ))}
        </div>
      )}
      {playing && ui.needsPartner && !picking && (
        <button type="button" data-testid="sanctuary-choose-partner" onClick={() => setPicking(true)}
          className="absolute inset-x-4 top-[4.25rem] z-10 mx-auto flex min-h-[44px] max-w-sm items-center justify-center gap-2 rounded-2xl bg-fel-them px-4 text-base font-bold text-black">
          <Sparkles aria-hidden className="h-5 w-5" /> Choose your partner
        </button>
      )}
      {picking && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-fel-backdrop-70 p-4" role="dialog" aria-label="Choose your partner">
          <div className="w-full max-w-xl">
            <PartnerPicker slots={slots} onPick={pick} cards sanctuaryDoor={false} />
            <button type="button" onClick={() => setPicking(false)} className="mt-2 min-h-[44px] w-full rounded-xl bg-fel-wash-10 text-base font-bold">Not now</button>
          </div>
        </div>
      )}
      {playing && picked && !near && (
        <p role="status" data-testid="sanctuary-picked" className="absolute inset-x-4 top-[7.25rem] mx-auto max-w-sm rounded-2xl bg-fel-backdrop-75 p-3 text-center text-base">
          Picked a <b>{bare(FRUIT_LABEL[picked]).toLowerCase()}</b>.
        </p>
      )}
      {playing && !near && !picked && !picking && !aloft && (
        <p className={`pointer-events-none absolute inset-x-4 ${sanctuaryHintBottom(touch)} mx-auto max-w-sm rounded-2xl bg-black/50 p-2 text-center text-base text-white/90 md:bottom-6`}>
          Walk up to a creature to say hello. Stand under a fruit tree to pick fruit.
        </p>
      )}
      {playing && racing && race && (
        <p role="status" aria-live="polite" data-testid="sanctuary-race-banner"
          className="absolute inset-x-4 top-[4.25rem] z-10 mx-auto flex min-h-[44px] max-w-sm items-center justify-center gap-2 rounded-2xl bg-fel-backdrop-75 px-3 text-center text-base font-bold">
          <Flag aria-hidden className="h-4 w-4 shrink-0 text-[#facc15]" /> {raceLine(race)}
        </p>
      )}
      {playing && trained && !near && !race && !picking && (
        <p role="status" aria-live="polite" data-testid="sanctuary-trained-with"
          className="pointer-events-none absolute inset-x-4 top-[4.25rem] z-10 mx-auto flex min-h-[44px] max-w-sm items-center justify-center gap-2 rounded-2xl bg-fel-backdrop-75 px-3 text-center text-base font-bold">
          <Heart aria-hidden className="h-4 w-4 shrink-0 fill-[#ff4d6d] text-[#ff4d6d]" /> {trainedWithText(trained)}
        </p>
      )}
      {playing && raceDone && race && !picking && (
        <section data-testid="sanctuary-race-result" aria-label={`${bare(RACE_LABEL)}: the finish order`}
          className={`absolute inset-x-4 top-[4.25rem] z-20 mx-auto ${touch ? 'max-h-[calc(100dvh-21.5rem)]' : 'max-h-[calc(100dvh-5.5rem)]'} max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-fel-wire-15 bg-black/85 p-3 backdrop-blur`}>
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-2 text-lg font-bold"><Flag aria-hidden className="h-5 w-5 text-[#facc15]" /> {bare(RACE_LABEL)}</p>
            <button type="button" data-testid="sanctuary-race-close" onClick={() => sanctuaryUi.closeRace()} aria-label="Close the finish order"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-fel-wash-10"><X aria-hidden className="h-5 w-5" /></button>
          </div>
          <ol className="mt-2 flex flex-col gap-1">
            {race.order.map((o, i) => (
              <li key={o.id} className={`flex items-center justify-between rounded-lg px-2 py-1 text-base ${o.partner ? 'bg-[#facc15]/20 font-bold' : 'bg-fel-wash-5'}`}>
                <span>{ordinal(i + 1)} · {o.name}</span><span className="text-fel-white-75">{o.time !== null ? `${o.time.toFixed(1)} s` : ''}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-center text-base" data-testid="sanctuary-race-ribbon">
            {race.ribbon ? 'A ribbon for your partner\'s card!' : 'Stats and the course decide each run. Care for your partner and try again.'}
          </p>
        </section>
      )}
      {playing && near && !picking && !raceDone && (
        <section data-testid="sanctuary-card" aria-label={`${bare(near.name)}, ${MOOD_LABEL[near.mood]}`}
          // the card scrolls inside the screen; on a touch screen it stops above the touch deck (about the lower 21 rem: the sticks,
          // JUMP and DASH), so no button of the partner card sits under the deck (sanctuary-calls page rig, 2026-12-01)
          className={`absolute inset-x-4 ${racing ? 'top-[7.5rem]' : 'top-[4.25rem]'} z-10 mx-auto ${touch ? (racing ? 'max-h-[calc(100dvh-24.75rem)]' : 'max-h-[calc(100dvh-21.5rem)]') : (racing ? 'max-h-[calc(100dvh-8.75rem)]' : 'max-h-[calc(100dvh-5.5rem)]')} max-w-sm overflow-y-auto overscroll-contain rounded-2xl border border-fel-wire-15 bg-fel-backdrop-80 p-3 backdrop-blur`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-lg font-bold leading-tight" data-testid="sanctuary-card-name">{bare(near.name)}</p>
              <p className="text-sm text-fel-white-70">{near.form}</p>
            </div>
            <span className="rounded-full bg-fel-wash-10 px-2 py-0.5 text-sm font-bold" data-testid="sanctuary-mood">{MOOD_LABEL[near.mood]}</span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <span className="inline-flex gap-0.5" aria-label={`${near.hearts} of ${HEARTS_MAX} hearts`} data-testid="sanctuary-hearts">
              {Array.from({ length: HEARTS_MAX }, (_, i) => <Heart key={i} aria-hidden className={`h-4 w-4 ${i < near.hearts ? 'fill-[#ff4d6d] text-[#ff4d6d]' : 'text-white/50'}`} />)}
            </span>
            <span className="flex-1" aria-label={`Fullness ${Math.round(near.full)} percent`}>
              <span className="block h-2 overflow-hidden rounded-full bg-fel-wash-15"><span className="block h-full rounded-full bg-fel-them" style={{ width: `${Math.round(near.full)}%` }} /></span>
            </span>
          </div>
          {ui.careOn && (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" data-testid="sanctuary-pet" onClick={() => sanctuaryUi.pet()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#ff4d6d] px-3 text-base font-bold text-white">
                  <Heart aria-hidden className="h-4 w-4" /> Pet
                </button>
                <button type="button" data-testid="sanctuary-play" onClick={() => sanctuaryUi.play()} disabled={near.asleep}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#38bdf8] px-3 text-base font-bold text-black disabled:opacity-40">
                  <PawPrint aria-hidden className="h-4 w-4" /> Play
                </button>
                {ui.trainOn && (
                  // lane/finish-p6 (sanctuary.trainOn, 0 until the owner says): a drill by you; it trains like the other care, inside the day's cap
                  <button type="button" data-testid="sanctuary-train" onClick={() => sanctuaryUi.train()} disabled={near.asleep}
                    className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#a3e635] px-3 text-base font-bold text-black disabled:opacity-40">
                    <Dumbbell aria-hidden className="h-4 w-4" /> Train
                  </button>
                )}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {FRUIT_KINDS.map((k) => (
                  <button key={k} type="button" data-testid={`sanctuary-feed-${k}`} onClick={() => sanctuaryUi.feed(k)} disabled={ui.basket[k] <= 0}
                    aria-label={`Feed a ${bare(FRUIT_LABEL[k]).toLowerCase()} (${ui.basket[k]} carried)`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-fel-wash-10 px-2 text-base font-bold disabled:opacity-40">
                    <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full" style={{ background: FRUIT_COLOR[k] }} /> Feed {ui.basket[k]}
                  </button>
                ))}
              </div>
              {ui.card && near.kind === 'partner' && (
                <button type="button" data-testid="sanctuary-card-open" onClick={() => { setNewName(''); setCardOpen((o) => !o); }} aria-expanded={cardOpen}
                  className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-fel-wash-10 px-3 text-base font-bold">
                  <IdCard aria-hidden className="h-4 w-4" /> {cardOpen ? 'Close the card' : 'Partner card'}
                </button>
              )}
              {ui.exhibitionsOn && ui.card && near.kind === 'partner' && !racing && (
                // lane/sanctuary-finish (slice 5, sanctuary.exhibitionsOn): every creature in the garden runs the course; stats decide
                <button type="button" data-testid="sanctuary-race-start" onClick={() => sanctuaryUi.startRace()}
                  className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-fel-wash-10 px-3 text-base font-bold">
                  <Flag aria-hidden className="h-4 w-4" /> Start a {bare(RACE_LABEL).toLowerCase()}
                </button>
              )}
              {near.following !== null && (
                <button type="button" data-testid="sanctuary-follow" onClick={() => sanctuaryUi.toggleFollow()}
                  className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-fel-them px-3 text-base font-bold text-black">
                  <Footprints aria-hidden className="h-4 w-4" /> {near.following ? 'Let them roam' : 'Follow me'}
                </button>
              )}
            </>
          )}
          {cardOpen && ui.card && near.kind === 'partner' && (
            <div data-testid="sanctuary-partner-card" className="mt-3 rounded-xl bg-fel-wash-5 p-3 text-base">
              <p className="font-bold">{ui.card.name}</p>
              <p className="text-fel-white-75">{ui.card.species} · {ui.card.form}{ui.card.line ? ` · ${bare(ui.card.line)}` : ''}</p>
              <p className="mt-1 text-fel-white-75">Bond {ui.card.bond} · {ui.card.daysTogether === 1 ? '1 day' : `${ui.card.daysTogether} days`} together</p>
              {ui.exhibitionsOn && (
                // lane/sanctuary-finish (slice 5): a Garden run's win is a ribbon on this card, and that is all
                <p className="mt-1 inline-flex items-center gap-1.5 text-fel-white-75" data-testid="sanctuary-ribbons"><Flag aria-hidden className="h-4 w-4 text-[#facc15]" /> {ui.ribbons === 1 ? '1 ribbon' : `${ui.ribbons} ribbons`}</p>
              )}
              <ul className="mt-2 grid grid-cols-3 gap-1 text-center text-sm">
                {ui.card.top.map((t) => <li key={t.attr} className="rounded-lg bg-fel-wash-10 px-1 py-1"><span className="block capitalize text-fel-white-70">{t.attr}</span><b>{t.value}</b></li>)}
              </ul>
              <LookPicker hearts={ui.card.hearts} look={ui.card.look} tintOn={ui.tintOn} accessoriesOn={ui.accessoriesOn} onPick={(l) => sanctuaryUi.pickLook(l)} />
              {ui.rebirth && <RebirthPanel view={ui.rebirth} name={ui.card.name} onConfirm={() => sanctuaryUi.rebirth()} />}
              {ui.renameOn && (
                <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newName.trim()) { sanctuaryUi.rename(newName.trim()); setNewName(''); } }}>
                  <label className="sr-only" htmlFor="sanctuary-rename">New name</label>
                  <input id="sanctuary-rename" data-testid="sanctuary-rename" value={newName} maxLength={16} onChange={(e) => setNewName(e.target.value)} placeholder="New name"
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl bg-fel-wash-10 px-3 uppercase text-white placeholder:normal-case placeholder:text-fel-white-50" />
                  <button type="submit" className="min-h-[44px] rounded-xl bg-fel-them px-3 font-bold text-black">Rename</button>
                </form>
              )}
            </div>
          )}
          {note && note.id === near.id && <p role="status" data-testid="sanctuary-note" className="mt-2 text-center text-base text-fel-white-90">{noteText(note, bare(near.name))}</p>}
        </section>
      )}
      {oneMap && playing && !near && !picking && !mapOpen && !raceDone && (
        <button type="button" data-testid="sanctuary-map-open" onClick={() => setMapOpen(true)} aria-label="Open the map of every place"
          className="absolute right-[9.5rem] top-3 z-20 inline-flex min-h-[44px] min-w-[44px] items-center gap-1.5 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold text-white">
          <MapIcon aria-hidden className="h-5 w-5" /> <span className="max-[389px]:hidden">Map</span>{!touch && <span className="ml-1 rounded border border-fel-wire-30 px-1 text-xs" aria-hidden>M</span>}
        </button>
      )}
      {oneMap && mapOpen && playing && <WorldMap here="sanctuary" doors={{ sanctuary: true, story: STORY_NAMES.mode }} onGo={goPlace} onClose={() => setMapOpen(false)} />}
      {touch && busRef.current && playing && !mapOpen && <TouchOverlay bus={busRef.current} modeId={MODE_KEY} visible {...(oneMap ? { overrides: deck } : {})} />}
    </div>
  );
}
