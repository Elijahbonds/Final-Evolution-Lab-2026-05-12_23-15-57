// MAGIC-FX rig page (lane/magic-fx, 2026-12-28): the real /play/adventure stage as scripts/probes/improve-world/story-entry.tsx mounts it, with
// `?feel=<json>` for the knobs, plus the tables the film needs (the monsters, the spells, one actor's fight record).
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { AdventureStoryStage } from '@/app/play/adventure/stage';
import { MONSTERS } from '@/lib/babylon/adventure/combat/monsters/defs';
import { STARTER_SPELLS } from '@/lib/babylon/adventure/magic/spells';
import { fightStateOf } from '@/lib/babylon/adventure/combat/fightState';
import { applyHit, makeHitSpec, resetHitSpec } from '@/lib/babylon/adventure/combat/damage';

setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
(window as unknown as { __FX__: unknown }).__FX__ = { MONSTERS, STARTER_SPELLS, fightStateOf, applyHit, makeHitSpec, resetHitSpec, setFeelOverride };
createRoot(document.getElementById('root')!).render(createElement(AdventureStoryStage, { signedIn: false }));
