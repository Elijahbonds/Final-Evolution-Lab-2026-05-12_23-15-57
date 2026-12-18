// lane/made-mp (2026-12-17): the rig page — the REAL made-game play component (components/nexus-studio/made-game-play.tsx) with the
// probe fixture, no Next. Bundled by ../hoops-gap/build.mjs (ENTRY=../made-mp/entry.tsx).
//   ?net=<room>&peer=<seat>&netd=ws://127.0.0.1:<port>   the made game's netd seat (as the portal's Join / Watch link carries it)
//   ?def=score                                            the same game with sync ['score'] only (what the others see then)
//   ?p2=1                                                 a local game with player 2 on this screen
// Read-only: nothing here ships.
import React, { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { MadeGamePlay, type MadeProbeApi } from '@/components/nexus-studio/made-game-play';
import { sanitizeModeDef } from '@/lib/nexus-studio/modeDef';
import { MADE_FIXTURE } from './fixture';

// the app's tsconfig keeps JSX for Next (classic React.createElement once esbuild compiles it): the component needs React in scope
(globalThis as unknown as { React: typeof React }).React = React;
const W = window as unknown as { __made?: MadeProbeApi; __err?: string };
const q = new URLSearchParams(window.location.search);
document.getElementById('c')?.remove();
const css = document.createElement('style');
// the few layout classes the component uses (the app's Tailwind is not in the rig)
css.textContent = `body{font-family:system-ui,sans-serif;color:#fff}.fixed{position:fixed}.inset-0{inset:0}.flex{display:flex}.flex-col{flex-direction:column}.flex-1{flex:1 1 0%}.flex-wrap{flex-wrap:wrap}.basis-full{flex-basis:100%}@media(min-width:640px){.sm\\:basis-0{flex-basis:0}}.min-h-0{min-height:0}.relative{position:relative}
.h-full{height:100%}.w-full{width:100%}.block{display:block}header,footer{display:flex;gap:8px;align-items:center;padding:6px 12px;font-size:13px}footer p{flex:1}
canvas{position:relative!important;inset:auto!important}
button{height:44px;border-radius:12px;padding:0 16px;font-weight:800;border:1px solid #fff4;background:#22d3ee;color:#000}`;
document.head.appendChild(css);
const root = document.createElement('div');
document.body.appendChild(root);
const raw = q.get('def') === 'score' ? { ...MADE_FIXTURE, id: 'mode_madeq2', sync: ['score'] } : MADE_FIXTURE;
const def = sanitizeModeDef(raw);
if (!def) W.__err = 'bad fixture';
else {
  const net = q.get('net') ? { url: q.get('netd')!, room: q.get('net')!, peer: q.get('peer')! } : null;
  createRoot(root).render(createElement(MadeGamePlay, { def, ver: 1, title: def.name, maker: 'ANA', net, local2: q.get('p2') === '1', probe: (api: MadeProbeApi) => { W.__made = api; } }));
}
