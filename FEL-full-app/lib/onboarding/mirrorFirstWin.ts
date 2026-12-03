// lib/onboarding/mirrorFirstWin.ts — PASSION-5 (BUILD-TICKETS.md, FE PM 2026-12-02): ONE first training win after the movement
// check, behind COACH_FIRST_WIN_ENABLED (lib/flags.ts isCoachFirstWinEnabled, default OFF). The pure half; the page is
// app/welcome/first-win/page.tsx and the one step is components/onboarding/mirror-first-win.tsx.
//
// REUSE, NOT A NEW WIN. The step is the existing "train" first win (lib/onboarding/firstWin.ts FIRST_WINS.train): the Wake-Up's
// own three paced breaths, about forty seconds, no camera, nothing saved. Its pacing, numbers and "what comes next" are read from
// that file, never retyped. It is a teaching step, not a sales quiz: there is no price, no store link, no booking link and no
// 1:1 on this page for anyone.
//
// COMPLETION IS RECORDED the way every first win already is: one first-party analytics event, `first_win` (path 'train', seconds),
// sent by the existing client bus (lib/analytics.ts, our own table, tied to the signed-in account by /api/analytics). This lane
// adds no table, no route and no write of its own. A completed screen is not read, stored or required here.
//
// WHO (shared rule 2; the account's birth year, read on the server):
//   · adult         a verified adult: the step.
//   · teen          13–17 (and exactly 18 by year): the SAME step. It is free content only: breathing, no camera, nothing sold.
//   · blocked       13 and under: one stop line, no step, no links.
//   · age_required  no birth year: the age step first (the same hand-off as the other welcome pages).
//
// THE ALERT HALF OF THE TICKET NEEDS NO CODE. A coach's "slipping away" list already exists on main (lib/coach/alerts.ts: stalled,
// missed, slowing, in the attention board and its digest). This lane leaves it exactly as it is and only pins its wording in a test.
//
// Pure, client-safe.
import { ageScreenOutcome } from '@/lib/privacy/ageScreen';
import { FIRST_WINS } from './firstWin';

/** The page's address, as link data (lib/nav/reachability.test.ts reads `{ href: '…' }`). Nothing links to it yet. */
export const MIRROR_FIRST_WIN_LINK = { href: '/welcome/first-win' } as const;
export const MIRROR_FIRST_WIN_HREF: string = MIRROR_FIRST_WIN_LINK.href;
export const FIRST_WIN_AGE_HREF = `/age?next=${encodeURIComponent(MIRROR_FIRST_WIN_HREF)}`;

export type FirstWinAccess = 'adult' | 'teen' | 'blocked' | 'age_required';

/** Fails closed: anything that is not a clean birth year is 'age_required'; 13 and under is 'blocked'. */
export function firstWinAccess(dobYear: number | null | undefined, now: Date = new Date()): FirstWinAccess {
  const o = ageScreenOutcome(dobYear, now);
  if (o === 'invalid') return 'age_required';
  if (o === 'blocked') return 'blocked';
  return o === 'adult' ? 'adult' : 'teen';
}

/** The win this page runs (the existing train win) and the door it hands on to. Read, never retyped. */
export const FIRST_WIN = FIRST_WINS.train;

export const FIRST_WIN_COPY = {
  eyebrow: 'Your first win',
  heading: 'One minute, three breaths',
  intro: 'After your movement check, start with one small win. It takes under a minute, uses no camera, and saves nothing.',
  safety: 'If you feel dizzy, stop and breathe normally.',
  start: 'Start',
  doneTitle: 'You did it',
  doneLine: "That's the first move of today's drill. Your first win is counted.",
  blocked: 'This step is not available on this account.',
} as const;
