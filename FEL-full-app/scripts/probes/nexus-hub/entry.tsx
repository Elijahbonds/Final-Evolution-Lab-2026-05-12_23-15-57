// NEXUS ⇄ HUB probe (scripts/probes/nexus-hub/paste-probe.mts): the real Studio app, with no server, as the page mounts it when
// NEXUS_STUDIO_ENABLED and STUDIO_MODES_ENABLED are both on (app/studio/page.tsx: `<NexusStudioApp modes />`). The flags are read
// on the server, which this rig does not have, so the entry passes `modes` itself; ?modes=0 mounts it as the page does with
// STUDIO_MODES_ENABLED off. Bundled through the a11y rig (Babylon bundled: the viewport is the mode's own engine path).
import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { NexusStudioApp } from '@/components/nexus-studio/studio-app';

const w = window as unknown as Window & { __PATH: string; __SESSION: unknown };
w.__PATH = '/studio';
w.__SESSION = { user: { id: 'u1', name: 'Owner', email: 'owner@example.com' }, expires: '2099-01-01' };
const q = new URLSearchParams(location.search);
if (q.get('fresh') === '1') { try { localStorage.clear(); sessionStorage.clear(); } catch { /* a fresh page anyway */ } }

try {
  createRoot(document.getElementById('root')!).render(h(NexusStudioApp as (p: { modes?: boolean }) => ReturnType<typeof NexusStudioApp>, { modes: q.get('modes') !== '0' }));
  setTimeout(() => { document.body.dataset.a11yReady = '1'; }, 400);
} catch (e) {
  document.body.dataset.a11yError = e instanceof Error ? e.message : String(e);
}
