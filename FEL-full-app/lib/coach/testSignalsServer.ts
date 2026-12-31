// The coach's test and session lines, read (lib/prq-real/coachSignals.ts writes them). READS ONLY, no new table, one batch for the whole roster.
//
// WHO, the app's own gates, unchanged:
//   · a test result: an athlete on this coach's live roster, a verified adult, with a live coach_view grant for THIS coach (lib/coach/readiness/gate.ts
//     coachMaySee). What a camera measured needs the athlete's live movement-save opt-in as well (lib/profile-v2/gate.ts), today and not only the day it
//     was saved. A teen has no test line at all;
//   · a hand-timed combine result: only from a combine THIS coach ran. A push-up test: only from a program THIS coach wrote;
//   · the week's sessions: this coach's own plan and roster. 13 to 17 only as the coaching rules allow (lib/coach/teenGate.ts: nobody, today).
// NOT READ: the daily jump check. It is a readiness check, with its own rule and its own row. What a person typed on their phone never reaches a server.
import 'server-only';
import type { Prisma } from '@/lib/generated/prisma';
import { ASSESSMENT_KIND } from '@/lib/assess/prqWrite';
import { combineReady } from '@/lib/combine/store';
import { profileGates, scanSaveUserWhere, type OptInRow } from '@/lib/profile-v2/gate';
import { signalRows, type SignalRow } from '@/lib/prq-real/coachSignals';
import { fromCombine, jumpFromAssessment, pushUpsFromLog, type CombineAttempt } from '@/lib/prq-real/fromStored';
import { READ_DAYS } from '@/lib/prq-real/server';
import { missedFactsFor } from './alerts';
import type { RawDb } from './pendingSchema';
import { coachMaySee } from './readiness/gate';
import { teenGate, type TeenGateConsent } from './teenGate';

const DAY = 86_400_000;
type Many<T> = { findMany(a: unknown): Promise<T[]> };
/** Structural, so a test's fake fits. */
export type TestSignalsDb = RawDb & {
  coachClient: Many<{ clientId: string }>;
  user: Many<{ id: string; name: string | null; email: string | null; dobYear: number | null }>;
  healthConsent: Many<{ userId: string }>;
  scanSaveOptIn: Many<OptInRow & { userId: string }>;
  guardianConsent: Many<TeenGateConsent & { menteeId: string }>;
  coachingProgram: Many<{ id: string; clientId: string; startDate: Date; durationWeeks: number; blocks: { sessions: { kind: string }[] }[] }>;
  clientSession: Many<{ clientId: string; completedAt: Date | null }>;
  exerciseLog: Many<{ createdAt: Date; clientSession: { clientId: string }; sessionExercise: { exercise: { name: string } }; setLogs: { reps: number | null; weightKg: number | null; rir: number | null }[] }>;
  workoutScan: Many<{ userId: string; metrics: unknown; createdAt: Date }>;
};

/** This coach's own combines, and only the athletes who may be read. */
export const COACH_COMBINE_SQL = `SELECT r."athleteId", r."eventId", r."stationId", r."value", r."method", r."recordedAt" FROM "CombineResult" r JOIN "CombineEvent" e ON e."id" = r."eventId" WHERE e."coachId" = $1 AND r."athleteId" = ANY($2::text[]) AND r."recordedAt" >= $3 ORDER BY r."recordedAt" DESC LIMIT 4000`;

const soft = <T>(p: Promise<T>, empty: T): Promise<T> => p.catch(() => empty);
const nameOf = (u: { name: string | null; email: string | null }) => u.name ?? u.email?.split('@')[0] ?? 'player';

export async function coachTestSignals(db: TestSignalsDb, coachId: string, now: Date = new Date()): Promise<{ rows: SignalRow[]; more: number }> {
  const t = now.getTime(), since = new Date(t - READ_DAYS * DAY);
  const ids = [...new Set((await db.coachClient.findMany({ where: { coachId, endedAt: null }, select: { clientId: true } })).map((l) => l.clientId))].filter((id) => id !== coachId);
  if (!ids.length) return { rows: [], more: 0 };
  // a gate that cannot be read is closed
  const [users, grants, optIns, consents] = await Promise.all([
    soft(db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true, dobYear: true } }), []),
    soft(db.healthConsent.findMany({ where: { coachId, scope: 'coach_view', userId: { in: ids }, revokedAt: null }, select: { userId: true } }), []),
    soft(db.scanSaveOptIn.findMany({ where: { userId: { in: ids } }, select: { userId: true, scope: true, granted: true, revokedAt: true } }), []),
    soft(db.guardianConsent.findMany({ where: { menteeId: { in: ids } }, select: { menteeId: true, requestedAt: true, acceptedAt: true, revokedAt: true, menteeBirthYear: true } }), []),
  ]);
  const shares = new Set(grants.map((g) => g.userId));
  const who = users.map((u) => {
    const gates = profileGates(u.dobYear ?? null, optIns.find((o) => o.userId === u.id) ?? null, now);
    const tests = coachMaySee({ onRoster: true, coachView: shares.has(u.id), adult: gates.adult });
    return { id: u.id, name: nameOf(u), tests, camera: tests && gates.canSaveScan, sessions: teenGate({ dobYear: u.dobYear, consents: consents.filter((c) => c.menteeId === u.id) }, now).ok };
  });
  const readable = who.filter((w) => w.tests).map((w) => w.id), cameraIds = who.filter((w) => w.camera).map((w) => w.id), planned = who.filter((w) => w.sessions).map((w) => w.id);

  const logWhere: Prisma.ExerciseLogWhereInput = { clientSession: { clientId: { in: readable }, program: { coachId } }, createdAt: { gte: since }, sessionExercise: { exercise: { name: { contains: 'push', mode: 'insensitive' } } } };
  const scanWhere: Prisma.WorkoutScanWhereInput = { userId: { in: cameraIds }, kind: ASSESSMENT_KIND, createdAt: { gte: since }, user: { is: scanSaveUserWhere(now) } };
  const [combine, logs, scans, programs, done] = await Promise.all([
    readable.length ? soft((async () => ((await combineReady(db, t)) ? db.$queryRawUnsafe<(CombineAttempt & { athleteId: string })[]>(COACH_COMBINE_SQL, coachId, readable, since) : []))(), []) : [],
    readable.length ? soft(db.exerciseLog.findMany({
      where: logWhere, orderBy: { createdAt: 'desc' }, take: 2000,
      select: { createdAt: true, clientSession: { select: { clientId: true } }, sessionExercise: { select: { exercise: { select: { name: true } } } }, setLogs: { select: { reps: true, weightKg: true, rir: true } } },
    }), []) : [],
    cameraIds.length ? soft(db.workoutScan.findMany({ where: scanWhere, orderBy: { createdAt: 'desc' }, take: 1000, select: { userId: true, metrics: true, createdAt: true } }), []) : [],
    planned.length ? soft(db.coachingProgram.findMany({ where: { coachId, isActive: true, clientId: { in: planned } }, select: { id: true, clientId: true, startDate: true, durationWeeks: true, blocks: { select: { sessions: { select: { kind: true } } } } } }), []) : [],
    planned.length ? soft(db.clientSession.findMany({ where: { program: { coachId }, clientId: { in: planned }, completedAt: { gte: new Date(t - 7 * DAY) } }, select: { clientId: true, completedAt: true } }), []) : [],
  ]);

  return signalRows(who.filter((w) => w.tests || w.sessions).map((w) => {
    const mine = programs.filter((p) => p.clientId === w.id);
    return {
      clientId: w.id, name: w.name,
      results: !w.tests ? [] : [
        ...fromCombine(combine.filter((r) => r.athleteId === w.id && (r.method === 'hand' || w.camera))),
        ...pushUpsFromLog(logs.filter((l) => l.clientSession.clientId === w.id).flatMap((l) => l.setLogs.map((s) => ({ ...s, name: l.sessionExercise.exercise.name, at: l.createdAt })))),
        ...(w.camera ? scans.filter((s) => s.userId === w.id).flatMap((s) => jumpFromAssessment(s.metrics, s.createdAt) ?? []) : []),
      ],
      plan: !w.sessions || !mine.length ? null : missedFactsFor(
        mine.map((p) => ({ startMs: p.startDate.getTime(), durationWeeks: p.durationWeeks, trainingSessions: p.blocks.flatMap((b) => b.sessions).filter((x) => x.kind !== 'recovery').length })),
        done.flatMap((s) => (s.clientId === w.id && s.completedAt ? [s.completedAt.getTime()] : [])), t),
    };
  }), now);
}
