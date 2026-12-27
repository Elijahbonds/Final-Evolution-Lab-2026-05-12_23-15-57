// The real PRQ: body results in, six ratings and an overall out (docs/PRQ-REAL-PLAN.md section 1). Pure, client-safe.
//
// Only measured or logged body results come in. A played game has no way in: there is no `how` for it, and anything that arrives
// with another `how` is dropped here as well as by the type.
import { pctFromZ, ratingFromZ } from './curve';
import { BODY_RATINGS, TESTS, inTestUnit, isTestId, testsFor, type BodyRating, type TestId } from './tests';
import { compare, type Comparison, type Sex } from './norms';
import { MIN_MOVEMENT_CHECKS, MOVEMENT_CHECKS, checkPoints, type MovementCheckId, type MovementResult } from './movement';
import { isVerifiedAdultStrict } from '../age/ageRules';

export type How = 'camera' | 'video' | 'coach' | 'self';
const HOWS: readonly How[] = ['camera', 'video', 'coach', 'self'];

export interface BodyResult {
  test: TestId;
  value: number;
  unit: string;
  how: How;
  /** ISO time it was taken. */
  at: string;
  /** This result's own error (one SD) in the test's unit, when the reader knows it. */
  te?: number;
  /** The reader's own checks passed (the jump check's verified rule). Only this earns the mark. */
  clean?: boolean;
  /** The average of that session's tries, in `unit`. The best is rated, because the studies took the best; this is shown beside it. */
  avg?: number;
}

export const HOW_WORDS: Record<How, string> = {
  camera: 'camera, estimated', video: 'video, estimated', coach: 'coach timed', self: 'you logged it',
};

/** From the jump check (`jump.realChangeZ`): a 90 % band. */
export const REAL_CHANGE_Z = 1.645;
/** PROPOSED: "best recent" is the best of the 28 days before the latest try, so one bad day moves nothing. */
export const RECENT_DAYS = 28;
/** PROPOSED (the program's rhythm): when the next try is due. */
export const RETEST_DAYS: Record<BodyRating, number> = { jump: 14, agility: 14, speed: 28, strength: 28, endurance: 28, movement: 28 };
/** PROPOSED (the program's 8 weeks; the brief said 90): older than this is marked "retest". Still shown, still counted. */
export const OLD_DAYS = 56;
export const MIN_RATINGS = 3;

const DAY = 86_400_000;

/** A result in its test's own unit, kept with what was typed. */
export interface Reading { test: TestId; v: number; te: number; at: number; raw: BodyResult; mark: boolean; avg: number | null }

/** The usable readings, oldest first. A wrong unit, an impossible value, a bad or future date or an unknown origin is dropped. */
export function readings(results: readonly BodyResult[], now: Date): Reading[] {
  const out: Reading[] = [];
  for (const r of results) {
    if (!isTestId(r.test) || !HOWS.includes(r.how)) continue;
    const v = inTestUnit(r.test, r.value, r.unit), at = Date.parse(r.at);
    if (v === null || !Number.isFinite(at) || at > now.getTime()) continue;
    const te = typeof r.te === 'number' && Number.isFinite(r.te) && r.te > 0 ? r.te : TESTS[r.test].te(v);
    out.push({ test: r.test, v, te, at, raw: r, mark: r.clean === true && (r.how === 'camera' || r.how === 'video'), avg: typeof r.avg === 'number' ? inTestUnit(r.test, r.avg, r.unit) : null });
  }
  return out.sort((a, b) => a.at - b.at);
}

export interface Settled {
  /** The result the rating stands on. */
  counted: Reading;
  /** The latest try, which may be inside the error and so not have moved anything. */
  latest: Reading;
  /** The last time the counted result moved by more than the error: the step, in the test's unit. Null when it never has. */
  moved: { from: number; to: number; better: boolean; at: number } | null;
}

/** Walk one test's readings (oldest first): the counted result changes only when the best recent one beats both errors. */
export function settle(rs: readonly Reading[]): Settled | null {
  if (!rs.length) return null;
  const sign = TESTS[rs[0].test].better === 'higher' ? 1 : -1;
  const better = (a: Reading, x: Reading) => (sign * (x.v - a.v) > 0 ? x : a);
  // the first day's best is the start
  let counted = rs.filter((x) => x.at - rs[0].at < DAY).reduce(better), moved: Settled['moved'] = null;
  rs.forEach((r, i) => {
    const best = rs.slice(0, i + 1).filter((x) => r.at - x.at <= RECENT_DAYS * DAY).reduce(better);
    if (Math.abs(best.v - counted.v) > REAL_CHANGE_Z * Math.hypot(best.te, counted.te)) {
      moved = { from: counted.v, to: best.v, better: sign * (best.v - counted.v) > 0, at: r.at };
      counted = best;
    }
  });
  return { counted, latest: rs[rs.length - 1], moved };
}

export interface TestRow extends Settled { test: TestId; comparison: (Comparison & { pct: number }) | null; rating: number | null }

export const RATING_NAME: Record<BodyRating, string> = {
  jump: 'Jump', speed: 'Speed', agility: 'Agility', strength: 'Strength', endurance: 'Endurance', movement: 'Movement',
};

export interface RatingRow {
  id: BodyRating;
  /** The name with the test it stands on: "Strength, from grip". Just the name when nothing rates it. */
  title: string;
  /** 60..99, or null: nothing taken yet, or nothing sound to compare it with. */
  rating: number | null;
  basis: 'percentile' | 'coachStandard' | null;
  state: 'rated' | 'noComparison' | 'untested';
  /** The test the rating stands on (or the first one with a result), then the others. */
  tests: TestRow[];
  checks?: { check: MovementCheckId; points: number; result: MovementResult }[];
  lastAt: number | null;
  due: boolean;
  old: boolean;
}

export type Next = { rating: BodyRating; test: TestId | null };

export interface BodyPrq {
  who: 'adult' | 'teen' | 'none';
  ratings: RatingRow[];
  overall: number | null;
  rated: number;
  label: string;
  next: Next | null;
}

export interface Person { dobYear: number | null; sex: Sex | null }

/** adult: the scan gate's strict rule. teen: 13 to 17 by birth year. A gap of exactly 13 may still be a 12-year-old: nothing. */
export function whoIs(dobYear: number | null, now: Date): BodyPrq['who'] {
  if (isVerifiedAdultStrict(dobYear, now)) return 'adult';
  const gap = dobYear === null || !Number.isInteger(dobYear) ? NaN : now.getFullYear() - dobYear;
  return gap > 13 && gap <= 18 ? 'teen' : 'none';
}

const ageOf = (lastAt: number | null, now: Date): number | null => (lastAt === null ? null : (now.getTime() - lastAt) / DAY);

function percentileRow(id: BodyRating, all: readonly Reading[], who: { age: number; sex: Sex | null } | null, now: Date): RatingRow {
  const tests = testsFor(id).flatMap((t): TestRow[] => {
    const s = settle(all.filter((r) => r.test === t.id));
    if (!s) return [];
    const c = who && compare(t.id, s.counted.v, who);
    return [{ ...s, test: t.id, comparison: c && { ...c, pct: pctFromZ(c.z) }, rating: c ? ratingFromZ(c.z) : null }];
  });
  const old = (t: TestRow) => (now.getTime() - t.latest.at) / DAY > OLD_DAYS;
  const used = tests.find((t) => t.rating !== null && !old(t)) ?? tests.find((t) => t.rating !== null) ?? tests[0];
  const lastAt = used ? used.latest.at : null, days = ageOf(lastAt, now);
  return {
    id, title: used && used.rating !== null ? `${RATING_NAME[id]}, from ${TESTS[used.test].from}` : RATING_NAME[id],
    rating: used?.rating ?? null, basis: used && used.rating !== null ? 'percentile' : null,
    state: !used ? 'untested' : used.rating === null ? 'noComparison' : 'rated',
    tests: used ? [used, ...tests.filter((t) => t !== used)] : [], lastAt,
    due: days !== null && days >= RETEST_DAYS[id], old: days !== null && days > OLD_DAYS,
  };
}

function movementRow(results: readonly MovementResult[], adult: boolean, now: Date): RatingRow {
  const latest = new Map<MovementCheckId, { points: number; result: MovementResult; at: number }>();
  for (const r of results) {
    const at = Date.parse(r.at), points = r.check in MOVEMENT_CHECKS && ['camera', 'coach', 'self'].includes(r.how) ? checkPoints(r) : null;
    if (points === null || !Number.isFinite(at) || at > now.getTime()) continue;
    const had = latest.get(r.check);
    if (!had || at >= had.at) latest.set(r.check, { points, result: r, at });
  }
  const checks = [...latest].map(([check, c]) => ({ check, points: c.points, result: c.result }));
  const lastAt = latest.size ? Math.max(...[...latest.values()].map((c) => c.at)) : null, days = ageOf(lastAt, now);
  const rating = adult && checks.length >= MIN_MOVEMENT_CHECKS ? Math.round(checks.reduce((a, c) => a + c.points, 0) / checks.length) : null;
  return {
    id: 'movement', title: RATING_NAME.movement, rating, basis: rating === null ? null : 'coachStandard',
    state: rating !== null ? 'rated' : checks.length ? 'noComparison' : 'untested', tests: [], checks, lastAt,
    due: days !== null && days >= RETEST_DAYS.movement, old: days !== null && days > OLD_DAYS,
  };
}

/** Where a rating stands, in words. Movement is always the coach's standard, never "better than": a pass mark ranks nobody. */
export function standingWords(row: RatingRow): string {
  if (row.id === 'movement') return row.rating === null ? '' : 'Coach’s standard';
  const c = row.tests[0]?.comparison;
  if (!c) return row.state === 'untested' ? '' : 'No comparison yet';
  const pct = Math.min(99, Math.max(1, Math.round(c.pct)));
  const who = c.sex === null ? 'adults' : c.sex === 'male' ? 'men' : 'women';
  return `Better than ${pct} % of ${who} ${c.lo} to ${c.hi}${c.sex === null ? ', the middle of men and women' : ''}`;
}

/** The next test to take: the first rating without a number whose test has a comparison for this person, else Movement. */
function nextTest(rows: readonly RatingRow[], who: { age: number; sex: Sex | null }): Next | null {
  for (const r of rows) {
    if (r.rating !== null) continue;
    if (r.id === 'movement') return { rating: 'movement', test: null };
    const t = testsFor(r.id).filter((x) => x.id !== 'grip').find((x) => compare(x.id, 1, who));   // grip needs a meter: never the one we send you to
    if (t) return { rating: r.id, test: t.id };
  }
  return null;
}

export function bodyPrq(person: Person, results: readonly BodyResult[], movement: readonly MovementResult[], now: Date = new Date()): BodyPrq {
  const who = whoIs(person.dobYear, now), adult = who === 'adult';
  if (who === 'none') return { who, ratings: [], overall: null, rated: 0, label: '', next: null };
  // a birth year only: the age is the year gap, which can be one high until the birthday
  const cmp = adult ? { age: now.getFullYear() - person.dobYear!, sex: person.sex } : null;
  const all = readings(results, now);   // nobody under 18 is compared or rated: cmp is null
  const ratings = BODY_RATINGS.map((id) => (id === 'movement' ? movementRow(movement, adult, now) : percentileRow(id, all, cmp, now)));
  const nums = ratings.flatMap((r) => (r.rating === null ? [] : [r.rating]));
  return {
    who, ratings, rated: nums.length,
    overall: nums.length >= MIN_RATINGS ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null,
    label: !adult ? '' : nums.length === BODY_RATINGS.length ? 'All 6 rated' : `${nums.length} of 6 rated`,
    next: cmp && nextTest(ratings, cmp),
  };
}
