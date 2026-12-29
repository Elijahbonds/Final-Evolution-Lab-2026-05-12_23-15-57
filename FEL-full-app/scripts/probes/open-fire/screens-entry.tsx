// The page of screens.mts (lane/open-fire): the real /play/adventure stage as a guest whose story stands after Chapter 1 or 2.
//   ?after=ch01|ch02  ?feel=<json>
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { AdventureStoryStage } from '@/app/play/adventure/stage';
import { adventureSavePolicy, storeAdventureSave } from '@/lib/babylon/adventure/save';
import { chapterDoneFlag } from '@/lib/babylon/adventure/story/flags';
import { playthroughSaveCh2 } from '@/lib/babylon/adventure/story/playthrough';
import { gpuTextureBytes } from '@/lib/babylon/core/textureBytes';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

setAgentRunHooksAllowed(true);
const q = new URLSearchParams(window.location.search);
if (q.get('feel')) { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(q.get('feel')!))) setFeelOverride(k, Number(v)); }
const save = playthroughSaveCh2();
if (q.get('after') !== 'ch01') save.story.flags[chapterDoneFlag('ch02')] = true;
if (save.partner) save.partner.bond = 13;
storeAdventureSave(save, { now: Date.now(), policy: adventureSavePolicy({ signedIn: false }) });
createRoot(document.getElementById('root')!).render(createElement(AdventureStoryStage, { signedIn: false }));
// the picture memory as the in-game monitor counts it (render targets left out), for screens.mts --cost: the largest first
(window as unknown as Record<string, unknown>).__texMb = () => {
  const c = ((window as any).__FEL_DEV__.scene.getEngine()._internalTexturesCache ?? []) as { width: number; height: number; format: number; source: number; url?: string; label?: string }[];
  const l = c.filter((t) => ![5, 6, 12, 14].includes(t.source)).map((t) => [gpuTextureBytes(t) / 1048576, `${t.width}x${t.height} ${String(t.url ?? t.label ?? '').split('/').pop()?.slice(0, 44)}`] as const).sort((a, b) => b[0] - a[0]);
  return `${l.reduce((a, v) => a + v[0], 0).toFixed(1)} MB in ${l.length}: ${l.slice(0, 14).map(([m, n]) => `${m.toFixed(1)} ${n}`).join(' | ')}`;
};
