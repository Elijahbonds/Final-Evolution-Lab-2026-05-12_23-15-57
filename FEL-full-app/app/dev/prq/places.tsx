'use client';
// THE PLACES THAT PRINTED THE OLD PRQ, each the real component with nothing behind it: scripts/probes/prq-places-probe.mts answers their requests
// with a made-up account and takes today beside new. Development only, like the page that loads it.
import { AttentionPanel } from '@/components/coach/attention-panel';
import { CreatorCard } from '@/components/creator/creator-card';
import BrainBrawlGame from '@/components/games/brain-brawl-game';
import { GameShell } from '@/components/games/game-shell';
import TennisGame from '@/components/games/tennis-game';
import WhoSceneItGame from '@/components/games/who-scene-it-game';
import { FuelView } from '@/components/kitchens/fuel-view';
import { LadderView } from '@/components/ladder-view';
import { PrqFoundation } from '@/components/profile-view';
import { NextMoveCard } from '@/components/prq-real/next-move';
import { BodyRows } from '@/components/prq-real/body-summary';
import { TestsWayIn } from '@/components/prq-real/tests-way-in';
import { ProfileBody } from '@/components/profile-v2/profile-body';
import { assembleProfile } from '@/lib/profile-v2/assemble';
import { PROFILE_NAV } from '@/lib/prq-real/nav';
import { NO_DOORS, type Doors } from '@/lib/prq-real/nextMove';
import { PALETTE } from '@/lib/design/palette';
import { prqRealOn } from '@/lib/prq-real/knob';
import type { BodyWho } from '@/lib/prq-real/mark';

const CARD = { slug: 'made-up', displayName: 'Made-up man', tagline: null, mode: 'dunkContest', rarity: 'rare', accent: PALETTE.cyan, prq: 63, topScore: 940, wins: 12, signatureMove: 'Two-foot reverse' };

const PROFILE = assembleProfile('u1', {
  user: { name: 'Made-up athlete', dobYear: 1997, createdAt: new Date() }, profile: { xp: 1200, streakDays: 4, avatarKey: null, cosmeticAssetId: null },
  optIn: null, prqEntries: [], mastery: [], jumpScans: [], mirrorSessions: [], bests: [], recentScores: [], playedAt: [], matches: [],
  links: { count: 0, opened: 0, attempted: 0, beaten: 0 }, card: null, coaches: [], credentials: [], triumphs: [],
}, new Date());
/** The owner's programs open, or only the builder. A teen is handed nothing, as the page does. */
const DOORS: Record<string, Doors> = { programs: { programs: [{ id: 'vertical-jump', title: 'Vertical Jump' }, { id: 'athletic-foundation', title: 'Athletic Foundation' }], plan: false }, builder: { programs: [], plan: false } };

export default function Places({ place, who }: { place: string; who: BodyWho }) {
  switch (place) {
    case 'ladder': return <LadderView />;
    case 'fuel': return <FuelView />;
    case 'edit': return <main className="mx-auto max-w-3xl px-5 pb-10">{prqRealOn() ? who.who === 'adult' && <TestsWayIn /> : <PrqFoundation />}</main>;
    case 'card': return <main className="grid place-items-center p-5"><CreatorCard card={CARD} /></main>;
    case 'quiz': return <GameShell mode="brainBrawl" title="BRAIN BRAWL" venue="The Lab" Game={BrainBrawlGame} />;
    case 'scene': return <GameShell mode="whoSceneIt" title="WHO SCENE IT" venue="The Lab" Game={WhoSceneItGame} />;
    case 'canvas': return <GameShell mode="tennis" title="MATCH POINT" venue="Venice Tennis Court" Game={TennisGame} />;
    case 'coach': return <main className="mx-auto max-w-3xl p-4"><AttentionPanel /></main>;
    case 'profile': return <main className="mx-auto max-w-5xl px-4 pb-10"><ProfileBody data={PROFILE} body={who} doors={who.who === 'adult' ? DOORS.programs : NO_DOORS} /></main>;
    case 'next': case 'nextBuild': return (
      <main className="mx-auto max-w-3xl px-4 pb-10">
        <NextMoveCard who={who} nav={PROFILE_NAV} doors={who.who === 'teen' ? NO_DOORS : place === 'next' ? DOORS.programs : DOORS.builder} />
        <div className="mt-9"><BodyRows who={who} nav={PROFILE_NAV} noNext /></div>
      </main>
    );
    default: return null;
  }
}
