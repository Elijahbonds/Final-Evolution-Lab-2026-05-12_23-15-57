import { MeTopBar } from '@/components/profile-v2/me-top-bar';
import { isP7MeAndShopOn } from '@/lib/ui/phase7/switches';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { prisma } from '@/lib/db';
import { isCoachStoreEnabled } from '@/lib/flags';
import { loadProfile, type ProfileDb } from '@/lib/profile-v2/load';
import { ownerKey, serverLookStamp } from '@/lib/profile-v2/athletePoster';
import { TabPage } from '@/components/shell/tab-page';
import { DoorsRow } from '@/components/shell/doors-row';
import { ProfileBody, ProfileActions } from '@/components/profile-v2/profile-body';
import { AthleteStatusSection } from '@/components/profile/athlete-status-card';
import { PrimaryCta } from '@/components/ui/fel/primary-cta';
import { prqCoachSignalsOn, prqRealOn } from '@/lib/prq-real/knob';
import { nextDoors } from '@/lib/prq-real/nextDoors';
import { NO_DOORS } from '@/lib/prq-real/nextMove';
import { bodyWho } from '@/lib/prq-real/who';
import { CalendarDays } from 'lucide-react';
import { t } from '@/lib/i18n';
import { ShareFelCard } from '@/components/rewards/share-fel-card';
import { DESK_SPANS, profileFirstOn } from '@/lib/ui/pageFrame';
import { LiftedBoard } from '@/components/lift/lifted-board';   // lane/rewards-b (L6)

export const dynamic = 'force-dynamic';

/**
 * PROFILE — PROFILE V2 (owner 2026-10-24: "We've gotta improve the profile view too"). docs/PROFILE-V2.md.
 *
 * It leads with progress, the product's promise ("get measurably better"): the athlete, the PRQ grade and this week's
 * measured numbers against last week. Then four blocks, each with one job: stats and bests, badges and milestones,
 * squad and friends, highlights; then who can see it. Editing (the athlete pick, the creator card, the referral card,
 * logging a measurement) moved to /profile/edit, and the settings (motion, data rights, health data) to /account.
 *
 * Everything on it is read on the server in one batch (lib/profile-v2/load.ts) — the page used to draw an empty shell
 * and fetch eight things after it hydrated. The athlete is the player's own 3D body, loaded by itself after the first
 * paint, with this device's kept picture of it shown at once (components/profile-v2/athlete-stage.tsx).
 */
export default async function ProfilePage() {
  const session = await getServerSession(authOptions);
  const me = (session?.user as { id?: string } | undefined)?.id;
  if (!session || !me) redirect(loginPath('/profile'));

  // PROFILE-CHARACTER: the athlete's kept picture is this account's and this look's (lib/profile-v2/athletePoster.ts) —
  // the look rows' last change, read beside the profile (two unique-key reads; a failed one only means "re-take it")
  const [data, look, build, body] = await Promise.all([
    loadProfile(prisma as unknown as ProfileDb, me),
    prisma.avatarLook.findUnique({ where: { userId: me }, select: { updatedAt: true } }).catch(() => null),
    prisma.athleteBuild.findUnique({ where: { userId: me }, select: { updatedAt: true } }).catch(() => null),
    prqRealOn() ? bodyWho(me) : undefined,   // PRQ-REAL: undefined = the PRQ ring, as today
  ]);
  // PRQ-REAL (prq.coachSignals): "What to do next". 0 = undefined, no card and no read. A teen's card names a test, never a program.
  const doors = prqCoachSignalsOn() && body ? (body.who === 'adult' ? await nextDoors({ id: me, role: (session.user as { role?: string }).role }) : NO_DOORS) : undefined;
  const poster = { owner: ownerKey(me), stamp: serverLookStamp(look?.updatedAt, build?.updatedAt) };

  return (
    // PREMIUM-UI P4 (2026-10-27): the Venice sunset full-bleed with the athlete's name on it; the athlete and the PRQ ring
    // open the page; ONE primary — this week's card, the share; Edit and Settings are two quiet doors.
    // PROFILE-WEEK-CARD (2026-11-12): the primary flows in the hero's action row instead of docking. Docked, it floated over
    // the first screen on a phone: at 390 x 844 it covered the jump-check link by 33 px (100 % text) and the Edit and Settings
    // chips (150 % text), and sat on "This week" on shorter phones. Same label, the same full-width pill on a phone (the
    // wrapper keeps the dock's width), the same tap target.
    <TabPage eyebrow={t('profile.eyebrow')} title={data.identity.name} lede={t('profile.lede')} desk={DESK_SPANS.profile}
      hero={{
        image: '/backdrops/venice-sky-sunset.jpg',
        imagePosition: '50% 70%',
        primary: (
          <div className="w-full max-w-md md:w-auto [&>a]:w-full md:[&>a]:w-auto">
            <PrimaryCta href="/profile/week" testId="profile-week-card" icon={<CalendarDays aria-hidden className="h-5 w-5" />}>{t('profile.weekCard')}</PrimaryCta>
          </div>
        ),
        chips: <ProfileActions />,
        snug: profileFirstOn(),   // Q21 (ui.profileFirst, ships 0): the first blocks reach a phone's first screen
      }}
    >
      {isP7MeAndShopOn() && <MeTopBar />}
      <ProfileBody data={data} poster={poster} body={body} doors={doors} />

      {/* #337: the athlete status card (components/profile/athlete-status-card.tsx), placed under the profile body */}
      <AthleteStatusSection userId={me} />
      {/* lane/rewards-a (L8, rewards.shareButton): Share FEL, the sharer's ?ref= link for a verified adult; the tap pays nothing */}
      <ShareFelCard where="profile" />
      {/* lane/rewards-b (L6, rewards.lift): the Lifted board and the Training Kit's next piece, the player's own counts */}
      <LiftedBoard />
      <DoorsRow tab="profile" hide={isCoachStoreEnabled() ? [] : ['/account/bookings']} />
    </TabPage>
  );
}
