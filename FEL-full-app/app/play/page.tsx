import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { ArrowUpFromLine, Atom, Building2, Camera, MapPin, ScanLine, Sprout, Swords, Users } from 'lucide-react';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { TabPage } from '@/components/shell/tab-page';
import { DoorsRow } from '@/components/shell/doors-row';
import { CompactDoors } from '@/components/shell/compact-doors';   // look-screens A3
import { compactAppHeader } from '@/lib/ui/firstRun';
import { PlayShelf } from '@/components/shell/play-shelf';
import { PlayLead } from '@/components/shell/play-lead';
import { leadPlaces } from '@/lib/nav/playLeadPlaces';
import { SHELF_MODE_COUNT } from '@/lib/nav/families';
import { PrimaryCta } from '@/components/ui/fel/primary-cta';
import { Chip } from '@/components/ui/fel/chip';
import { VenueStrip } from '@/components/shell/venue-strip';
// The season pass came off the retired hub with the venues. It is what playing earns, so it belongs on Play.
import { SeasonPassTrack } from '@/components/season-pass-track';
// MIRROR-PROGRESS (2026-10-07): a coached athlete's door to today's session, first on the page (nothing for anyone else)
import { TodayCard } from '@/components/coach/today-card';
import { todayCardFor } from '@/lib/coach/todayCard';
import { prisma } from '@/lib/db';
import { t } from '@/lib/i18n';
import { MEASURE_VERTICAL_HREF } from '@/lib/vertical/door';
import { FULL_SCREEN_HREF } from '@/lib/screen-easy/door';
// BINJGB-SHELF-1 (OQ-8): the quiet Homebrew Shelf row — server-gated (flag AND titles > 0 AND 13+); v1 has no titles, so never
import { homebrewRowFor } from '@/lib/binjgb/hubRow';
import { HomebrewShelfRow } from '@/components/binjgb/homebrew-row';
// VENICE V1 (owner 2026-11-17): the Venice door — walk the courts; every game is still one tap on the shelf below
import { veniceDoorOn, VENICE_DOOR_HREF } from '@/lib/adventure/venice/door';
// PHYSICS ARENA (owner 2026-11-23): the sports on real physics, and POV (arena.on; docs/PHYSICS-ARENA-PLAN.md)
import { arenaOn, ARENA_HREF } from '@/lib/babylon/arena/arenaConfig';
// THE SANCTUARY (owner 2026-12-01: "Add a door now"): the partner's home garden, a place beside Venice and the Arena (sanctuary.doorsOn)
import { sanctuaryDoorOn, SANCTUARY_HREF } from '@/lib/sanctuary/door';
// LANTERNSIDE (owner card 2026-12-08, pick 4: a City chip on Play once /play/city is measured on a phone; lane/city-c2, city.playChip)
import { cityPlayChipOn } from '@/lib/adventure/city/cityUi';
import { CITY_ROUTE } from '@/lib/adventure/city/cityLinks';
import { GuestPlayShelf } from '@/components/shell/guest-play-shelf';
import { isP7First60On } from '@/lib/ui/phase7/switches';

import { DESK_SPANS } from '@/lib/ui/pageFrame';
export const dynamic = 'force-dynamic';

/** PLAY — every game, on a shelf, grouped into families. */
export default async function PlayPage() {
  const session = await getServerSession(authOptions);
  const p7First60 = isP7First60On();
  if (!session) {
    if (p7First60) return <GuestPlayShelf />;
    redirect(loginPath('/play'));
  }
  const me = (session.user as { id?: string } | undefined)?.id;
  const todayCard = me ? await todayCardFor(prisma, me) : null;
  const homebrewRow = await homebrewRowFor(me);
  // The week card is not on Play any more: it is Profile's one primary and sits on Train (P4 follow-up, 2026-10-27).
  // PREMIUM-UI P4 (2026-10-27): the Venice court at golden hour full-bleed, the shelf's promise in one line, and ONE
  // primary — the Prove It dunk duel, the flagship. Couch and Versus are two quiet doors beside it.
  // FLOAT-COVERS (2026-11-12): the primary flows in the hero's action row instead of docking, as on Profile. Docked, it
  // floated over the first screen on a phone: the "Ones" tile at 100 % text, the Couch and Versus doors at 150 %. Same
  // label, the same full-width pill on a phone (the wrapper keeps the dock's width), the same tap target.
  return (
    <TabPage
      eyebrow={t('play.eyebrow')}
      title={t('play.title')}
      lede={t('play.line', { count: SHELF_MODE_COUNT })}
      desk={DESK_SPANS.play}   // Q22 (ui.deskGrid, ships 0)
      hero={{
        image: '/backdrops/dunk.jpg',
        imagePosition: '50% 38%',
        primary: (
          // DUNK-LOOP-HANDSFREE: one obvious way into the camera-forward Prove It flow.
          <div className="w-full max-w-md md:w-auto [&>a]:w-full md:[&>a]:w-auto">
            <PrimaryCta href="/play/dunkduel" data-testid="play-dunk-session-entry" icon={<Camera aria-hidden className="h-5 w-5" />}>
              {t('play.proveIt')}
            </PrimaryCta>
          </div>
        ),
        // QUALITY-PLAN Q5 (owner, 2026-12-26: "Let it follow the player"): ONE main button and four tiles. The tiles are the
        // four places this player opened last; a new player gets the defaults (lib/nav/playLead.ts). The eight doors that
        // stood here are all still on this page, in one row above the foot (data-play-more-doors): none was removed.
        chips: <PlayLead places={leadPlaces({ city: cityPlayChipOn(), cityLabel: t('play.city') })} />,
      }}
    >
      <TodayCard view={todayCard} />
      <PlayShelf />
      <HomebrewShelfRow show={homebrewRow} />
      <VenueStrip />
      {!p7First60 && <div className="mt-10 empty:mt-0"><SeasonPassTrack /></div>}
      {/* the doors that used to crowd the top: every one is still here, as quiet chips */}
      {/* LOOK-SCREENS A3 (ui.compactAppHeader): on a phone the doors are a two-column grid (they wrapped in ragged rows); wider, the
          grid steps aside (display: contents) and they flow in the hero's row as before */}
      <div data-play-more-doors className="mt-10 flex flex-wrap gap-2">
        <CompactDoors on={compactAppHeader()}>
          {/* MULTIPLAYER (2026-10-06): the couch — one screen, phones and pads, friends join by QR. */}
          {veniceDoorOn() && <Chip href={VENICE_DOOR_HREF} prefetch={false} testId="play-venice-entry" icon={<MapPin aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.venice')}</Chip>}
          {arenaOn() && <Chip href={ARENA_HREF} prefetch={false} testId="play-arena-entry" icon={<Atom aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.arena')}</Chip>}
          {sanctuaryDoorOn() && <Chip href={SANCTUARY_HREF} prefetch={false} testId="play-sanctuary-entry" icon={<Sprout aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.sanctuary')}</Chip>}
          {cityPlayChipOn() && <Chip href={CITY_ROUTE} prefetch={false} testId="play-city-entry" icon={<Building2 aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.city')}</Chip>}
          <Chip href="/play/party" testId="play-party-entry" icon={<Users aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.couch')}</Chip>
          <Chip href="/multiplayer" icon={<Swords aria-hidden className="h-4 w-4 text-fel-crimson" />}>{t('play.versus')}</Chip>
          {/* VERTICAL-EASY (2026-10-27): the one front door to measuring a vertical, one tap from the signed-in home */}
          <Chip href={MEASURE_VERTICAL_HREF} testId="play-vertical-entry" icon={<ArrowUpFromLine aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.vertical')}</Chip>
          {/* SCREEN-EASY (2026-10-28): the full movement screen's front door, one tap from the signed-in home */}
          <Chip href={FULL_SCREEN_HREF} testId="play-screen-entry" icon={<ScanLine aria-hidden className="h-4 w-4 text-fel-cyan" />}>{t('play.screen')}</Chip>
        </CompactDoors>
      </div>
      <DoorsRow tab="play" />
      {p7First60 && <div data-testid="p7-season-pass-below" className="mt-10 empty:mt-0"><SeasonPassTrack /></div>}
    </TabPage>
  );
}
