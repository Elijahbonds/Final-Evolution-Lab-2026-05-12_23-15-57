/**
 * lib/marketing/referralAdult.ts — REFERRAL-AGE-GATE-2: who may take part in referral attribution.
 *
 * Only a VERIFIED ADULT (18+, the repo's strict rule: lib/age/ageRules.ts isVerifiedAdultStrict, a year gap of MORE than 18)
 * may own a referral code, be a referrer, or be attributed as a referred user. Everyone else — under 18, an unknown age, a
 * year-gap-of-exactly-18 account that may still be 17, a missing user row, a failed read — is NOT an adult here: the gate
 * fails closed.
 *
 * The age comes from User.dobYear IN THE DATABASE (lib/privacy/scanSaveGate.ts readDobYear: an explicit
 * `select: { dobYear: true }`, never the session or a request body), judged by canWriteHealthData, the same check
 * lib/coach-store/adult.ts isVerifiedAdult uses. No flag, no migration, no new dependency.
 *
 * Deliberately a separate small module: it does not depend on lib/social/challenge-referral.ts isVerifiedAdultAccount
 * (REFERRAL-AGE-GATE-1, PR #750, not on main) and does not touch PASSION-4's coachReferral files.
 */
import 'server-only';
import type { PrismaClient } from '@/lib/generated/prisma';
import { canWriteHealthData } from '@/lib/privacy/healthWriteGate';
import type { GateDb } from '@/lib/privacy/scanSaveGate';

/** True only for a verified adult. Never throws: any failure answers false. */
export async function isReferralAdult(db: PrismaClient | GateDb, userId: string): Promise<boolean> {
  try {
    return (await canWriteHealthData(db as GateDb, userId)) === true;
  } catch {
    return false;
  }
}

/** Referrer AND referred user must both be verified adults. The referred user is read first (cheaper to refuse a fresh teen). */
export async function areBothReferralAdults(db: PrismaClient | GateDb, referrerId: string, referredUserId: string): Promise<boolean> {
  if (!referrerId || !referredUserId) return false;
  if (!(await isReferralAdult(db, referredUserId))) return false;
  return isReferralAdult(db, referrerId);
}
