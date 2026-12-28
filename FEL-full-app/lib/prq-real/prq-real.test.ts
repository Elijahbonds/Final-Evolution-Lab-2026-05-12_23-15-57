// The real PRQ: the curve, the units, the tables, who gets what, and one made-up adult worked through.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RATING_MAX, pctFromZ, ratingFromZ } from './curve';
import { TESTS, TEST_IDS, inTestUnit, type TestId } from './tests';
import { MIN_BAND, NORM_TABLES, NO_TABLE, SOURCES, compare } from './norms';
import { checkPoints, gradeAnkleCm, gradeHipRotation, gradeTrunkRotation, type MovementResult } from './movement';
import { bodyPrq, readings, settle, standingWords, whoIs, type BodyResult } from './score';

const NOW = new Date('2026-12-27T12:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const res = (test: TestId, value: number, unit: string, d = 1, more: Partial<BodyResult> = {}): BodyResult => ({ test, value, unit, how: 'coach', at: daysAgo(d), ...more });
const row = (p: ReturnType<typeof bodyPrq>, id: string) => p.ratings.find((r) => r.id === id)!;
const man34 = { dobYear: 1992, sex: 'male' as const };

describe('the curve', () => {
  it('the middle is 75, the ends are 60 and 99, and 99 is only the top 1 %', () => {
    expect(ratingFromZ(0)).toBe(75);
    expect([ratingFromZ(-9), ratingFromZ(9)]).toEqual([60, 99]);
    expect(ratingFromZ(2.32)).toBe(98);
    expect(ratingFromZ(2.326)).toBe(RATING_MAX);
    expect(pctFromZ(2.326)).toBeCloseTo(99, 1);
  });
  it('the anchors in the plan', () => {
    const at = (z: number) => [Math.round(pctFromZ(z)), ratingFromZ(z)];
    expect([-1.2816, -0.6745, 0, 0.6745, 1, 1.2816, 1.6449].map(at)).toEqual([[10, 67], [25, 71], [50, 75], [75, 82], [84, 85], [90, 88], [95, 92]]);
  });
  it('never falls as the result gets better, and refuses what is not a number', () => {
    let last = 0;
    for (let z = -4; z <= 4; z += 0.01) { const r = ratingFromZ(z); expect(r).toBeGreaterThanOrEqual(last); last = r; }
    expect(() => ratingFromZ(NaN)).toThrow();
  });
});

describe('units', () => {
  it('225 lbs is 102 kg, never 225 points; 4.80 s is a sprint, never 4.8 points', () => {
    expect(inTestUnit('grip', 225, 'lbs')).toBeCloseTo(102.06, 2);
    expect(inTestUnit('sprint40yd', 4.8, 'sec')).toBe(4.8);
    for (const u of ['score', 'mph', 'watts', '', 'constructor']) expect(inTestUnit('sprint40yd', 4.8, u)).toBeNull();
    expect(inTestUnit('grip', 45, 'sec')).toBeNull();
    expect(inTestUnit('cmjHips', 14, 'in')).toBeCloseTo(35.56, 2);
  });
  it('a value the test cannot give is refused', () => {
    expect(inTestUnit('sprint40yd', 48, 's')).toBeNull();
    expect(inTestUnit('cmjHips', 225, 'cm')).toBeNull();
    expect(inTestUnit('cmjHips', NaN, 'cm')).toBeNull();
  });
  it('slower is lower', () => {
    const walk = (s: number) => bodyPrq(man34, [res('walk1500', s, 's')], [], NOW).ratings.find((r) => r.id === 'endurance')!.rating!;
    expect(walk(600)).toBeGreaterThan(walk(702));
    expect(walk(702)).toBeGreaterThan(walk(800));
  });
});

describe('the tables', () => {
  it('every row is a printed row: a sex, a band, a real count and a spread, with a source and a licence', () => {
    for (const t of NORM_TABLES) {
      const s = SOURCES[t.source];
      for (const f of [s.title, s.who, s.sample, s.licence, s.url, t.measured, t.gap]) expect(f.length).toBeGreaterThan(5);
      for (const r of t.rows) {
        expect(r.lo <= r.hi && r.lo >= 19 && r.n > 0 && r.sd > 0 && r.mean > 0, `${t.test} ${r.sex} ${r.lo}`).toBe(true);
        expect(inTestUnit(t.test, r.mean, TESTS[t.test].unit), `${t.test} ${r.sex} ${r.lo}`).toBe(r.mean);
      }
      const keys = t.rows.flatMap((r) => Array.from({ length: r.hi - r.lo + 1 }, (_, i) => r.sex + (r.lo + i)));
      expect(new Set(keys).size, `${t.test}: two rows for one age`).toBe(keys.length);
    }
  });
  it('spot checks against the printed tables', () => {
    const find = (test: TestId, sex: string, lo: number) => { const r = NORM_TABLES.find((t) => t.test === test)!.rows.find((x) => x.sex === sex && x.lo === lo)!; return [r.n, r.mean, r.sd]; };
    expect(find('sideStep', 'female', 30)).toEqual([813, 43.69, 6.63]);
    expect(find('shuttle20m', 'male', 45)).toEqual([944, 47.44, 21.91]);
    expect(find('longJump', 'male', 20)).toEqual([1005, 224.7, 25.7]);
    expect(find('cmjHips', 'female', 51)).toEqual([502, 18.7, 3.9]);
  });
  it('the row is your age and your sex: the same jump reads higher at 45 than at 28, and higher for a woman than a man', () => {
    const z = (age: number, sex: 'male' | 'female') => compare('cmjHips', 30, { age, sex })!.z;
    expect(z(45, 'male')).toBeGreaterThan(z(28, 'male'));
    expect(z(28, 'female')).toBeGreaterThan(z(28, 'male'));
  });
  it('no sex given: the middle of the two tables, and it says so', () => {
    const [m, f, x] = [compare('sideStep', 50, { age: 34, sex: 'male' })!, compare('sideStep', 50, { age: 34, sex: 'female' })!, compare('sideStep', 50, { age: 34, sex: null })!];
    expect(x.z).toBeCloseTo((m.z + f.z) / 2, 10);
    expect(x.against).toBe('middle');
    expect(compare('walk1500', 700, { age: 34, sex: null }), 'one sex only: no middle').toBeNull();
  });
  it('a thin band and an age outside the tables give no number: nothing is borrowed from the next band', () => {
    expect(compare('cmjHips', 26, { age: 53, sex: 'male' }), `10 men, under ${MIN_BAND}`).toBeNull();
    expect(compare('cmjHips', 35, { age: 19, sex: 'male' }), 'the 16 to 20 band is junior athletes').toBeNull();
    expect(compare('sideStep', 40, { age: 70, sex: 'male' })).toBeNull();
  });
  it('every test has a table or a reason it has none, never both', () => {
    for (const id of TEST_IDS) expect(NORM_TABLES.some((t) => t.test === id), id).toBe(!NO_TABLE[id]);
  });
});

describe('the score', () => {
  it('no table, no number: the result is shown and stays out of the overall', () => {
    const p = bodyPrq(man34, [res('sprint40yd', 4.8, 's'), res('tDrill', 10.4, 's'), res('pushUps', 40, 'reps')], [], NOW);
    for (const id of ['speed', 'agility', 'strength']) expect([row(p, id).state, row(p, id).rating], id).toEqual(['noComparison', null]);
    expect(row(p, 'speed').tests[0].counted.v).toBe(4.8);
    expect([p.rated, p.overall]).toEqual([0, null]);
  });
  it('one made-up adult, 34, a man: worked through (docs/PRQ-REAL-PLAN.md)', () => {
    const p = bodyPrq(man34, [
      res('cmjHips', 38, 'cm', 1, { how: 'camera', clean: true }), res('sprint40yd', 5.3, 's'), res('tDrill', 11.2, 's'),
      res('sideStep', 56, 'points'), res('sitUps', 25, 'reps', 1, { how: 'self' }), res('shuttle20m', 60, 'laps'),
    ], [
      { check: 'singleLeg', left: 'meets', right: 'borderline', how: 'coach', at: daysAgo(2) },
      { check: 'landing', both: 'meets', how: 'coach', at: daysAgo(2) },
      { check: 'ankle', left: 'meets', right: 'meets', how: 'coach', at: daysAgo(2) },
    ], NOW);
    expect(p.ratings.map((r) => [r.id, r.rating])).toEqual([['jump', 82], ['speed', null], ['agility', 79], ['strength', 72], ['endurance', 74], ['movement', 80]]);
    expect(row(p, 'agility').tests.map((t) => t.test), 'the T-Drill is kept beside it').toEqual(['sideStep', 'tDrill']);
    expect([p.overall, p.label]).toEqual([77, '5 of 6 rated']);
    expect(row(p, 'jump').tests[0].counted.mark).toBe(true);
    expect(row(p, 'movement').basis).toBe('coachStandard');
  });
  it('the best is rated and the session average is kept beside it', () => {
    const j = row(bodyPrq(man34, [res('cmjHips', 38, 'cm', 1, { avg: 36.4 })], [], NOW), 'jump');
    expect([j.rating, j.tests[0].counted.v, j.tests[0].counted.avg]).toEqual([82, 38, 36.4]);
    expect(row(bodyPrq(man34, [res('cmjHips', 38, 'cm')], [], NOW), 'jump').tests[0].counted.avg).toBeNull();
  });
  it('a rating names its test; Strength from grip or sit-ups keeps push-ups and calf raises beside it with no number', () => {
    const p = bodyPrq(man34, [res('grip', 48, 'kg'), res('sitUps', 25, 'reps'), res('pushUps', 40, 'reps'), res('calfRaise', 26, 'reps')], [], NOW);
    expect(row(p, 'strength').title).toBe('Strength, from grip');
    expect(row(p, 'strength').tests.map((t) => [t.test, t.rating === null])).toEqual([['grip', false], ['sitUps', false], ['pushUps', true], ['calfRaise', true]]);
    expect(row(bodyPrq(man34, [res('sitUps', 25, 'reps')], [], NOW), 'strength').title).toBe('Strength, from sit-ups, core only');
    expect(row(bodyPrq(man34, [res('pushUps', 40, 'reps')], [], NOW), 'strength').title).toBe('Strength');
    for (const t of NORM_TABLES) expect(TESTS[t.test].from, t.test).toBeTruthy();
  });
  it('the words: better than people of your age and sex; Movement is the coach’s standard; no table says so', () => {
    const w = (rs: BodyResult[], sex: 'male' | null = 'male', mv: MovementResult[] = []) => bodyPrq({ dobYear: 1992, sex }, rs, mv, NOW).ratings.map(standingWords).filter(Boolean);
    expect(w([res('sideStep', 56, 'points')])).toEqual(['Better than 66 % of men 30 to 34']);
    expect(w([res('sideStep', 56, 'points')], null)[0]).toMatch(/of adults 30 to 34, the middle of men and women$/);
    expect(w([res('tDrill', 11, 's')])).toEqual(['No comparison yet']);
    const ok = (check: MovementResult['check']): MovementResult => ({ check, both: 'meets', left: 'meets', right: 'meets', how: 'coach', at: daysAgo(1) });
    expect(w([], 'male', [ok('singleLeg'), ok('landing'), ok('ankle')])).toEqual(['Coach’s standard']);
  });
  it('under 3 ratings: no overall, and the next test to take', () => {
    const p = bodyPrq(man34, [res('cmjHips', 38, 'cm'), res('sideStep', 56, 'points')], [], NOW);
    expect([p.overall, p.label, p.next]).toEqual([null, '2 of 6 rated', { rating: 'strength', test: 'sitUps' }]);
    expect(bodyPrq({ dobYear: 2006, sex: 'female' }, [], [], NOW).next, 'age 20 has no hands-on-hips row').toEqual({ rating: 'jump', test: 'longJump' });
  });
  it('games and seeds have no way in', () => {
    const game = ['drillResult', 'game', 'manual', 'seed'].map((how) => ({ ...res('sideStep', 90, 'points'), how }) as unknown as BodyResult);
    expect(readings([...game, res('sideStep', 63, 'score')], NOW)).toEqual([]);
    for (const f of readdirSync('lib/prq-real').filter((x) => x.endsWith('.ts') && !x.endsWith('.test.ts'))) {
      expect(readFileSync(`lib/prq-real/${f}`, 'utf8'), f).not.toMatch(/randAttr|profile-service|prq-entries|Math\.random/);
    }
  });
  it('a future date and a broken date are dropped', () => {
    expect(readings([res('sideStep', 50, 'points', -2), { ...res('sideStep', 50, 'points'), at: 'soon' }], NOW)).toEqual([]);
  });
});

describe('a rating moves only when the change is real', () => {
  const s = (...r: BodyResult[]) => settle(readings(r, NOW))!;
  it('inside both errors it holds; past them it moves, either way', () => {
    expect(s(res('cmjHips', 30, 'cm', 20), res('cmjHips', 32, 'cm', 2))).toMatchObject({ counted: { v: 30 }, latest: { v: 32 }, moved: null });
    expect(s(res('cmjHips', 30, 'cm', 20), res('cmjHips', 36, 'cm', 2))).toMatchObject({ counted: { v: 36 }, moved: { from: 30, to: 36, better: true } });
    expect(s(res('tDrill', 12, 's', 20), res('tDrill', 10.9, 's', 2)).moved!.better, 'faster is better').toBe(true);
  });
  it('one bad day moves nothing; a lower month does', () => {
    expect(s(res('cmjHips', 36, 'cm', 20), res('cmjHips', 28, 'cm', 2)).counted.v).toBe(36);
    expect(s(res('cmjHips', 36, 'cm', 60), res('cmjHips', 28, 'cm', 2))).toMatchObject({ counted: { v: 28 }, moved: { better: false } });
  });
  it('the first day counts its best try, and a result’s own error is used when it has one', () => {
    expect(s(res('cmjHips', 30, 'cm', 2), res('cmjHips', 31, 'cm', 2)).counted.v).toBe(31);
    expect(s(res('cmjHips', 30, 'cm', 20, { te: 0.5 }), res('cmjHips', 32, 'cm', 2, { te: 0.5 })).counted.v).toBe(32);
  });
  it('due after the program’s rhythm, "retest" after 56 days, and still counted', () => {
    const at = (d: number) => { const r = row(bodyPrq(man34, [res('cmjHips', 38, 'cm', d)], [], NOW), 'jump'); return [r.due, r.old, r.rating]; };
    expect([at(5), at(15), at(57)]).toEqual([[false, false, 82], [true, false, 82], [true, true, 82]]);
  });
  it('a fresh test beats an old one of the same rating', () => {
    const p = bodyPrq(man34, [res('cmjHips', 38, 'cm', 80), res('longJump', 217, 'cm', 3)], [], NOW);
    expect(row(p, 'jump').tests[0].test).toBe('longJump');
  });
});

describe('Movement is the coach’s standard', () => {
  const c = (x: Partial<MovementResult>): MovementResult => ({ check: 'singleLeg', how: 'coach', at: daysAgo(1), ...x });
  it('the weaker side counts and a gap costs more than the same grade on both sides', () => {
    expect(checkPoints(c({ left: 'meets', right: 'meets' }))).toBe(85);
    expect(checkPoints(c({ left: 'borderline', right: 'borderline' }))).toBe(75);
    expect(checkPoints(c({ left: 'meets', right: 'borderline' }))).toBe(70);
    expect(checkPoints(c({ left: 'meets', right: 'notYet' }))).toBe(60);
    expect(checkPoints(c({ check: 'trunkRotation', left: 'meets', right: 'meets', leftDeg: 60, rightDeg: 48 })), '12 degrees apart').toBe(80);
    expect(checkPoints(c({ left: 'meets' })), 'one side is half a check').toBeNull();
  });
  it('the owner’s marks', () => {
    expect([44, 45, 30, 29].map(gradeTrunkRotation)).toEqual(['borderline', 'meets', 'borderline', 'notYet']);
    expect([35, 34, 24].map(gradeHipRotation)).toEqual(['meets', 'borderline', 'notYet']);
    expect([8, 7.9].map(gradeAnkleCm)).toEqual(['meets', 'borderline']);
  });
  it('two checks are not a rating', () => {
    const p = bodyPrq(man34, [], [c({ left: 'meets', right: 'meets' }), c({ check: 'landing', both: 'meets' })], NOW);
    expect(row(p, 'movement').rating).toBeNull();
  });
});

describe('who', () => {
  it('the scan gate’s strict adult rule; 13 to 17 by birth year; nobody younger, and nobody without a year', () => {
    expect([2007, 2008, 2012, 2013, 2020, null, 1800].map((y) => whoIs(y, NOW))).toEqual(['adult', 'teen', 'teen', 'none', 'none', 'none', 'none']);
  });
  it('a teen sees their own results and nothing is rated or compared', () => {
    const p = bodyPrq({ dobYear: 2011, sex: 'male' }, [res('cmjHips', 38, 'cm')], [
      { check: 'singleLeg', left: 'meets', right: 'meets', how: 'coach', at: daysAgo(1) }, { check: 'landing', both: 'meets', how: 'coach', at: daysAgo(1) },
      { check: 'ankle', left: 'meets', right: 'meets', how: 'coach', at: daysAgo(1) }], NOW);
    expect([p.overall, p.rated, p.next, p.label]).toEqual([null, 0, null, '']);
    expect(p.ratings.every((r) => r.rating === null && r.tests.every((t) => t.comparison === null))).toBe(true);
    expect(row(p, 'jump').tests[0].counted.v).toBe(38);
    expect(p.ratings.map(standingWords).join()).not.toMatch(/better/i);
  });
  it('under 13 or no birth year: nothing at all', () => {
    expect(bodyPrq({ dobYear: null, sex: null }, [res('cmjHips', 38, 'cm')], [], NOW).ratings).toEqual([]);
  });
});
