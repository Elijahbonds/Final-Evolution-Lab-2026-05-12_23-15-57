// The reader: one person's own body results, from what is already saved (docs/PRQ-REAL-PLAN.md section 6, step 3). READS ONLY, and
// no new table. The score itself runs on the person's device (score.ts), because their sex and body weight never come here.
//
// WHO, the app's own gates, unchanged (lib/profile-v2/gate.ts profileGates):
//   · a verified adult: what they typed, their own coach log and a coach's stopwatch;
//   · and what a camera measured only with the live movement-save opt-in as well (the query carries the same gate);
//   · 13 to 17: nothing is read. Their results stay on their own device. Under 13, or no birth year: nothing at all.
//
// THE SWITCH. A server reads prq.realOn as its shipped constant, so this answers whoever asks for their OWN numbers whatever the knob
// says; at 0 no page asks. That is what lets the owner try the casual nudge in a playtest run on one phone.
//
// Every read fails soft: a pending table that is not there yet costs its rows, never the answer.
import 'server-only';
import type { Prisma } from '@/lib/generated/prisma';
import { ASSESSMENT_KIND } from '@/lib/assess/prqWrite';
import { checksFor, type RawDb } from '@/lib/coach/readiness/store';
import { combineReady } from '@/lib/combine/store';
import { athleteShots } from '@/lib/hoops-cam/coach';
import type { Zone } from '@/lib/hoops-cam/spot';
import type { Tally } from '@/lib/hoops-cam/log';
import { sessionsForUsers } from '@/lib/hoops-cam/store';
import { MIRROR_SCREEN_KIND } from '@/lib/mirror/screen';
import { profileGates, scanSaveUserWhere, type OptInRow } from '@/lib/profile-v2/gate';
import { setsFor } from '@/lib/vbt/store';
import {
  fromCombine, jumpFromAssessment, jumpFromReadiness, liftsFrom, movementFromAssessment, pushUpsFromLog, standFromScreen, unnamedEntries,
  type CombineAttempt, type Lift, type LoggedSet, type Unnamed,
} from './fromStored';
import type { MovementResult } from './movement';
import { OLD_DAYS, whoIs, type BodyPrq, type BodyResult } from './score';

const DAY = 86_400_000;
/** A year of results: enough to say what moved, and an old result still counts (marked "retest") inside it. */
export const READ_DAYS = 365;
/** Shots and dribbles, the coach view's own window. */
export const HOOPS_DAYS = 28;

/** Real basketball beside the body: makes by spot and the dribble check. Counts, never part of the overall. */
export interface HoopsFacts { days: number; total: Tally; zones: Record<Zone, Tally>; lastDay: string | null; dribble: { sessions: number; count: number; crossovers: number } | null }

export interface PrqRealData {
  who: BodyPrq['who'];
  /** The person's own birth year, for the age row. Null unless they are an adult. */
  dobYear: number | null;
  /** False: an adult who has not turned saving on, so what the camera measured stays on their phone. */
  camera: boolean;
  results: BodyResult[];
  movement: MovementResult[];
  unnamed: Unnamed[];
  lifts: Lift[];
  hoops: HoopsFacts | null;
}

/** Structural, so a test's fake fits. */
export type PrqRealDb = RawDb & {
  user: { findUnique(a: unknown): Promise<{ dobYear: number | null } | null> };
  scanSaveOptIn: { findUnique(a: unknown): Promise<OptInRow | null> };
  prqEntry: { findMany(a: unknown): Promise<Parameters<typeof unnamedEntries>[0][number][]> };
  workoutScan: { findMany(a: unknown): Promise<{ kind: string; metrics: unknown; createdAt: Date }[]> };
  exerciseLog: { findMany(a: unknown): Promise<{ createdAt: Date; sessionExercise: { exercise: { name: string } }; setLogs: { reps: number | null; weightKg: number | null; rir: number | null }[] }[]> };
};

/** Only this person's rows leave the database (the coach's report reads the whole group; this does not). */
export const COMBINE_SQL = `SELECT "eventId", "stationId", "value", "method", "recordedAt" FROM "CombineResult" WHERE "athleteId" = $1 AND "recordedAt" >= $2 ORDER BY "recordedAt" DESC LIMIT 500`;

const soft = <T>(p: Promise<T>, empty: T): Promise<T> => p.catch(() => empty);
const none = (who: BodyPrq['who']): PrqRealData => ({ who, dobYear: null, camera: false, results: [], movement: [], unnamed: [], lifts: [], hoops: null });

export async function loadPrqReal(db: PrqRealDb, userId: string, now: Date = new Date()): Promise<PrqRealData> {
  const [user, optIn] = await Promise.all([
    soft(db.user.findUnique({ where: { id: userId }, select: { dobYear: true } }), null),
    soft(db.scanSaveOptIn.findUnique({ where: { userId }, select: { scope: true, granted: true, revokedAt: true } }), null),
  ]);
  const dobYear = user?.dobYear ?? null, gates = profileGates(dobYear, optIn, now);
  if (!gates.adult) return none(whoIs(dobYear, now));

  const t = now.getTime(), since = new Date(t - READ_DAYS * DAY), lately = new Date(t - OLD_DAYS * DAY), camera = gates.canSaveScan;
  const scansWhere: Prisma.WorkoutScanWhereInput = { userId, kind: { in: [ASSESSMENT_KIND, MIRROR_SCREEN_KIND] }, createdAt: { gte: since }, user: { is: scanSaveUserWhere(now) } };
  const logWhere: Prisma.ExerciseLogWhereInput = { clientSession: { clientId: userId }, createdAt: { gte: since } };
  const [entries, logs, combine, scans, checks, tracked, hoops] = await Promise.all([
    soft(db.prqEntry.findMany({ where: { userId, source: 'manual' }, orderBy: { measuredAt: 'desc' }, take: 200, select: { attribute: true, value: true, unit: true, source: true, measuredAt: true } }), []),
    soft(db.exerciseLog.findMany({
      where: logWhere, orderBy: { createdAt: 'desc' }, take: 600,
      select: { createdAt: true, sessionExercise: { select: { exercise: { select: { name: true } } } }, setLogs: { select: { reps: true, weightKg: true, rir: true } } },
    }), []),
    soft((async () => ((await combineReady(db, t)) ? db.$queryRawUnsafe<CombineAttempt[]>(COMBINE_SQL, userId, since) : []))(), []),
    camera ? soft(db.workoutScan.findMany({ where: scansWhere, orderBy: { createdAt: 'desc' }, take: 120, select: { kind: true, metrics: true, createdAt: true } }), []) : [],
    camera ? soft(checksFor(db, userId, since, 200, t), null) : null,
    camera ? soft(setsFor(db, userId, lately, 300, t), null) : null,
    camera ? soft(sessionsForUsers(db, [userId], new Date(t - HOOPS_DAYS * DAY), t), []) : [],
  ]);

  const assessed = scans.filter((s) => s.kind === ASSESSMENT_KIND), screens = scans.filter((s) => s.kind === MIRROR_SCREEN_KIND);
  const sets: LoggedSet[] = logs.flatMap((l) => l.setLogs.map((s) => ({ ...s, name: l.sessionExercise.exercise.name, at: l.createdAt })));
  const shots = hoops.length ? athleteShots(hoops.map((h) => h.session)) : null;
  return {
    who: 'adult', dobYear, camera,
    results: [
      ...assessed.flatMap((s) => jumpFromAssessment(s.metrics, s.createdAt) ?? []),
      ...(checks ?? []).map(jumpFromReadiness),
      // a coach's stopwatch is not movement data; a camera's number needs the opt-in, today and not only the day it was saved
      ...fromCombine(combine.filter((r) => r.method === 'hand' || camera)),
      ...pushUpsFromLog(sets),
    ],
    movement: [...assessed.flatMap((s) => movementFromAssessment(s.metrics, s.createdAt)), ...screens.flatMap((s) => standFromScreen(s.metrics, s.createdAt))],
    unnamed: unnamedEntries(entries),
    lifts: liftsFrom(sets.filter((s) => new Date(s.at) >= lately), tracked ?? []),
    hoops: shots && { days: HOOPS_DAYS, total: shots.total, zones: shots.zones, lastDay: shots.lastDay, dribble: shots.dribble },
  };
}
