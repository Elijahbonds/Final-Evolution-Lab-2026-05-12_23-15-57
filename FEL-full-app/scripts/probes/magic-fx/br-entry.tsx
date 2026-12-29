// MAGIC-FX rig page (lane/magic-fx): the real /play/adventure-br stage, for br.mts. `?feel=<json>` sets the knobs.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { AdventureBRStage } from '@/app/play/adventure-br/stage';

setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
createRoot(document.getElementById('root')!).render(createElement(AdventureBRStage, { signedIn: false }));
