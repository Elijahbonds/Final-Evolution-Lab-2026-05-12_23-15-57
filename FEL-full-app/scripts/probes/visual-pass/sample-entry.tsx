// SAMPLE PLAYER (lane/switch-on-2, 2026-12-30): the app's pages as a player who has used them sees them, for the owner's pictures. The
// other two entries draw a new account's empty state; here the device holds a made-up week (games, workouts, a crew) written by the app's
// own store code, so every line and number on a card is one the app itself would show. No server, no database, no real person.
//   npx tsx scripts/probes/visual-pass/screens-static.mts <outDir> --entry=sample --sizes=phone,desk [--feel=ui.v2MenuGlass:0,…] [--tag=off]
import { Fragment, cloneElement, createElement as h, isValidElement, type ReactElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { StatusRail } from '@/components/shell/status-rail';
import { TabBar } from '@/components/shell/tab-bar';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { recordRun } from '@/lib/reputation';
import { countRun, emptyChallengeState, writeChallengeState } from '@/lib/progress/challenges';
import { addMinutes, emptyYearState, setTarget, writeYearState } from '@/lib/progress/consistency';
import { addEntry, readStrainState, writeStrainState } from '@/lib/mirror-loop/strainMap';
import { DEVICE_PROGRESS_KEY } from '@/lib/mirror/deviceProgress';
import { keepGrade } from '@/lib/performance-grade/store';
import { defaultHoopsBuild, viewOf } from '@/lib/creator/hoops/hoopsBuild';

{ const p = process as unknown as { cwd?: () => string }; if (typeof p.cwd !== 'function') p.cwd = () => '/'; }

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each page takes its own props; the scene supplies them
type PageModule = { default: (props: any) => Promise<ReactNode> | ReactNode };
interface Scene { path: string; bare?: boolean; load: () => Promise<PageModule>; props?: Record<string, unknown> }
const P = { searchParams: {}, params: {} };
const DAY = 86_400_000, NOW = Date.now(), day = (back: number): string => new Date(NOW - back * DAY).toISOString().slice(0, 10);

/** One finished 1v1, as the game shell hands it to its result cards. */
const RUN = { score: 11, opponentScore: 7, won: true, duration: 312, stats: { fgm: 9, fga: 15, perfGreens: 4, steals: 2, blocks: 1, threes: 2, points: 11 } };
const RECAP = { sessionId: 'sample-now' };
const column = (...c: ReactNode[]) => h('main', { className: 'mx-auto flex w-full max-w-md flex-col gap-4 px-4 pb-28 pt-6' }, ...c);

const SCENES: Record<string, Scene> = {
  play: { path: '/play', load: () => import('@/app/play/page'), props: P },
  store: { path: '/store', load: () => import('@/app/store/page'), props: P },
  shop: { path: '/shop', load: () => import('@/app/shop/page'), props: P },
  profile: { path: '/profile', load: () => import('@/app/profile/page'), props: P },
  train: { path: '/train', load: () => import('@/app/train/page'), props: P },
  closet: { path: '/closet', load: () => import('@/app/closet/page'), props: { searchParams: {} } },
  'player-card': { path: '/creator/hoops', load: () => import('@/app/creator/hoops/page'), props: P },
  pause: { path: '/play/onevone', bare: true, load: async () => {
    const { SplashCard } = await import('@/components/games/boot-splash');
    return { default: () => h('div', { style: { position: 'fixed', inset: 0, background: '#26566f' } }, h(SplashCard, { modeId: 'onevone', title: 'ONES', goal: 'First to 11.', phase: 'paused', onStart: () => {}, onRetry: () => {} })) };
  } },
  'pause-tap': { path: '/play/golf', bare: true, load: async () => {
    const { SplashCard } = await import('@/components/games/boot-splash');
    return { default: () => h('div', { style: { position: 'fixed', inset: 0, background: '#26566f' } }, h(SplashCard, { modeId: 'golf', title: 'GOLF', goal: 'Lowest score wins.', phase: 'paused', onStart: () => {}, onRetry: () => {} })) };
  } },
  // the cards that stand under a 1v1 result, in the shell's order
  results: { path: '/play/onevone', load: async () => {
    const [{ FocusGradeCard }, { ChallengesCard }, { ReputationRunFeed }] = await Promise.all([import('@/components/progress/focus-grade-card'), import('@/components/progress/challenges-card'), import('@/components/reputation/when-on')]);
    const { focusGradeOn, challengesOn } = await import('@/lib/progress/switches'); const { reputationOn } = await import('@/lib/reputation/switches');
    return { default: () => column(
      focusGradeOn() && h(FocusGradeCard, { key: 'f', mode: 'hoops1v1', run: RUN, live: null }),
      challengesOn() && h(ChallengesCard, { key: 'c', mode: 'hoops1v1', run: RUN, live: null, recap: RECAP }),
      reputationOn() && h(ReputationRunFeed, { key: 'r', mode: 'hoops1v1', run: RUN, live: null, recap: RECAP })) };
  } },
  badges: { path: '/profile', load: async () => {
    const { BadgesSection } = await import('@/components/profile-v2/badges-section');
    const badges = { streakDays: 6, nextStreakGoal: 7, level: { level: 12, into: 640, need: 1200 }, academyPassed: 3, ghostBeats: 5, ghostBestRun: 2, hasCoach: false,
      mastery: [{ mode: 'hoops1v1', name: 'Ones', tier: 4, label: 'Platinum' }, { mode: 'threePoint', name: '3-Point', tier: 2, label: 'Silver' }, { mode: 'velocityKart', name: 'Velocity Kart', tier: 1, label: 'Bronze' }] };
    return { default: () => column(h(BadgesSection as unknown as (p: Record<string, unknown>) => JSX.Element, { key: 'b', data: { badges } })) };
  } },
  crew: { path: '/groups/c1', load: async () => {
    const { CrewCard } = await import('@/components/crews/when-on');
    return { default: () => column(h(CrewCard, { key: 'k', group: { id: 'c1', kind: 'squad', name: 'Boardwalk Five', color: 'cyan', members: 5, homeCourt: null } })) };
  } },
};

/** The made-up week, through the app's own store code. */
function seed(): void {
  const wins: [string, number, boolean, number, number][] = [['hoops1v1', 6, true, 11, 9], ['hoops1v1', 5, false, 8, 11], ['hoops3v3', 5, true, 21, 17], ['hoops1v1', 4, true, 11, 6], ['threePoint', 3, true, 22, 18],
    ['hoops1v1', 3, false, 9, 11], ['skateboarding', 2, true, 4200, 0], ['hoops1v1', 2, true, 11, 10], ['velocityKart', 2, true, 1, 0], ['hoops3v3', 1, true, 21, 12], ['hoops1v1', 1, true, 11, 8], ['hoops1v1', 0, false, 9, 11]];
  let ch = emptyChallengeState(NOW);
  wins.forEach(([mode, back, won, score, opp], i) => {
    const at = NOW - back * DAY, sessionId = `sample-${i}`;
    recordRun({ mode, accepted: true, sessionId, won, score, opponentScore: opp || null, quality: 0.72 }, { now: () => at });
    ch = countRun(ch, { mode, accepted: true, sessionId, score, stats: { perfGreens: 2, steals: 1, blocks: 0, fgm: 7, assists: 2, perfPasses: 5, points: 14, makes: 2 } }, at).state;
  });
  writeChallengeState(ch);
  let y = emptyYearState();
  for (let b = 300; b >= 0; b--) if ((b * 7) % 5 < 2 || (b < 60 && b % 2 === 0)) y = addMinutes(y, day(b), 20 + ((b * 13) % 5) * 12);
  writeYearState(setTarget(y, { date: new Date(NOW + 41 * DAY).toISOString().slice(0, 10), kind: 'tryout' }, day(0)));
  let s = readStrainState();
  for (const [b, area, effort, minutes] of [[5, 'legs', 2, 45], [3, 'push', 2, 35], [2, 'court', 2, 60], [1, 'court', 1, 40], [0, 'legs', 3, 50]] as const) s = addEntry(s, { day: day(b), area, effort, minutes });
  writeStrainState(s);
  localStorage.setItem(DEVICE_PROGRESS_KEY, JSON.stringify({ v: 1, byMovement: { squat: [6, 4, 2].map((b, i) => ({ at: NOW - b * DAY, value: 0.71 + i * 0.07 })) } }));
  keepGrade('hoops1v1', { letter: 'A', score: 88, at: NOW - DAY } as never); keepGrade('hoops3v3', { letter: 'B', score: 79, at: NOW - DAY } as never);
}
const BUILD = (() => { const b = defaultHoopsBuild(); return viewOf({ ...b, position: 'guard' as never, heightIn: 77, points: { ...b.points, earned: 24 } }, null, new Date(NOW)); })();

const w = window as unknown as Window & { __PATH: string; __SESSION: unknown; __SCENE: string; __SCENES: string[] };
const [name, query] = (location.hash.slice(1) || 'play').split('?');
const cfg = SCENES[name] ?? SCENES.play;
w.__SCENES = Object.keys(SCENES); w.__SCENE = name; w.__PATH = cfg.path;
w.__SESSION = { user: { id: 'u1', name: 'Sample Player', email: 'player@example.com' }, expires: '2099-01-01' };
try { localStorage.clear(); seed(); } catch (e) { console.warn('[sample] seed', e); }
{ const f = (new URLSearchParams(query ?? '').get('feel') ?? '').split(',').filter(Boolean);
  if (f.length) { setFeelUser(true); setFeelSession(null); for (const kv of f) { const [k, v] = kv.split(':'); setFeelOverride(k, Number(v)); } } }

const realFetch = window.fetch.bind(window);
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  if (/^\/(models|audio|textures|outfits|pose|mocap|images)\//.test(path)) return realFetch(input, init);
  if (path === '/api/v1/wallet') return Response.json({ coins: 1250, shards: 6, lc: 0 });
  if (path === '/api/profile') return Response.json({ profile: { xp: 4200, userId: 'u1' }, role: 'user', prq: null });
  if (path === '/api/v1/creator/hoops') return Response.json({ hoops: BUILD, gained: 0, readOnly: false });
  if (path === '/api/health/consent') return Response.json({ error: 'not_found' }, { status: 404 });
  return Response.json({});
}) as typeof fetch;

/** Await every async server component in the tree (they cannot render on the client), leaving client components alone. */
async function resolveTree(node: ReactNode): Promise<unknown> {
  if (Array.isArray(node)) return Promise.all(node.map((n) => resolveTree(n as ReactNode)));
  if (!isValidElement(node)) return node as unknown as string;
  const el = node as ReactElement<Record<string, unknown>>, type = el.type as unknown;
  if (typeof type === 'function' && type.constructor?.name === 'AsyncFunction') return resolveTree((await (type as (p: unknown) => Promise<unknown>)(el.props)) as ReactNode);
  const props: Record<string, unknown> = {}; let changed = false;
  for (const [k, v] of Object.entries(el.props ?? {})) if (k === 'children' || isValidElement(v) || Array.isArray(v)) { props[k] = await resolveTree(v as ReactNode); changed = true; }
  return changed ? cloneElement(el, props) : el;
}
(async () => {
  const mod = await cfg.load();
  const raw: unknown = await (mod.default(cfg.props ?? {}) as unknown as Promise<unknown>);
  const tree = (await resolveTree(raw as ReactNode)) as ReactNode;
  createRoot(document.getElementById('root')!).render(cfg.bare ? tree as ReactElement : h(Fragment, null, h(StatusRail), tree, h(TabBar)));
  setTimeout(() => { document.body.dataset.a11yReady = '1'; }, 1600);
})().catch((e) => { document.body.dataset.a11yError = String(e?.stack ?? e); });
