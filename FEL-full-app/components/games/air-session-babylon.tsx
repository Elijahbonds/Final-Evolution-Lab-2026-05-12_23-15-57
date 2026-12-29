'use client';

// Shared Babylon host for the air-session family (gymnastics vault, big air).
// makeAirHost(modeKey) returns a GameProps component, mirroring the
// makeTimingHost / makeBoardHost convention — one host, never forked per mode.

import { useEffect, useRef, useState, useCallback } from 'react';
import type { GameProps, GameResult } from './game-shell';
import { useBabylonPlaytestBridge } from './use-babylon-playtest-bridge';
import { BootSplash } from './boot-splash';
import { surfaceBootError } from './boot-error';
import { useBabylonBootRetry } from './use-babylon-boot-retry';
import { runMode, InputBus, type ModePhase, type SessionResult, type HudValue } from '@/lib/babylon';
import { MODES } from '@/lib/babylon/modes/registry';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { BoostGauge } from './boost-hud';
import { HUD_CLEAR_CORNER, HudChip, HudFrame, HudMeter, HudPlate, HudText, HudTopBar, ScoreValue, Scorebug, hudColor, hudMomentTone } from './tv-hud';
import { scoreBarsOneOn } from '@/lib/ui/inGameKit';
import { gameResultFromSession } from '@/lib/sessions/gameResultFromSession';

// Which harness currently owns a given canvas. React mounts effects twice in
// dev: effect A starts an async runMode(), its cleanup fires before A has even
// finished loading, then effect B starts on the SAME canvas. When A's promise
// finally resolves it tears itself down — and engine.dispose() releases the
// WebGL context of the shared canvas, killing B's render loop. The symptom is
// brutal to read: the HUD keeps streaming from B's React state while update()
// is never called again and the canvas stays black.
//
// The token lets a late teardown notice it has been superseded and leave the
// canvas alone. Leaking one dev-only engine is vastly better than a dead frame.
const canvasOwner = new WeakMap<HTMLCanvasElement, object>();


type Hud = Record<string, HudValue>;

/**
 * QA P2-02 (2026-09-27): Stomp showed CLEAN on spawn — a landing grade before any jump. The grade line comes from the
 * mode's landing (AirSessionMode, a movement-lane file), so the HUD holds it: no landing grade, and no BEST, until the
 * rider has been in the air this run. The run-up's own lines (PERFECT STRIDE, BOOST!) still show.
 */
const LANDING_GRADE = /^(STUCK IT!|CLEAN\b|SKETCHY\b|CRASH\b)/;
export function landingReadout(banner: unknown, best: unknown, airborne: boolean): { banner: string; best: string } {
  const b = typeof banner === 'string' ? banner : '';
  return {
    banner: !airborne && LANDING_GRADE.test(b) ? '' : b,
    best: airborne && typeof best === 'string' ? best : '',
  };
}

// IMPROVE (2026-10-06, Big Air items 4 / 6 / 8 / 11 / 13): what the mode published and this bezel never drew. Each reads a
// purpose-built gauge field (RESULTS-TRUTH WA-6 keeps the raw speed / height / spin telemetry off the HUD).
const num = (v: HudValue | undefined): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** The spin dial: the turns so far round a clock face, with the clean-landing windows (± tol of each half turn) marked. */
function SpinDial({ turns, tol }: { turns: number; tol: number }) {
  const R = 26, C = 32;
  const a = Math.abs(turns);
  const clean = Math.abs(a - Math.round(a * 2) / 2) <= tol + 1e-9;
  const deg = (turns % 1) * 360;
  const pt = (d: number, r = R) => [C + r * Math.sin((d * Math.PI) / 180), C - r * Math.cos((d * Math.PI) / 180)] as const;
  const arc = (from: number, to: number) => { const [x0, y0] = pt(from), [x1, y1] = pt(to); return `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`; };
  const w = tol * 360;
  const [nx, ny] = pt(deg, R - 4);
  return (
    <div className="flex flex-col items-center">
      <svg width={64} height={64} viewBox="0 0 64 64" aria-label={`spin ${a.toFixed(2)} turns`}>
        <circle cx={C} cy={C} r={R} fill="rgba(0,0,0,0.45)" stroke="rgba(255,255,255,0.25)" strokeWidth={3} />
        {[0, 180].map((c) => <path key={c} d={arc(c - w, c + w)} stroke={hudColor('you')} strokeWidth={5} fill="none" opacity={0.85} />)}
        <line x1={C} y1={C} x2={nx} y2={ny} stroke={hudColor(clean ? 'you' : 'heat')} strokeWidth={3} strokeLinecap="round" />
        <circle cx={C} cy={C} r={3} fill={hudColor('text')} />
      </svg>
      <ScoreValue value={`${(Math.round(a * 2) / 2) * 360}° · ${a.toFixed(1)}`} size="value" tone={clean ? 'you' : 'heat'} pop={false} />
    </div>
  );
}

/** The run-up's speed bar, with the landing's launch-speed window in green: short of it knuckles, past it overshoots. */
function SpeedBar({ k, lo, hi }: { k: number; lo: number; hi: number }) {
  const inBand = k >= lo && k <= hi;
  return (
    <div className="w-40">
      <HudMeter height="thick" width="100%" round={false} segments={[{ from: lo, to: hi, tone: 'good', alpha: 0.6 }]} markers={[{ at: k, tone: 'text', width: 4 }]} />
      <HudText as="div" size="caption" className="mt-0.5" tone={inBand ? 'good' : k < lo ? 'text' : 'heat'} alpha={!inBand && k < lo ? 0.6 : 1}>
        {inBand ? 'LANDING SPEED' : k < lo ? 'MORE SPEED — STRIDE' : 'TOO FAST — OVERSHOOT'}
      </HudText>
    </div>
  );
}

/** The session's attempts so far: grade, rotation, points, and the hill's or the repeat's note. */
function ScoreSheet({ sheet }: { sheet: string }) {
  const rows = sheet.split(';').filter(Boolean).map((r) => r.split('|'));
  return (
    <HudPlate className="px-2 py-1">
      {rows.map(([g, rot, pts, note], i) => (
        <div key={i} className="flex gap-2">
          <HudText size="caption" alpha={0.45}>#{i + 1}</HudText>
          <HudText size="caption" alpha={0.8} className="w-14">{g}</HudText>
          <HudText size="caption" alpha={0.8} className="w-16">{rot}</HudText>
          <HudText size="caption" tone="score" className="w-10 text-right">{pts}</HudText>
          <HudText size="caption" tone="heat">{note}</HudText>
        </div>
      ))}
    </HudPlate>
  );
}

export function makeAirHost(modeKey: string, title: string) {
  function AirBabylon({ onEnd }: GameProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const busRef = useRef<InputBus | null>(null);
    const endedRef = useRef(false);
    // The harness effect must NOT depend on onEnd's identity. A parent that
    // passes an inline arrow (very common) gives a new function every render,
    // the effect re-runs, and a SECOND Babylon engine is created on the same
    // canvas — they share one WebGL context and the frame goes black while the
    // HUD keeps updating from the other instance.
    const onEndRef = useRef(onEnd);
    onEndRef.current = onEnd;
    const [phase, setPhase] = useState<ModePhase>('loading');
    const [countdown, setCountdown] = useState<number | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [hud, setHud] = useState<Hud>({});
  const { bootAttempt, retryBoot } = useBabylonBootRetry({ busRef, endedRef, setPhase, setCountdown, setLoadError, reset: () => setHud({}) });
    const [airborne, setAirborne] = useState(false);   // QA P2-02: has this run left the ground yet?
    useBabylonPlaytestBridge(modeKey, () => ({ phase, countdown, loadError, hud }), busRef.current);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const token = {};
      canvasOwner.set(canvas, token);
      const bus = new InputBus();
      busRef.current = bus;
      let stop: (() => void) | null = null;
      let disposed = false;

      const startTimer = setTimeout(() => {
        if (disposed) return;
        runMode(MODES[modeKey], {
        canvas,
        input: bus,
        onPhase: (p, d) => {
          if (disposed) return;
          setPhase(p);
          setCountdown(typeof d === 'number' ? d : null);
          if (p === 'error') setLoadError(typeof d === 'string' ? d : 'load failed');
        },
        onHud: (u) => { if (!disposed) { setHud((prev) => ({ ...prev, ...u })); if (u.phase === 'Air' || u.phase === 'Land') setAirborne(true); } },
        resultSink: async (r: SessionResult) => {
          if (endedRef.current) return;
          endedRef.current = true;
          onEndRef.current(gameResultFromSession(r, {
            won: r.outcome === 'win',
            headline: r.stats?.judgeBest !== undefined
              ? `${r.outcome === 'win' ? 'STOMPED THE FINAL' : 'FINAL OVER'} · JUDGES BEST ${Number(r.stats.judgeBest).toFixed(1)}`
              : r.outcome === 'win' ? 'ROUTINE LANDED' : 'SESSION COMPLETE',
          }));
        },
      }).then((s) => {
        // If a newer mount already claimed this canvas, do NOT run our teardown —
        // it would dispose the engine holding the shared WebGL context.
        if (disposed) { if (canvasOwner.get(canvas) === token) s(); return; }
        stop = s;
      })
        .catch((e) => surfaceBootError(e, { disposed, setPhase, setLoadError }));
      }, 0);

      return () => {
        disposed = true;
        clearTimeout(startTimer);
        if (canvasOwner.get(canvas) === token) stop?.();
      };
    }, [bootAttempt]);   // callbacks are refs; bootAttempt remounts after a rejected runMode().

    const tapStart = useCallback(() => {
      busRef.current?.emit({ t: 'button', btn: 'START', pressed: true });
    }, []);

    const readout = landingReadout(hud.banner, hud.best, airborne);
    return (
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-fel-wire-10 bg-black">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" />
        {/* TV HUD (A9.13, lane/tv-hud): every readout on the shared system — same keys, same gates, same slots. */}
        <HudFrame>
        {phase === 'playing' && <BoostGauge hud={hud} className="absolute inset-x-0 bottom-24 z-20" />}

        {/* ui.scoreBarsOne (2026-12-29, owner: "Same arrangement as the other 13 modes"): the kit's bar, the score at the left end,
            the attempt and its phase at the right end. Under it, in one column with it: at the left the NEXT foot / COMBO / BEST
            chips, the trick's name, the note and the judges' best, in their old order; at the right the score sheet, the spin dial
            and the speed bar (under the left block where a phone is too narrow for both). At 0 the two columns as they were. */}
        {phase === 'playing' && (() => {
          const side = (
            <>
            {typeof hud.sheet === 'string' && hud.sheet && <ScoreSheet sheet={hud.sheet} />}
            {num(hud.dialTurns) !== null && <SpinDial turns={num(hud.dialTurns)!} tol={num(hud.dialTol) ?? 0.15} />}
            {num(hud.speedK) !== null && num(hud.bandLoK) !== null && num(hud.bandHiK) !== null && (
              <SpeedBar k={num(hud.speedK)!} lo={num(hud.bandLoK)!} hi={num(hud.bandHiK)!} />
            )}
            </>
          );
          if (!scoreBarsOneOn()) return (
            <>
          <div className="absolute left-4 top-4 z-20 flex flex-col items-start">
            <ScoreValue value={String(hud.score ?? 0)} size="score" tone="score" />
            <HudText size="label" alpha={0.6}>ATTEMPT {String(hud.attempt ?? '—')} · {String(hud.phase ?? '')}</HudText>
            {/* nextFoot is the cadence mechanic's core readout — which stride
                comes next — and the bezel dropped it (same trap as the 3PT
                board and football's drive state: published is not rendered).
                combo/best are the scoring accelerators. */}
            <div className="mt-1 flex items-center gap-2">
              {typeof hud.nextFoot === 'string' && hud.nextFoot && String(hud.phase) === 'Run' && (
                <HudChip plate={false} fill={0.15} tone="you" className="rounded">
                  NEXT {hud.nextFoot === 'L' ? '◀ LEFT' : 'RIGHT ▶'}
                </HudChip>
              )}
              {typeof hud.combo === 'number' && hud.combo >= 2 && (
                <HudChip plate={false} fill={0.15} tone="score" className="rounded">COMBO x{hud.combo}</HudChip>
              )}
              {readout.best && (
                <HudChip plate={false} alpha={0.6} className="rounded" style={{ background: 'rgba(255, 255, 255, 0.1)' }}>BEST {readout.best}</HudChip>
              )}
            </div>
            {readout.banner && (
              <HudChip size="value" tone={hudMomentTone(readout.banner)} className="mt-2">{readout.banner}</HudChip>
            )}
            {typeof hud.note === 'string' && hud.note && (
              <HudText as="div" size="label" tone="heat" className="mt-1">{hud.note}</HudText>
            )}
            {typeof hud.judge === 'string' && hud.judge && (
              <HudText as="div" size="label" alpha={0.55} className="mt-1">JUDGES BEST {hud.judge}</HudText>
            )}
          </div>
          <div className="absolute right-4 top-4 z-20 flex flex-col items-end gap-2">{side}</div>
            </>
          );
          return (
            <div {...HUD_CLEAR_CORNER} className="absolute inset-x-0 top-0 z-20 flex flex-col">
              <HudTopBar flow align="center" gap>
                <Scorebug><ScoreValue value={String(hud.score ?? 0)} size="score" tone="score" /></Scorebug>
                <HudChip data-hud="air-attempt" size="label" alpha={0.85}>ATTEMPT {String(hud.attempt ?? '—')} · {String(hud.phase ?? '')}</HudChip>
              </HudTopBar>
              <div data-hud-under-bar className="flex flex-wrap items-start justify-between gap-2 px-4">
                <div className="flex min-w-0 flex-col items-start">
                  <div className="flex flex-wrap items-center gap-2">
                    {typeof hud.nextFoot === 'string' && hud.nextFoot && String(hud.phase) === 'Run' && (
                      <HudChip tone="you">NEXT {hud.nextFoot === 'L' ? '◀ LEFT' : 'RIGHT ▶'}</HudChip>
                    )}
                    {typeof hud.combo === 'number' && hud.combo >= 2 && <HudChip tone="score">COMBO x{hud.combo}</HudChip>}
                    {readout.best && <HudChip alpha={0.6}>BEST {readout.best}</HudChip>}
                  </div>
                  {readout.banner && (
                    <HudChip size="value" tone={hudMomentTone(readout.banner)} className="mt-2">{readout.banner}</HudChip>
                  )}
                  {typeof hud.note === 'string' && hud.note && (
                    <HudText as="div" size="label" tone="heat" className="mt-1">{hud.note}</HudText>
                  )}
                  {typeof hud.judge === 'string' && hud.judge && (
                    <HudText as="div" size="label" alpha={0.55} className="mt-1">JUDGES BEST {hud.judge}</HudText>
                  )}
                </div>
                <div className="ml-auto flex flex-col items-end gap-2">{side}</div>
              </div>
            </div>
          );
        })()}

        {phase === 'playing' && (hud.stomp === 'now' || (typeof hud.coach === 'string' && hud.coach)) && (
          <div className="absolute inset-x-0 top-[28%] z-20 text-center">
            {hud.stomp === 'now'
              ? <HudChip plate={false} fill={0.2} tone="score" size="banner" className="rounded">B · STOMP</HudChip>
              : <HudChip plate={false} size="value" className="rounded" style={{ background: 'rgba(0, 0, 0, 0.4)' }}>{String(hud.coach)}</HudChip>}
          </div>
        )}

        {phase === 'playing' && typeof hud.hint === 'string' && hud.hint && (
          <HudText as="div" size="caption" alpha={0.5} className="absolute inset-x-0 bottom-2 z-10 px-3 text-center">{hud.hint}</HudText>
        )}
        </HudFrame>

        <BootSplash
          modeId={modeKey}
          title={title}
          phase={phase}
          detail={phase === 'error' ? (loadError ?? undefined) : (countdown ?? undefined)}
          onStart={tapStart}
          onRetry={retryBoot}
        />

        {(phase === 'playing' || phase === 'countdown') && busRef.current && (
          <TouchOverlay bus={busRef.current} modeId={modeKey} visible />
        )}
      </div>
    );
  }
  AirBabylon.displayName = `AirBabylon(${modeKey})`;
  return AirBabylon;
}
