// lib/privacy/healthWriteGate.ts — TEEN-WRITE-BLOCK (2026-09-29): who may have health data WRITTEN.
//
// THE RULE (Elijah, 2026-09-29 2:40 PM PT; FE PM 19:19 PT): health and movement data save ONLY for a verified adult.
// Unknown age is NOT an adult. The guardian/parent-consent path is gone: an accepted GuardianConsent never unlocks a
// health write. This covers the intake (submit and clear), the pain check-in, readiness, and the health_data and
// coach_view consent grants. Revoke, erase and the readiness clear stay open to everyone — taking your own data back
// needs no age — and every GET is a read, outside this rule.
//
// THE SAME AGE RULE AS A MOVEMENT SAVE, WITHOUT THE OPT-IN. canSaveScanNumbers also needs lib/privacy/scanSaveOptIn.ts,
// which is false for everyone until PRIVACY-CORE/AB-04 adds the opt-in, so reusing it here would refuse every adult too.
// A health write already needs its own consent (the 'health_data' grant, checked by each route after this).
//
// The age is User.dobYear read from the DATABASE: never the session token, never the request body (so never the intake's
// own birth_year answer), never GuardianConsent. Same production-safe reads (User only) and never-throw rule as
// lib/privacy/scanSaveGate.ts: a missing row or a failed read answers false and logs one line with no PII.
import { NextResponse } from 'next/server';
import { readDobYear, verifiedAdult, type GateDb } from './scanSaveGate';
import { adultByBirthday } from '@/lib/age/accountBirth';

/** May this account write health data? Verified 18+ from the DB's User.dobYear. Resolves false, never rejects. */
export async function canWriteHealthData(db: GateDb, userId: string): Promise<boolean> {
  const dobYear = await readDobYear(db, userId, 'health_write_gate');
  // The full date is read only behind BIRTH_DATE_ENABLED (off): lib/age/accountBirth.ts adultByBirthday.
  return verifiedAdult(dobYear) || adultByBirthday(db, userId, dobYear);
}

/** The answer every refused health write gets. */
export const HEALTH_WRITE_REFUSED = { error: 'health_data_adults_only', saved: false } as const;

/** 403 with HEALTH_WRITE_REFUSED. Nothing was written. */
export function refuseHealthWrite(): NextResponse {
  return NextResponse.json({ ...HEALTH_WRITE_REFUSED }, { status: 403 });
}

export type HealthWriteRouteId = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i';

export interface HealthWriteRoute {
  id: HealthWriteRouteId;
  file: string;
  handler: string;
  writes: string;
  /** gated: the check runs in the file today. routed: the diff waits for its holder (~/Claude/outbox/teen-write-block-routed.md, R-HEALTH). */
  status: 'gated' | 'routed';
  holder: string | null;
}

/**
 * The health writes (FE PM 19:19 PT, H2 a–f), as data. All six are gated (TEEN-WRITE-BLOCK-2, FE PM 23:05 PT: d and e in
 * app/api/health/consent/route.ts despite open PR #47, which rebases after). The guardian allowance inside
 * lib/health/intake.ts submitIntake is removed: it checks the DB's User.dobYear itself (lib/privacy/verifiedAdult.ts).
 */
export const HEALTH_WRITE_ROUTES: readonly HealthWriteRoute[] = [
  { id: 'a', file: 'app/api/health/intake/route.ts', handler: 'POST (submit)', writes: 'HealthIntake, the health_data grant, User.dobYear when blank', status: 'gated', holder: null },
  { id: 'b', file: 'app/api/health/pain/route.ts', handler: 'POST', writes: 'PainCheckIn', status: 'gated', holder: null },
  { id: 'c', file: 'app/api/health/readiness/route.ts', handler: 'POST (not the clear)', writes: 'ReadinessCheckIn upsert', status: 'gated', holder: null },
  { id: 'd', file: 'app/api/health/consent/route.ts', handler: "POST action 'grant' scope health_data", writes: 'HealthConsent health_data', status: 'gated', holder: null },
  { id: 'e', file: 'app/api/health/consent/route.ts', handler: "POST action 'grant' scope coach_view", writes: 'HealthConsent coach_view', status: 'gated', holder: null },
  { id: 'f', file: 'app/api/health/intake/route.ts', handler: "POST action 'clear'", writes: 'HealthIntake.clearedAt', status: 'gated', holder: null },
  // COACH-DELIVERY (2026-10-27): the coach-parity health writes (#456), gated in code since they landed and listed here now.
  // The check moved from lib/coach/parity/people.ts whoIs into each route (passed in as healthGate); behaviour unchanged.
  { id: 'g', file: 'app/api/coach/me/checkins/route.ts', handler: 'POST (health answers)', writes: 'CoachCheckinAnswer.health', status: 'gated', holder: null },
  { id: 'h', file: 'app/api/coach/me/habits/route.ts', handler: 'POST (a health habit tick)', writes: 'CoachHabitTick on a health habit', status: 'gated', holder: null },
  // COACH-DELIVERY COA-03 (2026-10-26): the five-question readiness survey beside the jump check.
  { id: 'i', file: 'app/api/coach/me/readiness-survey/route.ts', handler: 'POST', writes: 'ReadinessSurvey', status: 'gated', holder: null },
];
