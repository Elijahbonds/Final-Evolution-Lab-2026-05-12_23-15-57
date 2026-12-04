// touch-2k / deck-entry — the hoops touch deck alone on a phone's stage (bundled by deck2k.mjs), after lane/touch-2k. The same stage as
// scripts/probes/console-1v1/touch-deck-entry.tsx (the audit's: upright under a 52 px header, sideways full bleed), plus:
//   ?mode=onevone|threevthree   ?deck=ball|ball-glass|def|ball-board|def-board (1v1's context, touch2k.oneVOneDeckOverrides)
//   ?mirror=1 ?size=1.2         the player's layout settings (written to this page's storage before the deck mounts)
// Records every bus event with its time (window.__sent) and every navigator.vibrate call (window.__buzz); window.__setDeck(d) re-renders
// the deck in another context (the release-on-change control).
import React from 'react';
import { createRoot } from 'react-dom/client';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { InputBus } from '@/lib/babylon/core/InputBus';
import { oneVOneDeckOverrides, writeTouchLayout } from '@/lib/babylon/ui/touch2k';

const q = new URLSearchParams(location.search);
const W = window as unknown as Record<string, unknown>;
const bus = new InputBus(); const sent: unknown[] = (W.__sent = []); const buzz: unknown[] = (W.__buzz = []);
try { const v = navigator.vibrate?.bind(navigator); (navigator as unknown as { vibrate: (p: number | number[]) => boolean }).vibrate = (p) => { buzz.push([performance.now(), p]); return v ? v(p) : true; }; } catch { /* none */ }
const emit = bus.emit.bind(bus); bus.emit = (e) => { sent.push([performance.now(), e]); emit(e); };
if (q.has('mirror') || q.has('size')) writeTouchLayout({ mirror: q.get('mirror') === '1', size: Number(q.get('size') ?? 1) });
const portrait = innerHeight > innerWidth; const hdr = Number(q.get('hdr') ?? 52);
const stage = document.getElementById('stage')!;
if (portrait) Object.assign(stage.style, { left: '0', top: `${hdr}px`, width: `${innerWidth}px`, height: `${innerHeight - hdr}px` });
else Object.assign(stage.style, { left: '0', top: '0', width: `${innerWidth}px`, height: `${innerHeight}px` });
const mode = q.get('mode') ?? 'onevone';
const root = createRoot(document.getElementById('deck')!);
const render = (deck: string): void => root.render(<TouchOverlay bus={bus} modeId={mode} visible overrides={mode === 'onevone' ? oneVOneDeckOverrides(deck) : undefined} />);
render(q.get('deck') ?? 'ball');
W.__setDeck = render;
W.__ready = true;
