// lane/travel, world seams: the city's and the Coast's own page components, swapped as Next swaps them (the old page unmounts, a moment of nothing,
// the new one mounts), so what is measured and filmed is the real crossing. ?feel={..}. Nothing here ships.
import React, { useEffect, useState } from 'react';
import { EngineStore } from '@babylonjs/core';
import { createRoot } from 'react-dom/client';
import { nav } from './nextStub';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { CityStage } from '@/app/play/city/stage';
import { CoastStage } from '@/app/play/coast/stage';
import { SanctuaryStage } from '@/app/play/sanctuary/stage';
import { AdventureStoryStage } from '@/app/play/adventure/stage';
import { loadStorySave, partnerFromPick, storeStorySave } from '@/lib/babylon/adventure/story/party';
import { chapterDoneFlag } from '@/lib/babylon/adventure/story/flags';
import { activeStoryIndex } from '@/lib/babylon/adventure/story/data';
import { sailTo } from '@/lib/adventure/world/sail';
import { travelUi } from '@/lib/adventure/travel/travel';
import { worldStage } from '@/lib/adventure/world/stage';
import { seamOf } from '@/lib/adventure/world/seam';

const W = window as unknown as Record<string, unknown>, q = new URLSearchParams(window.location.search);
setAgentRunHooksAllowed(true);
W.React = React;
setFeelUser(true); setFeelSession(null);
for (const [k, v] of Object.entries(JSON.parse(q.get('feel') ?? '{}'))) setFeelOverride(k, Number(v));
/** How long Next takes to bring the next page's buttons (ms): the page's own code is fetched while you fly. */
const GAP = Number(q.get('gap') ?? 250);
W.__stage = worldStage; W.__seam = seamOf; W.__travelUi = travelUi; W.__sail = sailTo; W.__back = (href: string) => { window.history.pushState(null, '', href); W.__quiet = true; nav.go(href); };   // __back: the browser's own way to a page, the stage not asked
W.__eng = () => EngineStore.LastCreatedScene?.getEngine() ?? null;
W.__adv = () => (EngineStore.LastCreatedScene?.metadata as { adventure?: { state(): unknown } } | null)?.adventure?.state() ?? null;

/** ?story=explore | continue: a device save of that kind, before the story's page reads it. */
const kind = q.get('story');
if (kind) {
  const { save } = loadStorySave(Date.now()); save.partner = partnerFromPick({ kind: 'creature', speciesId: 'strideraptor' });
  const ids = activeStoryIndex().chapters.map((c) => c.id);
  if (kind === 'explore') { for (const c of ids) save.story.flags[chapterDoneFlag(c)] = true; save.story.worldsVisited = ['hub', 'w1']; } else if (kind === 'continue') save.story.chapterId = ids[0];
  storeStorySave(save, { now: Date.now(), who: { signedIn: false } } as never);
}
function App() {
  const [at, setAt] = useState<string | null>(q.get('place') ?? 'city');
  useEffect(() => { nav.go = (href) => { W.__went = href; if (!W.__quiet) window.history.replaceState(null, '', `/world.html?${href.split('?')[1] ?? ''}`); setAt(null); setTimeout(() => setAt(href.startsWith('/play/coast') ? 'coast' : href.startsWith('/play/sanctuary') ? 'sanctuary' : 'city'), GAP); }; }, []);
  W.__page = at;
  if (at === 'adventure') return <AdventureStoryStage {...({ signedIn: false } as unknown as React.ComponentProps<typeof AdventureStoryStage>)} />;
  return at === 'city' ? <CityStage signedIn={false} /> : at === 'coast' ? <CoastStage signedIn={false} back="/play/venice" /> : at === 'sanctuary' ? <SanctuaryStage signedIn={false} /> : <div style={{ height: '100dvh' }} />;
}
createRoot(document.getElementById('app')!).render(<App />);
