'use client';

// PLAY HERE (finish pass phase 9; docs/NEXUS-STUDIO.md §15): the target's real mode, running over the editor's 3D view from the
// venue open in the Studio, while every panel stays live — an edit in the inspector, the scene tree, the thumb bar or the AI
// builder reaches the running round on its next frame (lib/nexus-studio/playSession.ts). A change the mode cannot take live
// restarts the round and says so here. Practice in the plainest sense: nothing is sent or recorded.

import { useEffect, useRef, useState } from 'react';
import { Square, RotateCcw } from 'lucide-react';
import type { StudioVenueExport } from '@/lib/nexus-studio/exportVenue';
import type { ModePhase, HudValue } from '@/lib/babylon/core/ModeHarness';
import type { StudioPlaySession } from '@/lib/nexus-studio/playSession';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { targetOf } from '@/lib/nexus-studio/targets';
import { C } from './ui';

export interface PlayHereProps {
  /** The venue as the mode loads it (exportVenue with the cast and the venue's scripts): every new value is an edit. */
  exp: StudioVenueExport;
  onStop(): void;
}

export function PlayHere({ exp, onStop }: PlayHereProps) {
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<ModePhase | 'stopped'>('loading');
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sessionRef = useRef<StudioPlaySession | null>(null);
  const expRef = useRef(exp); expRef.current = exp;
  const sentRef = useRef<string>('');
  const label = targetOf(exp.target)?.label ?? 'the game';

  // one session for the panel's life
  useEffect(() => {
    let alive = true;
    void import('@/lib/nexus-studio/playSession').then(({ StudioPlaySession }) => {
      if (!alive) return;
      const s = new StudioPlaySession({
        onPhase: (p) => setPhase(p),
        onHud: (h: Record<string, HudValue>) => {
          if ('score' in h || 'foeScore' in h) setScore((prev) => {
            const [a, b] = prev ? prev.split('–') : ['0', '0'];
            return `${h.score ?? a}–${h.foeScore ?? b}`;
          });
        },
        onRestart: (_why, text) => { setBanner(text); setScore(''); setRound((r) => r + 1); },
        onError: (m) => setError(m),
      });
      sessionRef.current = s;
      (window as unknown as { __NEXUS_STUDIO_PLAY__?: unknown }).__NEXUS_STUDIO_PLAY__ = s;   // the rig reads the live round
      setRound((r) => r + 1);
    });
    return () => {
      alive = false;
      sessionRef.current?.stop(); sessionRef.current = null;
      const w = window as unknown as { __NEXUS_STUDIO_PLAY__?: unknown };
      delete w.__NEXUS_STUDIO_PLAY__;
    };
  }, []);

  // each round on its own canvas (a disposed engine's canvas never draws again), started after the phantom StrictMode mount
  useEffect(() => {
    const s = sessionRef.current, canvas = canvasRef.current;
    if (!round || !s || !canvas) return;
    setError(null); setPhase('loading');
    sentRef.current = JSON.stringify(expRef.current);
    const t = setTimeout(() => { void s.start(canvas, expRef.current); }, 0);
    return () => clearTimeout(t);
  }, [round]);

  // an edit: swapped into the round, or (onRestart) a new round
  useEffect(() => {
    const s = sessionRef.current; if (!s) return;
    const key = JSON.stringify(exp);
    if (key === sentRef.current) return;
    sentRef.current = key;
    s.edit(exp);
  }, [exp]);

  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(null), 4500); return () => clearTimeout(t); }, [banner]);

  const bus = sessionRef.current?.input ?? null;
  return (
    <div className="absolute inset-0 z-30 overflow-hidden" style={{ background: '#000' }} data-testid="play-here" data-phase={phase} data-round={round}>
      <canvas key={round} ref={canvasRef} className="absolute inset-0 h-full w-full touch-none outline-none" data-testid="studio-play-canvas" aria-label={`${label}, playing your venue`} />
      <div className={`pointer-events-none absolute left-2 top-2 z-40 flex min-w-0 items-start gap-2 ${phase === 'ended' ? 'right-[17rem]' : 'right-[9.5rem]'}`}>   {/* clear of the buttons (measured overlap at 390 px) */}
        <span className="min-w-0 max-w-full truncate rounded-md px-2 py-1 text-[12px]" style={{ background: 'rgba(6,9,14,0.72)', color: C.text }} data-testid="play-status">
          {phase === 'loading' ? `Starting ${label}…` : phase === 'ended' ? 'Round over' : `Playing ${label} here`}{score ? ` · ${score}` : ''}
          <span style={{ color: C.dim }}> · practice: nothing is recorded</span>
        </span>
      </div>
      {banner && (
        <div className="pointer-events-none absolute inset-x-3 top-12 z-40 rounded-md px-3 py-2 text-center text-[13px] font-semibold" role="status" style={{ background: 'rgba(255,184,0,0.92)', color: '#050505' }} data-testid="play-restart">{banner}</div>
      )}
      {error && <div className="absolute inset-x-3 top-24 z-40 rounded-md px-3 py-2 text-[13px]" role="alert" style={{ background: 'rgba(20,6,8,0.9)', color: C.crimson }}>{error}</div>}
      {bus && phase === 'playing' && <TouchOverlay bus={bus} modeId={exp.target} visible />}
      <div className="absolute right-2 top-2 z-40 flex gap-1.5">
        {phase === 'ended' && (
          <button type="button" onClick={() => setRound((r) => r + 1)} className="flex h-11 items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold" style={{ background: C.cyan, color: '#050505' }} data-testid="play-again">
            <RotateCcw className="h-4 w-4" aria-hidden /> Play again
          </button>
        )}
        <button type="button" onClick={onStop} className="flex h-11 items-center gap-1.5 rounded-md border px-3 text-[12px] font-semibold" style={{ borderColor: C.line, background: 'rgba(6,9,14,0.8)', color: C.text }} data-testid="play-stop" aria-label="Stop playing and go back to editing">
          <Square className="h-4 w-4" aria-hidden /> Back to editing
        </button>
      </div>
    </div>
  );
}
