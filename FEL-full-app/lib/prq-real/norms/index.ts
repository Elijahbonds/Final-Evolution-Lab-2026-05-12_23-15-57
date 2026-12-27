// The comparison tables, one per test, and the look-up. Pure.
import { TESTS, type TestId } from '../tests';
import { SOURCES, type NormRow, type NormTable, type Sex, type SourceId } from './types';
import { FINLAND_CMJ } from './finland2026';
import { JAPAN_GRIP, JAPAN_LONGJUMP, JAPAN_SHUTTLE20M, JAPAN_SIDESTEP, JAPAN_SITUPS, JAPAN_WALK1000, JAPAN_WALK1500 } from './japan2025';

export { SOURCES };
export type { NormRow, NormTable, Sex, SourceId };

/** assumption: a band with fewer people than this is not a comparison (30, a common floor for a mean and a spread). */
export const MIN_BAND = 30;

export const NORM_TABLES: readonly NormTable[] = [
  FINLAND_CMJ, JAPAN_LONGJUMP, JAPAN_SIDESTEP, JAPAN_GRIP, JAPAN_SITUPS, JAPAN_SHUTTLE20M, JAPAN_WALK1500, JAPAN_WALK1000,
];

/** Tests with a result on screen and no sound adult table, and why. The screen says "no comparison yet". */
export const NO_TABLE: Partial<Record<TestId, string>> = {
  verticalArms: 'The national tables we found could not be opened, or do not say how the arms were used.',
  approachJump: 'No adult table by age and sex was found.',
  sprint10yd: 'Only athletes’ tables were found.', sprint20yd: 'Only athletes’ tables were found.', sprint40yd: 'Only athletes’ tables were found.',
  sprint10m: 'Only athletes’ tables were found.', sprint20m: 'Only athletes’ tables were found.', sprint30m: 'Only athletes’ tables were found.',
  tDrill: 'The published study is college age only and its table could not be opened.',
  proAgility: 'Only athletes’ tables were found.',
  pushUps: 'The one open table has 11 to 24 people a band.',
  calfRaise: 'The one adult study (566 people) could not be opened beyond its summary.',
  liftRatio: 'Only competitive lifters’ tables were found.',
  run1p5mi: 'No open table with its sample was found.', run12min: 'No open table with its sample was found.',
  dropOff: 'Our own test. Nobody has published it.',
};

const rowFor = (t: NormTable, sex: Sex, age: number): NormRow | null =>
  t.rows.find((r) => r.sex === sex && age >= r.lo && age <= r.hi && r.n >= MIN_BAND) ?? null;

export interface Comparison { z: number; source: SourceId; lo: number; hi: number; n: number; against: 'yourSex' | 'middle'; mean: number }

/** How a value compares with adults of this age and sex. Sex null: the middle of the two tables. Null: no sound row, so no number. */
export function compare(test: TestId, value: number, who: { age: number; sex: Sex | null }): Comparison | null {
  const t = NORM_TABLES.find((x) => x.test === test);
  if (!t) return null;
  const sign = TESTS[test].better === 'higher' ? 1 : -1;
  const z = (r: NormRow) => (sign * (value - r.mean)) / r.sd;
  if (who.sex) {
    const r = rowFor(t, who.sex, who.age);
    return r && { z: z(r), source: t.source, lo: r.lo, hi: r.hi, n: r.n, against: 'yourSex', mean: r.mean };
  }
  const m = rowFor(t, 'male', who.age), f = rowFor(t, 'female', who.age);
  if (!m || !f) return null;
  return { z: (z(m) + z(f)) / 2, source: t.source, lo: Math.max(m.lo, f.lo), hi: Math.min(m.hi, f.hi), n: m.n + f.n, against: 'middle', mean: (m.mean + f.mean) / 2 };
}
