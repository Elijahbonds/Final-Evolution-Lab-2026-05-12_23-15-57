'use client';

// /play/adventure — the story on the real ModeHarness (ADVENTURE PLAN Phase B). Mounts MODES.adventure, whose story face
// (AdventureMode adventureFace) plays the hub and Chapter 1. The flow:
//   1. the device save is read; a first run (no partner) shows the PARTNER PICKER (a creature or a character, the
//      player's choice), written to the device save under the save policy (a teen's save never leaves the device);
//   2. the CONTROLS SCREEN before START (the start screen's button map and the Adventure's keyboard / touch columns);
//   3. play: nothing on screen but the HUD (meters, the objective line) and, while a scene plays, the DIALOGUE BOX
//      (its PLACEHOLDER tag on a placeholder chapter's lines);
//   4. pause: the controls again, the MIRROR on/off toggle, and the REBINDING screen.
// lane/story (2026-11-21; docs/STORY-FINISH-PLAN.md): the START screen says where you are (story.startProgress: START, CONTINUE at
// the saved step, or EXPLORE THE COURT once every chapter is played); a chapter's END CARD (story.endCard) says what it gave you and
// what comes next ("to be continued" until the owner's next chapter); and the start screen, the pause screen and the end card each
// have the WAY OUT — back to Venice when the story was opened from Venice's story gate (?from=venice), else back to Play.

import { walksIn } from '@/lib/babylon/adventure/story/comeBack';   // lane/travel (world.seams)
import { worldSeamsOn } from '@/lib/adventure/world/seam';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { runMode, InputBus, type ModePhase, type HudValue } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { MoveList } from '@/components/adventure/MoveList';   // lane/open-fire
import { MoveNote } from '@/components/adventure/MoveNote';   // lane/open-fire
import { storyUi, type StoryWho } from '@/lib/babylon/adventure/story/uiBridge';
// STORY CLOUD SAVE (owner 2026-12-03; docs/CLOUD-SAVE-OWNER-STEPS.md)
import { verifiedAdultFromCloset } from '@/lib/babylon/adventure/save/policy';
import { SAVE_WHERE_LINE, cloudUploader, fetchCloudApi, syncOnLoad, type SaveWhere } from '@/lib/babylon/adventure/save/cloudSync';
import { loadStorySave, savePartnerPick, type PartnerPick } from '@/lib/babylon/adventure/story/party';
import { partnerSlotChoices } from '@/lib/babylon/adventure/partner/identity';
import { readLocalLook } from '@/lib/creator/localLook';
import { STORY_INDEX } from '@/lib/babylon/adventure/story/data';
import { STORY_NAMES } from '@/lib/babylon/adventure/story/names';
import { storyExitFor } from '@/lib/adventure/venice/storyDoor';
import { withOrigin } from '@/lib/adventure/travel/origin';   // lane/travel: back from the Sanctuary, the way out is still the city's or Venice's
import { progressLine, startProgressOn, storyProgress, type StoryProgress } from '@/lib/babylon/adventure/story/progress';
import { StoryEndCard } from '@/components/adventure/StoryEndCard';
import { BossBar, FightBar, FIGHT_BAR_PX } from '@/components/games/combat-bars';   // lane/combat-hud: the shared fight bars
import { combatBars2On } from '@/lib/babylon/combat/supers';
import { shown } from '@/lib/babylon/adventure/story/shown';
import { DialogueBox } from '@/components/adventure/DialogueBox';
import { PartnerPicker } from '@/components/adventure/PartnerPicker';
import { RebindPanel } from '@/components/adventure/RebindPanel';
import { SkillTreeEntry } from '@/components/adventure/skill-tree-entry';   // quality pass 16 (advSkills.trees, ships 0)
import { SideStoryEnd, SideStoryTracker, useSideEnding } from '@/components/adventure/SideStories';   // quality pass 30 (advStory.sideStories, ships 0: draws nothing)
import { AdventureRadial } from '@/components/adventure/AdventureRadial';
// look pass C2 (story.titleCard): the READY screen as a title card, the controls one tap away; the picker's silhouette cards
import { StoryTitleCard } from '@/components/adventure/StoryTitleCard';
import { storyTitleCardOn } from '@/lib/babylon/adventure/story/titleCard';
import { combatBarsOn, combatCutinsOn, combatEnergyOn, combatLockHudOn, resetCombatSlice2ServerFlags, setCombatFeelServerFlag, setCombatSlice2ServerFlags } from '@/lib/babylon/adventure/combat/barsTuning';
import { AdventureCombatBars, AdventureComboBadge } from '@/components/games/adventure-combat-bars';
import { WinExtras } from '@/components/adventure/FightHud';   // quality pass 17 (advWin.hud, ships 0: draws nothing)
import { RoamHud } from '@/components/adventure/RoamHud';   // quality pass 18 (advRoam.*, ships 0: draws nothing)

const MODE_KEY = 'adventure';
/** The route's name, as app/play/adventure/page.tsx titles it: the story mode's own name, the owner's (card v14, 2026-12-03). */
export const ADVENTURE_TITLE = STORY_NAMES.mode;

type Gate = 'checking' | 'pick' | 'ready';

export function AdventureStoryStage({ signedIn, cloudSave = false, combatFeel = false, combatBars = false, combatReact = false, combatLockHud = false, combatEnergy = false, combatCutins = false, combatKoBurst = false }: { signedIn: boolean; cloudSave?: boolean; combatFeel?: boolean; combatBars?: boolean; combatReact?: boolean; combatLockHud?: boolean; combatEnergy?: boolean; combatCutins?: boolean; combatKoBurst?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busRef = useRef<InputBus | null>(null);
  const mountedRef = useRef(false);
  const [gate, setGate] = useState<Gate>('checking');
  const [slots, setSlots] = useState<{ id: string; label: string }[]>([]);
  const [phase, setPhase] = useState<ModePhase>('loading');
  const [hud, setHud] = useState<Record<string, HudValue>>({});
  const [err, setErr] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);
  const [rebind, setRebind] = useState(false);
  // lane/story: where the story stands on this device (the start screen), and the way out (Venice or Play)
  const [progress, setProgress] = useState<StoryProgress | null>(null);
  const [exit, setExit] = useState(() => storyExitFor(null));
  // story cloud save: where the save is kept, shown only while the switch is on and someone is signed in (null: say nothing new)
  const [saveWhere, setSaveWhere] = useState<SaveWhere | null>(null);
  useEffect(() => { try { setExit(storyExitFor(withOrigin('story', window.location.search, Date.now()))); } catch { /* Play */ } }, []);
  const ui = useSyncExternalStore(storyUi.subscribe, storyUi.getSnapshot, storyUi.getSnapshot);
  const sideEnd = useSideEnding();   // quality pass 30: a finished side story's card (always null with advStory.sideStories at 0)
  // look pass C2: read after mount (the feel panel lives in the browser), before the picker or the READY screen can show
  const [titleCard, setTitleCard] = useState(false);
  useEffect(() => { setTitleCard(storyTitleCardOn()); }, []);
  useEffect(() => { setCombatFeelServerFlag(combatFeel); return () => setCombatFeelServerFlag(false); }, [combatFeel]);
  useEffect(() => { setCombatSlice2ServerFlags({ combatBars, combatReact, combatLockHud, combatEnergy, combatCutins, combatKoBurst }); return () => resetCombatSlice2ServerFlags(); }, [combatBars, combatReact, combatLockHud, combatEnergy, combatCutins, combatKoBurst]);

  useEffect(() => { try { setTouch(window.matchMedia('(pointer: coarse)').matches); } catch { setTouch(false); } }, []);

  // 1. who is playing (the save policy) and whether they have a partner yet
  useEffect(() => {
    let off = false;
    (async () => {
      let closet: unknown = null;
      if (signedIn) {
        try { const r = await fetch('/api/v1/closet', { cache: 'no-store' }); if (r.ok) closet = await r.json(); } catch { closet = null; }
      }
      if (off) return;
      // STORY CLOUD SAVE: with the switch on, a signed-in verified adult's device save is brought together with the account's
      // copy BEFORE it is read below, and each later save is copied up. Anyone else, or the switch off: the server is not
      // asked, and the save stays on the device as before.
      let cloud: StoryWho['cloud'] = null;
      if (signedIn && cloudSave) {
        if (verifiedAdultFromCloset(closet) === true) {
          const api = fetchCloudApi();
          const synced = await syncOnLoad({ api, now: Date.now() });
          if (off) return;
          cloud = { push: cloudUploader({ api, account: synced.account, onStatus: (w) => setSaveWhere(w) }) };
          setSaveWhere(synced.where);
        } else setSaveWhere('device');
      }
      storyUi.who = { signedIn, closet, cloud };
      let local: { face?: unknown } | null = null;
      try { local = readLocalLook() as { face?: unknown } | null; } catch { local = null; }
      try { setSlots(partnerSlotChoices(closet as never, local)); } catch { setSlots([]); }
      const { save } = loadStorySave(Date.now());
      try { setProgress(startProgressOn() ? storyProgress(save) : null); } catch { setProgress(null); }
      setGate(save.partner ? 'ready' : 'pick');
    })();
    return () => { off = true; };
  }, [signedIn, cloudSave]);

  const pick = (p: PartnerPick) => {
    const { save } = loadStorySave(Date.now());
    const r = savePartnerPick(save, p, { now: Date.now(), who: storyUi.who });
    if (!r) { setErr('that partner could not be made'); return; }
    // a device without storage still plays: the mode falls back to the default partner for this session
    setGate('ready');
  };

  // 2. the harness, once the party exists
  useEffect(() => {
    const canvas = canvasRef.current;
    const def = MODES[MODE_KEY];
    if (gate !== 'ready' || !canvas || mountedRef.current) return;
    mountedRef.current = true;
    if (!def) { setErr('the adventure mode is not registered'); return; }
    const bus = new InputBus();
    busRef.current = bus;
    let stop: (() => void) | null = null;
    let disposed = false;
    const startTimer = setTimeout(() => {
      if (disposed) return;
      runMode(def, {
        canvas,
        input: bus,
        onPhase: (p, d) => { if (!disposed) { setPhase(p); if (p === 'error') setErr(String(d)); } },
        onHud: (h) => { if (!disposed) setHud((prev) => ({ ...prev, ...h })); },
        // PUBLIC-POLISH (2026-11-02, live sweep D4): the server said who this is, so a guest's spawn does not ask the closet
        // (a 401 and a console error for every guest; FIRST-DUNK-BUDGET's flag, as /try passes it)
        guest: !signedIn,
        // account XP waits for the session route to take a new mode (Phase B report); the Adventure level is in the save
        resultSink: async () => {},
      }).then((s) => { if (disposed) s(); else stop = s; })
        .catch((e) => { if (!disposed) setErr(String(e?.message ?? e)); });
    }, 0);
    return () => { disposed = true; mountedRef.current = false; stop?.(); clearTimeout(startTimer); };
  }, [gate, signedIn]);

  // lane/travel (world.seams, ships 0): mid-chapter, or with every chapter played, you walk straight in; the title card is for a new story or chapter
  const straight = walksIn(progress?.kind, worldSeamsOn());
  useEffect(() => {
    if (!straight || gate !== 'ready' || phase !== 'ready') return;
    const t = setTimeout(() => busRef.current?.emit({ t: 'button', btn: 'START', pressed: true }), 50);
    return () => clearTimeout(t);
  }, [straight, gate, phase]);
  const start = () => busRef.current?.emit({ t: 'button', btn: 'START', pressed: true });
  const playing = phase === 'playing' || phase === 'countdown';
  const chapter = STORY_INDEX.chapters[0];
  const startTitle = shown(progress ? progressLine(progress) : chapter?.title ?? '');
  const startWord = progress ? progress.button : 'START';
  const back = (
    <a href={exit.href} data-testid="adventure-exit" className="rounded border border-fel-wire-20 px-4 py-2 text-[12px] font-bold tracking-wide text-fel-white-80">
      {exit.label.toUpperCase()}
    </a>
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black font-mono text-xs text-white">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none outline-none" />
      {gate === 'pick' && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black/85 p-4">
          {/* PUBLIC-POLISH (2026-11-02, live sweep J5): the route's own name (its page title), not "[PLACEHOLDER]": Open Run, the
              owner's (card v14). Move and monster names the owner has not given stay [PLACEHOLDER] (their own guards hold that). */}
          <p className="text-[12px] tracking-[0.3em] text-fel-white-50">{ADVENTURE_TITLE.toUpperCase()}</p>
          <PartnerPicker slots={slots} onPick={pick} cards={titleCard} />
          {err && <p className="text-red-400">{err}</p>}
        </div>
      )}
      {gate === 'ready' && playing && <Hud hud={hud} />}
      {gate === 'ready' && playing && !ui.dialogue && <MoveNote text={hud.note} />}
      {gate === 'ready' && playing && ui.dialogue && <DialogueBox d={ui.dialogue} cmd={storyUi.command} />}
      {gate === 'ready' && (phase === 'ready' || phase === 'loading') && straight && (
        <div data-testid="adventure-walk-in" className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black">
          <p className="text-base text-fel-white-80">{progress?.kind === 'explore' ? 'Back to where you were…' : 'Picking up the story…'}</p>
          {err && <p role="alert" className="text-base text-fel-white-80">{err}</p>}
          {back}
        </div>
      )}
      {!straight && gate === 'ready' && (phase === 'ready' || phase === 'loading') && titleCard && (
        <StoryTitleCard kicker={ADVENTURE_TITLE.toUpperCase()} line={startTitle} title={progress?.chapterTitle ? shown(progress.chapterTitle) : null}
          ready={phase === 'ready'} word={startWord} back={back} err={err} onStart={start} controls={<Controls />} />
      )}
      {gate === 'ready' && (phase === 'ready' || phase === 'loading') && titleCard && saveWhere && (
        <p className="pointer-events-none absolute inset-x-0 bottom-3 z-50 text-center text-[12px] text-fel-white-60" data-testid="adventure-save-where">{SAVE_WHERE_LINE[saveWhere]}</p>
      )}
      {!straight && gate === 'ready' && (phase === 'ready' || phase === 'loading') && !titleCard && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-fel-backdrop-70 p-4">
          <p className="text-[12px] tracking-[0.3em] text-fel-white-50" data-testid="adventure-start-title">{ADVENTURE_TITLE.toUpperCase()} · {startTitle}</p>
          {progress?.chapterTitle && <p className="text-[12px] font-bold text-fel-white-80" data-testid="adventure-start-chapter">{shown(progress.chapterTitle)}</p>}
          <Controls />
          <div className="flex items-center gap-3">
            {back}
            <button type="button" disabled={phase !== 'ready'} onClick={(e) => { e.currentTarget.blur(); start(); }} data-testid="adventure-start"
              className="rounded bg-fel-cyan px-6 py-2 font-bold text-black disabled:opacity-40">
              {phase === 'ready' ? startWord : 'LOADING…'}
            </button>
          </div>
          {err && <p className="text-red-400">{err}</p>}
          {saveWhere && <p className="text-[12px] text-fel-white-50" data-testid="adventure-save-where">{SAVE_WHERE_LINE[saveWhere]}</p>}
        </div>
      )}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-fel-backdrop-75 p-4">
          <p className="text-[12px] tracking-[0.3em] text-fel-white-50">PAUSED{ui.objective ? ` · ${ui.objective.toUpperCase()}` : ''}</p>
          <div className="flex gap-2">
            <button type="button" data-testid="adventure-mirror-toggle" onClick={(e) => { e.currentTarget.blur(); storyUi.command.setMirror(!ui.mirror); }}
              className={`rounded px-3 py-1 font-bold ${ui.mirror ? 'bg-fel-them text-black' : 'bg-fel-wash-10'}`}>
              MIRROR {ui.mirror ? 'ON' : 'OFF'}
            </button>
            <button type="button" onClick={(e) => { e.currentTarget.blur(); setRebind((v) => !v); }} className="rounded bg-fel-wash-10 px-3 py-1 font-bold">
              {rebind ? 'CONTROLS' : 'REBIND'}
            </button>
          </div>
          {ui.mirror && <p className="max-w-md text-center text-[12px] text-fel-white-50">Mirror: real punches, kicks, guards and slips charge your special (estimated engagement, never a measurement). Never required.</p>}
          {rebind ? <RebindPanel onSaved={() => storyUi.command.reloadBindings()} /> : <Controls />}
          <SkillTreeEntry />
          <SideStoryTracker />
          <div className="flex items-center gap-3">
            {back}
            <button type="button" onClick={(e) => { e.currentTarget.blur(); start(); }} className="rounded bg-fel-cyan px-6 py-2 font-bold text-black">RESUME</button>
          </div>
          {saveWhere
            ? <p className="text-[12px] text-fel-white-50" data-testid="adventure-save-where">{SAVE_WHERE_LINE[saveWhere]}</p>
            : <p className="text-[12px] text-fel-white-50">Your progress is saved on this device at every step.</p>}
        </div>
      )}
      {gate === 'ready' && playing && ui.ending && !ui.dialogue && (
        <StoryEndCard ending={ui.ending} exit={exit} onExplore={() => storyUi.command.dismissEnding()} />
      )}
      {gate === 'ready' && playing && !ui.ending && !ui.dialogue && <SideStoryEnd ending={sideEnd} exit={exit} />}
      {phase === 'error' && <p className="absolute left-3 top-3 z-20 text-red-400">{err}</p>}
      {touch && busRef.current && playing && !ui.dialogue && !ui.ending && !sideEnd && (
        <>
          <TouchOverlay bus={busRef.current} modeId={MODE_KEY} visible />
          <AdventureRadial bus={busRef.current} />
        </>
      )}
    </div>
  );
}

/** How a story line is finished on each device (lane/touch-words: one device's words at a time, like the list under it). */
const STORY_BUTTON = { pad: 'A', keys: 'SPACE', touch: 'TAP THE BOX' } as const;

/** The controls screen: every move and the buttons for it on this player's device (lane/open-fire: components/adventure/MoveList). */
function Controls() {
  return (
    <div className="flex w-full justify-center" data-testid="adventure-controls">
      <MoveList drive={combatEnergyOn()} first={(d) => (
        <p className="mb-3 flex justify-between gap-3 border-b border-fel-wire-5 pb-1"><span>Story: finish a line · hold to skip the scene</span><span className="shrink-0 font-bold">{STORY_BUTTON[d]}</span></p>
      )} />
    </div>
  );
}

const bar = (v: number, max: number) => `${Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100))}%`;

/** The HUD: the meters, the lock, the spell slot, the partner's command, and the objective line. */
function Hud({ hud }: { hud: Record<string, HudValue> }) {
  const n = (k: string) => (typeof hud[k] === 'number' ? (hud[k] as number) : 0);
  const s = (k: string) => (typeof hud[k] === 'string' ? (hud[k] as string) : null);
  return (
    <>
      {s('objective') && (
        <p className="pointer-events-none absolute left-3 top-3 z-10 max-w-[min(60vw,calc(100vw-16rem))] text-[12px] font-bold tracking-wide text-fel-white-85"
          style={{ left: 'max(0.75rem, env(safe-area-inset-left))' }} data-testid="adventure-objective">◆ {s('objective')!.toUpperCase()}</p>
      )}
      {/* lane/combat-hud (combat.bars2): the boss's big bar, a tick at each phase threshold; the keys are null when no boss */}
      {typeof hud.bossHpMax === 'number' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[16%] z-10 mx-auto w-[min(56vw,26rem)]" data-testid="adventure-boss-bar">
          <BossBar name={hud.bossName} hp={hud.bossHp} hpMax={hud.bossHpMax} phases={hud.bossPhases} phase={hud.bossPhase} />
        </div>
      )}
      {combatLockHudOn() && typeof hud.combo === 'number' && typeof hud.comboDecay === 'number' && (
        <AdventureComboBadge count={hud.combo} decay01={hud.comboDecay} />
      )}
      {combatCutinsOn() && s('cutinBanner') && (
        <div className="pointer-events-none absolute inset-x-0 top-14 z-20 flex justify-center" data-testid="adventure-cutin-banner">
          <span className="rounded bg-slate-950/85 px-4 py-1 text-sm font-black tracking-widest text-teal-200 ring-1 ring-teal-300/80">{s('cutinBanner')}</span>
        </div>
      )}
      {hud.cutinHideBars !== true && (
      <div className="pointer-events-none absolute right-3 top-3 z-10 w-56 space-y-1" style={{ right: 'max(0.75rem, env(safe-area-inset-right))' }} data-testid="adventure-hud">
        {/* FEL Quality Phase 3 Slice 2 (fel.combat.bars): clear combat bars wrapper; 0 = exact pre-Slice-2 HUD */}
        {combatBarsOn() ? (
          <AdventureCombatBars
            hp={n('hp')}
            hpMax={n('hpMax')}
            stamina={typeof hud.stamina === 'number' ? (hud.stamina as number) : 100}
            staminaMax={typeof hud.staminaMax === 'number' ? (hud.staminaMax as number) : 100}
            energy={n('energy')}
            energyMax={n('energyMax')}
            special={n('special')}
            drive={typeof hud.drive === 'number' ? (hud.drive as number) : 0}
            energyOn={combatEnergyOn()}
            lockHp={typeof hud.lockHp === 'number' ? (hud.lockHp as number) : null}
            lockHpMax={typeof hud.lockHpMax === 'number' ? (hud.lockHpMax as number) : null}
            lockKind={s('lockKind')}
            lockPart={s('lockPart')}
            lockAnchor={hud.lockAnchor === true}
            finisherReady={hud.finisherReady === true}
          />
        ) : combatBars2On('adventure') ? <>
        <FightBar labelWidth="4.7em" figureWidth="3.6em" value={n('hp')} max={n('hpMax')} tone="you" px={FIGHT_BAR_PX.health} label="HEART" figure={`${n('hp')}/${n('hpMax')}`} title="Heart" />
        <FightBar labelWidth="4.7em" figureWidth="3.6em" value={n('energy')} max={n('energyMax')} tone="info" px={FIGHT_BAR_PX.energy} label="STAMINA" figure={n('energy')} title="Stamina" />
        <FightBar labelWidth="4.7em" figureWidth="3.6em" value={n('special')} max={100} tone="power" px={FIGHT_BAR_PX.energy} label="SPELL" figure={`${n('special')}%`} glow={n('special') >= 100} title={n('special') >= 100 ? 'Spell full: a super is ready' : 'Spell'} />
        </> : <>
        <Meter label="HEART" fill={bar(n('hp'), n('hpMax'))} color="#ef4444" text={`${n('hp')}/${n('hpMax')}`} />
        <Meter label="STAMINA" fill={bar(n('energy'), n('energyMax'))} color="#38bdf8" text={`${n('energy')}`} />
        <Meter label="SPELL" fill={bar(n('special'), 100)} color="#facc15" text={`${n('special')}%`} />
        </>}
        {hud.fusionOpen === true && (
          <Meter label="BOND" fill={bar(n('fusion'), 100)} color="#a78bfa" text={n('fused') > 0 ? `FUSED ${n('fused')}s · Tier ${n('tier')}` : `${n('fusion')}% · Tier ${n('tier')}`} />
        )}
        <p className="text-[12px] text-fel-white-70">{`SPELL SLOT ${n('slot')}${s('spell') ? ` · ${s('spell')}` : ''}${s('partner') ? ` · PARTNER ${s('partner')!.toUpperCase()}` : ''}`}</p>
        {!combatBarsOn() && s('lock') && <p className="text-[12px] font-bold text-[#e6fbff]">◎ {s('lock')}</p>}
        <WinExtras hud={hud} />
      </div>
      )}
      <RoamHud />
    </>
  );
}

function Meter({ label, fill, color, text }: { label: string; fill: string; color: string; text: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-14 shrink-0 text-[12px] text-fel-white-50">{label}</span>
      <div className="relative h-2.5 flex-1 overflow-hidden rounded bg-fel-wash-10">
        <div className="absolute inset-y-0 left-0" style={{ width: fill, background: color }} />
      </div>
      <span className="w-24 shrink-0 whitespace-nowrap text-right text-[12px] text-fel-white-70">{text}</span>
    </div>
  );
}
