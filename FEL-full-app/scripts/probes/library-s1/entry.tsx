// LIBRARY slice 1 (2026-12-26): the rig page for the lit muscles on the moving demo. Bundled by ./lit.mts (esbuild, a development
// bundle, so the stage publishes window.__FEL_LIBRARY_STAGE__), served with public/. No Next, no database. Scene = location.hash:
//   #stage             the real ExerciseStage alone; window.__rigSet({ clip, hold, muscles, lit }) swaps what it shows
//   #ui:<entryId>      the real LibraryDemo (tabs, stage, the Muscles switch and the legend) for a library entry
// Query: kit=male|female (the kit body the hero-body read answers), skin=<hex without #> (the closet read's skin tone),
// lit=1 (the knob: ./lit.mts rewrites LIBRARY_MUSCLES_LIT in the BUNDLE to read it; the repo's constant is not touched),
// clothes=through|skin (the same for LIT_CLOTHES), w=&h= (the stage's box).
import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ExerciseStage, { type ExerciseStageProps } from '@/components/library/exercise-stage';
import { LibraryDemo } from '@/components/library/library-demo';
import { demoFor, muscleMap } from '@/lib/library/demo';
import { loadLibraryFiles } from '@/lib/library/files';
import { defaultFace } from '@/lib/closet/wearable-catalog';
import type { LibraryExercise } from '@/lib/library/types';
import type { LibraryCard } from '@/lib/library/server';

const q = new URLSearchParams(location.search);
const [mode, a = ''] = decodeURIComponent(location.hash.replace('#', '')).split(':');
const entries: LibraryExercise[] = loadLibraryFiles();
const card = (e: LibraryExercise) => { const d = demoFor(e); return { ...e, muscleMap: muscleMap(e), avatarClip: d?.clip ?? null, avatarHold: d?.hold ?? null } as unknown as LibraryCard; };

const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const u = new URL(url, location.href);
  if (u.pathname === '/api/v1/hero-body') return Response.json({ body: q.get('kit') === 'female' ? 'kit-female' : 'kit-male', frame: null, palette: null, scanOwned: false });
  if (u.pathname === '/api/v1/closet' && q.get('skin')) return Response.json({ look: { face: { ...defaultFace(), skinTone: `#${q.get('skin')}` } } });
  if (u.pathname.startsWith('/api/')) return Response.json({ error: 'unauthorized' }, { status: 401 });
  return realFetch(input, init);
};

// the first approved entry that plays each loop (an athlete's shelf), else any entry
const forClip = (clip: string) => { const hit = entries.filter((e) => demoFor(e)?.clip === clip); const e = hit.find((x) => x.review.status === 'approved') ?? hit[0]; return e ? { id: e.id, name: e.name, muscles: muscleMap(e), hold: demoFor(e)?.hold ?? null, main: e.primaryMuscles, also: e.secondaryMuscles } : null; };
(window as unknown as { __rig: unknown }).__rig = { mode, entries: entries.length, forClip };

type Shown = Pick<ExerciseStageProps, 'clip' | 'hold' | 'muscles' | 'lit'>;
function Stage() {
  const [, force] = useState(0);
  const [s, set] = useState<Shown>({ clip: null, hold: null, muscles: { primary: [], secondary: [] }, lit: false });
  (window as unknown as { __rigSet?: (n: Partial<Shown>) => void }).__rigSet = (n) => set((o) => ({ ...o, ...n }));
  return createElement(ExerciseStage, { view: 'demo', side: 'front', ...s, onState: () => force((n) => n + 1) });
}

const root = createRoot(document.getElementById('root')!);
if (mode === 'ui') {
  const e = entries.find((x) => x.id === a);
  root.render(e
    ? createElement('div', { className: 'mx-auto max-w-lg bg-fel-surface-2 pb-6', 'data-rig-sheet': true }, createElement(LibraryDemo, { entry: card(e), cuesShown: true }))
    : createElement('p', null, `no entry ${a}`));
} else {
  const size = q.get('w') ? { width: `${q.get('w')}px`, height: `${q.get('h')}px` } : { width: '100vw', height: '100vh' };
  root.render(createElement('div', { style: { ...size, background: 'linear-gradient(#0b0b12,#05050a)' } }, createElement(Stage)));
}
