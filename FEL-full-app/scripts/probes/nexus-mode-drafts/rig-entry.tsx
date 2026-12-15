// finish-p10 (NEX-07): the Studio with STUDIO_MODES_ENABLED on, with no server. Bundled by ./rig.mts through the a11y rig
// (scripts/a11y/rig.mts) and loaded into headless Chromium over http. It renders the REAL Studio component with `modes` on (what
// app/studio/page.tsx renders when the flag is on) as a signed-in creator; the probe answers the APIs the Studio asks.
//   ?fresh=1   clear this device's storage first
import { createElement as h, type FC } from 'react';
import { createRoot } from 'react-dom/client';
import { NexusStudioApp } from '@/components/nexus-studio/studio-app';

const w = window as unknown as Window & { __PATH: string; __SESSION: unknown };
w.__PATH = '/studio';
w.__SESSION = { user: { id: 'u1', name: 'Rig Creator', email: 'rig-creator@example.com' }, expires: '2099-01-01' };
if (new URLSearchParams(location.search).get('fresh') === '1') { try { localStorage.clear(); sessionStorage.clear(); } catch { /* a fresh page anyway */ } }

const root = document.getElementById('root')!;
try {
  createRoot(root).render(h(NexusStudioApp as FC<{ modes?: boolean }>, { modes: true }));
  setTimeout(() => { document.body.dataset.a11yReady = '1'; }, 400);
} catch (e) {
  document.body.dataset.a11yError = e instanceof Error ? e.message : String(e);
}
