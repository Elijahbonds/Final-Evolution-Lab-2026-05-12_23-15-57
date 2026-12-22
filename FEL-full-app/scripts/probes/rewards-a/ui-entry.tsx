// lane/rewards-a (L4 rw4, L8 R31): the real end screen on the esbuild static rig (no Next), for before/after pictures.
// Read-only: nothing here is shipped. Built by ui-build.mjs, shot by ui-shots.mjs.
//   ?feel=<json>   feel-panel overrides; {"rewards.endCardProfileShards":1} is the card as it was (the profile shards tile)
//   ?side=1        the end card's side cards as the shell mounts them with the Share FEL card (a verified adult, 2 friends)
// The shards number goes through the shell's own rule (lib/rewards/switches.ts endCardShards), so the picture is the switch's.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';
import { EndScreen } from '@/components/games/end-screen/end-screen';
import { memoryStore } from '@/components/games/end-screen/records';
import { SILENT_FX } from '@/components/games/end-screen/fx';
import { endCardShards } from '@/lib/rewards/switches';
import { ShareFelCard } from '@/components/rewards/share-fel-card';

const W = window as unknown as Record<string, unknown>;
const q = new URLSearchParams(location.search);
if (q.get('feel')) {
  const o = JSON.parse(q.get('feel')!) as Record<string, number>;
  setFeelUser(true); setFeelSession(null);
  for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v));
}
// the referral read a verified adult gets (app/api/marketing/referral): their code and the friends who joined through it
const realFetch = window.fetch.bind(window);
window.fetch = (async (u: RequestInfo | URL, i?: RequestInit) => {
  W.__fetches = [...((W.__fetches as string[]) ?? []), String(u)];
  if (String(u) === '/api/marketing/referral') return new Response(JSON.stringify({ code: 'ABC2345', clicks: 4, signups: 2, conversions: 2, shardsEarned: 0 }), { status: 200 });
  return realFetch(u, i);
}) as typeof fetch;

const noop = () => {};
// a 1v1 win's card (city-c3's fixture, from components/games/end-screen/end-screen.test.tsx): the server said 2 profile shards
const endProps = {
  mode: 'onevone', title: '1v1',
  run: { score: 21, won: true, duration: 180, opponentScore: 15, stats: {} },
  headline: 'WIN', won: true, proofLine: '21-15 · WON',
  arenaRefused: false, arenaVerdict: null,
  recap: { xp: 120, shards: endCardShards(2), credits: 20, prqDelta: 0.6, prqAfter: 62, grade: { label: 'Elite', color: '#0ff' }, streakDays: 3, streakBonus: 15,
    season: { name: 'Season 1', gained: 300, tier: 1, into: 150, need: 518, hasPro: false, tierUps: [] },
    mastery: { mode: 'onevone', tier: 'Silver', tierIndex: 2, ups: [] } },
  coins: { coins: 40, capped: false },
  storyNodeId: null, storyReward: null, storyRefused: null, mpResult: null, challengeResult: null, arenaResult: null, carnivalRun: null,
  share: { state: 'idle', url: null, onChallenge: noop, onProof: noop },
  onReplay: noop, onNavigate: (h: string) => { W.__nav = h; },
  now: () => Date.now(), reducedMotion: true, fx: SILENT_FX, store: memoryStore(),
  ...(q.get('side') === '1' ? { sideCards: createElement(ShareFelCard, { where: 'end' }) } : {}),
};
W.__shards = endProps.recap.shards;
createRoot(document.getElementById('root')!).render(createElement(EndScreen, endProps as never));
