// lib/coach/mirrorIntake.ts — PASSION-3 (BUILD-TICKETS.md, FE PM 2026-12-02): the Mirror postural assessment as the qualifying
// step before a matched next step, behind COACH_MIRROR_INTAKE_ENABLED (lib/flags.ts isCoachMirrorIntakeEnabled, default OFF).
// The pure half; app/welcome/mirror-intake/page.tsx is the page.
//
// NO NEW CAMERA, NO NEW GRADER, NO NEW DATA PATH. The intake sends a verified adult to the EXISTING Quick Screen
// (lib/screen/routes.ts ASSESS_PATH → /play/mirror/assess), which keeps every rule it has today: its own age question, its
// opt-in checkbox, its camera gate (lib/screen/store.ts cameraAllowed) and its on-device-only results (no upload, no server
// save; video and pose never leave the phone). The match is the screen's OWN lane pick (lib/screen/PROPOSED-program-lanes.ts
// pickLane, stored in the summary's `lane`), read back from THIS TAB'S sessionStorage through the screen's own reader
// (recall: it returns an adult's result only). The next step is that lane's free sample program (/screen/program/[lane]).
//
// WHY NOT lib/coach/mirrorToProgram.ts. That module drafts a COACH's corrective work from the coach's own catalogue, out of a
// screen stored on the server for that coach (app/api/coach/prescribe). Feeding it an intake would mean sending the athlete's
// result to a coach — a new data share, which is Cyber's call (see NOTES). The intake routes to a FREE program, which the
// Quick Screen's lane pick already decides; reusing that pick is the "no second grader" rule.
//
// WHO (shared rule 2, lib/privacy/ageScreen.ts and verifiedAdult, the account's birth year):
//   · open          a verified adult: the screen link, then the matched free program.
//   · teen          13–17: free content only — a link to free training. No camera link from here, no coaching intake.
//   · blocked       under 13: never enters coaching intake. Nothing shown but that line.
//   · age_required  no birth year: the age step first.
// A COACH may run the same screen on themselves as a teaching-eye preview. It grants nothing: no selling, no 1:1 booking
// (nothing here writes a role, a grant or a row).
//
// Pure, client-safe.
import { ageScreenOutcome } from '@/lib/privacy/ageScreen';
import { verifiedAdult } from '@/lib/privacy/verifiedAdult';
import { LANES, isLaneSlug, type LaneSlug } from '@/lib/screen/PROPOSED-program-lanes';
import { programPath } from '@/lib/screen/routes';
import { DISCLAIMER } from '@/lib/screen/copy';

/** The intake's address (written as link data so lib/nav/reachability.test.ts sees where it is reached from). */
export const MIRROR_INTAKE_LINK = { href: '/welcome/mirror-intake' } as const;
export const MIRROR_INTAKE_HREF: string = MIRROR_INTAKE_LINK.href;
export const INTAKE_AGE_HREF = `/age?next=${encodeURIComponent(MIRROR_INTAKE_HREF)}`;

export type IntakeAccess = 'open' | 'teen' | 'blocked' | 'age_required';

export function intakeAccess(dobYear: number | null | undefined, now: Date = new Date()): IntakeAccess {
  const o = ageScreenOutcome(dobYear, now);
  if (o === 'invalid') return 'age_required';
  if (o === 'blocked') return 'blocked';
  return verifiedAdult(dobYear as number, now) ? 'open' : 'teen';
}

export type IntakeNextStep =
  | { kind: 'program'; lane: LaneSlug; name: string; href: string }
  | { kind: 'retake' }
  | { kind: 'none' };

/**
 * The next step from the screen's own result (this tab only). No result: 'none' (run the screen). A result with no lane
 * pick (a partial screen): 'retake'. Otherwise that lane's free sample program. Never a coach, never a price.
 */
export function intakeNextStep(summary: { lane: unknown } | null | undefined): IntakeNextStep {
  if (!summary) return { kind: 'none' };
  if (!isLaneSlug(summary.lane)) return { kind: 'retake' };
  return { kind: 'program', lane: summary.lane, name: LANES[summary.lane].name, href: programPath(summary.lane) };
}

/**
 * Where a teen goes instead: free training (the Train tab). Not the screen's lane pages: those read the screen's result
 * and, for under 18, only show "Have a parent open this" (app/screen/program/[lane]/program-lane.tsx).
 */
export const TEEN_FREE_LINK = { href: '/train' } as const;

export const INTAKE_COPY = {
  heading: 'Start with a movement check',
  intro: 'A short postural assessment of how you move, from your own camera. It points you to a free program that fits what it sees.',
  howItWorks: [
    'The camera is your choice: the screen asks before it turns on.',
    'Your video and pose stay on this device and are never uploaded; only the scores show, in this tab.',
    'Opening the free program page tells us which program page you opened, nothing more.',
    'When you finish, come back to this page in the same tab to see your next step.',
  ],
  // The Quick Screen's own line (lib/screen/copy.ts DISCLAIMER), reused word for word; it is not a new claim of ours.
  disclaimer: DISCLAIMER,
  start: 'Start the screen',
  nextHeading: 'Your next step',
  noneYet: 'No screen in this tab yet. Run the screen, then come back here.',
  retake: 'The screen did not read enough to pick a program. Run it again in good light, whole body in frame.',
  programLine: 'A free program that fits what the screen saw:',
  coachPreview: 'Coaches: running this on yourself shows you what your athletes see. It does not unlock selling or 1:1 booking.',
  teenHeading: 'Free training',
  teenLine: 'Coaching intake is for adults. Free training stays open to you.',
  teenCta: 'Go to Train',
  blocked: 'Coaching intake is not available on this account.',
} as const;
