import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { Activity, ArrowUpFromLine, BookOpen, ClipboardList, Dumbbell, Footprints, Gauge, Layers, Library, UtensilsCrossed, Users, ScanLine, Timer, TrendingUp, Wand2 } from 'lucide-react';
import { authOptions } from '@/lib/auth';
import { FULL_SCREEN_HREF } from '@/lib/screen-easy/door';
import { loginPath } from '@/lib/auth/safeNext';
import { prisma } from '@/lib/db';
import { isUnlistedPlayHref } from '@/lib/unlisted-modes';
import { TabPage } from '@/components/shell/tab-page';
// DAILY-DRILL (value round item 3): today's drill from the weakest measured number, for every account
import { DailyDrillCard } from '@/components/daily-drill/daily-drill-card';
import { loadDailyDrill } from '@/lib/daily-drill/load';
import { loadWarmupContext } from '@/lib/coach/warmupServer';
// lane/rewards-a (L1): the "Trained today" line and training weeks, behind TRAINING_DAYS_ENABLED and rewards.trainLine
import { TrainedTodayLine } from '@/components/training-day/trained-today-line';
import { loadTrainingView } from '@/lib/training-day/server';
import { programDoneFrom } from '@/lib/training-day/deps';
import { isTrainingDaysEnabled } from '@/lib/flags';
import { trainLineOn } from '@/lib/rewards/switches';
// quality pass 5 (#61, progress.yearGrid): the year grid, the monthly hours and the countdown (nothing drawn at 0)
import { ConsistencyPanel } from '@/components/progress/consistency-panel';
// quality pass 6 (#59, #47, #62; mirrorLoop.strainMap / planLinks / athleteBrain): each draws nothing at 0
import { StrainMapPanel } from '@/components/mirror-loop/strain-map';
import { PlanLinksPanel } from '@/components/mirror-loop/plan-links';
// quality pass 30 (#59; owner 2026-12-28: "The muscle map's coach rows are for verified adults only. Under-18s keep a
// device-only map."): the same verified-adult check /train/speed makes, read only while the map's switch is on
import { strainMapOn } from '@/lib/mirror-loop/switches';
import { readDobYear, verifiedAdult } from '@/lib/privacy/scanSaveGate';
import { AthleteBrainPanel } from '@/components/mirror-loop/athlete-brain';
import { ReputationCard } from '@/components/reputation/when-on';
import { TournamentCard } from '@/components/tournaments/when-on';
import { DoorsRow } from '@/components/shell/doors-row';
// MIRROR-PROGRESS (2026-10-07): a coached athlete's door to today's session, first on the page (nothing for anyone else)
import { TodayCard } from '@/components/coach/today-card';
// EVERY-SCREEN P2: an athlete's own program (the AI builder's, kept on this phone), first, one tap to its next session
import { ResumeProgramCard } from '@/components/every-screen/resume-program-card';
import { todayCardFor } from '@/lib/coach/todayCard';
// PROGRESS CARD (value round item 1): the weekly door to /profile/week; reads nothing
import { WeekCardEntry } from '@/components/progress-card/week-entry';
// SIGNATURE-PROGRAMS (2026-10-25): FEL's four signature programs. The card is the same for everyone (this page reads no
// age to draw its cards — tests/drills, tests/mirror-first); the athlete's week shows on /train/programs.
import { TRAIN_LINE_IDLE } from '@/lib/signature/copy';
import { PALETTE } from '@/lib/design/palette';
import { TYPE } from '@/lib/design/type';
import { ListRow } from '@/components/ui/fel/cards';
import { enterDelay } from '@/components/ui/fel/page-enter';
// A11-07: the page's words live in messages/en/train.json
import { t } from '@/lib/i18n';
import { MEASURE_VERTICAL_HREF } from '@/lib/vertical/door';
import { JUMP_TESTS_HREF, MIRROR_HREF } from '@/lib/tools-easy/door';
import { groupBookingOpen, type GroupDb } from '@/lib/group-booking/server';
import { GROUP_COPY } from '@/lib/group-booking/copy';
import { MyGroupSessions } from '@/components/group-booking/my-group-sessions';
import { groupsReady } from '@/lib/groups/store';
import { signatureReady } from '@/lib/signature/store';
import { combineReady } from '@/lib/combine/store';
import { roomOpen } from '@/lib/nav/rooms';

export const dynamic = 'force-dynamic';

type Group = 'measure' | 'program' | 'learn';
const GROUPS: readonly Group[] = ['measure', 'program', 'learn'];

async function pendingReady<Db>(probe: (db: Db) => Promise<boolean>): Promise<boolean> {
  try {
    if (typeof (prisma as { $queryRawUnsafe?: unknown }).$queryRawUnsafe !== 'function') return false;
    return await probe(prisma as unknown as Db);
  } catch {
    return false;
  }
}

/**
 * TRAIN — the Mirror, the programming, the coach and the fuel, on one shelf.
 *
 * Owner: "one tab where the mirror and all the coaching and training stuff lives". Until this, the movement screen,
 * the coach product, the athlete's programming and the Fuel floor were four unrelated URLs — two of them reachable
 * only by typing. They are one thing: the work you do on yourself between games.
 */
export default async function TrainPage() {
  const session = await getServerSession(authOptions);
  const me = (session?.user as { id?: string } | undefined)?.id;
  if (!me) redirect(loginPath('/train'));

  // lane/rewards-a (L1): started beside the batch below; null (nothing drawn) unless the flag and the switch are on
  const trainingLine = isTrainingDaysEnabled() && trainLineOn() ? loadTrainingView(prisma, me, new Date(), { programDone: programDoneFrom(prisma) }).catch(() => null) : Promise.resolve(null);
  // quality pass 30 (#59): may the muscle map read the sets logged for a coach? Only a VERIFIED ADULT's (the year of birth from
  // the database, lib/privacy/scanSaveGate.ts: an unknown age, under 18, an exact 18-year gap, a missing row and a failed read
  // are all false). Not read at all while the map is off (it ships 0), so with the switch off this page still reads no age.
  // This is not a card: the cards below are still the same for every account.
  const strainCoachRows = strainMapOn()
    ? readDobYear(prisma, me, 'strain_coach_rows_page').then((dobYear) => verifiedAdult(dobYear) === true).catch(() => false)
    : Promise.resolve(false);
  const [coachLink, coachesAnyone, programCount, todayCard, dailyDrill, groupsOpen, squadsOpen, signatureProgramsOpen, combineResultsOpen] = await Promise.all([
    prisma.coachClient.findFirst({ where: { clientId: me, endedAt: null }, select: { coach: { select: { name: true } } } }).catch(() => null),
    prisma.coachClient.findFirst({ where: { coachId: me, endedAt: null }, select: { id: true } }).catch(() => null),
    prisma.coachingProgram.count({ where: { clientId: me } }).catch(() => 0),
    todayCardFor(prisma, me),
    loadDailyDrill(prisma, me, { warmupContext: (id, now) => loadWarmupContext(prisma, id, now) }).catch(() => null),
    // EVERY-SCREEN P5: the doors to group training and 1:1s, only once booking is open (the owner set, the tables applied)
    // QUALITY-PLAN Q12 (owner, 2026-12-26): and only while the room is open on the one list (lib/nav/rooms.ts)
    roomOpen('/groups') ? groupBookingOpen(prisma as unknown as GroupDb) : false,
    // squads: the card needs its tables AND an open room (owner, decision card 2026-12-26: "Yes, take all four off")
    roomOpen('/squads') ? pendingReady(groupsReady) : false,
    pendingReady(signatureReady),
    pendingReady(combineReady),
  ]);

  const cards = [
    {
      // VERTICAL-EASY (2026-10-27; owner: "It needs to be way easier to measure vertical"): the one front door, first in
      // Measure — one tap from this page into the jump-only run (it asks its own age question; under 18, no camera).
      href: MEASURE_VERTICAL_HREF, group: 'measure' as Group, icon: ArrowUpFromLine, accent: PALETTE.cyan, title: t('train.cards.vertical.title'),
      line: t('train.cards.vertical.line'),
    },
    {
      // MIRROR-FIRST P1 (2026-10-07): the Quick Screen (/screen → /play/mirror/assess, no sign-in) was linked from nowhere
      // in the app. The screen asks its own age question first and, under 18 or unanswered, the camera-free card, for every
      // visitor — it does not read the account, so the same card is right for a teen and an adult. Nothing is sent: the
      // screen has no fetch (assess-app.tsx "KIDS SEND NOTHING"), and results stay in the tab.
      // SCREEN-EASY (2026-10-28): straight to the full screen (lib/screen-easy/door.ts) — /screen's first button is the
      // jump, which has its own card above; a ?run= start still asks the age question first.
      href: FULL_SCREEN_HREF, group: 'measure' as Group, icon: Timer, accent: PALETTE.cyan, title: t('train.cards.quickScreen.title'),
      line: t('train.cards.quickScreen.line'),
    },
    {
      // TOOLS-EASY (2026-10-28): the jump tests' own door — they were only under an adult's vertical result, inside
      // "More detail" (8 taps and a whole vertical run). Adults only: the page checks and says so to anyone else.
      href: JUMP_TESTS_HREF, group: 'measure' as Group, icon: ClipboardList, accent: PALETTE.emerald, title: t('train.cards.jumpTests.title'),
      line: t('train.cards.jumpTests.line'),
    },
    {
      // COACH-READINESS (2026-10-25): the 30-second daily jump check (verified adults; the page says so to anyone else)
      href: '/train/readiness', group: 'measure' as Group, icon: Activity, accent: PALETTE.emerald, title: t('train.cards.readiness.title'),
      line: t('train.cards.readiness.line'),
    },
    {
      // SPRINT-SPEED (2026-10-25): sprint and agility timed by the phone's camera (verified adults; the page says so to anyone else)
      href: '/train/speed', group: 'measure' as Group, icon: Gauge, accent: '#00FF9D', title: t('train.cards.sprint.title'),
      line: t('train.cards.sprint.line'),
    },
    {
      // VBT (2026-10-25; wired by coach-delivery 2026-10-27, docs/VBT.md §7.1): camera bar speed (13+; a teen sees technique
      // speed only; the page says so)
      href: '/train/velocity', group: 'measure' as Group, icon: Dumbbell, accent: PALETTE.cyan, title: t('train.cards.velocity.title'),
      line: t('train.cards.velocity.line'),
    },
    {
      // TOOLS-EASY (2026-10-28): after the measuring tools, and straight to its squat coach (MIRROR_HREF); its Jump tab
      // no longer measures (one vertical, the front door's).
      // MIRROR-COACH P1 (2026-09-25): this said "Scored, with the corrective work written for you." Nothing grades the
      // screen's stations yet (no app code calls ScreenRunner.record, so every screen came back unscored), and a camera
      // number is an estimate, not a score. It now says what the Mirror does. Put "graded" back only for a station a
      // grader actually scores (lib/workout/workout-copy.test.tsx holds the line).
      href: MIRROR_HREF, group: 'measure' as Group, icon: ScanLine, accent: PALETTE.emerald, title: t('train.cards.mirror.title'),
      line: t('train.cards.mirror.line'),
    },
    {
      // DRILLS (2026-10-07, Mirror & coaching Phase 6): the Playbook's ch. 5 wake-up and ch. 6 jump-and-land drills on the
      // camera (/play/drills). The page reads the age and today's checks itself and holds back the jumps they say to;
      // this card reads nothing, so it is the same for every account.
      href: '/play/drills', group: 'measure' as Group, icon: Footprints, accent: PALETTE.emerald, title: t('train.cards.drills.title'),
      line: t('train.cards.drills.line'),
    },
    {
      href: '/training', group: 'program' as Group, icon: ClipboardList, accent: PALETTE.cyan, title: t('train.cards.programming.title'),
      line: coachLink?.coach?.name ? t('train.cards.programming.lineCoach', { name: coachLink.coach.name }) : t(programCount > 0 ? 'train.cards.programming.lineBlocks' : 'train.cards.programming.lineNone'),
    },
    {
      // PROGRAM-ASK (2026-11-02): "Build my program" — say what you have and want, get a full plan built from the library
      // (lib/program-ask). The card reads nothing; the page reads the account's age rules on the server.
      href: '/train/build', group: 'program' as Group, icon: Wand2, accent: PALETTE.cyan, title: t('train.cards.build.title'),
      line: t('train.cards.build.line'),
    },
    ...(signatureProgramsOpen ? [{
      // SIGNATURE-PROGRAMS (2026-10-25): approved programs only (lib/signature/access.ts); the list shows the athlete's week
      href: '/train/programs', group: 'program' as Group, icon: Layers, accent: PALETTE.emerald, title: t('train.cards.signature.title'),
      line: TRAIN_LINE_IDLE,
    }] : []),
    {
      // EXERCISE-LIBRARY (2026-10-25): the shared library — search it or ask it; approved entries only for athletes
      href: '/train/library', group: 'program' as Group, icon: Library, accent: PALETTE.cyan, title: t('train.cards.library.title'),
      line: t('train.cards.library.line'),
    },
    {
      href: '/play/training', group: 'learn' as Group, icon: Dumbbell, accent: PALETTE.gold, title: t('train.cards.iron.title'),
      line: t('train.cards.iron.line'),
    },
    {
      href: '/learn', group: 'learn' as Group, icon: BookOpen, accent: PALETTE.violet, title: t('train.cards.playbook.title'),
      line: t('train.cards.playbook.line'),
    },
    // QUALITY-PLAN Q12 (owner, 2026-12-26): a room that is not open is off the menus (lib/nav/rooms.ts); it returns by itself
    // (the Fuel card too: owner, decision card 2026-12-26, "Yes, take all four off")
    ...(roomOpen('/kitchens') ? [{
      href: '/kitchens', group: 'learn' as Group, icon: UtensilsCrossed, accent: PALETTE.ember, title: t('train.cards.fuel.title'),
      // MIRROR-COACH P1 review (2026-09-25): was "Your meal prescription from your own movement screen". The Kitchens
      // input is sliders the athlete sets (sample numbers "until a Mirror scan lands": your-build-panel.tsx), not their
      // screen, and "prescription" is a treatment word (lib/share/screen.ts). Said as what it is.
      line: t('train.cards.fuel.line'),
    }] : []),
    ...(groupsOpen ? [{
      href: '/groups', group: 'program' as Group, icon: Users, accent: PALETTE.emerald, title: GROUP_COPY.title,
      line: GROUP_COPY.inPerson,
    }, {
      href: '/groups/one-on-one', group: 'program' as Group, icon: Users, accent: PALETTE.emerald, title: GROUP_COPY.bookOneOnOne,
      line: GROUP_COPY.inPerson,
    }] : []),
    ...(squadsOpen ? [{
      // TEAMS-SQUADS (2026-10-25): squads (friends) and teams (a coach's) — daily drills together, a weekly league
      href: '/squads', group: 'program' as Group, icon: Users, accent: PALETTE.cyan, title: t('train.cards.squads.title'),
      line: t('train.cards.squads.line'),
    }] : []),
    ...(coachesAnyone ? [{
      href: '/coach', group: 'program' as Group, icon: Users, accent: PALETTE.violet, title: t('train.cards.roster.title'),
      line: t('train.cards.roster.line'),
    }] : []),
    // COMBINE-DAY (2026-10-25): a coach's tryout / testing day; a coached athlete's own combine numbers
    // (cursor #631: the coach's combine door also waits for the combine tables; the pages themselves fail closed)
    ...(combineResultsOpen && coachesAnyone ? [{
      href: '/coach/combine', group: 'program' as Group, icon: Timer, accent: PALETTE.cyan, title: t('train.cards.combine.title'),
      line: t('train.cards.combine.line'),
    }] : []),
    ...(coachLink && combineResultsOpen ? [{
      href: '/train/combine', group: 'program' as Group, icon: Timer, accent: PALETTE.cyan, title: t('train.cards.combines.title'),
      line: t('train.cards.combines.line'),
    }] : []),
    {
      // EVERY-SCREEN P1 (2026-11-10): My progress had no door here. /train/progress ("Your numbers over time") was linked
      // only from a result card, so a person who wanted to see their progress had to take a test first to find the page.
      // (the address is the result card's PROGRESS_HREF; that file is a client module, so it is spelled here and a test
      // holds the two equal)
      href: '/train/progress', group: 'measure' as Group, icon: TrendingUp, accent: PALETTE.cyan, title: t('train.cards.progress.title'),
      line: t('train.cards.progress.line'),
    },
    {
      href: '/profile', group: 'measure' as Group, icon: Activity, accent: PALETTE.indigo, title: t('train.cards.standing.title'),
      line: t('train.cards.standing.line'),
    },
  ];

  // IRON-PARADISE-OUT (2026-10-03): a card whose href opens a parked mode (lib/unlisted-modes.ts — the Iron
  // Paradise card's '/play/training' today) stays in the array above, unlisted, and comes back with the list entry.
  const shown = cards.filter((c) => !isUnlistedPlayHref(c.href));

  // PREMIUM-UI P4 (2026-10-27): Muscle Beach full-bleed; today's drill first — it IS the screen's one primary (its card
  // carries the start); then the rest as list rows in three groups, each one line of twelve words or fewer. The shelf used
  // to be sixteen cards of a paragraph each: the owner's "walls of small text".
  const SECTION: Record<Group, string> = { measure: t('train.section.measure'), program: t('train.section.program'), learn: t('train.section.learn') };
  const groupOf = (g: Group) => shown.filter((c) => c.group === g);
  let n = 0;
  return (
    <TabPage
      eyebrow={t('train.eyebrow')}
      title={t('train.title')}
      lede={t('train.lede')}
      hero={{ image: '/backdrops/training.jpg', imagePosition: '50% 60%' }}
    >
      <TodayCard view={todayCard} />
      {groupsOpen ? <MyGroupSessions compact /> : null}
      <ResumeProgramCard />
      <DailyDrillCard view={dailyDrill} />
      <TrainedTodayLine view={await trainingLine} />
      <ConsistencyPanel trainedDays={(await trainingLine)?.days.map((d) => d.day) ?? null} />
      <StrainMapPanel coachRows={await strainCoachRows} />
      <PlanLinksPanel />
      <AthleteBrainPanel />
      <ReputationCard />
      <TournamentCard />
      <WeekCardEntry />
      {GROUPS.map((g) => (
        <section key={g} aria-labelledby={`train-${g}`} className="mt-8 first:mt-0">
          <h2 id={`train-${g}`} className={`${TYPE.label} mb-2 px-1 text-fel-dim`}>{SECTION[g]}</h2>
          <ul className="fel-surface flex flex-col p-1.5">
            {groupOf(g).map((c) => (
              <li key={c.href} className="fel-enter" style={enterDelay(n++)}>
                <ListRow href={c.href} icon={c.icon} accent={c.accent} title={c.title} line={c.line} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <DoorsRow tab="train" />
    </TabPage>
  );
}
