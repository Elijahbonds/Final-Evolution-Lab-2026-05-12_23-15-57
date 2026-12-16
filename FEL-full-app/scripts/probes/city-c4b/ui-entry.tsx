// lane/city-c4b (2026-12-16; city-c3's kit, plus ?view=citystudio — the city page for an account the Studio's gate lets in).
// lane/city-c3 (2026-12-15; city-c2's kit, plus ?view=chip — the "Back to the city" chip over a stand-in page, at the route the
// shot gives it): the city's real React pages on the esbuild static rig (no Next): the city page with its stage (the
// Babylon city through runMode, the door and arch cards, the map), the Play tab's place chips, the Sanctuary's corner link and a
// game's end screen, each from its own module. Bundled by ui-build.mjs; shot by ui-shots.mjs. Read-only: nothing here is shipped.
//   ?view=city      the /play/city page (CityLoader: the stage and its back link)
//   ?view=chips     the Play tab's place chips (the same lines as app/play/page.tsx, through the real Chip and CompactDoors)
//   ?view=sanctuary the Sanctuary page's first paint (its stage stubbed): the corner link
//   ?view=end       a game's end screen (a 1v1 win), with the city's way back
//   ?feel=<json>    feel-panel overrides ({"city.playChip":1})
//   ?party=1        a party of two with this page its host (the party seat)
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { Atom, Building2, MapPin, Sprout, Swords, Users } from 'lucide-react';
import { setFeelUser, setFeelSession, setFeelOverride } from '@/lib/feel-panel/feel';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { CityLoader } from '@/app/play/city/loader';
import { SanctuaryLoader } from '@/app/play/sanctuary/loader';
import { Chip } from '@/components/ui/fel/chip';
import { CompactDoors } from '@/components/shell/compact-doors';
import { EndScreen } from '@/components/games/end-screen/end-screen';
import { memoryStore } from '@/components/games/end-screen/records';
import { SILENT_FX } from '@/components/games/end-screen/fx';
import { veniceDoorOn, VENICE_DOOR_HREF } from '@/lib/adventure/venice/door';
import { arenaOn, ARENA_HREF } from '@/lib/babylon/arena/arenaConfig';
import { sanctuaryDoorOn, SANCTUARY_HREF } from '@/lib/sanctuary/door';
import { cityPlayChipOn } from '@/lib/adventure/city/cityUi';
import { CITY_ROUTE } from '@/lib/adventure/city/cityLinks';
import { t } from '@/lib/i18n';
import { partyClient } from '@/lib/party/social/client';
import { CityBackChip } from '@/components/shell/city-back-chip';

const W = window as unknown as Record<string, unknown>;
const q = new URLSearchParams(location.search);
setAgentRunHooksAllowed(true);
if (q.get('feel')) {
  const o = JSON.parse(q.get('feel')!) as Record<string, number>;
  setFeelUser(true); setFeelSession(null);
  for (const [k, v] of Object.entries(o)) setFeelOverride(k, Number(v));
}

function Chips() {
  return (
    <div className="min-h-[100dvh] bg-black p-4 text-white">
      <p className="mb-3 text-lg font-bold">Play</p>
      <CompactDoors on>
        {veniceDoorOn() && <Chip href={VENICE_DOOR_HREF} prefetch={false} testId="play-venice-entry" icon={<MapPin aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.venice')}</Chip>}
        {arenaOn() && <Chip href={ARENA_HREF} prefetch={false} testId="play-arena-entry" icon={<Atom aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.arena')}</Chip>}
        {sanctuaryDoorOn() && <Chip href={SANCTUARY_HREF} prefetch={false} testId="play-sanctuary-entry" icon={<Sprout aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.sanctuary')}</Chip>}
        {cityPlayChipOn() && <Chip href={CITY_ROUTE} prefetch={false} testId="play-city-entry" icon={<Building2 aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.city')}</Chip>}
        <Chip href="/play/party" testId="play-party-entry" icon={<Users aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.couch')}</Chip>
        <Chip href="/multiplayer" icon={<Swords aria-hidden className="h-4 w-4 text-fel-crimson" />}>{t('play.versus')}</Chip>
      </CompactDoors>
    </div>
  );
}

// a 1v1 win's card, the props of components/games/end-screen/end-screen.test.tsx (its own fixture)
const noop = () => {};
const endProps = {
  mode: 'onevone', title: '1v1',
  run: { score: 21, won: true, duration: 180, opponentScore: 15, stats: {} },
  headline: 'WIN', won: true, proofLine: '21-15 · WON',
  arenaRefused: false, arenaVerdict: null,
  recap: { xp: 120, shards: 2, credits: 20, prqDelta: 0.6, prqAfter: 62, grade: { label: 'Elite', color: '#0ff' }, streakDays: 3, streakBonus: 15,
    season: { name: 'Season 1', gained: 300, tier: 1, into: 150, need: 518, hasPro: false, tierUps: [] },
    mastery: { mode: 'onevone', tier: 'Silver', tierIndex: 2, ups: [] } },
  coins: { coins: 40, capped: false },
  storyNodeId: null, storyReward: null, storyRefused: null, mpResult: null, challengeResult: null, arenaResult: null, carnivalRun: null,
  share: { state: 'idle', url: null, onChallenge: noop, onProof: noop },
  onReplay: noop, onNavigate: (h: string) => { W.__nav = h; },
  now: () => Date.now(), reducedMotion: true, fx: SILENT_FX, store: memoryStore(),
};

// ?party=1: a party of two, this page its host (the party seat's picture; nothing connects: the state is patched locally)
if (q.get('party') === '1') {
  const m = (peer: string, name: string) => ({ peer, name, pub: peer, host: peer === 'p1', connected: true, voice: false, muted: false, deafened: false, activity: null });
  partyClient().patch({ status: 'live', you: 'p1', host: 'p1', code: 'RIG', members: [m('p1', 'You'), m('p2', 'Friend')] } as never);
}

const view = q.get('view') ?? 'city';
const root = createRoot(document.getElementById('root')!);
W.__view = view;
if (view === 'city') root.render(createElement(CityLoader, { signedIn: true }));
else if (view === 'chips') root.render(createElement(Chips));
else if (view === 'sanctuary') root.render(createElement(SanctuaryLoader, { signedIn: true } as never));
else if (view === 'end') root.render(createElement(EndScreen, endProps as never));
else if (view === 'chip') root.render(createElement(() => (
  <div className="min-h-[100dvh] bg-[#050505] p-4 text-white">
    <p className="text-2xl font-bold">{location.pathname}</p>
    <p className="mt-2 text-base text-white/70">A stand-in for the real page this route serves (the rig has no Next server). Only the chip is the shipped component.</p>
    <CityBackChip />
  </div>
)));
else if (view === 'cityflags') root.render(createElement(CityLoader, { signedIn: false, flags: { liveSchedule: true, coachStore: true } }));
else if (view === 'citystudio') root.render(createElement(CityLoader, { signedIn: true, flags: { liveSchedule: true, coachStore: false, studio: true, studioSave: false, studioModes: false, studioPublish: false } }));
