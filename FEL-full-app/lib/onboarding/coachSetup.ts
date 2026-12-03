// coachSetup — PASSION-1 (BUILD-TICKETS.md, FE PM 2026-12-02): the five-step coach setup, template first, behind
// COACH_SETUP_ENABLED (lib/flags.ts isCoachSetupEnabled, default OFF). It sits BESIDE the three-step first run
// (./coachFirstRun.ts, ONB-03), which is unchanged: with the switch off nothing here is reachable.
//
//   1. brand     the coach's name and accent colour: the existing POST /api/coach/branding { action: 'save' }
//                (lib/coach/brandingServer.ts). No logo upload in this flow: the existing branding panel keeps that.
//   2. offer     one offer template (membership, challenge, 18+ 1:1, or team/gym). Picks the CoachPackage kind and a
//                starting title, summary and "what's included" (lib/coach-business/packages.ts).
//   3. price     the price people will see. No checkout: a typed price is saved through the existing
//                POST /api/coach/business/packages as an INACTIVE package (active: false), so it is not listed and
//                nobody can pay for it. "Coming later" saves nothing.
//   4. invite    the first person: the existing POST /api/coach/invite (the /welcome invite, reused).
//   5. program   start their program from a template: the program builder's own template catalogue
//                (lib/coach/templates/list.ts), opened from the coach page when they join.
//
// AGE (shared rule 2): store, booking, live 1:1 and price collection are 18+. A coach who is not a verified adult gets no
// price step and no 1:1 template (coachSetupSteps / offerTemplatesFor). The page admits verified adults only, the same
// rule as /welcome's teach path (lib/onboarding/firstRun.ts pathFor); under 13 never starts it.
//
// Pure, client-safe.
import { verifiedAdult } from '@/lib/privacy/verifiedAdult';
import { ageScreenOutcome } from '@/lib/privacy/ageScreen';
import { PACKAGE_MAX_CENTS, PACKAGE_MIN_CENTS } from '@/lib/coach-business/config';
import type { PackageKind } from '@/lib/coach-business/packages';

/** The one link to the setup: /welcome's teach first run shows it to a verified adult while the switch is on (written as
 *  link data so lib/nav/reachability.test.ts sees where the route is reached from). */
export const COACH_SETUP_LINK = { href: '/welcome/coach-setup' } as const;
export const COACH_SETUP_HREF: string = COACH_SETUP_LINK.href;

export type CoachSetupStepId = 'brand' | 'offer' | 'price' | 'invite' | 'program';

export interface CoachSetupStep {
  id: CoachSetupStepId;
  title: string;
  line: string;
  /** Only verified adults see this step (shared rule 2: price collection is 18+). */
  adultOnly: boolean;
}

export const COACH_SETUP_STEPS: readonly CoachSetupStep[] = [
  { id: 'brand', title: 'Brand your space', line: 'Your coaching name and one accent colour. Athletes see it on your page and on their Today.', adultOnly: false },
  { id: 'offer', title: 'Pick an offer template', line: 'Start from a template, not a blank page. You can change every word later.', adultOnly: false },
  { id: 'price', title: 'Set the price people will see', line: 'Nothing is charged here. It stays a draft until payments open, or pick "coming later".', adultOnly: true },
  { id: 'invite', title: 'Invite your first person', line: 'One link, for one athlete.', adultOnly: false },
  { id: 'program', title: 'Start their program from a template', line: 'When they join, open their program on your coach page and pick a starting template instead of an empty week.', adultOnly: false },
];

/** The steps this coach sees, in order. */
export function coachSetupSteps(opts: { adult: boolean }): CoachSetupStep[] {
  return COACH_SETUP_STEPS.filter((s) => opts.adult || !s.adultOnly);
}

export type OfferTemplateId = 'membership' | 'challenge' | 'one_on_one' | 'team';

export interface OfferTemplate {
  id: OfferTemplateId;
  label: string;
  line: string;
  /** The existing CoachPackage kind it becomes. */
  kind: Exclude<PackageKind, 'team_fee'>;
  title: string;
  summary: string;
  includes: string[];
  /** Session packs only. */
  sessions: number | null;
  /** 18+ only (live 1:1). */
  adultOnly: boolean;
}

export const OFFER_TEMPLATES: readonly OfferTemplate[] = [
  {
    id: 'membership', label: 'Membership', line: 'Ongoing monthly coaching: a program that keeps moving with them.',
    kind: 'monthly', title: 'Monthly coaching', summary: 'A program written for you, updated as you train, with check-ins along the way.',
    includes: ['A program built for you', 'Weekly updates to your plan', 'Check-ins with your coach'], sessions: null, adultOnly: false,
  },
  {
    id: 'challenge', label: 'Challenge', line: 'A set block with a start and a finish, the same plan for everyone in it.',
    kind: 'program', title: '4-week challenge', summary: 'Four weeks, one plan, a clear finish line.',
    includes: ['A four-week plan', 'Daily sessions on your phone'], sessions: null, adultOnly: false,
  },
  {
    id: 'one_on_one', label: '1:1 coaching (18+)', line: 'Live sessions with you, one athlete at a time. Adults only.',
    kind: 'session_pack', title: '1:1 sessions', summary: 'Live one-on-one sessions with your coach. For adults 18 and over.',
    includes: ['Four live 1:1 sessions', 'Notes after each session'], sessions: 4, adultOnly: true,
  },
  {
    id: 'team', label: 'Team or gym', line: 'One plan for a team, a class or a gym floor.',
    kind: 'monthly', title: 'Team training', summary: 'One plan for the whole group, run by your coach.',
    includes: ['A team program', 'Group sessions on everyone\'s phone'], sessions: null, adultOnly: false,
  },
];

export function offerTemplatesFor(opts: { adult: boolean }): OfferTemplate[] {
  return OFFER_TEMPLATES.filter((t) => opts.adult || !t.adultOnly);
}

export const offerTemplateById = (id: unknown): OfferTemplate | null =>
  (typeof id === 'string' ? OFFER_TEMPLATES.find((t) => t.id === id) ?? null : null);

/**
 * What the coach typed in the price box, as cents for the existing package rules (PACKAGE_MIN_CENTS..PACKAGE_MAX_CENTS),
 * or null for "coming later" (an empty box). 'bad' when it is not a price.
 */
export function parsePriceDisplay(typed: unknown): number | null | 'bad' {
  if (typed === null || typed === undefined) return null;
  const s = String(typed).replace(/[$,\s]/g, '');
  if (s === '') return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return 'bad';
  const cents = Math.round(Number(s) * 100);
  return cents >= PACKAGE_MIN_CENTS && cents <= PACKAGE_MAX_CENTS ? cents : 'bad';
}

/**
 * The body for the existing POST /api/coach/business/packages: the template's words and the typed price, ALWAYS
 * inactive (not listed, no Book button, no checkout). Null for a template the coach may not offer.
 */
export function draftPackageBody(t: OfferTemplate, priceCents: number, opts: { adult: boolean }) {
  if (!opts.adult) return null;
  return { kind: t.kind, title: t.title, summary: t.summary, priceCents, includes: [...t.includes], capacity: null, sessions: t.sessions, active: false as const };
}

export type CoachSetupAccess = 'open' | 'age_required' | 'not_adult';

/** Who may open the setup: verified adults only (as teach on /welcome). No year = ask for it; under 13 or a teen = no. */
export function coachSetupAccess(dobYear: number | null | undefined, now: Date = new Date()): CoachSetupAccess {
  if (ageScreenOutcome(dobYear, now) === 'invalid') return 'age_required';
  return verifiedAdult(dobYear as number, now) ? 'open' : 'not_adult';
}

export const AGE_HREF = `/age?next=${encodeURIComponent(COACH_SETUP_HREF)}`;

/** Every line of copy this flow shows, for the copy checks in the tests. */
export const COACH_SETUP_COPY = {
  heading: 'Set up your coaching space',
  intro: 'Five short steps. Each one starts from a template, and you can skip any of them and come back.',
  priceNote: 'No one can pay yet. This price is saved as a draft offer: it is not listed, and checkout is not open.',
  priceLater: 'Coming later',
  priceSaved: 'Saved as a draft offer. It is not listed, and nobody can pay for it yet.',
  priceInvalid: 'Use a price like 49 or 49.99, from $1 up.',
  brandNotCertified: 'Branding opens once your coach certification is done. Skip this for now.',
  notReady: 'This part is not switched on yet. Skip it for now.',
  saveFailed: 'Could not save just now. Try again, or skip it for now.',
  programDone: 'When they join, open their program on your coach page and pick one of these to start.',
  done: 'Your space is set up. Your coach page has everything from here.',
  linkLabel: 'Set up your coaching space',
  linkLine: 'Five steps: brand, an offer, a price, your first invite, their program.',
} as const;
