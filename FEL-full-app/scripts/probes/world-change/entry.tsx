// WORLD CHANGE rig (lane/world-change): the REAL /play/coast page (stage, touch deck, magic bar) with world.change on, for ./film.mts.
//   #coast?world.change:1,coast.richGround:1     feel-panel switches after the ?
import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { changeUi } from '@/lib/adventure/change/ui';
import { CoastStage } from '@/app/play/coast/stage';

const w = window as unknown as Record<string, unknown>;
w.__PATH = '/play/coast'; w.__SESSION = null; w.__SCENES = ['coast'];
setAgentRunHooksAllowed(true);
try { sessionStorage.setItem('fel-venice-agent', '1'); } catch { /* no store */ }
setFeelUser(true); setFeelSession(null);
for (const kv of (location.hash.split('?')[1] ?? 'world.change:1').split(',').filter(Boolean)) { const [k, v] = kv.split(':'); setFeelOverride(k, Number(v)); }
w.__press = changeUi.press;
createRoot(document.getElementById('root') ?? document.body.appendChild(document.createElement('div'))).render(h(CoastStage, { signedIn: false, back: '/play/venice' }));
