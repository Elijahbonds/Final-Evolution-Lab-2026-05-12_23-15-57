'use client';

// Tiebreak Blitz — thin host. The rally is a 3D court (TiebreakMode). This file keeps the start card and
// posts the score the arena ceiling is built from. There is no photo backdrop and no 2D court overlay.
import { useCallback, useEffect, useRef, useState } from 'react';
import { oldPrqLine } from '@/lib/prq-real/play';   // prq.realOn 1: the old PRQ is drawn nowhere
import type { GameProps, GameResult } from '@/components/games/game-shell';
import { useStartWake } from '@/components/games/use-start-wake';
import { BootSplash } from '@/components/games/boot-splash';
import { surfaceBootError } from '@/components/games/boot-error';
import { useBabylonBootRetry } from '@/components/games/use-babylon-boot-retry';
import { runMode, InputBus, type ModePhase, type SessionResult, type HudValue } from '@/lib/babylon';
import { gradeReactBase } from '@/lib/babylon/core/TiebreakBlitz';
import { makeTiebreakMode } from '@/lib/babylon/modes/TiebreakMode';

const TARGET = 7;

type Hud = Record<string, HudValue>;

const canvasOwner = new WeakMap<HTMLCanvasElement, object>();

export default function TiebreakGame({ grade, prq, onEnd }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busRef = useRef<InputBus | null>(null);
  const [started, setStarted] = useState(false);
  const endedRef = useRef(false);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const gradeRef = useRef(grade);
  gradeRef.current = grade;
  // SHARED-START-UNSTICK: any key, pad button, stick or tap on the card serves — not only a click on the pill.
  const wake = useStartWake(!started, () => setStarted(true));
  const [phase, setPhase] = useState<ModePhase>('loading');
  const [hud, setHud] = useState<Hud>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const { bootAttempt, retryBoot } = useBabylonBootRetry({ busRef, endedRef, setPhase, setLoadError, reset: () => setHud({}) });

  useEffect(() => {
    if (!started) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const token = {};
    canvasOwner.set(canvas, token);
    const bus = new InputBus();
    busRef.current = bus;
    let stop: (() => void) | null = null;
    let disposed = false;

    const resultSink = async (r: SessionResult) => {
      if (endedRef.current) return;
      endedRef.current = true;
      const myPts = Number(r.stats?.myPts ?? 0);
      const aiPts = Number(r.stats?.aiPts ?? 0);
      const bestRally = Number(r.stats?.bestRally ?? 0);
      const won = r.outcome === 'WIN' || r.outcome === 'win';
      const result: GameResult = {
        // WA-22 (RESULTS-TRUTH): post the game score (7-0), not the points scale.
        score: myPts,
        opponentScore: aiPts,
        won,
        duration: r.durationSec,
        headline: won ? `${myPts}-${aiPts} — TIEBREAK` : `${myPts}-${aiPts} — NEXT BREAKER`,
        stats: r.stats,
        outcome: r.outcome,
        maxCombo: bestRally,
      };
      onEndRef.current(result);
    };

    const startTimer = setTimeout(() => {
      if (disposed) return;
      runMode(makeTiebreakMode({
        reactBase: gradeReactBase(gradeRef.current.key),
        // Live miss check. The arena ceiling reads this exact rate off this file.
        aiNets: (rally) => Math.random() < 0.16 + rally * 0.05,
      }), {
        canvas,
        input: bus,
        onPhase: (p, cd) => {
          setPhase(p);
          setLoadError(p === 'error' ? (typeof cd === 'string' ? cd : 'Failed to load this mode.') : null);
          // The card already woke the player. The harness has its own ready gate; open it so play starts.
          if (p === 'ready') bus.emit({ t: 'button', btn: 'A', pressed: true });
        },
        onHud: (u) => setHud((prev) => ({ ...prev, ...u })),
        resultSink,
      }).then((s) => {
        if (disposed) { if (canvasOwner.get(canvas) === token) s(); return; }
        stop = s;
      }).catch((e) => surfaceBootError(e, { disposed, label: '[FEL-TIEBREAK] boot failed', setPhase, setLoadError }));
    }, 0);

    return () => {
      disposed = true;
      clearTimeout(startTimer);
      if (canvasOwner.get(canvas) === token) stop?.();
      busRef.current = null;
    };
  }, [started, bootAttempt]);

  const emit = useCallback((e: Parameters<InputBus['emit']>[0]) => { busRef.current?.emit(e); }, []);
  const tapStart = useCallback(() => emit({ t: 'button', btn: 'START', pressed: true }), [emit]);

  const myPts = Number(hud.myPts ?? 0);
  const aiPts = Number(hud.aiPts ?? 0);
  const banner = typeof hud.banner === 'string' ? hud.banner : '';
  // IMPROVE (2026-10-06) #10 #11 #12 #17: the match call, the live rally, where the last swing landed in the window, the
  // warm-up count. All sent by TiebreakMode; the host only draws them.
  const call = typeof hud.call === 'string' ? hud.call : '';
  const rally = Number(hud.rally ?? 0);
  const bestRally = Number(hud.bestRally ?? 0);
  const hitAt = Number(hud.hitAt ?? -1);
  const warmup = Number(hud.warmup ?? 0);
  const warmTotal = Number(hud.warmTotal ?? 0);

  return (
    // gameplay-clean-2 (2026-11-03): THE COURT ON A SIDEWAYS PHONE. The court box used to sit inside a plain `relative w-full`
    // wrapper with the SWING buttons under it. On a short landscape screen app/game-surface.css sets every aspect-[16/10] box to
    // height:100% of its parent, and that wrapper had no height, so the court collapsed to 0 px: a black screen before the
    // first press, then only the two SWING buttons (the gameplay-clean rig's photographs). The box is now the host's root,
    // holding its canvas directly, so the console stage's own rule (game-surface.css §1, `> div:has(> canvas)`) frames it like
    // every other host; the SWING buttons ride inside it, one per bottom corner (thumbs; the shell's buttons own the
    // bottom centre).
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-fel-wire-10 bg-black">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" />
        {started && phase === 'playing' && (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-4 py-3 font-mono">
            <span className="fel-panel px-3 py-1 text-lg text-white">YOU {myPts}</span>
            <span className="fel-panel px-3 py-1 text-sm text-fel-white-80">
              {warmup > 0 ? `WARM-UP ${warmTotal - warmup + 1}/${warmTotal}` : call || `TO ${TARGET} · WIN BY 2`}
            </span>
            <span className="fel-panel px-3 py-1 text-lg text-white">AI {aiPts}</span>
          </div>
        )}
        {started && banner && (
          <div className="pointer-events-none absolute inset-x-0 top-[18%] flex flex-col items-center gap-1 px-4">
            <span className="fel-panel px-4 py-2 text-center text-xl font-black text-[#00FF9D]">{banner}</span>
            {hitAt >= 0 && (
              // #12: where the swing landed in the window — the left edge is the ring closing, the right edge the ball on you
              <span className="fel-panel relative h-2 w-40 overflow-hidden rounded-full bg-fel-wash-10" aria-label="swing timing">
                <span className="absolute inset-y-0 w-1 rounded-full bg-[#00FF9D]" style={{ left: `calc(${Math.round(hitAt * 100)}% - 2px)` }} />
              </span>
            )}
          </div>
        )}
        {started && phase === 'playing' && (rally > 0 || bestRally > 0) && (
          // #11: the live rally, so a long one is felt building, and the match's best
          <div className="pointer-events-none absolute left-3 top-14 font-mono">
            <span className="fel-panel px-3 py-1 text-sm text-white">
              RALLY <span className="text-[#00FF9D]">{rally}</span>{bestRally > 0 && <span className="text-fel-white-50"> · BEST {bestRally}</span>}
            </span>
          </div>
        )}
        {started && phase === 'playing' && (
          <div className="pointer-events-none absolute bottom-3 right-3 font-mono text-[12px] text-fel-white-50">
            {oldPrqLine(prq, gradeRef.current.label)}
          </div>
        )}
        <BootSplash
          modeId="tiebreak"
          title="TIEBREAK BLITZ"
          phase={phase}
          detail={phase === 'error' ? (loadError ?? undefined) : undefined}
          onStart={tapStart}
          onRetry={retryBoot}
        />
        {/* gameplay-clean (2026-10-28): z-50, above the splash. At z-10 the boot splash (z-40, phase 'loading' until this card
            starts the boot) covered it: the player saw LOADING ARENA… with no end — the audit rig sat on it 170 s, twice —
            and the FIRST SERVE card that starts everything was underneath. */}
        {!started && (
          <div onPointerDown={wake.onPointerDown} className="absolute inset-0 z-50 flex cursor-pointer flex-col items-center justify-center gap-4 bg-fel-backdrop-80 p-6 text-center">
            <h2 className="fel-heading text-4xl text-white">TIEBREAK BLITZ</h2>
            <p className="max-w-md text-sm text-gray-300">
              First to {TARGET}, win by 2. The ball comes in on one side — swing <span className="text-[#00FF9D]">← / →</span> when the green ring closes on it. The window tightens as the rally and the lead grow.
            </p>
            <button onClick={() => setStarted(true)} className="rounded-lg bg-[#00FF9D] px-8 py-3 font-bold text-black transition hover:bg-[#00d986]">FIRST SERVE</button>
            <p className="font-mono text-[12px] tracking-widest text-fel-white-50">ANY KEY · ANY BUTTON · TAP</p>
          </div>
        )}
      {started && (
        <>
          <button className="absolute bottom-4 left-4 z-20 rounded-lg bg-[#00FF9D]/20 px-10 py-4 font-bold text-[#00FF9D] backdrop-blur-sm active:bg-[#00FF9D]/40" onPointerDown={(e) => { e.preventDefault(); emit({ t: 'dpad', dir: 'left', pressed: true }); }}>← SWING</button>
          <button className="absolute bottom-4 right-4 z-20 rounded-lg bg-[#00FF9D]/20 px-10 py-4 font-bold text-[#00FF9D] backdrop-blur-sm active:bg-[#00FF9D]/40" onPointerDown={(e) => { e.preventDefault(); emit({ t: 'dpad', dir: 'right', pressed: true }); }}>SWING →</button>
        </>
      )}
    </div>
  );
}
