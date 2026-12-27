// lib/age/ageOn.test.ts — the one age rule (owner, 2026-12-26: "Ask for full date of birth").
//
// TWO THINGS ARE PROVED HERE.
//   1. BIT FOR BIT. `referenceStrict` is a frozen copy of lib/age/ageRules.ts isVerifiedAdultStrict as it stood before it
//      read its answer from ageOn. For a year alone, isAdultOn and today's isVerifiedAdultStrict return exactly what the
//      copy returns: every year from 1850 to 2110 against every day of four years, and every odd input.
//   2. THE FULL DATE. Birthdays, 29 February, the turn of the year and time zones, as tables. isAdultOn agrees with the
//      existing full-date rule (ageRules.isAdult18) on every day of a long sweep.
import { afterEach, describe, expect, it } from 'vitest';
import { ADULT_AGE, ageOn, earliestTodayOnEarth, isAdultOn, isYearOnly } from './ageOn';
import { isAdult18, isVerifiedAdultStrict } from './ageRules';

/** Frozen copy: isVerifiedAdultStrict before 2026-12-26. Do not edit it to make a test pass. */
function referenceStrict(dobYear: number | null | undefined, now: Date): boolean {
  const EARLIEST_BIRTH_YEAR = 1900;
  if (typeof dobYear !== 'number' || !Number.isInteger(dobYear)) return false;
  const thisYear = now.getFullYear();
  if (dobYear < EARLIEST_BIRTH_YEAR || dobYear > thisYear) return false;
  return thisYear - dobYear > 18;
}

const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0);
const TZ0 = process.env.TZ;
afterEach(() => { if (TZ0 === undefined) delete process.env.TZ; else process.env.TZ = TZ0; });

describe('a year alone: bit for bit the rule that was there', () => {
  it('every year 1850 to 2110, on every day of 2026, 2027, 2028 and 2044', () => {
    let checked = 0;
    for (const year of [2026, 2027, 2028, 2044]) {
      for (let day = 0; day < 366; day++) {
        const now = new Date(year, 0, 1 + day, 9, 30);
        for (let born = 1850; born <= 2110; born++) {
          const want = referenceStrict(born, now);
          if (isAdultOn(now, born) !== want || isVerifiedAdultStrict(born, now) !== want) {
            throw new Error(`differs: born ${born} on ${now.toISOString()}`);
          }
          checked++;
        }
      }
    }
    expect(checked).toBe(4 * 366 * 261);
  });

  it('the first and last minute of a year, on the local clock', () => {
    for (const now of [new Date(2026, 11, 31, 23, 59, 59), new Date(2027, 0, 1, 0, 0, 0)]) {
      for (let born = 1990; born <= 2027; born++) {
        expect(isAdultOn(now, born), `${born} ${now}`).toBe(referenceStrict(born, now));
        expect(isVerifiedAdultStrict(born, now)).toBe(referenceStrict(born, now));
      }
    }
  });

  it('every odd input answers what it answered', () => {
    const now = local(2026, 12, 26);
    const odd: unknown[] = [
      null, undefined, NaN, Infinity, -Infinity, 0, -1, 1899, 1900, 1900.5, 2007.5, 2026, 2027, 99999,
      '2000', '2000-01-01', '', true, false, {}, [], [2000], new Date(2000, 0, 1), { year: 2000, month: 1, day: 1 },
    ];
    for (const v of odd) {
      const want = referenceStrict(v as number, now);
      expect(isVerifiedAdultStrict(v as number, now), String(v)).toBe(want);
      // isAdultOn reads a string or a date as a FULL date, so only numbers and blanks are compared with the year rule.
      if (typeof v === 'number' || v == null) expect(isAdultOn(now, v as number), String(v)).toBe(want);
    }
  });

  it('a clock that is not a date answers false, as before', () => {
    const bad = new Date(NaN);
    expect(referenceStrict(1990, bad)).toBe(false);
    expect(isVerifiedAdultStrict(1990, bad)).toBe(false);
    expect(isAdultOn(bad, 1990)).toBe(false);
    expect(ageOn(bad, '1990-01-01')).toBeNull();
  });

  it('the strict reading: the youngest the person can be', () => {
    const on = { year: 2026, month: 12, day: 26 };
    expect(ageOn(on, 2008)).toBe(17); // turns 18 some time in 2026; may still be 17
    expect(ageOn(on, 2007)).toBe(18); // certain to be 18
    expect(isAdultOn(on, 2008)).toBe(false);
    expect(isAdultOn(on, 2007)).toBe(true);
    expect(ageOn(on, 2026)).toBe(0);
    expect(ageOn(on, 2027)).toBeNull();
    expect(ageOn(on, 1899)).toBeNull();
    expect(isYearOnly(2008)).toBe(true);
    expect(isYearOnly('2008-05-01')).toBe(false);
    expect(ADULT_AGE).toBe(18);
  });

  it('a year alone is never older than the same person with a full date', () => {
    for (let born = 1990; born <= 2026; born++) {
      for (const [m, d] of [[1, 1], [6, 15], [12, 31]] as const) {
        for (const on of [{ year: 2026, month: 1, day: 1 }, { year: 2026, month: 12, day: 31 }, { year: 2030, month: 6, day: 15 }]) {
          const exact = ageOn(on, { year: born, month: m, day: d });
          const strict = ageOn(on, born);
          if (exact !== null && strict !== null) expect(strict).toBeLessThanOrEqual(exact);
        }
      }
    }
  });
});

describe('a full date: birthdays', () => {
  const rows: [string, string, { year: number; month: number; day: number }, number | null][] = [
    ['the day before the 18th birthday', '2008-12-27', { year: 2026, month: 12, day: 26 }, 17],
    ['the 18th birthday itself', '2008-12-26', { year: 2026, month: 12, day: 26 }, 18],
    ['the day after', '2008-12-25', { year: 2026, month: 12, day: 26 }, 18],
    ['born 1 January, checked 1 January', '2009-01-01', { year: 2027, month: 1, day: 1 }, 18],
    ['born 1 January, checked 31 December before', '2009-01-01', { year: 2026, month: 12, day: 31 }, 17],
    ['born 31 December, checked 30 December', '2008-12-31', { year: 2026, month: 12, day: 30 }, 17],
    ['born 31 December, checked 31 December', '2008-12-31', { year: 2026, month: 12, day: 31 }, 18],
    ['the 13th birthday', '2013-12-26', { year: 2026, month: 12, day: 26 }, 13],
    ['the day before the 13th', '2013-12-27', { year: 2026, month: 12, day: 26 }, 12],
    ['born today', '2026-12-26', { year: 2026, month: 12, day: 26 }, 0],
    ['born tomorrow', '2026-12-27', { year: 2026, month: 12, day: 26 }, null],
    ['a date that does not exist', '2008-02-30', { year: 2026, month: 12, day: 26 }, null],
    ['29 February in a plain year', '2007-02-29', { year: 2026, month: 12, day: 26 }, null],
    ['month 13', '2008-13-01', { year: 2026, month: 12, day: 26 }, null],
    ['before 1900', '1899-12-31', { year: 2026, month: 12, day: 26 }, null],
    ['not a date', 'yesterday', { year: 2026, month: 12, day: 26 }, null],
  ];
  it.each(rows)('%s', (_label, birth, on, age) => {
    expect(ageOn(on, birth)).toBe(age);
    expect(isAdultOn(on, birth)).toBe(age !== null && age >= 18);
  });

  it('the same answer for a string, a calendar date and a database Date', () => {
    const on = { year: 2026, month: 12, day: 26 };
    for (const [y, m, d] of [[2008, 12, 26], [2008, 12, 27], [2000, 2, 29], [1990, 1, 1]] as const) {
      const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const want = ageOn(on, s);
      expect(ageOn(on, { year: y, month: m, day: d })).toBe(want);
      expect(ageOn(on, new Date(Date.UTC(y, m - 1, d)))).toBe(want);
    }
  });
});

describe('a full date: 29 February', () => {
  // Born 2008-02-29. 2026 has no 29 February; 2028 does.
  const born = '2008-02-29';
  it.each([
    [{ year: 2026, month: 2, day: 28 }, 17],
    [{ year: 2026, month: 3, day: 1 }, 18],
    [{ year: 2028, month: 2, day: 28 }, 19],
    [{ year: 2028, month: 2, day: 29 }, 20],
    [{ year: 2028, month: 3, day: 1 }, 20],
  ])('on %o the age is %i', (on, age) => {
    expect(ageOn(on, born)).toBe(age);
  });

  it('born 2000-02-29 (a century leap year), 18 on 1 March 2018', () => {
    expect(isAdultOn({ year: 2018, month: 2, day: 28 }, '2000-02-29')).toBe(false);
    expect(isAdultOn({ year: 2018, month: 3, day: 1 }, '2000-02-29')).toBe(true);
  });

  it('1900 was not a leap year: 1900-02-29 is not a date', () => {
    expect(ageOn({ year: 2026, month: 1, day: 1 }, '1900-02-29')).toBeNull();
  });

  it('a check date that does not exist is unknown', () => {
    expect(ageOn({ year: 2026, month: 2, day: 29 }, '1990-01-01')).toBeNull();
    expect(ageOn({ year: 2026, month: 0, day: 1 }, '1990-01-01')).toBeNull();
  });
});

describe('agrees with the existing full-date rule (ageRules.isAdult18)', () => {
  it('every day from 2025 to 2029, for birthdays around the line and on 29 February', () => {
    const births = ['2007-01-01', '2007-12-31', '2008-01-01', '2008-02-28', '2008-02-29', '2008-03-01', '2008-12-26',
      '2008-12-31', '2009-01-01', '2010-02-28', '2011-02-28', '2012-02-29', '1990-06-15', '2026-12-26', '2030-01-01'];
    let checked = 0;
    for (let i = 0; i < 5 * 366; i++) {
      const now = new Date(2025, 0, 1 + i, 12);
      for (const b of births) {
        if (isAdultOn(now, b) !== isAdult18(b, now)) throw new Error(`differs: born ${b} on ${now.toISOString()}`);
        checked++;
      }
    }
    expect(checked).toBe(5 * 366 * births.length);
  });
});

describe('time zones', () => {
  // One instant: 2026-12-26T02:00:00Z. In Los Angeles it is still 25 December; in Auckland it is the afternoon of the 26th.
  const instant = new Date('2026-12-26T02:00:00Z');

  it('a Date is read on the local calendar, so the same instant is a different day in a different zone', () => {
    process.env.TZ = 'America/Los_Angeles';
    expect(isAdultOn(instant, '2008-12-26')).toBe(false); // still the 25th here
    process.env.TZ = 'Pacific/Auckland';
    expect(isAdultOn(instant, '2008-12-26')).toBe(true);
    process.env.TZ = 'UTC';
    expect(isAdultOn(instant, '2008-12-26')).toBe(true);
  });

  it('a calendar date is the same day in every zone', () => {
    for (const tz of ['America/Los_Angeles', 'Pacific/Auckland', 'UTC', 'Asia/Kolkata']) {
      process.env.TZ = tz;
      expect(isAdultOn({ year: 2026, month: 12, day: 26 }, '2008-12-26'), tz).toBe(true);
      expect(isAdultOn({ year: 2026, month: 12, day: 25 }, '2008-12-26'), tz).toBe(false);
    }
  });

  it('a database Date for a birth is read in UTC, whatever the local zone', () => {
    const stored = new Date(Date.UTC(2008, 11, 26)); // DATE '2008-12-26'
    for (const tz of ['America/Los_Angeles', 'Pacific/Auckland', 'UTC']) {
      process.env.TZ = tz;
      expect(ageOn({ year: 2026, month: 12, day: 26 }, stored), tz).toBe(18);
      expect(ageOn({ year: 2026, month: 12, day: 25 }, stored), tz).toBe(17);
    }
  });

  it('a year alone at the turn of the year follows the local year, as the old rule did', () => {
    const turn = new Date('2027-01-01T03:00:00Z'); // 2026 in Los Angeles, 2027 in UTC
    for (const tz of ['America/Los_Angeles', 'UTC', 'Pacific/Auckland']) {
      process.env.TZ = tz;
      for (let born = 2005; born <= 2010; born++) expect(isAdultOn(turn, born), `${tz} ${born}`).toBe(referenceStrict(born, turn));
    }
  });

  it('earliestTodayOnEarth is the date at UTC-12, in every local zone', () => {
    for (const tz of ['America/Los_Angeles', 'Pacific/Auckland', 'UTC']) {
      process.env.TZ = tz;
      expect(earliestTodayOnEarth(new Date('2026-12-26T11:59:59Z'))).toEqual({ year: 2026, month: 12, day: 25 });
      expect(earliestTodayOnEarth(new Date('2026-12-26T12:00:00Z'))).toEqual({ year: 2026, month: 12, day: 26 });
      expect(earliestTodayOnEarth(new Date('2027-01-01T05:00:00Z'))).toEqual({ year: 2026, month: 12, day: 31 });
    }
    expect(earliestTodayOnEarth(new Date(NaN))).toBeNull();
  });

  it('against the earliest today nobody is an adult before their birthday has started where they are', () => {
    // Born 2008-12-26. The first place on Earth reaches 26 December 2026 at 2026-12-25T10:00Z (UTC+14).
    const early = earliestTodayOnEarth(new Date('2026-12-25T10:00:00Z'))!;
    expect(isAdultOn(early, '2008-12-26')).toBe(false);
    const everywhere = earliestTodayOnEarth(new Date('2026-12-26T12:00:00Z'))!;
    expect(isAdultOn(everywhere, '2008-12-26')).toBe(true);
  });
});
