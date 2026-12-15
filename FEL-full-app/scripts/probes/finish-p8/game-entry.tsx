// finish-p8 (2026-12-15): the GAME page for the live-publish rig — studio-22's game entry (../studio-22/game-entry.tsx, read-only to
// this lane) with ONE difference: the players' feed, GET /api/nexus/published, goes to the rig's server, where the REAL feed
// handler (lib/nexus-studio/livePublish.ts) answers from the in-memory store the Studio's Publish live wrote to. Every other API
// is stubbed as studio-22 stubs it. The live-publish switch is the page's own process.env (set by the rig before this runs).
// For the probe: window.__places() (the tiebreak splash's place list, as looksFor builds it), window.__liveSource() and
// window.__studioPick() (the runtime's answer for which Studio venue the mode loads, and from where).
import { createElement as h, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import PlayLayout from '@/app/play/layout';
import { looksFor } from '@/lib/babylon/nexus/placeLooks';
import { liveSourceActive } from '@/lib/nexus-studio/published';
import { studioPickFor } from '@/lib/nexus-studio/runtime';
import { tennisVariantOf } from '@/lib/babylon/modes/tennisVariant';

const W = window as unknown as Record<string, unknown>;
const path = location.pathname;
const q = new URLSearchParams(location.search);
W.__PATH = path;
W.__SESSION = { user: { id: 'u_player', name: 'Rig Player', email: 'player@example.com' }, expires: '2099-01-01' };
W.__starts = [] as unknown[];
W.__feedAsks = 0;

const realFetch = window.fetch.bind(window);
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const p = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  if (!p.startsWith('/api/')) return realFetch(input, init);
  if (p === '/api/nexus/published') { W.__feedAsks = (W.__feedAsks as number) + 1; return realFetch(input, init); }
  if (p === '/api/profile') return Response.json({ grade: 'B', prq: 50, profile: { userId: 'u_player', xp: 1200 }, role: 'user' });
  if (p === '/api/sessions/start') {
    let body: unknown = null; try { body = JSON.parse(String(init?.body ?? 'null')); } catch { /* not JSON */ }
    (W.__starts as unknown[]).push(body);
    return Response.json({ runId: 'rig-run' });
  }
  return Response.json({});
}) as typeof fetch;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each loader takes its own props
type Page = { mode: string; load: () => Promise<ComponentType<any>>; props?: Record<string, unknown> };
function pageFor(): Page | null {
  if (path !== '/play/tennis') return null;
  const variant = tennisVariantOf(q.get('variant') ?? undefined);
  return { mode: variant === 'tiebreak' ? 'tiebreak' : 'tennis', load: () => import('@/app/play/tennis/_components/loader').then((m) => m.TennisLoader), props: { variant } };
}

(async () => {
  const pg = pageFor();
  if (!pg) { document.body.textContent = `no game page at ${path}`; return; }
  W.__places = () => looksFor(pg.mode).map((l) => ({ id: l.id, name: l.name }));
  W.__liveSource = () => liveSourceActive();
  W.__studioPick = () => { const s = studioPickFor(pg.mode); return s ? { source: s.source, competitive: s.competitive, venueId: s.exp.venueId, name: s.exp.name } : null; };
  const Body = await pg.load();
  createRoot(document.getElementById('root')!).render(h(PlayLayout, null, h(Body, pg.props ?? {})));
})();
