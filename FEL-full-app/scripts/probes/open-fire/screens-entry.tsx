// The page of screens.mts (lane/open-fire): the real /play/adventure stage as a guest whose story stands after Chapter 1 or 2.
//   ?after=ch01|ch02  ?feel=<json>
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { AdventureStoryStage } from '@/app/play/adventure/stage';
import { adventureSavePolicy, storeAdventureSave } from '@/lib/babylon/adventure/save';
import { chapterDoneFlag } from '@/lib/babylon/adventure/story/flags';
import { playthroughSaveCh2 } from '@/lib/babylon/adventure/story/playthrough';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
const save = playthroughSaveCh2();
if (q.get('after') !== 'ch01') save.story.flags[chapterDoneFlag('ch02')] = true;
if (save.partner) save.partner.bond = 13;
storeAdventureSave(save, { now: Date.now(), policy: adventureSavePolicy({ signedIn: false }) });
createRoot(document.getElementById('root')!).render(createElement(AdventureStoryStage, { signedIn: false }));
