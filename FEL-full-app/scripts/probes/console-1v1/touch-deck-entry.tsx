// console-1v1 / touch-deck-entry — the 1v1 touch deck alone, on the stage the basketball host gives a phone (bundled by touch-deck.mjs).
//   ?mode=onevone&hdr=52   upright: the stage is the screen under a one-row header (components/games/basketball-babylon.tsx
//   h-[calc(100dvh-3.25rem)], read by stageFit against the header's real height; assumption: the compact header is 52 px); sideways: full
//   bleed (the console view). Records every bus event with its time, and every navigator.vibrate call.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { InputBus } from '@/lib/babylon/core/InputBus';

const q = new URLSearchParams(location.search);
const W = window as unknown as Record<string, unknown>;
const bus = new InputBus(); const sent: unknown[] = (W.__sent = []); const buzz: unknown[] = (W.__buzz = []);
try { const v = navigator.vibrate?.bind(navigator); (navigator as unknown as { vibrate: (p: number | number[]) => boolean }).vibrate = (p) => { buzz.push([performance.now(), p]); return v ? v(p) : true; }; } catch { /* none */ }
const emit = bus.emit.bind(bus); bus.emit = (e) => { sent.push([performance.now(), e]); emit(e); };
const portrait = innerHeight > innerWidth; const hdr = Number(q.get('hdr') ?? 52);
const stage = document.getElementById('stage')!;
if (portrait) Object.assign(stage.style, { left: '0', top: `${hdr}px`, width: `${innerWidth}px`, height: `${innerHeight - hdr}px` });
else Object.assign(stage.style, { left: '0', top: '0', width: `${innerWidth}px`, height: `${innerHeight}px` });
createRoot(document.getElementById('deck')!).render(<TouchOverlay bus={bus} modeId={q.get('mode') ?? 'onevone'} visible />);
W.__ready = true;
