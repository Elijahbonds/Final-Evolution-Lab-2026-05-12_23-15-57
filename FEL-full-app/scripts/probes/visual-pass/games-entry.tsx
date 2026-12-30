// VISUAL-PASS (2026-12-25): the same page as ./screens-entry.tsx for the screens that need Babylon bundled — the game shells (each
// /play/<mode> loader: the real GameShell, splash and HUD), the end card and splash fixtures, the Closet, the Studio, the library.
// Built by ./screens-static.mts --entry=games (buildRig with Babylon bundled).
import { Fragment, cloneElement, createElement as h, isValidElement, type ReactElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { StatusRail } from '@/components/shell/status-rail';
import { TabBar } from '@/components/shell/tab-bar';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each page takes its own props; the scene supplies them
type PageModule = { default: (props: any) => Promise<ReactNode> | ReactNode };

const SCENES: Record<string, { path: string; signedIn: boolean; load: () => Promise<PageModule>; props?: Record<string, unknown> }> = {
  'onevone': { path: '/play/onevone', signedIn: true, load: async () => { const m = await import('@/app/play/onevone/_components/loader'); return { default: () => h(m.OneVOneLoader) }; } },
  'threevthree': { path: '/play/threevthree', signedIn: true, load: async () => { const m = await import('@/app/play/threevthree/_components/loader'); return { default: () => h(m.ThreeVThreeLoader) }; } },
  'threepoint': { path: '/play/threepoint', signedIn: true, load: async () => { const m = await import('@/app/play/threepoint/_components/loader'); return { default: () => h(m.ThreePointLoader) }; } },
  'dunk': { path: '/play/dunk', signedIn: true, load: async () => { const m = await import('@/app/play/dunk/_components/loader'); return { default: () => h(m.DunkLoader) }; } },
  'karate': { path: '/play/karate', signedIn: true, load: async () => { const m = await import('@/app/play/karate/_components/loader'); return { default: () => h(m.KarateLoader) }; } },
  'volleyball': { path: '/play/volleyball', signedIn: true, load: async () => { const m = await import('@/app/play/volleyball/_components/loader'); return { default: () => h(m.VolleyballLoader) }; } },
  'tennis': { path: '/play/tennis', signedIn: true, load: async () => { const m = await import('@/app/play/tennis/_components/loader'); return { default: () => h(m.TennisLoader) }; } },
  'football': { path: '/play/football', signedIn: true, load: async () => { const m = await import('@/app/play/football/_components/loader'); return { default: () => h(m.FootballLoader) }; } },
  'baseball': { path: '/play/baseball', signedIn: true, load: async () => { const m = await import('@/app/play/baseball/_components/loader'); return { default: () => h(m.BaseballLoader) }; } },
  'derby': { path: '/play/derby', signedIn: true, load: async () => { const m = await import('@/app/play/derby/_components/loader'); return { default: () => h(m.DerbyLoader) }; } },
  'adventure': { path: '/play/adventure', signedIn: true, load: async () => { const m = await import('@/app/play/adventure/loader'); return { default: () => h(m.AdventureLoader) }; } },
  'end-win': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'win' }) }; } },
  'end-loss': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'loss' }) }; } },
  'end-record': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'record' }) }; } },
  'end-levelup': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'levelup' }) }; } },
  'end-story': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'story' }) }; } },
  'splash-onevone': { path: '/dev/splash/onevone', signedIn: true, load: async () => { const m = await import('@/app/dev/splash/[modeId]/client'); return { default: () => h(m.DevSplash, { modeId: 'onevone' }) }; } },
  'splash-dunk': { path: '/dev/splash/dunk', signedIn: true, load: async () => { const m = await import('@/app/dev/splash/[modeId]/client'); return { default: () => h(m.DevSplash, { modeId: 'dunk' }) }; } },
  'splash-karate': { path: '/dev/splash/karate', signedIn: true, load: async () => { const m = await import('@/app/dev/splash/[modeId]/client'); return { default: () => h(m.DevSplash, { modeId: 'karate' }) }; } },
  'splash-velocitykart': { path: '/dev/splash/velocitykart', signedIn: true, load: async () => { const m = await import('@/app/dev/splash/[modeId]/client'); return { default: () => h(m.DevSplash, { modeId: 'velocitykart' }) }; } },
  'splash-skateboard': { path: '/dev/splash/skateboard', signedIn: true, load: async () => { const m = await import('@/app/dev/splash/[modeId]/client'); return { default: () => h(m.DevSplash, { modeId: 'skateboard' }) }; } },
  // VISUAL-PASS-3: the modes pass 1 never saw
  'velocitykart': { path: '/play/velocity-kart', signedIn: true, load: async () => { const m = await import('@/app/play/velocity-kart/_components/loader'); return { default: () => h(m.VelocityKartLoader) }; } },
  'skateboard': { path: '/play/skateboard', signedIn: true, load: async () => { const m = await import('@/app/play/skateboard/_components/loader'); return { default: () => h(m.SkateboardLoader) }; } },
  'adventure-br': { path: '/play/adventure-br', signedIn: true, load: async () => { const m = await import('@/app/play/adventure-br/loader'); return { default: () => h(m.AdventureBRLoader as (p: { signedIn?: boolean }) => JSX.Element, { signedIn: true }) }; } },
  'city': { path: '/play/city', signedIn: true, load: async () => { const m = await import('@/app/play/city/loader'); return { default: () => h(m.CityLoader, { signedIn: true }) }; } },
  'mixedcombat': { path: '/play/mixedcombat', signedIn: true, load: async () => { const m = await import('@/app/play/mixedcombat/_components/loader'); return { default: () => h(m.MixedCombatLoader, { dobYear: 1990 }) }; } },
  'karate-vs': { path: '/play/karate-vs', signedIn: true, load: async () => { const m = await import('@/app/play/karate-vs/_components/loader'); return { default: () => h(m.KarateVsLoader, { dobYear: 1990 }) }; } },
  'closet': { path: '/closet', signedIn: true, load: () => import('@/app/closet/page'), props: { searchParams: {} } },
  'studio': { path: '/studio', signedIn: true, load: () => import('@/app/studio/page'), props: { searchParams: {} } },
  'story': { path: '/story', signedIn: true, load: () => import('@/app/story/page'), props: { searchParams: {} } },
  'library': { path: '/train/library', signedIn: true, load: () => import('@/app/train/library/page'), props: { searchParams: {} } },
  'profile': { path: '/profile', signedIn: true, load: () => import('@/app/profile/page'), props: { searchParams: {} } },
  'devui': { path: '/dev/ui', signedIn: true, load: () => import('@/app/dev/ui/page'), props: { searchParams: {} } },
};



const w = window as unknown as Window & { __PATH: string; __SESSION: unknown; __SCENE: string };
const scene = (location.hash.slice(1).split('?')[0] || 'play');
(window as unknown as { __SCENES: string[] }).__SCENES = Object.keys(SCENES);
const cfg = SCENES[scene] ?? Object.values(SCENES)[0];
w.__SCENE = scene;
w.__PATH = cfg.path;
w.__SESSION = cfg.signedIn ? { user: { id: 'u1', name: 'Jordan Reyes', email: 'jordan@example.com' }, expires: '2099-01-01' } : null;
try { localStorage.clear(); } catch { /* a fresh page anyway */ }
// VISUAL-PASS-3: `#scene?feel=ui.hudSafeZones:1,touch.tagsInside:1` shoots a scene with feel-panel switches set, the way the owner's
// own device would read them (the panel open for this user, a run where overrides apply). No shipped default is touched.
{ const q = new URLSearchParams(location.hash.split('?')[1] ?? ''); const f = (q.get('feel') ?? '').split(',').filter(Boolean);
  if (f.length) { setFeelUser(true); setFeelSession(null); for (const kv of f) { const [k, v] = kv.split(':'); setFeelOverride(k, Number(v)); } } }

// Every API answers "nothing yet": the page's empty state, which is what a new account sees.
// A file of the site (the cleaned clips) is read for real: answered {} it has no `clips` and 1v1 and 3v3 stop at their first body.
const realFetch = window.fetch.bind(window);
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  if (/^\/(models|audio|textures|outfits|pose|mocap)\//.test(path)) return realFetch(input, init);
  // the game shell mounts its game only once the profile answers with a grade (app/api/profile: prqGrade(50) is READY)
  if (path === '/api/profile') return Response.json({ profile: { xp: 0, userId: 'u1' }, role: 'user', prq: 50, grade: { key: 'READY', label: 'READY', color: '#00FF9D', speedMult: 1.0, hangBonus: 0 } });
  // routes whose clients read a nested shape: unanswered, so the client keeps its own empty state
  if (path === '/api/health/consent') return Response.json({ error: 'not_found' }, { status: 404 });
  return Response.json({});
}) as typeof fetch;

/** Await every async server component in the tree (they cannot render on the client), leaving client components alone. */
async function resolveTree(node: ReactNode): Promise<unknown> {
  if (Array.isArray(node)) return Promise.all(node.map((n) => resolveTree(n as ReactNode)));
  if (!isValidElement(node)) return node as unknown as string;
  const el = node as ReactElement<Record<string, unknown>>;
  const type = el.type as unknown;
  if (typeof type === 'function' && type.constructor?.name === 'AsyncFunction') {
    return resolveTree((await (type as (p: unknown) => Promise<unknown>)(el.props)) as ReactNode);
  }
  const props: Record<string, unknown> = {};
  let changed = false;
  for (const [k, v] of Object.entries(el.props ?? {})) {
    if (k === 'children' || isValidElement(v) || Array.isArray(v)) { props[k] = await resolveTree(v as ReactNode); changed = true; }
  }
  return changed ? cloneElement(el, props) : el;
}

(async () => {
  const mod = await cfg.load();
  const raw: unknown = await (mod.default(cfg.props ?? {}) as unknown as Promise<unknown>);
  const tree = (await resolveTree(raw as ReactNode)) as ReactNode;
  createRoot(document.getElementById('root')!).render(h(Fragment, null, /^\/(play\/|dev\/|studio)/.test(cfg.path) ? null : h(StatusRail), tree, /^\/(play\/|dev\/|studio)/.test(cfg.path) ? null : h(TabBar)));
  // effects, the stubbed fetches and the entrance animations (fel-rise, framer's fades) settle before anything is read
  setTimeout(() => { document.body.dataset.a11yReady = '1'; }, 1600);
  (window as unknown as { __SCENES: string[] }).__SCENES = Object.keys(SCENES);
})().catch((e) => { document.body.dataset.a11yError = String(e?.stack ?? e); });
