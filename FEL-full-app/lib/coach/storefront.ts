// lib/coach/storefront.ts — PASSION-2 (BUILD-TICKETS.md, FE PM 2026-12-02): the coach storefront SHELL, no payments, behind
// COACH_STOREFRONT_ENABLED (lib/flags.ts isCoachStorefrontEnabled, default OFF). The pure half: who is looking, and what of
// the coach's own rows each viewer is shown. app/coach/[slug]/storefront/page.tsx does the reads.
//
// WHAT IT STITCHES (all existing, all read-only here): the published Instructor profile (the same row /coach/[slug] reads),
// the coach's brand (lib/coach/brandingServer.ts brandingFor), the coach's ACTIVE packages (lib/coach-business/store.ts
// activePackagesFor — the same list /coach/[slug] shows) and the coach's own check-in forms (lib/coach/checkins/store.ts
// formsForCoach: title and cadence only). Nothing about any client or athlete is read or shown.
//
// WHAT IT NEVER SHOWS: a price, a Book / Apply / 1:1 button, checkout, Connect, payouts, a schedule (times and places of
// a coach's sessions can be a minor's practice; left out for Cyber), client results, reviews, or any chat.
//
// WHO SEES WHAT (shared rule 2):
//   · adult    a signed-in account whose self-entered birth year makes it an adult under the strict year rule (lib/privacy/
//              verifiedAdult; this is the account's birth year, not an ID check): the profile, the coach's offers (words only,
//              no price, no button) and their check-in forms.
//   · free     signed out, no birth year, or 13–17: free information only — the profile and the check-in forms that are
//              not adults-only (a form with FEL's pain check is for adults, as that check-in is). No offers.
//              A non-adult sees a form only when its painCheck is exactly false (unknown or missing hides it).
//   · blocked  under 13 (lib/privacy/ageScreen.ts 'blocked'): nothing about the coach.
//
// Pure, client-safe.
import { ageScreenOutcome } from '@/lib/privacy/ageScreen';
import { PACKAGE_KIND_LABELS, type CoachPackage } from '@/lib/coach-business/packages';
import type { CheckinFormRow } from '@/lib/coach/checkins/types';

export type StorefrontViewer = 'adult' | 'free' | 'blocked';

/** The storefront's address on a coach's slug (PASSION-1 can deep-link here later). */
export const storefrontHref = (slug: string): string => `/coach/${encodeURIComponent(slug)}/storefront`;

export function storefrontViewer(dobYear: number | null | undefined, signedIn: boolean, now: Date = new Date()): StorefrontViewer {
  if (!signedIn) return 'free';
  const o = ageScreenOutcome(dobYear, now);
  if (o === 'blocked') return 'blocked';
  return o === 'adult' ? 'adult' : 'free';
}

export interface StorefrontOffer { id: string; kindLabel: string; title: string; summary: string; includes: string[] }

/** Offers, adults only, words only: no price, no capacity, no button. team_fee is never public. */
export function storefrontOffers(viewer: StorefrontViewer, packages: readonly CoachPackage[]): StorefrontOffer[] {
  if (viewer !== 'adult') return [];
  return packages
    .filter((p) => p.active && p.kind !== 'team_fee')
    .map((p) => ({ id: p.id, kindLabel: PACKAGE_KIND_LABELS[p.kind], title: p.title, summary: p.summary, includes: [...p.includes] }));
}

export interface StorefrontCheckin { id: string; title: string; cadenceLabel: string; questions: number }

const CADENCE_LABEL: Record<CheckinFormRow['cadence'], string> = { weekly: 'Weekly check-in', once: 'One-time check-in' };

/** The coach's live check-in forms, title and cadence only. A form carrying the pain check is shown to adults only; a non-adult
 *  needs painCheck === false, so a row where it is missing or null fails closed (hidden). */
export function storefrontCheckins(viewer: StorefrontViewer, forms: readonly CheckinFormRow[]): StorefrontCheckin[] {
  if (viewer === 'blocked') return [];
  return forms
    .filter((f) => f.archivedAt === null && (viewer === 'adult' || f.painCheck === false))
    .map((f) => ({ id: f.id, title: f.title, cadenceLabel: CADENCE_LABEL[f.cadence] ?? 'Check-in', questions: f.questions.length }));
}

export const STOREFRONT_COPY = {
  blocked: 'This page is not available.',
  offersHeading: 'Coaching offers',
  offersAdult: 'For adults 18 and over.',
  checkinsHeading: 'How this coach checks in',
  specialties: 'Specialties',
} as const;
