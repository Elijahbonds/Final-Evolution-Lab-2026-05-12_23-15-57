'use client';

// FEL Babylon 3V3 Streetball stage (M48). THIN host: owns the <canvas>, boots
// the shared Babylon harness with the ThreeVThree ModeDefinition, and bridges
// phase/HUD/result into the existing GameShell pipeline. All gameplay lives in
// lib/babylon/* cores (BasketballCore + PlayerSlot + TeammateBrain).

import { readCourtLocation } from '@/lib/babylon/nexus/courtLocations';
import { courtArtSkin } from '@/lib/modes/art/apply-art-card';
import { useEffect, useRef, useState, useCallback } from 'react';
import type { GameProps, GameResult } from './game-shell';
import { BootSplash } from './boot-splash';
import { surfaceBootError } from './boot-error';
import { useBabylonBootRetry } from './use-babylon-boot-retry';
import { runMode, InputBus, type ModePhase, type SessionResult, type HudValue } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { hnode } from './hud-format';
import { HUD_TEXT_ALPHA, HudBanner, HudChip, HudFrame, HudMeter, HudPlate, HudText, ScoreValue, Scorebug } from './tv-hud';
import { PerfGradeChip } from './perf-grade/grade-chip';   // lane/perf-grade: the live Performance Grade (perf.grade, perf.gradeHoops3v3)
import { HoopsShotMeter } from './hoops-shot-meter';
import { HoopsShotClock } from './hoops-shot-clock';   // lane/hoops-shot-core: ELITE's shot clock on the scorebug
import { overtimeHeadline, gameClockText } from '@/lib/babylon/modes/threevthreeOvertime';   // lane/hoops-overtime (NB-3): a tie at the horn is sudden death
import { MicCaption, MicToggle } from './mic-caption';   // THE MIC (2026-09-24): what the court's MC just said, and the voice switch
import { HoopsBottomStack, StackLine } from './hoops-bottom-stack';   // hoops-p08: one column for the bottom layers
import { recordCupResult } from '@/lib/hoops/lastFormStore';   // lane/hoops-online: a Last Form Standing game reports to its bracket
import { SideBySideEnd, SideBySideJoin, SideBySideSeats, sbsHeadToHead, type SbsResult } from './side-by-side';   // lane/hoops-online: two players, one screen
import { useHintDevice, useHoopsHint } from './use-hoops-hint';   // hoops-p08: the hint for the first plays, in the device's words
import { passKey } from '@/lib/babylon/ui/hudHints';
import { HoopsEvoHud, HoopsEvoReady } from './hoops-evo';   // lane/hoops-powers: the form, the evolution chip and the rule card

type Hud = Record<string, HudValue>;

export default function ThreeVThreeBabylon({ onEnd }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busRef = useRef<InputBus | null>(null);
  const endedRef = useRef(false);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const [phase, setPhase] = useState<ModePhase>('loading');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hud, setHud] = useState<Hud>({});
  // lane/hoops-online SIDE BY SIDE: two players played this game (the mode's sbs HUD) — its end is the couch's card, never the shell's
  const sbsTwoRef = useRef(false);
  const [sbsEnd, setSbsEnd] = useState<SbsResult | null>(null);
  const { bootAttempt, retryBoot } = useBabylonBootRetry({ busRef, endedRef, setPhase, setCountdown, setLoadError, reset: () => setHud({}) });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bus = new InputBus();
    busRef.current = bus;
    let stop: (() => void) | null = null;
    let disposed = false;
    let sbsSeen: Hud = {};   // lane/hoops-online: the seats the mode last reported
    // SIDE BY SIDE: note the seats from each HUD update (kept off the onHud line, which stays `(u) => ... setHud(` for the controls scan)
    const noteSbs = (u: Hud) => { if (u.sbs !== undefined || u.sbsP2 !== undefined) { sbsSeen = { ...sbsSeen, ...u }; sbsTwoRef.current = sbsHeadToHead(sbsSeen); } };

    const resultSink = async (r: SessionResult) => {
      if (endedRef.current) return;
      endedRef.current = true;
      if (sbsTwoRef.current) { setSbsEnd({ p1: r.score, p2: Number(r.stats?.foeScore ?? 0), p1Won: r.outcome === 'WIN' }); return; }   // SIDE BY SIDE: posts nothing
      // NB-3: the mode never ends level (a tie at the horn is sudden-death overtime), so it ends WIN or LOSS only — the
      // level-game branch (its headline 'dead even') is gone: tests/locomotion/verdict-contract.test.ts holds the host to what the mode emits
      const won = r.outcome === 'WIN';
      const result: GameResult = {
        score: r.score,
        stats: r.stats, outcome: r.outcome,   // pass 5 phase 3: the proof line reads these
        opponentScore: r.stats?.foeScore ?? 0,
        won,
        duration: r.durationSec,
        // NB-3: a game decided in overtime says so ('WON IN OT')
        headline: overtimeHeadline(won, Number(r.stats?.overtimes ?? 0)) ?? (won ? 'GAME WON' : 'GAME OVER'),
      };
      recordCupResult(typeof window !== 'undefined' ? window.location.search : '', won, r.score, Number(r.stats?.foeScore ?? 0));   // no-op off a bracket
      onEndRef.current(result);
    };

    // StrictMode runs effect -> cleanup -> effect. Starting the harness
    // immediately means the PHANTOM mount also builds a Babylon engine, and its
    // cleanup cannot cancel it — `stop` is not assigned until the async load
    // resolves. Two engines then sit on the SAME canvas sharing one WebGL
    // context and fight, and the loser renders nothing: the HUD streams happily
    // from one instance while the canvas shows an empty void. Measured on this
    // mode: mountVenue ran TWICE and the scene came out at 5 meshes.
    // Deferring by a tick lets the phantom mount be cancelled before it builds.
    // Identical fix to the one the Dunk host needed.
    const startTimer = setTimeout(() => {
      if (disposed) return;
      runMode(MODES.threevthree, {
        canvas,
        location: readCourtLocation(),   // court location pick (docs/SPEC-COURT-LOCATIONS.md)
        applySkin: courtArtSkin,   // PIPELINES (2026-10-06): the player's court art card, a centre-court decal
        input: bus,
        onPhase: (p, cd) => {
          setPhase(p);
          setCountdown(p === 'countdown' && typeof cd === 'number' ? cd : null);
          setLoadError(p === 'error' ? (typeof cd === 'string' ? cd : 'Failed to load this mode.') : null);
        },
        onHud: (u) => { noteSbs(u); setHud((prev) => ({ ...prev, ...u })); },
        resultSink,
      })
        .then((s) => {
          if (disposed) { s(); return; }
          stop = s;
        })
        .catch((e) => surfaceBootError(e, { disposed, label: '[FEL-HOOPS3] boot failed', setPhase, setLoadError }));
    }, 0);

    return () => {
      disposed = true;
      clearTimeout(startTimer);
      stop?.();
      busRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- G7: the stage is owned by the mount; callbacks are read through refs.
  }, [bootAttempt]);

  const emit = useCallback((e: Parameters<InputBus['emit']>[0]) => {
    busRef.current?.emit(e);
  }, []);

  const tapStart = useCallback(() => {
    emit({ t: 'button', btn: 'START', pressed: true });
  }, [emit]);
  // lane/hoops-powers: the EVO chip is the L3 press (the same wire as the pad's L3 and the keys' V)
  const evolve = useCallback(() => { emit({ t: 'button', btn: 'LS', pressed: true }); emit({ t: 'button', btn: 'LS', pressed: false }); }, [emit]);

  const meter = typeof hud.shotMeterT === 'number' ? Math.max(0, Math.min(1, hud.shotMeterT)) : null;
  // hoops-p08: the control hint for the first plays only, never in pad or key words on a touch screen; the pass chip names the
  // device's own button ('J' on the keys, the pad's word for A, none on the touch deck, whose button already says PASS)
  const { device, family } = useHintDevice();
  const hint = useHoopsHint('threevthree', typeof hud.hint === 'string' && hud.hint && phase === 'playing' ? hud.hint : '', hud, phase === 'playing', device, family);   // LANG-PASS B5: + family
  const passBtn = passKey(device, family);
  const pass = typeof hud.passPreview === 'string' && hud.passPreview ? hud.passPreview : '';

  return (
    <div className="relative h-[calc(100dvh-3.25rem)] w-full overflow-hidden rounded-none border-0 bg-transparent">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" />

      {/* TV HUD (A9.13, lane/hud-hoops): the 3v3's readouts on the shared system — same keys, same gates, same slots. */}
      <HudFrame>
      {/* HUD bezel */}
      <div className="absolute inset-x-0 top-0 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-3">
        <Scorebug>
          <ScoreValue value={hnode(hud.score, 0)} size="stat" />
          <HudText size="stat" alpha={HUD_TEXT_ALPHA.faint}>–</HudText>
          <ScoreValue value={hnode(hud.foeScore, 0)} size="stat" />
          {phase === 'playing' && <HoopsShotClock value={hud.shotClock} />}
        </Scorebug>
        <HudChip tone="you" size="body">AST {hnode(hud.ast, 0)}</HudChip>
        {phase === 'playing' && <PerfGradeChip mode="hoops3v3" />}{/* lane/perf-grade: beside the assists */}
        {/* CHOKEPOINT COURT (?choke=1): the rails are on */}
        {typeof hud.court === 'string' && hud.court && <HudChip tone="score" size="caption">{hud.court}</HudChip>}
        {/* SYNERGY (owner brief 2026-09-18): the team's shared gauge — assists, steals, drifts, blocks, dunks and the slipstream fill it; full, it OVERDRIVES for 15 s */}
        {typeof hud.synergy === 'number' && (() => {
          const syn = Math.max(0, Math.min(100, Number(hud.synergy))); const od = Number(hud.overdrive ?? 0);
          return (
            <HudPlate as="span" className="flex items-center px-3 py-1">
              <HudMeter
                layout="inline" label="SYN" height="bar" width="5rem"
                value={od > 0 ? 100 : syn} max={100}
                tone={od > 0 || syn >= 70 ? 'score' : 'you'} fillAlpha={od > 0 ? 1 : syn >= 70 ? 0.85 : 0.8}
                status={od > 0 ? `OVERDRIVE ${od}s` : undefined} statusTone="score"
              />
            </HudPlate>
          );
        })()}
        {/* NB-3: the clock chip names the period in overtime ('OT 30s'), so the copy matches the clock; hoops-flow: a minute or more reads m:ss */}
        <HudChip tone="score" size="body">{typeof hud.time === 'number' ? gameClockText(hud.time, typeof hud.period === 'string' ? hud.period : '') : 'TO 21'}</HudChip>
      </div>

      {/* hoops-p08: the call stays at a third of the stage — on an upright phone (under 640 px) it heads the bottom stack instead, where the
          MC's line cannot sit on it (measured: the 3v3's taller stack reached it) */}
      {phase === 'playing' && <HudBanner text={typeof hud.banner === 'string' ? hud.banner : ''} tone="you" plate={false} className="top-1/3 hidden sm:flex" />}

      {/* hoops-p08: THE BOTTOM STACK, lowest first — IMPROVE (2026-10-06) #7's ONE line for the state you are in (for the first plays),
          #5's chip for what the PASS button would throw right now (the ring under the mate is its colour), the shot meter, the MC's
          line (heard: no subtitle unless CC) — one column, so no layer can sit on another */}
      {phase === 'playing' && (
        <HoopsBottomStack rows={[
          ['hint', hint ? <StackLine text={hint} alpha={0.8} /> : null],
          ['pass', pass ? <HudChip size="caption" tone={pass === 'NO LANE' ? 'text' : 'you'} alpha={pass === 'NO LANE' ? 0.5 : 1}>{passBtn ? `${passBtn} · ${pass}` : pass}</HudChip> : null],
          ['meter', meter !== null ? <HoopsShotMeter t={meter} green={hud.shotMeterGreen} perfect={hud.shotMeterPerfect} /> : null],
          ['mic', typeof hud.mic === 'string' && hud.mic ? <MicCaption flow text={hud.mic} who={hud.micWho} voiced={hud.micVoiced} /> : null],
          ['call', typeof hud.banner === 'string' && hud.banner ? <div className="sm:hidden"><HudBanner flow text={hud.banner} tone="you" plate={false} /></div> : null],
        ]} />
      )}
      <HoopsEvoHud hud={hud} phase={phase} onEvolve={evolve} />
      </HudFrame>

      {phase === 'playing' && <MicToggle />}

      <BootSplash
        modeId="threevthree"
        title="THREES"
        phase={phase}
        detail={phase === 'error' ? (loadError ?? undefined) : (countdown ?? undefined)}
        onStart={tapStart}
        onRetry={retryBoot}
        readyExtra={<HoopsEvoReady modeId="threevthree" />}
      />
      <SideBySideJoin hud={hud} phase={phase} onStart={tapStart} modeLabel="3V3" />
      {phase === 'playing' && <SideBySideSeats hud={hud} />}
      <SideBySideEnd result={sbsEnd} onRematch={() => { setSbsEnd(null); sbsTwoRef.current = false; retryBoot(); }} />

      {/* HOOPS PAUSE (2026-10-06). Owner: "Hoops pause: Controls panel only" — the full OFFENSE / DEFENSE list that sat along the
          bottom here on pause (IMPROVE #7) is in the splash's CONTROLS panel now (lib/babylon/ui/panelLines.ts PANEL_GROUPS): one
          list on the pause, the same as every other mode. */}

      {(phase === 'playing' || phase === 'countdown') && busRef.current && (
        <TouchOverlay
          bus={busRef.current}
          modeId="threevthree"
          visible
          // CALL FOR THE BALL (Elijah item 2): the pad's PASS slot is BALL! whenever `onBall` reads false — shown
          // only while off-ball, same press (button A), same wire LocalInputSource already reads as intent.pass.
          // lane/touch-2k: off the ball the press is a call, not a pass — no swipe to read, so it goes out on the press (touch.passSwipe)
          overrides={hud.onBall === false ? { A: { label: 'BALL!', color: '#fbbf24', swipe: false } } : undefined}
        />
      )}
    </div>
  );
}
