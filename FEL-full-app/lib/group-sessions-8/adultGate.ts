// lib/group-sessions-8/adultGate.ts — Strict server-side verified-adult (18+) gate for up-to-8 group sessions.
// Fails closed on missing birth year, under-13, 13-17, or any database read error.

import { verifiedAdult } from '@/lib/privacy/verifiedAdult';
import { ageScreenOutcome } from '@/lib/privacy/ageScreen';

export interface AdultGateDb {
  user: {
    findUnique(args: { where: { id: string }; select: { dobYear: true } }): Promise<{ dobYear: number | null } | null>;
  };
}

export type AdultGateResult =
  | { ok: true }
  | { ok: false; status: 403; error: 'age_required' | 'under_13' | 'adults_only' | 'age_check_failed'; message: string };

export const ADULTS_ONLY_NOTICE = 'Group sessions are for adults 18 and over.';

export async function adultOnly(db: AdultGateDb, userId: string, now: Date = new Date()): Promise<AdultGateResult> {
  if (!userId) {
    return { ok: false, status: 403, error: 'age_required', message: ADULTS_ONLY_NOTICE };
  }
  let row: { dobYear: number | null } | null;
  try {
    row = await db.user.findUnique({ where: { id: userId }, select: { dobYear: true } });
  } catch {
    return { ok: false, status: 403, error: 'age_check_failed', message: ADULTS_ONLY_NOTICE };
  }
  const dobYear = row?.dobYear ?? null;
  if (dobYear === null || dobYear === undefined) {
    return { ok: false, status: 403, error: 'age_required', message: 'Add your birth year in account settings to continue.' };
  }
  const outcome = ageScreenOutcome(dobYear, now);
  if (outcome === 'blocked') {
    return { ok: false, status: 403, error: 'under_13', message: ADULTS_ONLY_NOTICE };
  }
  if (outcome === 'adult' && verifiedAdult(dobYear, now)) {
    return { ok: true };
  }
  if (outcome === 'teen') {
    return { ok: false, status: 403, error: 'adults_only', message: ADULTS_ONLY_NOTICE };
  }
  return { ok: false, status: 403, error: 'age_required', message: ADULTS_ONLY_NOTICE };
}
