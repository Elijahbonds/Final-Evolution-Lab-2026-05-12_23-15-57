// touch-3v3 / entry — the real 3v3 of the hoops-gap rig with the real touch deck over it, fed as the host feeds it (threesDeckProps of the
// mode's own HUD). Built by hoops-gap/build.mjs with ENTRY=../touch-3v3/entry.tsx; driven by ./deck3.mjs with real touches.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { TouchOverlay } from '@/lib/babylon/ui/TouchOverlay';
import { threesDeckProps } from '@/lib/babylon/ui/threesDeck';
import { footballSlingOverrides } from '@/lib/babylon/ui/footballSling';
import { oneVOneDeckOverrides } from '@/lib/babylon/ui/touch2k';
import type { InputBus } from '@/lib/babylon/core/InputBus';
import '../hoops-gap/entry.mjs';

const W = window as unknown as { __bus?: InputBus; __hudNow: Record<string, unknown>; __sent?: unknown[]; __deckOn?: boolean };
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'td.css'; document.head.append(css);
const stage = document.createElement('div'); stage.style.cssText = 'position:fixed;inset:0;z-index:5'; document.body.append(stage);
const root = createRoot(stage);
const MODE = new URLSearchParams(location.search).get('mode'), ONE = MODE === 'onevone';   // the 1v1 and the football, each with its own host's one line (touch-fix-1)
let last = '';
const tick = (): void => {
  requestAnimationFrame(tick);
  if (!W.__bus || !W.__deckOn) return;
  if (!W.__sent) { const sent: unknown[] = (W.__sent = []); const emit = W.__bus.emit.bind(W.__bus); W.__bus.emit = (e) => { if (e.t !== 'stick') sent.push(e); emit(e); }; }
  const h = W.__hudNow, k = `${h.deck}|${h.deckRev}|${h.onBall}|${h.slingshot}`;
  if (k === last) return;
  last = k;
  if (MODE === 'football') { root.render(<TouchOverlay bus={W.__bus} modeId="football" visible overrides={footballSlingOverrides(h.slingshot)} />); return; }
  if (ONE) { root.render(<TouchOverlay bus={W.__bus} modeId="onevone" visible overrides={oneVOneDeckOverrides(h.deck, h.deckRev)} />); return; }
  root.render(<TouchOverlay bus={W.__bus} modeId="threevthree" visible overrides={h.onBall === false ? { A: { label: 'BALL!', color: '#fbbf24', swipe: false } } : undefined} {...threesDeckProps(h)} />);
};
tick();
