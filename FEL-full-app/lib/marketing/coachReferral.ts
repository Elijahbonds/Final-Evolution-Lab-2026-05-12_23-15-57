// lib/marketing/coachReferral.ts — PASSION-4, the server half of the coach referral link (tracking only; see
// lib/marketing/coachReferralCore.ts for the rules). Reads and writes only the EXISTING ReferralCode / MarketingLead /
// User tables: no new table, no migration. Every query names the columns it takes (explicit `select`); none returns an
// email, a name, an id of another person, or a row of someone else. Counts are counts.
import 'server-only';
import { randomInt } from 'node:crypto';
import type { PrismaClient } from '@/lib/generated/prisma';
import { readDobYear, type GateDb } from '@/lib/privacy/scanSaveGate';
import { generateReferralCode } from '@/lib/marketing/referral-core';
import {
  COACH_REFERRAL_CODE_LEN, COACH_REFERRAL_WINDOW_DAYS, attributionDecision, mayRefer, referralPath,
  type AttributionDecision, type CoachReferralView,
} from '@/lib/marketing/coachReferralCore';

type Db = Pick<PrismaClient, 'referralCode' | 'marketingLead' | 'user'> & GateDb;

/** A uniform float in [0,1) from the OS's secure random source (the existing code maker takes an injected source). */
export const cryptoRnd = (): number => randomInt(0, 0x1_0000_0000) / 0x1_0000_0000;

export type CoachReferralResult = { kind: 'adults_only' } | { kind: 'ok'; view: CoachReferralView };

/**
 * The adult's own link and counts. `create` mints the code when there is none (POST only); a read never writes.
 * Fails closed: the birth year is read from the database for THIS user id; an unknown, failed or under-18 read is
 * 'adults_only' and nothing is read or written after it.
 */
export async function coachReferralView(db: Db, userId: string, opts: { create: boolean; now?: Date }): Promise<CoachReferralResult> {
  const now = opts.now ?? new Date();
  const dobYear = await readDobYear(db, userId, 'coach_referral');
  if (!mayRefer(dobYear, now)) return { kind: 'adults_only' };

  let row = await db.referralCode.findUnique({ where: { userId }, select: { code: true, clicks: true, signups: true } });
  if (!row && opts.create) {
    for (let attempt = 0; attempt < 6 && !row; attempt++) {
      const code = generateReferralCode(COACH_REFERRAL_CODE_LEN, cryptoRnd);
      try {
        row = await db.referralCode.create({ data: { userId, code }, select: { code: true, clicks: true, signups: true } });
      } catch (e) {
        if ((e as { code?: string } | null)?.code !== 'P2002') throw e;
        // Either this user got a code at the same moment, or the code collided: look again, then try a new code.
        row = await db.referralCode.findUnique({ where: { userId }, select: { code: true, clicks: true, signups: true } });
      }
    }
    if (!row) throw new Error('could not allocate referral code');
  }
  if (!row) return { kind: 'ok', view: { code: null, path: null, clicks: 0, signups: 0, pending: 0, windowDays: COACH_REFERRAL_WINDOW_DAYS } };

  const since = new Date(now.getTime() - COACH_REFERRAL_WINDOW_DAYS * 86_400_000);
  let pending = 0;
  try {
    pending = await db.marketingLead.count({ where: { referredByCode: row.code, stage: { not: 'converted' }, lastSeenAt: { gte: since } } });
  } catch { pending = 0; } // a count that fails shows 0; it never fails the page
  return { kind: 'ok', view: { code: row.code, path: referralPath(row.code), clicks: row.clicks, signups: row.signups, pending, windowDays: COACH_REFERRAL_WINDOW_DAYS } };
}

/**
 * The sign-up's gate (called from lib/marketing/referral.ts convertReferralOnSignup only while the switch is on). Reads both
 * accounts' birth years from the database and applies attributionDecision. A read that fails or finds no year is "not an adult".
 */
export async function coachAttributionGate(
  db: GateDb,
  a: { referrerId: string; referredId: string; via: 'code' | 'lead'; leadSeenAt?: Date | null; now?: Date },
): Promise<AttributionDecision> {
  const [referrerDobYear, referredDobYear] = [await readDobYear(db, a.referrerId, 'coach_referral_referrer'), await readDobYear(db, a.referredId, 'coach_referral_referred')];
  return attributionDecision({ ...a, referrerDobYear, referredDobYear });
}
