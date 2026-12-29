// grade-rig entry (lane/grade-rig, 2026-12-22). The REAL /play/<route> page a player gets (game-hud's entry, copied: app/play/layout.tsx
// around the route's own loader: GameShell, the mode's host, its HUD, READY card, pause, touch deck, and at the end GameShell's own end
// screen with the Performance Grade card in its side-card slot), with no server. Built by ./build.mjs, driven by ./drive.mjs.
//
//   index.html?mode=<registry key>&playtest=1&feel=perf.gradeThreePoint:1
//
// The server's answers are stubbed (game-hud's): a signed-in player with a profile, a started run that is an agent run (so the harness
// publishes window.__FEL_DEV__: the scene and the input bus), the feel panel allowed (so `feel=` reaches the knobs, as the owner's panel
// does on a playtest run), and {} for everything else. What GameShell posts to /api/sessions (mode, score, opponentScore, won, duration,
// stats: exactly what the grade card reads) is kept in window.__posted, and the grade's own pure function is on window.__grade, so the
// driver reads the same grade the card shows, with every part's value.
import { createElement as h, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import PlayLayout from '@/app/play/layout';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { gradeRun } from '@/lib/performance-grade';
import { perfLiveSnapshot, withLiveTally } from '@/lib/performance-grade/live';
import { perfGradeOn } from '@/lib/performance-grade/switches';
import { BuzzMatch } from '@/lib/babylon/core/SceneBuzz';
import { gpuTextureBytes } from '@/lib/babylon/core/textureBytes';

type LoaderProps = { dobYear?: number | null; dob?: string | null };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- every loader is rendered with the same props
type Loader = () => Promise<ComponentType<any>>;
/** Registry key → [its /play route, its loader, the session key GameShell posts under (the grade's mode key)]. */
export const ROUTES: Record<string, [string, Loader, string]> = {
  threepoint: ['threepoint', () => import('@/app/play/threepoint/_components/loader').then((m) => m.ThreePointLoader), 'threePoint'],
  dunk: ['dunk', () => import('@/app/play/dunk/_components/loader').then((m) => m.DunkLoader), 'dunkContest'],
  dunkduel: ['dunkduel', () => import('@/app/play/dunkduel/_components/loader').then((m) => m.DunkDuelLoader), 'dunkduel'],
  tennis: ['tennis', () => import('@/app/play/tennis/_components/loader').then((m) => m.TennisLoader), 'tennis'],
  volleyball: ['volleyball', () => import('@/app/play/volleyball/_components/loader').then((m) => m.VolleyballLoader), 'volleyball'],
  tiebreak: ['tiebreak', () => import('@/app/play/tiebreak/_components/loader').then((m) => m.TiebreakLoader), 'tiebreak'],
  tiebreak_v: ['tennis', () => import('@/app/play/tennis/_components/loader').then((m) => (p: LoaderProps) => h(m.TennisLoader, { ...p, variant: 'tiebreak' })), 'tiebreak'],
  golf: ['golf', () => import('@/app/play/golf/_components/loader').then((m) => m.GolfLoader), 'golf'],
  derby: ['derby', () => import('@/app/play/derby/_components/loader').then((m) => m.DerbyLoader), 'derby'],
  baseball: ['baseball', () => import('@/app/play/baseball/_components/loader').then((m) => m.BaseballLoader), 'baseball'],
  penalty: ['soccer', () => import('@/app/play/soccer/_components/loader').then((m) => m.SoccerLoader), 'soccer'],
  football: ['football', () => import('@/app/play/football/_components/loader').then((m) => m.FootballLoader), 'football'],
  sprint: ['sprint', () => import('@/app/play/sprint/_components/loader').then((m) => m.SprintLoader), 'sprint'],
  freerun: ['freerun', () => import('@/app/play/freerun/_components/loader').then((m) => m.FreeRunLoader), 'freerun'],
  bigair: ['big-air', () => import('@/app/play/big-air/_components/loader').then((m) => m.BigAirLoader), 'bigAir'],
  skateboard: ['skateboard', () => import('@/app/play/skateboard/_components/loader').then((m) => m.SkateboardLoader), 'skateboarding'],
  snowboard_slalom: ['snowboard', () => import('@/app/play/snowboard/_components/loader').then((m) => m.SnowboardLoader), 'snowboarding'],
  surf: ['surf', () => import('@/app/play/surf/_components/loader').then((m) => m.SurfLoader), 'surfing'],
  velocitykart: ['velocity-kart', () => import('@/app/play/velocity-kart/_components/loader').then((m) => m.VelocityKartLoader), 'velocityKart'],
  aeroaces: ['aero-aces', () => import('@/app/play/aero-aces/_components/loader').then((m) => m.AeroAcesLoader), 'aeroAces'],
  carnival: ['carnival', () => import('@/app/play/carnival/_components/loader').then((m) => m.CarnivalLoader), 'carnival'],
  who_scene_it: ['who-scene-it', () => import('@/app/play/who-scene-it/_components/loader').then((m) => m.WhoSceneItLoader), 'whoSceneIt'],
  brainbrawl: ['brain-brawl', () => import('@/app/play/brain-brawl/_components/loader').then((m) => m.BrainBrawlLoader), 'brainBrawl'],
  dance: ['dance', () => import('@/app/play/dance/_components/loader').then((m) => m.DanceLoader), 'dance'],
  music: ['music', () => import('@/app/play/music/_components/loader').then((m) => m.MusicLoader), 'music'],
  // lane/fight-perf (2026-12-22): the five fights, played by bots.page.js's fighter
  showdown: ['showdown', () => import('@/app/play/showdown/_components/loader').then((m) => m.ShowdownLoader), 'showdown'],
  duel: ['duel', () => import('@/app/play/duel/_components/loader').then((m) => m.DuelLoader), 'duel'],
  mixedcombat: ['mixedcombat', () => import('@/app/play/mixedcombat/_components/loader').then((m) => m.MixedCombatLoader), 'mixedcombat'],
  karatevs: ['karate-vs', () => import('@/app/play/karate-vs/_components/loader').then((m) => m.KarateVsLoader), 'karateVersus'],
  karate: ['karate', () => import('@/app/play/karate/_components/loader').then((m) => m.KarateLoader), 'karateEndless'],
};

const W = window as unknown as Record<string, unknown>;
const q = new URLSearchParams(location.search);
const key = q.get('mode') ?? 'threepoint';
const route = ROUTES[key];
const MODE = route?.[2] ?? key;
W.__PATH = `/play/${route?.[0] ?? key}`;
W.__SESSION = { user: { id: 'u1', name: 'Rig Player', email: 'rig@example.com' }, expires: '2099-01-01' };
W.__api = [] as string[];
W.__posted = [] as unknown[];
W.__perfMode = MODE;
setAgentRunHooksAllowed(true);
try { localStorage.clear(); } catch { /* fresh anyway */ }
// the knobs for this run, kept the way the feel panel keeps them (lib/feel-panel/feel.ts FEEL_STORAGE_KEY), after the clear; the panel's
// own gates still decide (the server's yes, stubbed below, and a playtest run, `playtest=1`)
{ const fv = q.get('feel');
  if (fv) try { localStorage.setItem('fel.feel.overrides.v1', JSON.stringify(Object.fromEntries(fv.split(',').filter(Boolean).map((kv) => { const [k, v] = kv.split(':'); return [k, Number(v)]; })))); } catch { /* no storage: the defaults */ } }

// the driver's reads: the grade GameShell's card computes, from what GameShell posted (the live tally as the card gets it)
W.__grade = {
  on: () => perfGradeOn(MODE),
  live: () => perfLiveSnapshot(MODE),
  of: (p: { score: number; opponentScore?: number; won: boolean; duration: number; stats?: Record<string, number | string | boolean> }, live: Record<string, number> | null) =>
    gradeRun(MODE, withLiveTally(p.stats, live), { score: p.score, opponentScore: p.opponentScore, won: p.won, duration: p.duration }),
};

// a rig instrument (the page bot's eyes, no app change): Who Scene It keeps its question inside the mode, so the BuzzMatch the mode reads
// its question from every frame is kept on window.__wsMatch (its getter, wrapped); the bot reads the right card from it, as the Brain
// Brawl bot reads the answer key that mode puts on scene.metadata for its own probe
{ const d = Object.getOwnPropertyDescriptor(BuzzMatch.prototype, 'question');
  if (d?.get) Object.defineProperty(BuzzMatch.prototype, 'question', { configurable: true, get(this: BuzzMatch) { W.__wsMatch = this; return d.get!.call(this); } }); }

// the phone row's texture memory, counted as the in-game PerfMonitor counts it (every map in the engine's cache once, at its format's
// rate, render targets left out): window.__texGpuMb(engine) → MB, read by drive.mjs at the compare frame
W.__texGpuMb = (en: { _internalTexturesCache?: Array<{ source: number } & Parameters<typeof gpuTextureBytes>[0]> }) => {
  const RT = new Set([5, 6, 12, 14]); let b = 0;
  for (const t of en._internalTexturesCache ?? []) if (!RT.has(t.source)) b += gpuTextureBytes(t);
  return Math.round(b / 1048576);
};

const realFetch = window.fetch.bind(window);
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const p = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  if (!p.startsWith('/api/')) return realFetch(input, init);
  (W.__api as string[]).push(p);
  if (p === '/api/sessions' && init?.body) { try { (W.__posted as unknown[]).push(JSON.parse(String(init.body))); } catch { /* not JSON */ } }
  if (p === '/api/profile') return Response.json({ grade: 'B', prq: 50, profile: { userId: 'u1', xp: 1200 }, role: 'user' });
  if (p === '/api/sessions/start') return Response.json({ runId: 'rig-run', agentRun: true });
  if (p === '/api/feel-panel') return Response.json({ enabled: true });
  return Response.json({});
}) as typeof fetch;

(async () => {
  if (!route) { document.body.textContent = `no route for ${key}`; return; }
  const Loader = await route[1]();
  createRoot(document.getElementById('root')!).render(h(PlayLayout, null, h(Loader, { dobYear: null, dob: null } satisfies LoaderProps)));
})();
