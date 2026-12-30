// VISUAL-PASS (2026-12-25): the a11y rig's page (scripts/a11y/entry.tsx, same stubs: no server, no database, every API
// answers empty) over a wider list of screens, for the screens contact sheets. Built by ./screens-static.mts with buildRig.
import { Fragment, cloneElement, createElement as h, isValidElement, type ReactElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { StatusRail } from '@/components/shell/status-rail';
import { TabBar } from '@/components/shell/tab-bar';
import { ErrorScreen, LoadingScreen } from '@/components/ui/fel/page-states';

// (2026-12-26) the rig's `process` is a bare { env }: a page whose imports call process.cwd() at module load (the programmes
// page) threw "process.cwd is not a function" and drew the error state. The pages load lazily, after this line.
{ const p = process as unknown as { cwd?: () => string }; if (typeof p.cwd !== 'function') p.cwd = () => '/'; }

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each page takes its own props; the scene supplies them
type PageModule = { default: (props: any) => Promise<ReactNode> | ReactNode };

const SCENES: Record<string, { path: string; signedIn: boolean; role?: string; wallet?: { coins: number; shards: number; lc: number }; load: () => Promise<PageModule>; props?: Record<string, unknown> }> = {
  'landing': { path: '/', signedIn: false, load: () => import('@/app/page'), props: { searchParams: {}, params: {} } },
  // QUALITY-P4 (2026-12-29): the landing with ui.p7First60Onboarding on (it ships 0), so the hero's "no account needed" line is drawn
  'landing-first60': { path: '/', signedIn: false, load: async () => { const f = await import('@/lib/feel-panel/feel'); f.setFeelUser(true); f.setFeelSession(null); f.setFeelOverride('ui.p7First60Onboarding', 1); return import('@/app/page'); }, props: { searchParams: {}, params: {} } },
  'login': { path: '/login', signedIn: false, load: () => import('@/app/login/page'), props: { searchParams: {}, params: {} } },
  'signup': { path: '/signup', signedIn: false, load: () => import('@/app/signup/page'), props: { searchParams: {}, params: {} } },
  'try': { path: '/try', signedIn: false, load: () => import('@/app/try/page'), props: { searchParams: {}, params: {} } },
  'welcome': { path: '/welcome', signedIn: true, load: () => import('@/app/welcome/page'), props: { searchParams: {}, params: {} } },
  'play-guest': { path: '/play', signedIn: false, load: () => import('@/app/play/page'), props: { searchParams: {}, params: {} } },
  'play': { path: '/play', signedIn: true, load: () => import('@/app/play/page'), props: { searchParams: {}, params: {} } },
  'modes': { path: '/modes', signedIn: true, load: () => import('@/app/modes/page'), props: { searchParams: {}, params: {} } },
  'venues': { path: '/venues', signedIn: true, load: () => import('@/app/venues/page'), props: { searchParams: {}, params: {} } },
  'arena': { path: '/arena', signedIn: true, load: () => import('@/app/arena/page'), props: { searchParams: {}, params: {} } },
  'ladder': { path: '/ladder', signedIn: true, load: () => import('@/app/ladder/page'), props: { searchParams: {}, params: {} } },
  'multiplayer': { path: '/multiplayer', signedIn: true, load: () => import('@/app/multiplayer/page'), props: { searchParams: {}, params: {} } },
  'party': { path: '/party', signedIn: true, load: () => import('@/app/party/page'), props: { searchParams: {}, params: {} } },
  'story': { path: '/story', signedIn: true, load: () => import('@/app/story/page'), props: { searchParams: {}, params: {} } },
  'train': { path: '/train', signedIn: true, load: () => import('@/app/train/page'), props: { searchParams: {}, params: {} } },
  'library': { path: '/train/library', signedIn: true, load: () => import('@/app/train/library/page'), props: { searchParams: {}, params: {} } },
  'programs': { path: '/train/programs', signedIn: true, load: () => import('@/app/train/programs/page'), props: { searchParams: {}, params: {} } },
  'build': { path: '/train/build', signedIn: true, load: () => import('@/app/train/build/page'), props: { searchParams: {}, params: {} } },
  'jumps': { path: '/train/jumps', signedIn: true, load: () => import('@/app/train/jumps/page'), props: { searchParams: {}, params: {} } },
  'shots': { path: '/train/shots', signedIn: true, load: () => import('@/app/train/shots/page'), props: { searchParams: {}, params: {} } },
  'progress': { path: '/train/progress', signedIn: true, load: () => import('@/app/train/progress/page'), props: { searchParams: {}, params: {} } },
  'readiness': { path: '/train/readiness', signedIn: true, load: () => import('@/app/train/readiness/page'), props: { searchParams: {}, params: {} } },
  'speed': { path: '/train/speed', signedIn: true, load: () => import('@/app/train/speed/page'), props: { searchParams: {}, params: {} } },
  'velocity': { path: '/train/velocity', signedIn: true, load: () => import('@/app/train/velocity/page'), props: { searchParams: {}, params: {} } },
  'combine': { path: '/train/combine', signedIn: true, load: () => import('@/app/train/combine/page'), props: { searchParams: {}, params: {} } },
  'workout': { path: '/workout', signedIn: true, load: () => import('@/app/workout/page'), props: { searchParams: {}, params: {} } },
  'training': { path: '/training', signedIn: true, load: () => import('@/app/training/page'), props: { searchParams: {}, params: {} } },
  'signature': { path: '/signature', signedIn: true, load: () => import('@/app/signature/page'), props: { searchParams: {}, params: {} } },
  'profile': { path: '/profile', signedIn: true, load: () => import('@/app/profile/page'), props: { searchParams: {}, params: {} } },
  'profile-edit': { path: '/profile/edit', signedIn: true, load: () => import('@/app/profile/edit/page'), props: { searchParams: {}, params: {} } },
  'week': { path: '/profile/week', signedIn: true, load: () => import('@/app/profile/week/page'), props: { searchParams: {}, params: {} } },
  'challenges': { path: '/profile/challenges', signedIn: true, load: () => import('@/app/profile/challenges/page'), props: { searchParams: {}, params: {} } },
  'cards': { path: '/cards', signedIn: true, load: () => import('@/app/cards/page'), props: { searchParams: {}, params: {} } },
  'creator': { path: '/creator', signedIn: true, load: () => import('@/app/creator/page'), props: { searchParams: {}, params: {} } },
  'creator-hoops': { path: '/creator/hoops', signedIn: true, load: () => import('@/app/creator/hoops/page'), props: { searchParams: {}, params: {} } },
  'create': { path: '/create', signedIn: true, load: () => import('@/app/create/page'), props: { searchParams: {}, params: {} } },
  'store': { path: '/store', signedIn: true, load: () => import('@/app/store/page'), props: { searchParams: {}, params: {} } },
  // QUALITY-PLAN Q4: the same page for a player who holds Lab Credits (the top bar names the one balance)
  'store-held': { path: '/store', signedIn: true, wallet: { coins: 500, shards: 3, lc: 240 }, load: () => import('@/app/store/page'), props: { searchParams: {}, params: {} } },
  'shop': { path: '/shop', signedIn: true, load: () => import('@/app/shop/page'), props: { searchParams: {}, params: {} } },
  // QUALITY-PLAN Q11: the page a dead link lands on
  'not-found': { path: '/nope', signedIn: false, load: () => import('@/app/not-found') as unknown as Promise<PageModule>, props: {} },
  'wallet': { path: '/wallet', signedIn: true, load: () => import('@/app/wallet/page'), props: { searchParams: {}, params: {} } },
  'market': { path: '/market', signedIn: true, load: () => import('@/app/market/page'), props: { searchParams: {}, params: {} } },
  'pro': { path: '/pro', signedIn: true, load: () => import('@/app/pro/page'), props: { searchParams: {}, params: {} } },
  'settings': { path: '/settings', signedIn: true, load: () => import('@/app/settings/page') as unknown as Promise<PageModule>   /* a redirect page (returns never) */, props: { searchParams: {}, params: {} } },
  'account': { path: '/account', signedIn: true, load: () => import('@/app/account/page'), props: { searchParams: {}, params: {} } },
  'support': { path: '/support', signedIn: true, load: () => import('@/app/support/page'), props: { searchParams: {}, params: {} } },
  'learn': { path: '/learn', signedIn: true, load: () => import('@/app/learn/page'), props: { searchParams: {}, params: {} } },
  'education': { path: '/education', signedIn: true, load: () => import('@/app/education/page'), props: { searchParams: {}, params: {} } },
  'playbook': { path: '/education/playbook', signedIn: true, load: () => import('@/app/education/playbook/page'), props: { searchParams: {}, params: {} } },
  'guidance': { path: '/guidance', signedIn: true, load: () => import('@/app/guidance/page'), props: { searchParams: {}, params: {} } },
  'kitchens': { path: '/kitchens', signedIn: true, load: () => import('@/app/kitchens/page'), props: { searchParams: {}, params: {} } },
  'squads': { path: '/squads', signedIn: true, load: () => import('@/app/squads/page'), props: { searchParams: {}, params: {} } },
  'groups': { path: '/groups', signedIn: true, load: () => import('@/app/groups/page'), props: { searchParams: {}, params: {} } },
  'coach': { path: '/coach', signedIn: true, load: () => import('@/app/coach/page'), props: { searchParams: {}, params: {} } },
  'coaches': { path: '/coaches', signedIn: true, load: () => import('@/app/coaches/page'), props: { searchParams: {}, params: {} } },
  'live': { path: '/live', signedIn: true, load: () => import('@/app/live/page'), props: { searchParams: {}, params: {} } },
  'camp': { path: '/camp', signedIn: false, load: () => import('@/app/camp/page'), props: { searchParams: {}, params: {} } },
  'team': { path: '/team', signedIn: false, load: () => import('@/app/team/page'), props: { searchParams: {}, params: {} } },
  // owner 2026-12-26 ("Hide the unfinished sections"): the four public pages as the public sees them, and as the signed-in admin does (-owner)
  'work-with-us': { path: '/work-with-us', signedIn: false, load: () => import('@/app/work-with-us/page'), props: { searchParams: {}, params: {} } },
  'press': { path: '/press', signedIn: false, load: () => import('@/app/press/page'), props: { searchParams: {}, params: {} } },
  'media-kit': { path: '/media-kit', signedIn: false, load: () => import('@/app/media-kit/page'), props: { searchParams: {}, params: {} } },
  'team-owner': { path: '/team', signedIn: true, role: 'admin', load: () => import('@/app/team/page'), props: { searchParams: {}, params: {} } },
  'work-with-us-owner': { path: '/work-with-us', signedIn: true, role: 'admin', load: () => import('@/app/work-with-us/page'), props: { searchParams: {}, params: {} } },
  'press-owner': { path: '/press', signedIn: true, role: 'admin', load: () => import('@/app/press/page'), props: { searchParams: {}, params: {} } },
  'media-kit-owner': { path: '/media-kit', signedIn: true, role: 'admin', load: () => import('@/app/media-kit/page'), props: { searchParams: {}, params: {} } },
  // QUALITY-PLAN Q10 (2026-12-26): the kit's waiting and failure screens, as app/**/loading.tsx and error.tsx draw them
  'state-error': { path: '/train', signedIn: true, load: async () => ({ default: () => h(ErrorScreen, { homeHref: '/train', homeLabel: 'Back to Train' }) }) },
  'state-loading': { path: '/modes', signedIn: true, load: async () => ({ default: () => h(LoadingScreen, {}) }) },
};


const w = window as unknown as Window & { __PATH: string; __SESSION: unknown; __SCENE: string };
const scene = (location.hash.slice(1).split('?')[0] || 'play');
// QUALITY-PLAN Q6: a mode's start card, as shipped (card-<mode>) and with ui.oneStartCard on (card1-<mode>). The card
// fills its parent, so the scene gives it the screen.
const CARD_MODES: Record<string, { title: string; goal: string }> = {
  dunk: { title: 'FLIGHT NIGHT', goal: 'First to 21 style points.' },
  onevone: { title: 'ONES', goal: 'First to 11.' },
  karate: { title: 'THE HUNDRED', goal: 'Survive the waves.' },
  velocitykart: { title: 'VELOCITY KART', goal: 'Three laps. First across the line.' },
  golf: { title: 'GOLF', goal: 'Fewest strokes wins.' },
  skateboard: { title: 'SKATEBOARDING', goal: 'Land tricks, hold the line.' },
  mixedcombat: { title: 'RING\'S EDGE', goal: 'Win the round.' },
};
// card-<mode>: the knob at 0. card1-<mode>: at 1, Options closed. card1o-<mode>: at 1, Options opened (the button is pressed
// once the card is up). A phone held sideways gets the stage the game shell gives it there (data-fel-console and its frame
// variables, components/games/game-shell.tsx), because app/game-surface.css lays the card out in two columns under it: without
// that wrapper the rig's sideways picture was not the game's layout (and the first pictures of this card could not show
// where Options lands sideways).
for (const [id, m] of Object.entries(CARD_MODES)) {
  for (const variant of ['', '1', '1o'] as const) {
    SCENES[`card${variant}-${id}`] = {
      path: `/play/${id}`, signedIn: true,
      load: async () => {
        const [{ SplashCard }, feelMod, { consoleLayout, consoleStageVars }] = await Promise.all([import('@/components/games/boot-splash'), import('@/lib/feel-panel/feel'), import('@/lib/ui/consoleView')]);
        feelMod.setFeelUser(true); feelMod.setFeelSession(null); feelMod.setFeelOverride('ui.oneStartCard', variant ? 1 : 0);
        const sideways = window.innerHeight <= 520 && window.innerWidth > window.innerHeight;
        const stage: Record<string, unknown> = sideways ? { 'data-fel-console': '1', style: { position: 'fixed', inset: 0, ...consoleStageVars(consoleLayout(window.innerWidth, window.innerHeight)) } } : { style: { position: 'fixed', inset: 0 } };
        if (variant === '1o') setTimeout(() => (document.querySelector('[data-splash-options]') as HTMLElement | null)?.click(), 350);
        return { default: () => h('div', stage, h(SplashCard, { modeId: id, title: m.title, goal: m.goal, phase: 'ready', onStart: () => {}, onRetry: () => {} })) };
      },
    };
  }
}

(window as unknown as { __SCENES: string[] }).__SCENES = Object.keys(SCENES);
const cfg = SCENES[scene] ?? Object.values(SCENES)[0];
w.__SCENE = scene;
w.__PATH = cfg.path;
w.__SESSION = cfg.signedIn ? { user: { id: 'u1', name: 'Jordan Reyes', email: 'jordan@example.com', ...(cfg.role ? { role: cfg.role } : {}) }, expires: '2099-01-01' } : null;
try { localStorage.clear(); } catch { /* a fresh page anyway */ }
// `#scene?feel=ui.v2MenuGlass:1` draws a page with feel-panel switches set, as games-entry.tsx does (screens-static.mts --feel=…)
{ const f = (new URLSearchParams(location.hash.split('?')[1] ?? '').get('feel') ?? '').split(',').filter(Boolean);
  if (f.length) { setFeelUser(true); setFeelSession(null); for (const kv of f) { const [k, v] = kv.split(':'); setFeelOverride(k, Number(v)); } } }

// Every API answers "nothing yet": the page's empty state, which is what a new account sees.
window.fetch = (async (input: RequestInfo | URL) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const path = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  // the wallet always answers with three numbers (a new account: zeros). An empty object made /wallet throw on a missing
  // balance, and with no boundary in the rig the whole scene went black.
  if (path === '/api/v1/wallet') return Response.json(cfg.wallet ?? { coins: 0, shards: 0, lc: 0 });
  if (path === '/api/profile') return Response.json({ profile: { xp: 0 }, role: 'user', prq: null });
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
  createRoot(document.getElementById('root')!).render(h(Fragment, null, h(StatusRail), tree, h(TabBar)));
  // effects, the stubbed fetches and the entrance animations (fel-rise, framer's fades) settle before anything is read
  setTimeout(() => { document.body.dataset.a11yReady = '1'; }, 1600);
  (window as unknown as { __SCENES: string[] }).__SCENES = Object.keys(SCENES);
})().catch((e) => { document.body.dataset.a11yError = String(e?.stack ?? e); });
