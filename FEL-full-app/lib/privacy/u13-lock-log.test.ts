// AGE-SCREEN MUST (3): exactly one console.warn per under-13 lock, keys date/route/reason, no personal detail.
import { execSync } from 'node:child_process';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logU13Lock } from './u13LockLog';

const h = vi.hoisted(() => ({
  prisma: null as any,
  db: null as any,
  session: null as any,
  cookie: null as string | null,
}));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ prisma: new Proxy({}, { get: (_t, p) => (p === 'then' ? undefined : h.prisma[p]) }) }));
vi.mock('next/headers', () => ({
  cookies: () => ({ get: (name: string) => (h.cookie && name === 'fel_age_gate' ? { name, value: h.cookie } : undefined) }),
}));
vi.mock('bcryptjs', () => ({ default: { hash: async () => 'hashed' } }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => ({ ok: true, retryAfterSec: 0 }), clientKeyFromHeaders: (headers: Headers) => headers.get('x-forwarded-for') ?? 'unknown' }));
vi.mock('@/lib/analytics-server', () => ({ recordServerEvent: async () => {} }));
vi.mock('@/lib/marketing/email', () => ({ sendWelcomeEmail: () => {} }));
vi.mock('@/lib/marketing/referral', () => ({ convertReferralOnSignup: async () => {} }));
vi.mock('@/lib/wallet/wallet-service', () => ({ applyLc: async () => ({ balanceAfter: 500 }) }));

import { POST as signup } from '@/app/api/signup/route';
import { POST as birthYear } from '@/app/api/account/birth-year/route';
import { newSpyDb, seedUser, spyPrisma } from '@/tests/helpers/writeSpyDb';

const UID = 'user-lock-9f3c';
const EMAIL = 'locked-person@fel.test';
const THIS_YEAR = new Date().getFullYear();
const IP = '203.0.113.9';
const UA = 'AgeScreenTest/1.0';
// Advanced for intentional schema landings (MIRROR-COACH ServedExercise; ECONOMY-CAPS runId/agentRun;
// ADULT-OPTIN-AB04 ScanSaveOptIn at 9ca276ac; COACH-STORE-V1 Instructor, ProgramAccess, Booking, CallSignal,
// CoachStoreReferral; pinned at the PR #161 lane sync merge dd50d6f1, the first commit carrying both; ADVENTURE-B
// prisma/pending/2026-10-07-adventure-save.sql at 70a65f45; ADVENTURE-SAVE-MODEL (PR #197) AdventureSave model matching
// the applied table, at e8be09a9; COACH-AI Phase 8 prisma/pending/2026-10-07-coach-ai-{1,2}-*.sql (pending SQL only) at
// 377a4c09 — all of them together first at the integration-3 merge of lane/finish-release).
// SCHEMA-SYNC-198 (ProgramMessage.readAt, CoachAvailability matching #198's SQL) at 4eecc830.
// BOOK-SHOP (PR #17) prisma/pending/2026-10-09-book-shop.sql (pending SQL only, owner applies) at 5a5c7121.
// AGE-SCREEN originally pinned the pre-age-screen tip so that PR could not smuggle a schema change; every
// intentional schema PR must bump this to the commit that contains its prisma/ files, or CI stays red.
// CREATOR-PLATFORM (PR #18) prisma/pending/2026-10-13-creator-inquiry.sql (pending SQL only, owner applies) at 5a2755a4.
// PARTY-CHAT P2 prisma/pending/2026-10-13-party-report.sql (pending SQL only; schema.prisma untouched) at be3f5207;
// pinned at the lane/party-chat merge of lane/finish-release, the first commit carrying all three pending files.
// PARTY-PRIVACY (this lane) prisma/pending/2026-10-13-party-report.sql RETENTION comment only (12 months, with the delete
// statement; pending SQL only, no column or index added) at 521c52c1.
// STUDIO-SAVE (owner-approved 2026-10-17) StudioProjectSave model + regenerated client +
// prisma/pending/2026-10-17-studio-project-save.sql (pending SQL only, applied in the deploy session) at fe5064a8.
// PENDING-MODELS (owner 2026-10-20, "Add the 3 models"; lane/studio-save) PartyReport, CreatorInquiry,
// BookFulfillmentEvent and BookEntitlement models matching their pending SQL + regenerated client at cb1029d8.
// RATE-LIMITS (lane/rate-limits, PR #289 rebuilt on release, 2026-10-23): the RateLimit model (table rate_limits) in
// schema.prisma and prisma/pending/2026-10-16-rate-limits.sql at 3887ceef. lane/studio-save (#373) also changes prisma/:
// whichever of the two lands second bumps this to the merge commit carrying both.
// STUDIO-SAVE x RATE-LIMITS: lane/studio-save landed second, so pinned at its merge of lane/finish-release, the first
// commit carrying both (RateLimit and #373's five models in one regenerated client), d4d15aca.
// TIP-GUEST-TOKEN-HASH (lane/guest-token-hash, 2026-10-19; release sync 2026-10-24) prisma/pending/
// 2026-10-19-guest-token-hash-{1-add,2-clear-raw}.sql (pending SQL only; schema.prisma untouched) at a8838788, the
// lane's merge of lane/finish-release, the first commit carrying them beside RATE-LIMITS. lane/fn-box-1b also adds
// pending SQL: whichever lands second bumps this to the merge carrying both.
// COACH-AI-DRAFT (lane/coach-ai-draft, 2026-10-24) prisma/pending/2026-10-24-coach-ai-draft.sql (pending SQL only; schema.prisma
// untouched; CoachProgramDraft + CoachDraftDecision, additive) at ad3b04fa, the lane commit carrying it on top of every file above.
// COACH-VIDEO-REVIEW (lane/coach-video-review, 2026-10-24) prisma/pending/2026-10-24-coach-form-review.sql (pending SQL only;
// schema.prisma untouched; CoachFormReview, additive) at 02c1e49c, the lane commit carrying it on top of every file above.
// lane/coach-ai-draft landed first (#436): pinned at c2c5140e, this lane's merge of lane/finish-release, the first
// commit carrying both pending files.
// TEAMS-SQUADS (lane/teams-squads, 2026-10-25) prisma/pending/2026-10-25-teams-squads.sql (pending SQL only; schema.prisma
// untouched; TrainingGroup + TrainingGroupMember + TrainingGroupAct, additive) at e0adbbd8, the lane commit carrying it on
// top of every file above; lane/coach-video-review landed first (#438): pinned at the merge of lane/finish-release into
// this lane (f123fb66), the first commit carrying all three 2026-10-24/25 pending files.
// COACH-BUSINESS (lane/coach-business, 2026-10-25) prisma/pending/2026-10-25-coach-business.sql (pending SQL only; schema.prisma
// untouched; six additive tables) at 44680dbc. lane/coach-video-review landed first (#438): pinned at b4857b8d, this
// lane's merge of lane/finish-release, the first commit carrying all three 2026-10-24/25 pending files.
// Both landed: pinned at the merge of lane/finish-release into lane/teams-squads carrying teams-squads + coach-business SQL.
// EXERCISE-LIBRARY (lane/exercise-library, 2026-10-25) prisma/pending/2026-10-25-exercise-library.sql (pending SQL only;
// schema.prisma untouched; LibraryExercise + LibrarySubmission + ProgramExercise.libraryExerciseId, additive) at 8656ba16.
// lane/coach-business landed first (#442): pinned at this lane's merge of lane/finish-release, the first commit carrying
// all four 2026-10-24/25 pending files, ef5ed65f.
// Teams + exercise library both landed: pinned at the merge of lane/finish-release into lane/teams-squads that carries every pending file above.
// COACH-READINESS (lane/coach-readiness, 2026-10-25) prisma/pending/2026-10-25-coach-readiness.sql (pending SQL only; schema.prisma
// untouched; ReadinessJumpCheck + ReadinessRule + ReadinessAlert, additive) at 80954d8b, the lane commit carrying it on top of
// every file above.
// SIGNATURE-PROGRAMS (lane/signature-programs, 2026-10-25) prisma/pending/2026-10-25-signature-programs.sql (pending SQL only;
// schema.prisma untouched; SignatureProgramReview + SignatureEnrollment, additive) at 3b1851c6, the lane commit carrying it on
// top of every file above.
// COMBINE-DAY (lane/combine-day, 2026-10-25) prisma/pending/2026-10-25-combine-day.sql (pending SQL only; schema.prisma
// untouched; CombineEvent + CombineEntrant + CombineResult, additive) at f1954c91; with the signature programs' file it is
// carried by the merge 0fba61f1, the first commit holding every file above.
// COACH-PARITY (lane/coach-parity, 2026-10-26) prisma/pending/2026-10-26-coach-parity.sql (pending SQL only; schema.prisma
// untouched; CoachCheckinForm + CoachCheckinAssign + CoachCheckinAnswer + CoachHabit + CoachHabitTick, additive) at f5e6bc63,
// the lane commit carrying it on top of every file above. Signature programs and combine day landed first (#451, #453):
// pinned at e7769157, this lane's merge of lane/finish-release, the first commit carrying every pending file above.
// VBT (lane/vbt, 2026-10-25) prisma/pending/2026-10-26-vbt.sql (pending SQL only; schema.prisma untouched; VbtSet +
// VbtZoneTarget, additive) at e9125b4b; with signature programs and combine day landed first (#451, #453), pinned at
// c1cf9937, this lane's merge of lane/finish-release; coach parity landed next (#456): re-pinned at 0732f397, this lane's
// second merge of lane/finish-release, the first commit carrying every pending file above.
// PAYMENTS-READY (lane/payments-ready, 2026-10-26) prisma/pending/2026-10-26-payments-ready.sql (pending SQL only; schema.prisma
// untouched; CoachConnectAccount.requirementsDue + CoachSaleDispute, additive) at 8f79c9cb; combine-day landed first (#453):
// pinned at this lane's merge of lane/finish-release (d754d041), the first commit carrying both files.
// MERGE 5418784a: the first commit carrying every pending file above.
// MERGE 0fe07e1f: the first commit carrying every pending file above.
// COACH-DELIVERY (lane/coach-delivery, 2026-10-26) prisma/pending/2026-10-26-coach-delivery.sql (pending SQL only; schema.prisma
// untouched; CoachAutomation + CoachAutomationRun + ReadinessSurvey + CoachBranding + CoachRosterSession + CoachCalendarFeed +
// CoachReview, additive); payments-ready landed first (#457): pinned at d25aaa24, this lane's merge of lane/finish-release,
// the first commit carrying every pending file above.
// STUDIO-EASY (lane/studio-easy, 2026-10-28) merged lane/nexus-publish (its studio-share.sql) onto the release's pending files:
// pinned at that merge, 47a0ee64, the first commit carrying every pending file above.
// GROUP-BOOKING (lane/group-booking, 2026-11-02) prisma/pending/2026-11-02-group-booking.sql (pending SQL only; schema.prisma
// untouched; GroupGym + GroupTrainer + GroupClass + GroupPass + GroupSeat + GroupWaitlist + InPersonSession, additive raw
// SQL) at 58ac9a29, the lane commit carrying it on top of every file above.
// PROGRAM-ASK-2 (lane/program-ask-2, 2026-11-03) prisma/pending/2026-11-03-program-ask.sql (pending SQL only; schema.prisma
// untouched; AskedProgram, additive) at 115a8eaf; pinned at cc22c276, this lane's merge of lane/program-ask (finish-release at
// 6a3933ba), the first commit carrying every pending file above.
// MERGE (coordinator, 2026-11-03): lane/program-ask-2 + finish-release (group-booking): both pending files; pinned at the merge.
// BBS-04 (lane/plat-bbs04, 2026-11-03) prisma/pending/2026-11-03-hoops-cam.sql (pending SQL only; schema.prisma untouched;
// HoopsCamSession, additive) at 72693f90, the lane commit carrying it on top of every file above (cut from finish-release
// at 67169fd2). lane/plat-p10's teacher.sql is not on this base: whichever lands second re-pins at its merge.
// TEACHER PLATFORM (lane/plat-p10, 2026-11-03) prisma/pending/2026-11-03-teacher.sql (pending SQL only; schema.prisma
// untouched; TeacherApplication + TeacherRole + TeachCourse, additive) at 882bf0f9, the lane commit carrying it on top of
// every file above.
// Both lanes merged at 91ba351b (lane/plat-p10's merge of lane/finish-release), the first commit carrying every pending
// file above.
// MERGE (lane/plat-bbs04 + finish-release 05c73483, 2026-11-03): hoops-cam.sql + teacher.sql, both pending files; pinned at
// the merge (pinned at the merge commit). SQL HARDEN (2026-11-03): both pending files hardened (RLS, guards); re-pinned there.
// STUDIO-SAVE x RELEASE (2026-11-12): lane/studio-save's merge of lane/finish-release at fbf197fb carries #373's
// schema + StudioProjectSave SQL beside every pending file above; pinned at that merge, 45c0c93f.
// STUDIO-PUBLICATION (lane/finish-p8, 2026-12-15; owner 2026-12-15 (chat) "StudioPublication table approved")
// prisma/pending/2026-12-15-studio-publication.sql (pending SQL only; schema.prisma untouched; StudioPublication, additive raw
// SQL, docs/PENDING-SQL.md §5) at b114f582, the lane commit carrying it on top of every file above (45c0c93f → b114f582 differs
// in prisma/ by that one file only); pinned there.
// GROUP-SESSIONS-8 (lane/fel-group-sessions-8, PR #937, 2026-12-26) prisma/pending/2026-12-26-group-sessions-8.sql (pending SQL
// only, unapplied; schema.prisma untouched; GroupRoomState + GroupRoomPeer + GroupRoomSignal and columns on the group-booking
// tables, additive) at 1f88d1df, the lane commit carrying it on top of every file above (b114f582 → 1f88d1df differs in
// prisma/ by that one file only); pinned there.
const PARENT = '1f88d1dfb9c6a3c7a8254ac38b1b664ba0039182';

/** Resolve a diff base for the schema-ban check when CI's checkout is shallow. */
function resolvePrismaDiffBase(): string {
  const tryCat = (sha: string) => {
    try {
      execSync(`git cat-file -e ${sha}^{commit}`, { stdio: 'ignore' });
      return sha;
    } catch {
      return null;
    }
  };

  if (tryCat(PARENT)) return PARENT;

  try {
    execSync(`git fetch --no-tags --depth=1 origin ${PARENT}`, { stdio: 'ignore' });
  } catch {
    /* ignore failure */
  }
  if (tryCat(PARENT)) return PARENT;

  const finishRelease = 'origin/lane/finish-release';
  try {
    execSync(`git fetch --no-tags --depth=1 origin lane/finish-release`, { stdio: 'ignore' });
  } catch {
    /* ignore failure */
  }

  for (let deepen = 0; deepen < 8; deepen++) {
    try {
      const base = execSync(`git merge-base HEAD ${finishRelease}`, { encoding: 'utf8' }).trim();
      if (base && tryCat(base)) return base;
    } catch {
      /* merge-base not found yet */
    }
    try {
      execSync('git fetch --no-tags --deepen=50 origin lane/age-screen', { stdio: 'ignore' });
      execSync('git fetch --no-tags --deepen=50 origin lane/finish-release', { stdio: 'ignore' });
    } catch {
      /* ignore failure */
    }
  }

  throw new Error(
    'STATIC schema ban: could not resolve a git base for `git diff <base> -- prisma/` '
    + `(tried PARENT ${PARENT}, fetch origin ${PARENT}, and merge-base HEAD origin/lane/finish-release with deepen)`,
  );
}

type Call = { level: string; args: unknown[] };
async function capture(fn: () => Promise<unknown>): Promise<Call[]> {
  const calls: Call[] = [];
  const levels = ['log', 'info', 'warn', 'error', 'debug'] as const;
  const spies = levels.map((level) => vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
    calls.push({ level, args });
  }));
  try { await fn(); } finally { spies.forEach((s) => s.mockRestore()); }
  return calls;
}
function signupReq(year: number, email = EMAIL) {
  return new Request('http://fel.test/api/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': IP, 'user-agent': UA },
    body: JSON.stringify({ email, password: 'secret1', name: 'Pat Example', birthYear: year }),
  });
}
function yearReq(year: number) {
  return new Request('http://fel.test/api/account/birth-year', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': IP, 'user-agent': UA },
    body: JSON.stringify({ birthYear: year }),
  });
}
function assertLine(calls: Call[], route: string, year: number, email = EMAIL) {
  expect(calls).toHaveLength(1);
  expect(calls[0].level).toBe('warn');
  expect(calls[0].args).toHaveLength(1);
  expect(typeof calls[0].args[0]).toBe('string');
  const raw = String(calls[0].args[0]);
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  expect(Object.keys(parsed).sort()).toEqual(['date', 'reason', 'route']);
  expect(parsed.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(parsed.route).toBe(route);
  expect(parsed.reason).toBe('coppa_u13_lock');
  const years = raw.match(/\d{4}/g) ?? [];
  expect(years).toEqual([String(parsed.date).slice(0, 4)]);
  expect(raw).not.toContain(UID);
  expect(raw).not.toContain(email);
  expect(raw).not.toContain(EMAIL);
  expect(raw).not.toContain('Pat Example');
  expect(raw).not.toContain(String(year));
  expect(raw).not.toContain(IP);
  expect(raw).not.toContain(UA);
}

describe('MUST (3) one PII-free line per under-13 lock', () => {
  beforeEach(() => {
    h.db = newSpyDb();
    seedUser(h.db, UID, null);
    h.prisma = spyPrisma(h.db);
    h.session = { user: { id: UID, email: EMAIL, name: 'Pat Example' } };
    h.cookie = null;
  });

  it('MUST (3): sign-up thisYear−12 logs exactly one line', async () => {
    const year = THIS_YEAR - 12;
    assertLine(await capture(() => signup(signupReq(year))), '/api/signup', year);
  });

  it('MUST (3): sign-up thisYear−13 logs exactly one line', async () => {
    const year = THIS_YEAR - 13;
    assertLine(await capture(() => signup(signupReq(year, 'other@fel.test'))), '/api/signup', year, 'other@fel.test');
  });

  it('MUST (3): an existing account POSTing thisYear−12 logs exactly one line', async () => {
    const year = THIS_YEAR - 12;
    assertLine(await capture(() => birthYear(yearReq(year))), '/api/account/birth-year', year);
  });

  it('MUST (3): a cookie-present retry, invalid input, a 13+ answer and a 409 log nothing', async () => {
    h.cookie = '1';
    expect(await capture(() => signup(signupReq(THIS_YEAR - 12)))).toEqual([]);
    h.cookie = null;
    expect(await capture(() => signup(signupReq(1899)))).toEqual([]);
    expect(await capture(() => signup(signupReq(THIS_YEAR - 14, 'teen@fel.test')))).toEqual([]);
    h.db.tables.user[0].dobYear = 1990;
    expect(await capture(() => birthYear(yearReq(THIS_YEAR - 12)))).toEqual([]);
  });

  it('logU13Lock takes one argument', () => {
    expect(logU13Lock.length).toBe(1);
  });

  it('STATIC: no legacy lock line, and prisma/ is untouched', () => {
    const coppa = execSync("git grep -n '\\[COPPA-U13-LOCK\\]' -- app components lib || true", { encoding: 'utf8' });
    expect(coppa.trim()).toBe('');
    const base = resolvePrismaDiffBase();
    const schema = execSync(`git diff --name-only ${base} -- prisma/`, { encoding: 'utf8' });
    expect(schema.trim()).toBe('');
  });
});
