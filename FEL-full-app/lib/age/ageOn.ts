// lib/age/ageOn.ts — one age rule for a birth YEAR or a full birth DATE (owner, 2026-12-26: "Ask for full date of birth").
//
// This file is the rule's public name. The code is at the foot of lib/age/ageRules.ts, so that module stays import-free
// (client code reaches the age rules, and lib/prq-recovery-self-reports.test.ts pins the import graph that reaches it).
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

export { ADULT_AGE, ageOn, earliestTodayOnEarth, isAdultOn, isYearOnly, type Birth } from './ageRules';
export type { CalendarDate as DayOnCalendar } from './ageRules';
