'use client';
// SIDE BY SIDE (lane/hoops-online, 2026-12-08): two players, one screen, in 1v1 and 3v3 — the join card, the seats on the HUD, the
// end card with the rematch, and the offer on the start card. The seats themselves are the mode's (lib/hoops/sideBySide.ts): it puts
// `sbs` ('join' | 'live'), `sbsP1` and `sbsP2` (a device name, '' for an empty seat) on the HUD.
//
// A Side by Side game with two players posts nothing (the couch rule: never ranked, staked or paid), so its end card is drawn here
// instead of the shell's; one player alone on `?sbs=1` is a normal game and ends the normal way.
import React, { useEffect, useState } from 'react';
import type { HudValue } from '@/lib/babylon';
import { SBS_COLORS, SBS_PARAM, sideBySideOn, sideBySideRequested } from '@/lib/hoops/sideBySide';

type Hud = Record<string, HudValue>;
const str = (v: HudValue | undefined): string => (typeof v === 'string' ? v : '');

/** Two humans are playing (the seats tipped off with P2 in). */
export function sbsHeadToHead(hud: Hud): boolean { return hud.sbs === 'live' && !!str(hud.sbsP2); }

function Seat({ n, name, waiting }: { n: 1 | 2; name: string; waiting: string }) {
  const color = SBS_COLORS[n - 1];
  return (
    <div data-sbs-seat={n} className="flex min-w-[11rem] flex-1 flex-col items-center gap-1 rounded-2xl border-2 px-4 py-4"
      style={{ borderColor: name ? color : 'rgba(255,255,255,0.18)', background: name ? `${color}22` : 'rgba(255,255,255,0.03)' }}>
      <span className="text-3xl font-black" style={{ color }}>P{n}</span>
      <span className={`text-sm font-black tracking-[0.2em] ${name ? 'text-white' : 'animate-pulse text-fel-white-60'}`}>{name || waiting}</span>
    </div>
  );
}

/** The join card, over the start card while the seats fill. */
export function SideBySideJoin({ hud, phase, modeLabel, onStart }: { hud: Hud; phase: string; modeLabel: string; onStart?: () => void }) {
  if (hud.sbs !== 'join' || (phase !== 'ready' && phase !== 'loading')) return null;
  const p1 = str(hud.sbsP1), p2 = str(hud.sbsP2);
  const line = !p1 ? 'Each player presses A on their own controller (J on the keyboard).'
    : !p2 ? 'P2: press A on another controller, or J on the keyboard. P1: press A again to play the AI alone.'
      : 'P1: press A to tip off.';
  return (
    <div data-sbs-join className="absolute inset-0 z-50 flex items-center justify-center bg-fel-backdrop-70 p-4 backdrop-blur-sm" style={{ fontFamily: 'var(--fel-font-display, ui-monospace)' }}>
      <div className="w-full max-w-xl space-y-4 text-center text-white">
        <p className="text-[12px] font-black tracking-[0.35em] text-fel-white-50">SIDE BY SIDE · {modeLabel}</p>
        <h2 className="text-2xl font-black tracking-wider">TWO PLAYERS, ONE SCREEN</h2>
        <div className="flex flex-wrap justify-center gap-3">
          <Seat n={1} name={p1} waiting="PRESS A" />
          <Seat n={2} name={p2} waiting="PRESS A TO JOIN" />
        </div>
        <p className="text-sm text-fel-white-75" data-sbs-line>{phase === 'loading' ? 'Loading the court… you can sit down now.' : line}</p>
        {phase === 'ready' && onStart ? (
          <button type="button" data-sbs-start onClick={onStart} className="rounded-full bg-[var(--fel-gold,#facc15)] px-5 py-2 text-sm font-black text-black">
            {p2 ? 'TIP OFF' : 'PLAY ALONE'}
          </button>
        ) : null}
        <p className="text-[12px] text-fel-dim">P2 plays the rival{modeLabel === '3V3' ? ' who guards P1, with two AI team-mates' : ''}. Friendly games: nothing is posted or paid.</p>
      </div>
    </div>
  );
}

/** The two seats under the scorebug while two play. */
export function SideBySideSeats({ hud }: { hud: Hud }) {
  if (!sbsHeadToHead(hud)) return null;
  return (
    <div data-sbs-seats className="pointer-events-none absolute left-1/2 top-14 z-30 flex -translate-x-1/2 gap-2 text-[12px] font-black tracking-[0.2em]">
      <span className="rounded-full px-2.5 py-1 text-black" style={{ background: SBS_COLORS[0] }}>P1 · {str(hud.sbsP1)}</span>
      <span className="rounded-full px-2.5 py-1 text-black" style={{ background: SBS_COLORS[1] }}>P2 · {str(hud.sbsP2)}</span>
    </div>
  );
}

export interface SbsResult { p1: number; p2: number; p1Won: boolean }

/** The end card of a two-player game: who won, the score, REMATCH (same seats) or back to one player. */
export function SideBySideEnd({ result, onRematch }: { result: SbsResult | null; onRematch: () => void }) {
  useEffect(() => {
    if (!result) return;
    // a pad's A or START is a rematch (the card is for two people on a couch with controllers in their hands)
    let raf = 0; let armed = false;
    const t0 = performance.now();
    const poll = () => {
      const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
      const down = pads.some((p) => p!.buttons[0]?.pressed || p!.buttons[9]?.pressed);
      if (!down && performance.now() - t0 > 600) armed = true;   // let go of the last game's press first
      if (armed && down) { onRematch(); return; }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [result, onRematch]);
  if (!result) return null;
  const solo = () => { const u = new URL(window.location.href); u.searchParams.delete(SBS_PARAM); window.location.assign(u.toString()); };
  return (
    <div data-sbs-end className="absolute inset-0 z-50 flex items-center justify-center bg-fel-backdrop-75 p-4 backdrop-blur-sm" style={{ fontFamily: 'var(--fel-font-display, ui-monospace)' }}>
      <div className="w-full max-w-md space-y-4 text-center text-white">
        <p className="text-[12px] font-black tracking-[0.35em] text-fel-white-50">SIDE BY SIDE · FINAL</p>
        <h2 className="text-4xl font-black" style={{ color: result.p1Won ? SBS_COLORS[0] : SBS_COLORS[1] }}>{result.p1Won ? 'P1 WINS' : 'P2 WINS'}</h2>
        <p className="text-3xl font-black tabular-nums">
          <span style={{ color: SBS_COLORS[0] }}>{result.p1}</span><span className="px-3 text-fel-quiet">–</span><span style={{ color: SBS_COLORS[1] }}>{result.p2}</span>
        </p>
        <div className="flex justify-center gap-2">
          <button type="button" data-sbs-rematch onClick={onRematch} className="rounded-full bg-[var(--fel-gold,#facc15)] px-5 py-2 text-sm font-black text-black">REMATCH</button>
          <button type="button" onClick={solo} className="rounded-full border border-fel-wire-30 px-5 py-2 text-sm font-black">ONE PLAYER</button>
        </div>
        <p className="text-[12px] text-fel-dim">Same seats for the rematch: press A on a controller, or tap REMATCH. A friendly game: nothing posted.</p>
      </div>
    </div>
  );
}

/** The start card's offer: SIDE BY SIDE (two players, one screen). Hidden on a run that cannot have it, and on a touch-only phone with
 *  no pad (pads on a TV only: there is no split touch deck). */
export function SideBySideOffer({ modeId }: { modeId: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!sideBySideOn()) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get(SBS_PARAM) === '1') return;
    q.set(SBS_PARAM, '1');
    if (!sideBySideRequested(`?${q.toString()}`)) return;
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].some(Boolean) : false;
    setShown(!coarse || pads);
  }, []);
  if (!shown) return null;
  const go = () => { const u = new URL(window.location.href); u.searchParams.set(SBS_PARAM, '1'); window.location.assign(u.toString()); };
  return (
    <div className="mt-3 flex flex-col items-center gap-1" data-sbs-offer={modeId}>
      <button type="button" onClick={go} className="rounded-full border px-3 py-1 text-[12px] font-black tracking-wider text-fel-white-85 hover:bg-fel-wash-10"
        style={{ borderColor: SBS_COLORS[1] }}>
        SIDE BY SIDE · 2 PLAYERS, ONE SCREEN
      </button>
    </div>
  );
}
