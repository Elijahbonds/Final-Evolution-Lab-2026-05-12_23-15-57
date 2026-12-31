'use client';
// LibraryDemo — LIBRARY-ANATOMY (2026-10-25): an exercise shown four ways, one tab each.
//
// Owner decision (2026-10-25): every exercise is demonstrated four ways — the 3D avatar, a coach video, the muscles on
// the 3D body, and text cues. This is the switcher the library's exercise sheet (and the card's quick links) open:
//   · Demo    — the athlete's own avatar doing it (exercise-stage.tsx), or, where no loop shows this variation
//               faithfully (lib/library/demo.ts demoFor), the cue card: never a wrong movement;
//   · Muscles — the same body with its clothes off and the muscles coloured (primary strong, secondary light), a
//               front/back toggle, and a legend that names every one (colour is never the only cue);
//   · Cues    — what to think about during the rep and what to watch for, big enough to read mid-set;
//   · Video   — only when a coach or FEL video is attached.
// Demo and Muscles share one stage, loaded the first time either is opened (Babylon and the body never load for a
// reader who stays on the cues) and kept while the sheet is open: the second tab is instant.
import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ChevronDown, Dumbbell, Eye, MessageSquareText, Pause, Play, RotateCcw, User } from 'lucide-react';
import type { LibraryCard } from '@/lib/library/server';
import { ANATOMY_PALETTE, anatomyLegend, initialSide, rgbHex, secondaryShown } from '@/lib/library/anatomy';
import { isBallClip } from '@/lib/library/demo';
import { MUSCLE_PLAIN, plainLabel } from '@/lib/library/musclePlain';
import type { MuscleId } from '@/lib/library/vocab';
import { layerShows, readMuscleLayer } from '@/lib/library/muscleLayerKnob';
import type { Phase } from '@/lib/library/muscleTiming';
import { handGear, heldGearOn } from '@/lib/library/heldGearKnob';
import { bandClip, rigFor } from '@/lib/library/rigs';
import { longBandFor, type BandHold } from '@/lib/library/longBand';
import { LIT_MARK, musclesLitOn } from '@/lib/library/musclesLit';
import { TYPE } from '@/lib/design/type';
import type { StageSide } from './exercise-stage';

// LIBRARY-ANATOMY-2 (owner, 2026-10-25): no blank wait. The cue card (Demo) or the muscle list (Muscles) shows in the stage's
// box at once — while the chunk downloads and the body spawns — and cross-fades to the 3D when the stage is ready
// (StagePreview below), so the chunk's own loading state draws nothing.
const ExerciseStage = dynamic(() => import('./exercise-stage'), { ssr: false, loading: () => null });

export type DemoTab = 'demo' | 'muscles' | 'cues' | 'video';
export const DEMO_TAB_LABEL: Record<DemoTab, string> = { demo: 'Demo', muscles: 'Muscles', cues: 'Cues', video: 'Video' };

const threeDisabled = typeof process !== 'undefined' && process.env.NEXT_PUBLIC_DISABLE_3D === '1';

/**
 * A coach or FEL video URL → what shows it: a file the browser plays itself (FEL's own storage), a YouTube URL as a labelled
 * OUTBOUND LINK (COACH-DELIVERY COA-09, owner 2026-10-20: no YouTube embeds, no ads on FEL; assumption: kept as a link, not
 * dropped), or nothing.
 */
export function videoSource(raw: string | null | undefined): { kind: 'link'; href: string } | { kind: 'file'; src: string } | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    let id = '';
    if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
    else if (url.hostname.endsWith('youtube.com')) id = url.searchParams.get('v') || (url.pathname.startsWith('/shorts/') ? url.pathname.split('/')[2] ?? '' : '');
    if (id && /^[\w-]{6,20}$/.test(id)) return { kind: 'link', href: url.href };
    if (/\.(mp4|webm|m4v|mov)$/i.test(url.pathname)) return { kind: 'file', src: url.href };
    return null;
  } catch {
    return null;
  }
}

/** The tabs an entry has, in order (Video only when a video exists). */
export function demoTabs(e: Pick<LibraryCard, 'demo'>): DemoTab[] {
  return videoSource(e.demo.videoUrl) ? ['demo', 'muscles', 'cues', 'video'] : ['demo', 'muscles', 'cues'];
}

/** lane/muscle-view (2026-12-24, `art.muscleLayer`): the muscle view's loop speeds, and its words for what the main muscle is doing. New
 *  wording, for the owner's look. */
export const MUSCLE_SPEEDS = [{ x: 1, label: '1×' }, { x: 0.5, label: '½' }, { x: 0.25, label: '¼' }] as const;
export const PHASE_LABEL: Record<Phase, string> = { work: 'Working', ease: 'Easing back', hold: 'Hold' };
export const TEACHING_NOTE = 'A teaching picture, not a measurement.';

const ICON: Record<DemoTab, typeof User> = { demo: User, muscles: Eye, cues: MessageSquareText, video: Play };

export function LibraryDemo({ entry, initialTab, cuesShown = false, band = null }: {
  entry: LibraryCard; initialTab?: DemoTab;
  /** PLAT-P08: the host shows the cues itself (the exercise sheet): no Cues tab, and the stage's first paint does not
   *  repeat them — it says only that the athlete is loading (the sheet's ≤ 50 words before scrolling). */
  cuesShown?: boolean;
  /** show the long-band way of doing it, tied to an anchor or held by a partner (the host's buttons: band-ways.tsx) */
  band?: BandHold | null;
}) {
  const tabs = demoTabs(entry).filter((t) => !(cuesShown && t === 'cues'));
  const has3d = !threeDisabled;
  const ownClip = has3d ? entry.avatarClip : null;
  const way = useMemo(() => longBandFor(entry), [entry]);
  const clip = band && way ? bandClip(entry, ownClip) : ownClip;
  // what the body is joined to: the machine, the cable, the sled or the band (rigs.ts); drawn with the gear in the hands, by the same knob
  const rig = useMemo(() => (heldGearOn() && entry.avatarHold == null ? rigFor(entry, clip, band) : null), [entry, clip, band]);
  const [tab, setTab] = useState<DemoTab>(() => (initialTab && tabs.includes(initialTab) ? initialTab : clip || cuesShown ? 'demo' : 'cues'));
  const [stageOpened, setStageOpened] = useState(has3d && (tab === 'demo' ? !!clip : tab === 'muscles'));
  const legend = useMemo(() => anatomyLegend(entry), [entry]);
  const [side, setSide] = useState<StageSide>(() => initialSide(entry.muscleMap.primary));
  const video = videoSource(entry.demo.videoUrl);
  const [stageState, setStageState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const secondary = rgbHex(secondaryShown());
  // lane/muscle-view: the Muscles tab that plays the exercise (read after mount: the server draws the page as it is without it)
  const [layerOn, setLayerOn] = useState(false), layer = layerOn && layerShows(entry.muscleMap.primary);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [more, setMore] = useState(false);
  const [phase, setPhase] = useState<Phase | null>(null);
  useEffect(() => { setLayerOn(readMuscleLayer()); }, []);
  // LIBRARY slice 1 (`library.musclesLit`, ships 0): the working muscles lit on the moving demo, a switch to turn them off
  // and the legend that names them. At 0 none of it is in the tree and the stage is handed nothing new.
  const litKnob = useMemo(() => musclesLitOn(), []);
  const [litOn, setLitOn] = useState(true);
  const litId = `lit-${entry.id}`;   // the legend is labelled by the switch (one sheet shows one entry)
  // the sheet's "Easier / Harder version" swaps the entry under the same switcher: the stage stays loaded and plays the new
  // one; the side, the video and a tab the new entry does not have start over
  const lastId = useRef(entry.id);
  useEffect(() => {
    if (lastId.current === entry.id) return;
    lastId.current = entry.id;
    setSide(initialSide(entry.muscleMap.primary));
    setPaused(false); setPhase(null); setMore(false);
    setTab((t) => (demoTabs(entry).includes(t) && !(cuesShown && t === 'cues') ? t : cuesShown ? 'demo' : 'cues'));
  }, [entry]);

  const choose = (t: DemoTab) => {
    setTab(t);
    if (has3d && (t === 'muscles' || (t === 'demo' && clip))) setStageOpened(true);
  };
  const stageView = tab === 'muscles' ? 'muscles' : 'demo';
  const stageShown = has3d && stageOpened && (tab === 'muscles' || (tab === 'demo' && !!clip));
  const litShown = litKnob && stageShown && tab === 'demo' && legend.length > 0;

  return (
    <div className="overflow-hidden rounded-xl border border-fel-wire-10 bg-fel-surface" data-testid="library-demo">
      <div role="tablist" aria-label="Ways to see this exercise" className="flex border-b border-white/[0.08]">
        {tabs.map((t) => {
          const Icon = ICON[t];
          return (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => choose(t)} data-testid={`demo-tab-${t}`}
              className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 text-[12px] font-bold tracking-wide transition-colors ${tab === t ? 'bg-white/[0.06] text-[#00E5FF]' : 'text-fel-white-60 hover:text-fel-white-80'}`}>
              <Icon className="h-3.5 w-3.5" aria-hidden />{DEMO_TAB_LABEL[t]}
            </button>
          );
        })}
      </div>

      {/* the stage (Demo and Muscles share it; hidden, not unmounted, on the other tabs — its loop stops while hidden) */}
      {has3d && stageOpened && (
        <div className={stageShown ? 'relative' : 'hidden'}>
          <div className="relative aspect-[4/3] w-full bg-gradient-to-b from-[#0b0b12] to-[#05050a] sm:aspect-video">
            <div className={`h-full w-full transition-opacity duration-300 ${stageState === 'ready' ? 'opacity-100' : 'opacity-0'}`}>
              <ExerciseStage view={stageView} clip={clip} hold={entry.avatarHold} muscles={entry.muscleMap} {...(heldGearOn() ? { equipment: band && way?.load === 'instead' ? [] : handGear(entry) } : {})} {...(rig ? { rig } : {})} side={side} onState={setStageState}
                {...(layer ? { layer, speed, paused, onPhase: setPhase } : {})} {...(litKnob ? { lit: litShown && litOn } : {})} />
            </div>
            <StagePreview entry={entry} view={stageView} legend={legend} secondary={secondary} state={stageState} cuesShown={cuesShown} />
          </div>
          {tab === 'demo' && stageState === 'ready' && (
            <span className="pointer-events-none absolute left-2 top-2 rounded bg-fel-backdrop-60 px-2 py-0.5 text-[12px] font-bold tracking-wider text-fel-cyan">
              YOUR ATHLETE{entry.avatarHold != null ? ' · HOLD' : ''}
            </span>
          )}
          {tab === 'demo' && stageState === 'ready' && isBallClip(clip) && (
            <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-fel-backdrop-60 px-2 py-0.5 text-[12px] text-fel-white-70" data-testid="ball-note">The ball isn&apos;t drawn here.</span>
          )}
          {layer && tab === 'muscles' && clip && entry.avatarHold == null && stageState === 'ready' && (
            <div className="absolute bottom-2 right-2 flex overflow-hidden rounded-lg border border-fel-line bg-fel-bg/60 text-[12px] font-bold" role="group" aria-label="Speed" data-testid="muscle-speed">
              <button onClick={() => setPaused((v) => !v)} aria-label={paused ? 'Play' : 'Pause'} data-testid="muscle-pause" className="min-h-[34px] px-3 text-white">
                {paused ? <Play className="h-3.5 w-3.5" aria-hidden /> : <Pause className="h-3.5 w-3.5" aria-hidden />}
              </button>
              {MUSCLE_SPEEDS.map((q) => (
                <button key={q.x} onClick={() => setSpeed(q.x)} aria-pressed={speed === q.x} aria-label={`Speed ${q.x}`} data-testid={`speed-${q.x}`}
                  className={`min-h-[34px] px-3 ${speed === q.x ? 'bg-fel-surface-2 text-white' : 'text-fel-dim'}`}>{q.label}</button>
              ))}
            </div>
          )}
          {layer && tab === 'muscles' && stageState === 'ready' && (
            <button onClick={() => setMore((v) => !v)} aria-expanded={more} data-testid="muscle-label"
              className="absolute left-2 top-2 flex min-h-[34px] max-w-[60%] items-center gap-1.5 rounded-lg border border-fel-line bg-fel-bg/60 px-2.5 text-left text-[12px] font-bold text-white">
              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: ANATOMY_PALETTE.primary }} />{plainLabel(entry.primaryMuscles)}
              <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-fel-dim ${more ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          )}
          {layer && tab === 'muscles' && phase && stageState === 'ready' && (
            <span className={`pointer-events-none absolute bottom-2 left-2 rounded bg-fel-bg/60 px-2 py-0.5 text-[12px] font-bold ${phase === 'work' ? 'text-fel-gold' : 'text-fel-dim'}`} data-testid="muscle-phase">{PHASE_LABEL[phase]}</span>
          )}
          {litShown && (
            <button type="button" id={litId} onClick={() => setLitOn((v) => !v)} aria-pressed={litOn} data-testid="lit-toggle"
              className={`${TYPE.label} fel-press absolute right-2 top-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-fel-backdrop-60 px-4 ${litOn ? 'border-fel-cyan/60 text-fel-cyan' : 'border-fel-wire-20 text-fel-soft'}`}>
              <Eye className="h-4 w-4" aria-hidden />{DEMO_TAB_LABEL.muscles}
            </button>
          )}
          {tab === 'muscles' && (
            <div className="absolute right-2 top-2 flex overflow-hidden rounded-lg border border-fel-wire-15 bg-fel-backdrop-60 text-[12px] font-bold" role="group" aria-label="Which side of the body">
              {(['front', 'back'] as const).map((s) => (
                <button key={s} onClick={() => setSide(s)} aria-pressed={side === s} data-testid={`side-${s}`}
                  className={`min-h-[34px] px-3 ${side === s ? 'bg-fel-wash-15 text-white' : 'text-fel-white-55'}`}>
                  {s === 'front' ? 'Front' : 'Back'}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {litShown && litOn && (
        <ul aria-labelledby={litId} data-testid="lit-legend" className="flex flex-wrap gap-x-4 gap-y-2 border-t border-fel-line px-3 py-3">
          {legend.map((m) => (
            <li key={m.id} className="flex items-center gap-2">
              <span aria-hidden className={`h-3 w-3 shrink-0 rounded-full ${LIT_MARK[m.tier]}`} />
              <span className={`${TYPE.small} ${m.tier === 'primary' ? 'text-fel-text' : 'text-fel-soft'}`}>{m.label}</span>
              <span className={`${TYPE.label} text-fel-dim`}>{m.tier === 'primary' ? 'Main' : 'Also'}</span>
            </li>
          ))}
        </ul>
      )}

      {tab === 'demo' && !clip && (
        <div className="p-4" data-testid="demo-cue-card">
          <div className="flex items-center gap-3 rounded-xl bg-[#16161a] p-4">
            <Dumbbell className="h-8 w-8 shrink-0 text-white/50" aria-hidden />
            <div className="min-w-0 space-y-1">
              <p className="text-[12px] text-fel-white-55">{threeDisabled ? '3D is off on this device.' : cuesShown ? 'No 3D demo for this one yet.' : 'No 3D demo for this one yet. Follow the cues:'}</p>
              {!cuesShown && <ul className="space-y-0.5 text-[13px] text-fel-white-85">{entry.cues.slice(0, 2).map((c) => <li key={c}>{c}</li>)}</ul>}
            </div>
          </div>
        </div>
      )}

      {tab === 'muscles' && (
        <div className="space-y-2 p-3" data-testid="muscle-legend">
          {!has3d && <p className="text-[12px] text-fel-white-50">3D is off on this device. The muscles this works:</p>}
          <ul className="grid grid-cols-1 gap-1.5 min-[380px]:grid-cols-2">
            {legend.map((m) => (
              <li key={m.id} className="flex items-center gap-2 text-[12px]">
                <span aria-hidden className="h-3 w-3 shrink-0 rounded-sm border border-black/40" style={{ background: m.tier === 'primary' ? ANATOMY_PALETTE.primary : secondary }} />
                <span className={m.tier === 'primary' ? 'text-white' : 'text-fel-white-70'}>{m.label}</span>
                <span className="text-[12px] uppercase tracking-wide text-fel-white-50">{m.tier === 'primary' ? 'Main' : 'Also'}{m.view !== 'both' && m.view !== side ? ` · ${m.view}` : ''}</span>
              </li>
            ))}
          </ul>
          {layer && has3d && more && (
            <ul className="space-y-1 text-[12px] text-fel-soft" data-testid="muscle-more">
              {legend.map((m) => <li key={m.id}><b className="text-white">{m.label}{MUSCLE_PLAIN[m.id as MuscleId].name === m.label ? '' : `, ${MUSCLE_PLAIN[m.id as MuscleId].name[0].toLowerCase()}${MUSCLE_PLAIN[m.id as MuscleId].name.slice(1)}`}.</b> {MUSCLE_PLAIN[m.id as MuscleId].does}</li>)}
            </ul>
          )}
          {layer && has3d && <p className="text-[12px] text-fel-dim" data-testid="muscle-note">{TEACHING_NOTE}</p>}
          {legend.some((m) => m.view !== 'both' && m.view !== side) && (
            <button onClick={() => setSide(side === 'front' ? 'back' : 'front')} className="inline-flex items-center gap-1 text-[12px] text-fel-cyan/80">
              <RotateCcw className="h-3 w-3" aria-hidden /> Turn to the {side === 'front' ? 'back' : 'front'}
            </button>
          )}
        </div>
      )}

      {tab === 'cues' && (
        <div className="space-y-3 p-4" data-testid="demo-cues">
          <div>
            <h5 className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-fel-white-50">Think about</h5>
            <ul className="space-y-1.5 text-[15px] leading-snug text-white">{entry.cues.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
          {entry.faults.length > 0 && (
            <div>
              <h5 className="mb-1 text-[12px] font-semibold uppercase tracking-wide text-fel-white-50">Watch for</h5>
              <ul className="space-y-1 text-[13px] text-fel-white-75">{entry.faults.slice(0, 2).map((f) => <li key={f.fault}>{f.fault}. <span className="text-fel-cyan/85">{f.fix}</span></li>)}</ul>
            </div>
          )}
        </div>
      )}

      {tab === 'video' && video && (
        video.kind === 'file' ? (
          <div className="aspect-video w-full bg-black">
            {/* own-storage video autoplays, muted and looped (the premium rule: no tap to start) */}
            <video src={video.src} className="h-full w-full" autoPlay muted loop playsInline preload="metadata" title={`${entry.name} video`} />
          </div>
        ) : (
          <a href={video.href} target="_blank" rel="noreferrer noopener" className="flex min-h-12 items-center justify-center gap-2 bg-[#16161a] px-4 text-sm text-fel-white-70" data-video-outbound>
            <Play className="h-5 w-5 text-[#FF3366]" aria-hidden /> Coach video on YouTube (opens outside FEL)
          </a>
        )
      )}
    </div>
  );
}

/**
 * The stage's first paint (LIBRARY-ANATOMY-2): what the 3D will show, as text, in the same box — the cues for the Demo,
 * the muscles for Muscles — over the stage while it loads, faded out as the 3D fades in. Kept (not faded) if 3D fails.
 */
function StagePreview({ entry, view, legend, secondary, state, cuesShown }: {
  entry: LibraryCard; view: 'demo' | 'muscles'; legend: ReturnType<typeof anatomyLegend>; secondary: string; state: 'loading' | 'ready' | 'failed'; cuesShown: boolean;
}) {
  const shown = state !== 'ready';
  const main = legend.filter((m) => m.tier === 'primary'), also = legend.filter((m) => m.tier !== 'primary');
  return (
    <div aria-hidden={!shown} data-testid="stage-preview" data-shown={shown ? 'true' : 'false'}
      className={`absolute inset-0 flex flex-col justify-center gap-3 overflow-hidden px-5 py-4 transition-opacity duration-300 ${shown ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
      {view === 'demo' ? (cuesShown ? null :
        <div>
          <h5 className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-fel-white-50">Think about</h5>
          <ul className="space-y-1 text-[14px] leading-snug text-fel-white-90">{entry.cues.slice(0, 3).map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-fel-white-50">Main</p>
          <ul className="flex flex-wrap gap-1.5">{main.map((m) => <li key={m.id} className="flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-[12px] text-white"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: ANATOMY_PALETTE.primary }} />{m.label}</li>)}</ul>
          {also.length > 0 && <>
            <p className="text-[12px] font-semibold uppercase tracking-wide text-fel-white-50">Also</p>
            <ul className="flex flex-wrap gap-1.5">{also.map((m) => <li key={m.id} className="flex items-center gap-1.5 rounded-full bg-white/[0.04] px-2.5 py-1 text-[12px] text-fel-white-75"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: secondary }} />{m.label}</li>)}</ul>
          </>}
        </div>
      )}
      <p className="text-[12px] text-fel-white-55" role="status">{state === 'failed' ? 'Couldn’t load 3D on this device.' : 'Loading your athlete…'}</p>
    </div>
  );
}
