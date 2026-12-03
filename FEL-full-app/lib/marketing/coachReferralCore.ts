// lib/marketing/coachReferralCore.ts — PASSION-3's sibling, PASSION-4 (BUILD-TICKETS.md, FE PM 2026-12-02): the in-house coach
// referral link, TRACKING ONLY, behind COACH_REFERRAL_TRACKING_ENABLED (lib/flags.ts isCoachReferralTrackingEnabled, default OFF).
// The pure half: who may refer, who may be attributed, the attribution window, and the words. No Prisma, no network, no storage.
//
// NO MONEY. This file decides nothing about payment. It extends the existing referral loop (lib/marketing/referral.ts,
// ReferralCode / ReferralConversion) and only ever REFUSES more than that loop does; it never adds a grant, a payout, a
// commission or a price. The commission tree (lib/marketing/referralTree.ts) is not imported or called.
//
// THE RULES (shared rule 2: store, booking and payouts are 18+; the same verified-adult check the age lane shipped):
//   · referrer   must be a verified adult (User.dobYear read from the database, strict "more than 18 by year"). A minor, an
//                unknown age and a failed read are all "no": the rule fails closed.
//   · referred   must be a verified adult too. A minor who signs up through a link is not attributed to anyone: no
//                ReferralConversion row, no counter, no reward, no email. (Nothing about them is stored by this lane.)
//   · self       an account is never its own referrer (the existing rule, kept).
//   · window     a sign-up that is only matched through an email lead (the person visited earlier and the code was kept with
//                their lead row) counts only if that lead was last seen within COACH_REFERRAL_WINDOW_DAYS. A code sent in the
//                sign-up itself is the same visit and needs no window.
//
// Client-safe (no server imports).
import { isVerifiedAdultStrict } from '@/lib/age/ageRules';
import { isValidReferralCode } from '@/lib/marketing/referral-core';

/** The page's address, as link data (lib/nav/reachability.test.ts reads `{ href: '…' }`). Nothing links to it yet. */
export const COACH_REFERRALS_LINK = { href: '/profile/referrals' } as const;
export const COACH_REFERRALS_HREF: string = COACH_REFERRALS_LINK.href;
export const COACH_REFERRALS_API = '/api/coach/referral';

/** Days a lead-matched sign-up still counts after the lead was last seen. A constant: never read from the client. */
export const COACH_REFERRAL_WINDOW_DAYS = 30;
/** New codes are this long: 32^10 = 2^50 values, drawn from node:crypto (lib/marketing/coachReferral.ts), never Math.random. */
export const COACH_REFERRAL_CODE_LEN = 10;

/** The shareable path for a code, or null when it is not a well-formed code. Validation happens here, before any use. */
export function referralPath(code: unknown): string | null {
  if (typeof code !== 'string' || !isValidReferralCode(code)) return null;
  return `/?ref=${code}`;
}

/** May this account refer people? Verified 18+ from the DB's birth year; null, undefined, junk and under-18 are all no. */
export function mayRefer(dobYear: number | null | undefined, now: Date = new Date()): boolean {
  return isVerifiedAdultStrict(dobYear, now);
}

export interface CoachReferralView {
  code: string | null;
  /** The shareable path (`/?ref=CODE`), or null with no code. The browser adds its own origin. */
  path: string | null;
  clicks: number;
  signups: number;
  /** Visitors matched to this code who have not signed up yet and were seen inside the window. A count; no identities. */
  pending: number;
  windowDays: number;
}

export type AttributionRefusal = 'self' | 'referrer_not_adult' | 'referred_not_adult' | 'window_expired';
export type AttributionDecision = { ok: true } | { ok: false; reason: AttributionRefusal };

export interface AttributionInput {
  referrerId: string;
  referredId: string;
  referrerDobYear: number | null | undefined;
  referredDobYear: number | null | undefined;
  /** 'code': the code came in the sign-up itself. 'lead': it was matched from an earlier email lead. */
  via: 'code' | 'lead';
  /** The lead's lastSeenAt (only read when via is 'lead'). */
  leadSeenAt?: Date | null;
  now?: Date;
}

/** Should this sign-up be attributed to this referrer? Every refusal is final and writes nothing. */
export function attributionDecision(i: AttributionInput): AttributionDecision {
  const now = i.now ?? new Date();
  if (!i.referrerId || !i.referredId || i.referrerId === i.referredId) return { ok: false, reason: 'self' };
  if (!mayRefer(i.referrerDobYear, now)) return { ok: false, reason: 'referrer_not_adult' };
  if (!mayRefer(i.referredDobYear, now)) return { ok: false, reason: 'referred_not_adult' };
  if (i.via === 'lead') {
    const seen = i.leadSeenAt instanceof Date ? i.leadSeenAt.getTime() : NaN;
    if (!Number.isFinite(seen) || now.getTime() - seen > COACH_REFERRAL_WINDOW_DAYS * 86_400_000) return { ok: false, reason: 'window_expired' };
  }
  return { ok: true };
}

/** A same-origin check for the one write: a browser's Origin header, when present, must name this host. */
export function sameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin) return true; // not a cross-site browser request (no Origin on same-origin GET or on a server call)
  if (!host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

export const REFERRAL_COPY = {
  heading: 'Your referral link',
  intro: 'Share this link. When someone creates an account with it, the sign-up shows up here.',
  tracking: 'Friends who sign up with your link are counted here. An in-game thank-you of shards and Lab Credits may apply. There is no cash payout.',
  adultsOnly: 'Referral links are for adults (18 and over).',
  inviteAdults: 'Invites are for adults 18+',
  unavailable: 'Referral links are not available right now.',
  create: 'Get my link',
  copy: 'Copy link',
  copied: 'Copied',
  noLink: 'You do not have a link yet.',
  visits: 'Visits',
  waiting: 'Waiting to sign up',
  signedUp: 'Signed up',
  window: `A person who visited earlier counts if they sign up within ${COACH_REFERRAL_WINDOW_DAYS} days.`,
  adultsOnlyRule: 'Only adults can be counted as a sign-up.',
} as const;
