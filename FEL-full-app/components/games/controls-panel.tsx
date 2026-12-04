'use client';

// ControlsPanel — the CONTROLS screen: on the READY card before START, and on the pause (controls-screen, console-view
// lane, 2026-10-06). One panel for every mode, filled from the mode's own button map (lib/ui/controlsScreen.ts).
//
// Owner, verbatim: "Can we take off that wall of text when the game starts, maybe have that show as a beginning screen
// for the controls." Picks: during play nothing; before START this screen, and pausing shows the same one; every mode.
//
// What it shows: the rows for the device in use — a connected pad, else a touch screen, else the keys (pickDevice) — with
// a chooser on READY to read another device's list; then the mode's own words (its static hint, split into lines),
// which the harness now keeps off the play screen (lib/babylon/ui/staticControls.ts).
//
// SPANS ONLY: on the pause the panel sits inside PausedLayer's full-screen <button>, where a <div> or a nested <button>
// is invalid — so there it has no chooser (`chooser={false}`), and every box is a span with a display class.
// No z-index anywhere (pausedLayer.scan.test holds the pause to that).
//
// FIT (controls-screen-2, 2026-10-06). Owner: "Yes to both proposed fixes for texts …" — a pad cannot scroll, so the list
// has to fit. The curated short lists (lib/babylon/ui/panelLines.ts) make every mode fit at 844x390, 1280x720 and
// 1080p; this is the net under them for a size or a state nobody measured (a body player's longer list, a 932x430
// phone): when the box still cuts something, the rows and lines step down in size — never below FIT_MIN (0.85) of it —
// until it all shows. It reads the box, so it re-runs when the box changes (a rotate, the body's card opening above it).
//
// HOOPS PAUSE (2026-10-06). Owner: "Hoops pause: Controls panel only" — the 1v1 and 3v3 pause no longer draw their own
// full list along the bottom; this panel carries it, as titled OFFENSE / DEFENSE groups (lib/babylon/ui/panelLines.ts
// PANEL_GROUPS). Those lists are longer than any box on a sideways phone: past FIT_MIN the lines scroll in their own box
// (`min-h-0 overflow-y-auto` in a column the panel's max height bounds), and the panel never spills off the screen.
// Every other mode is one untitled group: its markup is what it was.

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { sessionStore } from '@/lib/babylon/core/sessionStore';
import { CONTROLS_DEVICES, DEVICE_LABEL, controlsSheet, detectDevice, fitScale, type ControlsDevice } from '@/lib/ui/controlsScreen';
import { detectPadFamily, type PadFamily } from '@/lib/input/padLabels';
import { lineSize } from '@/lib/design/type';
import { TouchLayoutSettings, showTouchLayoutSettings } from './touch-layout-settings';   // lane/touch-2k: stick size + left-handed (hoops touch)

/** How much of the panel's content its box cuts off: the panel's own overflow and its lines' scroll box. */
function cutPx(panel: HTMLElement): number {
  const lines = panel.querySelector<HTMLElement>('[data-controls-lines]');
  const rows = panel.querySelector<HTMLElement>('[data-controls-rows]');
  return Math.max(panel.scrollHeight - panel.clientHeight, lines ? lines.scrollHeight - lines.clientHeight : 0,
    rows ? rows.scrollHeight - rows.clientHeight : 0);
}

// useLayoutEffect warns on the server (the splash renders there): the fit is a browser-only measure anyway
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function ControlsPanel({ modeId, hint, chooser = true, className = '' }: {
  modeId: string;
  /** The line the host was built with, for a mode that writes no static hint of its own (board / timing hosts). */
  hint?: string;
  /** READY: the device chooser. The pause: none (the panel is inside the pause's button). */
  chooser?: boolean;
  className?: string;
}) {
  const view = useSyncExternalStore(sessionStore.subscribe, sessionStore.view, sessionStore.view);
  const body = view.body !== 'off';
  const [device, setDevice] = useState<ControlsDevice>(() => detectDevice());
  // CONTROLLER-TRY-FIX item 4: the pad in use names its own buttons (an Xbox pad's RT, a DualSense's CROSS); null = the generic words
  const [family, setFamily] = useState<PadFamily | null>(null);
  useEffect(() => {
    // a pad plugged in (or first pressed) while the card is up is the device in use
    const on = (): void => { setDevice('pad'); setFamily(detectPadFamily()); };
    const off = (): void => { setDevice(detectDevice()); setFamily(detectPadFamily()); };
    setFamily(detectPadFamily());   // after mount only: the server's markup (and a test's) is the generic words
    window.addEventListener('gamepadconnected', on);
    window.addEventListener('gamepaddisconnected', off);
    return () => { window.removeEventListener('gamepadconnected', on); window.removeEventListener('gamepaddisconnected', off); };
  }, []);
  const sheet = useMemo(() => controlsSheet(modeId, device, { body, fallback: hint, family: family ?? undefined }), [modeId, device, body, hint, family]);
  const ref = useRef<HTMLSpanElement>(null);
  useIsoLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    // straight onto the element, not React state: a re-render per step would be a loop through the layout
    const apply = (s: number): void => { panel.style.setProperty('--fel-controls-fit', String(s)); panel.dataset.controlsFit = String(s); };
    // EVERY-SCREEN P10 (phase 7's recommendation, built under the standing rule; the owner has not answered): on a phone and
    // with keys the panel SCROLLS AS A WHOLE and nothing is zoomed: the rows stay 14 px and a line of more than 12 words is
    // 16 px, at any text size. Only a pad, which cannot scroll a box, still steps the rows and lines down to fit.
    if (device !== 'pad') { apply(1); return; }
    const fit = (): void => apply(fitScale((s) => { apply(s); return cutPx(panel) > 1; }));
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    // its box and the column it sits in (a rotate, the body's card opening above it). A fit ends on the size it started
    // from, so it does not wake the observer again.
    const ro = new ResizeObserver(() => fit());
    ro.observe(panel);
    if (panel.parentElement) ro.observe(panel.parentElement);
    return () => ro.disconnect();
  }, [sheet, device]);
  if (!sheet.rows.length && !sheet.lines.length) return null;
  // lane/touch-2k (owner card v14 #4): the hoops touch deck's stick size and left-handed mirror, on READY (the pause has no controls in it)
  const layoutKnobs = chooser && showTouchLayoutSettings(modeId, device);

  return (
    <span ref={ref} data-controls-panel={device}
      // READY starts the game on a pointer-down anywhere that is not a button: reading (or finger-scrolling) the list
      // must not. On the pause a tap still resumes (the layer's click), which is what its headline says.
      onPointerDown={chooser ? (e) => e.stopPropagation() : undefined}
      className={`flex w-[min(30rem,92vw)] min-h-0 flex-col gap-1.5 overflow-y-auto overscroll-contain rounded-xl border border-white/10 bg-black/60 px-3 py-2 text-left [scrollbar-width:thin] ${className}`}>
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="text-[12px] font-black tracking-[0.3em] text-white/70">CONTROLS</span>
        {chooser ? (
          <span className="flex gap-1" role="group" aria-label="controls for">
            {CONTROLS_DEVICES.map((d) => (
              <button key={d} type="button" aria-pressed={d === device}
                onClick={(e) => { e.currentTarget.blur(); setDevice(d); }}
                className={`inline-flex min-h-11 items-center rounded-full border px-3 text-[12px] font-black tracking-wider transition ${d === device ? 'border-white bg-white text-black' : 'border-white/25 text-white/70 hover:bg-white/10'}`}>
                {DEVICE_LABEL[d]}
              </button>
            ))}
          </span>
        ) : (
          <span className="text-[12px] font-black tracking-wider text-white/50">{DEVICE_LABEL[device]}</span>
        )}
      </span>
      {/* EVERY-SCREEN P10: the rows and the lines are the panel's own content now; the panel scrolls as a whole (P8b gave the
          rows a scroll box of their own, P7 the lines: at 150 % and 200 % text each box cut its own words) */}
      {sheet.rows.length > 0 && (
        <span data-controls-rows className="[zoom:var(--fel-controls-fit,1)] grid shrink-0 grid-cols-[auto_1fr_auto_1fr] gap-x-3 gap-y-0.5">
          {sheet.rows.map((r) => (
            <span key={`${r.input}-${r.action}`} className="contents">
              <span className="whitespace-nowrap font-mono text-[14px] font-black text-[#22d3ee]">{r.input}</span>
              <span className="font-mono text-[14px] text-white/85">{r.action}</span>
            </span>
          ))}
        </span>
      )}
      {sheet.lines.length > 0 && (
        <span data-controls-lines className="[zoom:var(--fel-controls-fit,1)] block shrink-0 border-t border-white/10 pt-1.5">
          {sheet.groups.map((g, gi) => (
            <Fragment key={g.title ?? `group-${gi}`}>
              {g.title && (
                <span data-controls-group={g.title} style={{ color: g.color }}
                  className={`block text-[14px] font-black tracking-[0.3em]${gi > 0 ? ' pt-1.5' : ''}`}>{g.title}</span>
              )}
              {g.lines.map((l) => (
                <span key={l} className={`block pl-3 -indent-3 font-mono ${device === 'pad' ? 'text-[14px]' : lineSize(l, 'text-[14px]')} leading-snug text-white/75`}>· {l}</span>
              ))}
            </Fragment>
          ))}
        </span>
      )}
      {layoutKnobs && <TouchLayoutSettings />}
    </span>
  );
}
