'use client';
// THE PLACES THAT PRINTED THE OLD PRQ, each the real component with nothing behind it: scripts/probes/prq-places-probe.mts answers their requests
// with a made-up account and takes today beside new. Development only, like the page that loads it.
import { CreatorCard } from '@/components/creator/creator-card';
import BrainBrawlGame from '@/components/games/brain-brawl-game';
import { GameShell } from '@/components/games/game-shell';
import TennisGame from '@/components/games/tennis-game';
import WhoSceneItGame from '@/components/games/who-scene-it-game';
import { FuelView } from '@/components/kitchens/fuel-view';
import { LadderView } from '@/components/ladder-view';
import { PrqFoundation } from '@/components/profile-view';
import { TestsWayIn } from '@/components/prq-real/tests-way-in';
import { PALETTE } from '@/lib/design/palette';
import { prqRealOn } from '@/lib/prq-real/knob';
import type { BodyWho } from '@/lib/prq-real/mark';

const CARD = { slug: 'made-up', displayName: 'Made-up man', tagline: null, mode: 'dunkContest', rarity: 'rare', accent: PALETTE.cyan, prq: 63, topScore: 940, wins: 12, signatureMove: 'Two-foot reverse' };

export default function Places({ place, who }: { place: string; who: BodyWho }) {
  switch (place) {
    case 'ladder': return <LadderView />;
    case 'fuel': return <FuelView />;
    case 'edit': return <main className="mx-auto max-w-3xl px-5 pb-10">{prqRealOn() ? who.who === 'adult' && <TestsWayIn /> : <PrqFoundation />}</main>;
    case 'card': return <main className="grid place-items-center p-5"><CreatorCard card={CARD} /></main>;
    case 'quiz': return <GameShell mode="brainBrawl" title="BRAIN BRAWL" venue="The Lab" Game={BrainBrawlGame} />;
    case 'scene': return <GameShell mode="whoSceneIt" title="WHO SCENE IT" venue="The Lab" Game={WhoSceneItGame} />;
    case 'canvas': return <GameShell mode="tennis" title="MATCH POINT" venue="Venice Tennis Court" Game={TennisGame} />;
    default: return null;
  }
}
