// What the app has already saved, read as body results for the real PRQ (docs/PRQ-REAL-PLAN.md section 6, step 3). Pure.
//
// A row comes in only when it says WHICH test it was. Left out on purpose:
//   · every 'drillResult' and 'camera' PrqEntry: a game's copy of the seeded profile, or a score made from a jump read below
//   · a jump made in a game, a dunk or a Prove It rep (WorkoutScan 'jump', 'dunk', 'prove_it', 'rescreen'): arms free or unknown
//   · an old typed entry: it has a unit and no test ("4.8 sec" of what?), so it is handed back as "add the test's name"
import type { RecordSide, RecordTest } from '@/lib/assess/prqWrite';
import type { T5Extra } from '@/lib/assess/scoring';
import { bestJumpRecord } from '@/lib/jump/seam';
import { sessionStats } from '@/lib/jump/session';
import { isServerGradedScreen, readStoredScreen } from '@/lib/mirror/screenStore';
import type { StoredCheck } from '@/lib/coach/readiness/store';
import type { KeptSet } from '@/lib/vbt/sets';
import { LIFTS } from '@/lib/vbt/lifts';
import type { Grade, MovementCheckId, MovementResult } from './movement';
import type { BodyResult, How } from './score';
import { TESTS, type BodyRating, type TestId } from './tests';

const iso = (d: Date | string): string => (d instanceof Date ? d.toISOString() : d);
const testsOf = (metrics: unknown): RecordTest[] => {
  const t = (metrics as { tests?: unknown } | null)?.tests;
  return Array.isArray(t) ? t.filter((x): x is RecordTest => !!x && typeof x === 'object' && (x as RecordTest).status === 'scored') : [];
};

/** The Quick Screen's jump (T5, hands on hips): the best is rated, the average of its counted jumps goes beside it. */
export function jumpFromAssessment(metrics: unknown, at: Date | string): BodyResult | null {
  const t5 = testsOf(metrics).find((t) => t.id === 'T5')?.t5;
  if (!t5 || !Array.isArray(t5.jumps)) return null;
  // its own copy: sessionStats marks a trial far above the others as an outlier, which must also cost it the clean mark
  const read = structuredClone(t5) as unknown as T5Extra;
  const s = sessionStats(read.jumps.filter((j) => j.valid));
  const best = bestJumpRecord(read, { source: 'live' });
  if (!best || s.meanCm === null || s.typicalErrorCm === null) return null;
  return { test: 'cmjHips', value: best.heightCm, unit: 'cm', how: 'camera', at: iso(at), avg: s.meanCm, te: s.typicalErrorCm, clean: best.verified };
}

const SCREEN_CHECKS = [['T1', 'overheadSquat'], ['T2', 'ankle'], ['T3', 'singleLegSquat']] as const satisfies readonly (readonly [string, MovementCheckId])[];
/** The Quick Screen's own 0 to 3 as the coach's three steps. A side without enough clean reps is not graded at all. */
const gradeOfSide = (s: RecordSide | undefined): Grade | undefined =>
  (!s || !s.complete || s.score03 === null ? undefined : s.score03 === 3 ? 'meets' : s.score03 === 2 ? 'borderline' : 'notYet');

export function movementFromAssessment(metrics: unknown, at: Date | string): MovementResult[] {
  const tests = testsOf(metrics);
  return SCREEN_CHECKS.flatMap(([id, check]): MovementResult[] => {
    const sides = tests.find((t) => t.id === id)?.sides;
    if (!sides) return [];
    const both = gradeOfSide(sides.both), left = gradeOfSide(sides.left), right = gradeOfSide(sides.right);
    if (!both && !(left && right)) return [];
    // the ankle test reads the shin's angle: 10 degrees apart is a gap even inside one grade
    const deg = check === 'ankle' && sides.left?.metrics.tibia != null && sides.right?.metrics.tibia != null
      ? { leftDeg: sides.left.metrics.tibia, rightDeg: sides.right.metrics.tibia } : {};
    return [{ check, at: iso(at), how: 'camera', ...(both ? { both } : { left, right }), ...deg }];
  });
}

const STAND: Record<string, Grade> = { stable: 'meets', borderline: 'borderline', fail: 'notYet' };
/** The posture screen's one-leg stand, 30 s a side, only when the server graded it. Its posture checks are never scored. */
export function standFromScreen(metrics: unknown, at: Date | string): MovementResult[] {
  if (!isServerGradedScreen(metrics)) return [];
  const legs = (readStoredScreen(metrics)?.results ?? []).filter((r) => r.checkId === 'singleLeg');
  const of = (side: 'left' | 'right') => STAND[legs.find((r) => r.side === side)?.grade ?? ''];
  const left = of('left'), right = of('right');
  return left && right ? [{ check: 'singleLeg', at: iso(at), how: 'camera', left, right }] : [];
}

/** The daily jump check: hands on hips too, three jumps, with its own error. */
export const jumpFromReadiness = (c: Pick<StoredCheck, 'bestCm' | 'meanCm' | 'teCm' | 'createdAt'>): BodyResult =>
  ({ test: 'cmjHips', value: c.bestCm, unit: 'cm', how: 'camera', at: c.createdAt, avg: c.meanCm, te: c.teCm });

const STATION: Record<string, TestId> = {
  'cmj:standing': 'cmjHips', 'approach:approach': 'approachJump', 'agility:pro-agility': 'proAgility',
  'sprint:10yd': 'sprint10yd', 'sprint:20yd': 'sprint20yd', 'sprint:40yd': 'sprint40yd', 'sprint:10m': 'sprint10m', 'sprint:20m': 'sprint20m', 'sprint:30m': 'sprint30m',
};
const METHOD: Record<string, How> = { hand: 'coach', camera: 'camera', video: 'video' };
export interface CombineAttempt { eventId: string; stationId: string; value: number | null; method: string; recordedAt: Date | string }

/** A coach's combine: one result a station and method, the best attempt, with the average beside it. Timed by hand = coach timed. */
export function fromCombine(rows: readonly CombineAttempt[]): BodyResult[] {
  const by = new Map<string, { test: TestId; how: How; at: string; vs: number[] }>();
  for (const r of rows) {
    const test = STATION[r.stationId], how = METHOD[r.method];
    if (!test || !how || r.value === null || !Number.isFinite(r.value)) continue;
    const key = `${r.eventId}|${r.stationId}|${how}`, had = by.get(key);
    if (had) had.vs.push(r.value); else by.set(key, { test, how, at: iso(r.recordedAt), vs: [r.value] });
  }
  return [...by.values()].map(({ test, how, at, vs }) => ({
    test, how, at, unit: TESTS[test].unit, value: TESTS[test].better === 'higher' ? Math.max(...vs) : Math.min(...vs),
    ...(vs.length > 1 ? { avg: vs.reduce((a, b) => a + b, 0) / vs.length } : {}),
  }));
}

/** An old typed number that cannot be rated, because nothing says which test it was. */
export interface Unnamed { rating: BodyRating; value: number; unit: string; at: string }
const ATTR: Record<string, BodyRating> = { strength: 'strength', speed: 'speed', endurance: 'endurance', agility: 'agility', power: 'jump', flexibility: 'movement' };

/** The latest typed number of each kind, for "add the test's name". A typed "score" is no result at all; games and seeds are not typed. */
export function unnamedEntries(rows: readonly { attribute: string; value: number; unit: string; source: string; measuredAt: Date | string }[]): Unnamed[] {
  const out = new Map<BodyRating, Unnamed>();
  for (const r of rows) {
    const rating = ATTR[r.attribute];
    if (r.source !== 'manual' || !rating || r.unit === 'score') continue;
    const at = iso(r.measuredAt), had = out.get(rating);
    if (!had || at > had.at) out.set(rating, { rating, value: r.value, unit: r.unit, at });
  }
  return [...out.values()];
}

/** The heaviest set of one lift. Shown against body weight, which stays on the device, and never rated: "no comparison yet". */
export interface Lift { lift: 'squat' | 'bench' | 'deadlift'; name: string; kg: number; reps: number; how: 'camera' | 'self'; at: string }
const LIFT_NAMES: readonly (readonly [Lift['lift'], RegExp])[] = [
  ['squat', /^(barbell )?(back |front )?squats?$/i], ['bench', /^(barbell )?bench( press)?$/i], ['deadlift', /^(barbell |conventional |sumo )?deadlifts?$/i],
];
const PUSH_UP = /^push[- ]?ups?$/i;

export interface LoggedSet { name: string; at: Date | string; reps: number | null; weightKg: number | null; rir: number | null }

/** Push-ups from the coach log: only a set taken until nothing was left (0 reps in reserve) is a test; 3 sets of 10 is not. */
export const pushUpsFromLog = (sets: readonly LoggedSet[]): BodyResult[] => sets.flatMap((s): BodyResult[] =>
  (PUSH_UP.test(s.name.trim()) && s.rir === 0 && !s.weightKg && s.reps ? [{ test: 'pushUps', value: s.reps, unit: 'reps', how: 'self', at: iso(s.at) }] : []));

export function liftsFrom(sets: readonly LoggedSet[], tracked: readonly Pick<KeptSet, 'lift' | 'loadKg' | 'reps' | 'at'>[]): Lift[] {
  const all = [
    ...sets.map((s) => ({ name: s.name.trim(), kg: s.weightKg, reps: s.reps, how: 'self' as const, at: iso(s.at) })),
    ...tracked.map((s) => ({ name: LIFTS[s.lift].name, kg: s.loadKg, reps: s.reps, how: 'camera' as const, at: new Date(s.at).toISOString() })),
  ];
  return LIFT_NAMES.flatMap(([lift, re]) => {
    const mine = all.flatMap((s) => (re.test(s.name) && s.kg && s.kg > 0 && s.reps && s.reps > 0 ? [{ lift, ...s, kg: s.kg, reps: s.reps }] : []));
    return mine.length ? [mine.reduce((a, b) => (b.kg > a.kg || (b.kg === a.kg && b.reps > a.reps) ? b : a))] : [];
  });
}

/** "1.4": the load as a share of body weight, on the device that knows it. Null without a body weight that makes sense. */
export const timesBody = (l: Pick<Lift, 'kg'>, bodyKg: number | null): number | null =>
  (bodyKg !== null && bodyKg >= 30 && bodyKg <= 300 ? Math.round((l.kg / bodyKg) * 10) / 10 : null);
