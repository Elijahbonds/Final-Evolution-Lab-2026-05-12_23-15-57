// QUALITY-P3 (2026-12-26): ../visual-pass/games-entry.tsx with EVERY game-shell mode (28), the end-card fixtures and the in-game kit fixture.
// VISUAL-PASS (2026-12-25): the same page as ./screens-entry.tsx for the screens that need Babylon bundled — the game shells (each
// /play/<mode> loader: the real GameShell, splash and HUD), the end card and splash fixtures, the Closet, the Studio, the library.
// Built by ./screens-static.mts --entry=games (buildRig with Babylon bundled).
import { Fragment, cloneElement, createElement as h, isValidElement, type ReactElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { StatusRail } from '@/components/shell/status-rail';
import { TabBar } from '@/components/shell/tab-bar';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each page takes its own props; the scene supplies them
type PageModule = { default: (props: any) => Promise<ReactNode> | ReactNode };

const SCENES: Record<string, { path: string; signedIn: boolean; load: () => Promise<PageModule>; props?: Record<string, unknown> }> = {
  'onevone': { path: '/play/onevone', signedIn: true, load: async () => { const m = await import('@/app/play/onevone/_components/loader'); return { default: () => h(m.OneVOneLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'threevthree': { path: '/play/threevthree', signedIn: true, load: async () => { const m = await import('@/app/play/threevthree/_components/loader'); return { default: () => h(m.ThreeVThreeLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'threepoint': { path: '/play/threepoint', signedIn: true, load: async () => { const m = await import('@/app/play/threepoint/_components/loader'); return { default: () => h(m.ThreePointLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'dunk': { path: '/play/dunk', signedIn: true, load: async () => { const m = await import('@/app/play/dunk/_components/loader'); return { default: () => h(m.DunkLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'dunkduel': { path: '/play/dunkduel', signedIn: true, load: async () => { const m = await import('@/app/play/dunkduel/_components/loader'); return { default: () => h(m.DunkDuelLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'karate': { path: '/play/karate', signedIn: true, load: async () => { const m = await import('@/app/play/karate/_components/loader'); return { default: () => h(m.KarateLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'karate-vs': { path: '/play/karate-vs', signedIn: true, load: async () => { const m = await import('@/app/play/karate-vs/_components/loader'); return { default: () => h(m.KarateVsLoader as unknown as (p: Record<string, unknown>) => JSX.Element, { dobYear: 1990 }) }; } },
  'mixedcombat': { path: '/play/mixedcombat', signedIn: true, load: async () => { const m = await import('@/app/play/mixedcombat/_components/loader'); return { default: () => h(m.MixedCombatLoader as unknown as (p: Record<string, unknown>) => JSX.Element, { dobYear: 1990 }) }; } },
  'showdown': { path: '/play/showdown', signedIn: true, load: async () => { const m = await import('@/app/play/showdown/_components/loader'); return { default: () => h(m.ShowdownLoader as unknown as (p: Record<string, unknown>) => JSX.Element, { dobYear: 1990 }) }; } },
  'duel': { path: '/play/duel', signedIn: true, load: async () => { const m = await import('@/app/play/duel/_components/loader'); return { default: () => h(m.DuelLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'volleyball': { path: '/play/volleyball', signedIn: true, load: async () => { const m = await import('@/app/play/volleyball/_components/loader'); return { default: () => h(m.VolleyballLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'tennis': { path: '/play/tennis', signedIn: true, load: async () => { const m = await import('@/app/play/tennis/_components/loader'); return { default: () => h(m.TennisLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'football': { path: '/play/football', signedIn: true, load: async () => { const m = await import('@/app/play/football/_components/loader'); return { default: () => h(m.FootballLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'baseball': { path: '/play/baseball', signedIn: true, load: async () => { const m = await import('@/app/play/baseball/_components/loader'); return { default: () => h(m.BaseballLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'derby': { path: '/play/derby', signedIn: true, load: async () => { const m = await import('@/app/play/derby/_components/loader'); return { default: () => h(m.DerbyLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'golf': { path: '/play/golf', signedIn: true, load: async () => { const m = await import('@/app/play/golf/_components/loader'); return { default: () => h(m.GolfLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'soccer': { path: '/play/soccer', signedIn: true, load: async () => { const m = await import('@/app/play/soccer/_components/loader'); return { default: () => h(m.SoccerLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'velocitykart': { path: '/play/velocity-kart', signedIn: true, load: async () => { const m = await import('@/app/play/velocity-kart/_components/loader'); return { default: () => h(m.VelocityKartLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'aeroaces': { path: '/play/aero-aces', signedIn: true, load: async () => { const m = await import('@/app/play/aero-aces/_components/loader'); return { default: () => h(m.AeroAcesLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'sprint': { path: '/play/sprint', signedIn: true, load: async () => { const m = await import('@/app/play/sprint/_components/loader'); return { default: () => h(m.SprintLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'freerun': { path: '/play/freerun', signedIn: true, load: async () => { const m = await import('@/app/play/freerun/_components/loader'); return { default: () => h(m.FreeRunLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'skateboard': { path: '/play/skateboard', signedIn: true, load: async () => { const m = await import('@/app/play/skateboard/_components/loader'); return { default: () => h(m.SkateboardLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'snowboard': { path: '/play/snowboard', signedIn: true, load: async () => { const m = await import('@/app/play/snowboard/_components/loader'); return { default: () => h(m.SnowboardLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'surf': { path: '/play/surf', signedIn: true, load: async () => { const m = await import('@/app/play/surf/_components/loader'); return { default: () => h(m.SurfLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'bigair': { path: '/play/big-air', signedIn: true, load: async () => { const m = await import('@/app/play/big-air/_components/loader'); return { default: () => h(m.BigAirLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'brainbrawl': { path: '/play/brain-brawl', signedIn: true, load: async () => { const m = await import('@/app/play/brain-brawl/_components/loader'); return { default: () => h(m.BrainBrawlLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'whosceneit': { path: '/play/who-scene-it', signedIn: true, load: async () => { const m = await import('@/app/play/who-scene-it/_components/loader'); return { default: () => h(m.WhoSceneItLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'carnival': { path: '/play/carnival', signedIn: true, load: async () => { const m = await import('@/app/play/carnival/_components/loader'); return { default: () => h(m.CarnivalLoader as unknown as (p: Record<string, unknown>) => JSX.Element, {}) }; } },
  'end-win': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'win' }) }; } },
  'end-loss': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'loss' }) }; } },
  'end-record': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'record' }) }; } },
  'end-levelup': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'levelup' }) }; } },
  'end-story': { path: '/dev/end-screen', signedIn: true, load: async () => { const m = await import('@/app/dev/end-screen/fixture'); return { default: () => h(m.EndScreenFixture, { name: 'story' }) }; } },
  'kit': { path: '/dev/hud-kit', signedIn: true, load: async () => { const m = await import('./kit-fixture'); return { default: () => h(m.KitFixture) }; } },
  'moments': { path: '/dev/hud-moments', signedIn: true, load: async () => { const m = await import('./moments-fixture'); return { default: () => h(m.MomentsFixture) }; } },
  'cards': { path: '/dev/hud-cards', signedIn: true, load: async () => { const m = await import('./cards-fixture'); return { default: () => h(m.CardsFixture) }; } },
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

// MOMENTS (2026-12-28): `#scene?hooks=1` publishes the game's dev handle on this loopback rig, so moments.mts can hold a frame and
// put a line on the mode's own HUD (__FEL_DEV__.hud). Set before the scene loads: the game reads the gate when it mounts.
const HOOKS = new URLSearchParams(location.hash.split('?')[1] ?? '').get('hooks') === '1';
if (HOOKS) setAgentRunHooksAllowed(true);

// Every API answers "nothing yet": the page's empty state, which is what a new account sees.
const realFetch = window.fetch.bind(window);
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  // QUALITY-P4 (2026-12-29): Havok's .wasm is a file, not an API. Free Run is the one mode here that boots Havok itself, and Havok
  // fetches /vendor/havok/HavokPhysics.wasm: answered with "{}" it failed to compile ("expected 4 bytes, fell off end"), which is
  // why the rig could never start Free Run. The server (hoops-gap/serve.mjs) has the file under public/. Only this one path goes
  // through, so every other scene is fetched exactly as before.
  if (path === '/vendor/havok/HavokPhysics.wasm') return realFetch(input, init);
  // the game shell mounts its game only once the profile answers with a grade (app/api/profile: prqGrade(50) is READY)
  if (path === '/api/profile') return Response.json({ profile: { xp: 0, userId: 'u1' }, role: 'user', prq: 50, grade: { key: 'READY', label: 'READY', color: '#00FF9D', speedMult: 1.0, hangBonus: 0 } });
  // the shell closes the dev handle again unless the run's start is marked an agent run (game-shell.tsx)
  if (HOOKS && path === '/api/sessions/start') return Response.json({ runId: 'rig', agentRun: true });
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
