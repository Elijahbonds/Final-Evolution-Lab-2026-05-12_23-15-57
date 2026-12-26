// lib/age/ageOn.ts — one age rule for a birth YEAR or a full birth DATE (owner, 2026-12-26: "Ask for full date of birth").
//
// Pure and import-free on purpose (the same reason as lib/age/ageRules.ts: client code reaches the age rules).
//
// WHAT IT ANSWERS. `ageOn(on, birth)` is the person's age in whole years on the calendar date `on`:
//
//   · a full date of birth ('YYYY-MM-DD', a calendar date, or a Date read in UTC): the exact age. The birthday counts
//     from the day itself. Someone born on 29 February has their birthday on 1 March in a year with no 29 February.
//   · a birth YEAR alone (a number): THE STRICT READING, the youngest the person can be. They are treated as born on
//     31 December of that year, so their age is `year(on) - birthYear - 1`. In the calendar year they turn 18 that is
//     17 all year, and they are not an adult until 1 January of the next year.
//   · nothing usable (blank, a fraction, before 1900, in the future, a date that does not exist): null. An unknown age
//     is never an adult.
//
// `isAdultOn(on, birth)` is `ageOn(on, birth) >= 18`. For a year alone that is exactly `year(on) - birthYear > 18`, the
// rule lib/age/ageRules.ts isVerifiedAdultStrict has always applied; ageOn.test.ts proves the two agree for every year
// and every odd input, and isVerifiedAdultStrict now reads its answer from here.
//
// WHAT "ON" MEANS. A Date is read on the LOCAL calendar of the machine that runs the check, the clock every existing
// age rule reads (`now.getFullYear()`). Pass a calendar date to name the day yourself. `earliestTodayOnEarth` gives the
// calendar date at UTC-12, the last place on Earth to reach a new day: a check made against it never calls anyone an
// adult before their birthday has started where they are. Nothing uses it yet; which "today" the server should read is
// a question in docs/PROPOSAL-DATE-OF-BIRTH.md.

/** A calendar date. month is 1 to 12. */
export interface DayOnCalendar {
  year: number;
  month: number;
  day: number;
}

/** What a caller may hold for a birth: a year alone, a full date, or nothing. */
export type Birth = number | string | Date | DayOnCalendar | null | undefined;

/** The earliest birth year taken as real (the same floor as lib/age/ageRules.ts). */
const EARLIEST_BIRTH_YEAR = 1900;

/** The age from which a person is an adult. */
export const ADULT_AGE = 18;

const isLeapYear = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysInMonth = (y: number, m: number): number => (m === 2 ? (isLeapYear(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);
const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

function realDay(year: unknown, month: unknown, day: unknown): DayOnCalendar | null {
  if (!isInt(year) || !isInt(month) || !isInt(day)) return null;
  if (year < EARLIEST_BIRTH_YEAR || year > 9999 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

/** The day `on` names. A Date is read on the local calendar; an invalid Date or an impossible day is null. */
function dayOf(on: Date | DayOnCalendar): DayOnCalendar | null {
  if (on instanceof Date) {
    if (!Number.isFinite(on.getTime())) return null;
    return { year: on.getFullYear(), month: on.getMonth() + 1, day: on.getDate() };
  }
  if (!on || typeof on !== 'object') return null;
  if (!isInt(on.year) || !isInt(on.month) || !isInt(on.day)) return null;
  if (on.month < 1 || on.month > 12 || on.day < 1 || on.day > daysInMonth(on.year, on.month)) return null;
  return { year: on.year, month: on.month, day: on.day };
}

/** A full date of birth as a real calendar date, or null. A Date is read in UTC (how a database DATE comes back). */
function fullBirth(birth: string | Date | DayOnCalendar): DayOnCalendar | null {
  if (birth instanceof Date) {
    if (!Number.isFinite(birth.getTime())) return null;
    return realDay(birth.getUTCFullYear(), birth.getUTCMonth() + 1, birth.getUTCDate());
  }
  if (typeof birth === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth);
    return m ? realDay(Number(m[1]), Number(m[2]), Number(m[3])) : null;
  }
  if (birth && typeof birth === 'object') return realDay(birth.year, birth.month, birth.day);
  return null;
}

/** True when `birth` is a year alone, so the strict reading applies. */
export function isYearOnly(birth: Birth): birth is number {
  return typeof birth === 'number';
}

/**
 * Age in whole years on `on`, or null when it cannot be known. A year alone gives the youngest possible age (see the
 * header). Never negative: a year alone that is this year is 0.
 */
export function ageOn(on: Date | DayOnCalendar, birth: Birth): number | null {
  const today = dayOf(on);
  if (!today) return null;
  if (typeof birth === 'number') {
    if (!Number.isInteger(birth) || birth < EARLIEST_BIRTH_YEAR || birth > today.year) return null;
    return Math.max(0, today.year - birth - 1);
  }
  if (birth === null || birth === undefined) return null;
  const born = fullBirth(birth);
  if (!born) return null;
  const notBornYet = born.year > today.year
    || (born.year === today.year && (born.month > today.month || (born.month === today.month && born.day > today.day)));
  if (notBornYet) return null;
  // The birthday in the year of `on`: 29 February falls on 1 March when that year has no 29 February.
  const leapDayInPlainYear = born.month === 2 && born.day === 29 && !isLeapYear(today.year);
  const bMonth = leapDayInPlainYear ? 3 : born.month;
  const bDay = leapDayInPlainYear ? 1 : born.day;
  const hadBirthday = today.month > bMonth || (today.month === bMonth && today.day >= bDay);
  return today.year - born.year - (hadBirthday ? 0 : 1);
}

/** True only when the age on `on` is known and 18 or more. Unknown is false. */
export function isAdultOn(on: Date | DayOnCalendar, birth: Birth): boolean {
  const age = ageOn(on, birth);
  return age !== null && age >= ADULT_AGE;
}

/**
 * The calendar date at UTC-12 at the instant `now`: the last "today" on Earth. Used by nothing yet (see the header).
 */
export function earliestTodayOnEarth(now: Date = new Date()): DayOnCalendar | null {
  if (!Number.isFinite(now.getTime())) return null;
  const shifted = new Date(now.getTime() - 12 * 60 * 60 * 1000);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}
