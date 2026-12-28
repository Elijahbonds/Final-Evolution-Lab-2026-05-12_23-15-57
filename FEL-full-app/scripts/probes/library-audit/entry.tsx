// LIBRARY-AUDIT (2026-12-26, audit only): the real exercise library screen with no server, as ONE VIEWER sees it.
// Bundled and driven by ./screens.mts. The real LibraryBrowser, sheet, stage and search engine over the real data files;
// every /api/library call is answered here by the function the server route calls (lib/library/search/page.ts searchPage,
// lib/library/ask/answer.ts answerAsk), with the viewer's rules applied the way lib/library/server.ts applies them:
//   ?viewer=athlete (default)   approved entries only          ?viewer=coach   a coach (drafts on request)
//   ?slow=1                     the library never answers: the screen's loading state
// The identity call answers 401, so the stage plays the guest body (the male kit), as a signed-out phone would.
// (scripts/probes/_library-anatomy-entry.tsx is the older rig: it answers every search as a coach with drafts on and drops the
// filters, so it cannot show an athlete's library or a filtered state.)
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { LibraryBrowser } from '@/components/library/library-browser';
import { loadLibraryFiles } from '@/lib/library/files';
import { buildIndex, visibleTo } from '@/lib/library/search/engine';
import { libraryCounts, searchPage, toCard } from '@/lib/library/search/page';
import { answerAsk } from '@/lib/library/ask/answer';

const qs = new URLSearchParams(location.search);
const coach = qs.get('viewer') === 'coach';
const slow = qs.get('slow') === '1';
const viewer = { isCoach: coach, isAdmin: false, youth: false };
const entries = loadLibraryFiles();
const index = buildIndex(entries);
const counts = libraryCounts(index, viewer, false);
const never = () => new Promise<Response>(() => undefined);

const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const u = new URL(url, location.href);
  if (u.pathname === '/api/library/all') {
    if (slow) return never();
    const drafts = coach && u.searchParams.get('drafts') === '1';
    return Response.json({ entries: index.docs.filter((e) => visibleTo(e, { drafts, youth: false })), viewer: { coach, admin: false, drafts, youth: false }, library: counts });
  }
  if (u.pathname === '/api/library/search') return slow ? never() : Response.json(searchPage(index, u.searchParams, viewer, counts));
  if (u.pathname === '/api/library/ask') {
    const body = JSON.parse(String(init?.body ?? '{}')) as { q?: string; drafts?: boolean };
    const a = await answerAsk(index, String(body.q ?? ''), { drafts: coach && !!body.drafts, youth: false, ai: null, limit: 10 });
    return Response.json({ question: a.parsed.question, chips: a.chips, filters: a.filters, text: a.parsed.text, intent: a.parsed.intent, results: a.results.map(toCard), total: a.total,
      plan: a.plan?.map((p) => ({ slot: p.slot, minutes: p.minutes, entry: toCard(p.entry) })) ?? null, anchor: a.anchor ? { id: a.anchor.id, name: a.anchor.name } : null, safety: a.safety, relaxed: a.relaxed, ai: a.ai, didYouMean: a.didYouMean, program: null });
  }
  const one = /^\/api\/library\/([^/]+)$/.exec(u.pathname);
  if (one) {
    const e = index.docs[index.byId.get(decodeURIComponent(one[1])) ?? -1];
    return e && (e.review.status === 'approved' || coach) ? Response.json({ entry: toCard(e) }) : Response.json({ error: 'not_found' }, { status: 404 });
  }
  if (u.pathname.startsWith('/api/')) return Response.json({ error: 'unauthorized' }, { status: 401 });
  return realFetch(input, init);
};
(window as unknown as { __rig: unknown }).__rig = { viewer: coach ? 'coach' : 'athlete', entries: entries.length, counts };

createRoot(document.getElementById('root')!).render(
  createElement('div', { className: 'min-h-screen bg-fel-bg pb-20' },
    createElement('main', { className: 'mx-auto max-w-[720px] px-4 py-4' }, createElement(LibraryBrowser, { canAdd: false }))),
);
