/**
 * lib/age/accountBirth.ts — an account's birth, as the age rule wants it: the full date when there is one and it may be
 * used, else the year (owner, 2026-12-26: "Ask for full date of birth", then "Build everything up to the database step").
 *
 * THE SEAM. BirthStore is the three things this needs from storage. memoryBirthStore() is the tests' stand-in.
 * prismaBirthStore(db) is the real one: the year through the client (User.dobYear, as always), the date through
 * lib/age/userDob.ts, whose raw SQL answers "no date" until the owner applies prisma/pending/2026-10-19-user-dob.sql.
 * Nothing here needs prisma/schema.prisma or the committed client to change.
 *
 * THE SWITCH. `dateOn` (lib/flags.ts isBirthDateEnabled, off). Off: the date is not even read, and every answer is
 * the year's, exactly as before this file existed.
 *
 * THE RULES
 *   - A date is used only when its year is the year on file. A date in another year is ignored and the year stands
 *     (the strict reading): the year is what the under-13 block and every stored decision were made on.
 *   - No year on file: unknown, whatever else is stored. Unknown is never an adult.
 *   - An account with only a year is read strictly: the youngest the person can be (lib/age/ageOn).
 *   - An existing account may add its birthday ONCE, month and day only, in the year already on file. The year is
 *     never changed. A second answer is refused. A mistake is corrected by support, so the answer cannot be tuned
 *     until a gate opens.
 *   - A date is never returned to a browser by anything here, and never logged.
 */
import { calendarDate, formatBirthDate, parseBirthDate, isFutureBirthDate } from './ageRules';
import { ageOn, earliestTodayOnEarth, isAdultOn, type Birth } from './ageOn';
import { readUserDob, writeUserDob } from './userDob';
import type { RawDb } from '@/lib/coach/pendingSchema';
import { isBirthDateEnabled } from '@/lib/flags';

export interface BirthStore {
  /** User.dobYear, or null (no row, no year, or a failed read). Never throws. */
  readYear(userId: string): Promise<number | null>;
  /** The full date on file as 'YYYY-MM-DD', or null (none, no column yet, a failed read). Never throws. */
  readDate(userId: string): Promise<string | null>;
  /** Store the date only when none is on file. True when written. Never throws. */
  writeDate(userId: string, ymd: string): Promise<boolean>;
}

/** The tests' stand-in. `column: false` behaves like production before the owner's SQL: no date is stored or read. */
export function memoryBirthStore(seed: Record<string, { year?: number | null; date?: string | null }> = {}, opts: { column?: boolean } = {}): BirthStore & { rows: Record<string, { year?: number | null; date?: string | null }>; reads: string[] } {
  const rows = seed;
  const column = opts.column ?? true;
  const reads: string[] = [];
  return {
    rows, reads,
    async readYear(id) { reads.push(`year:${id}`); const y = rows[id]?.year; return typeof y === 'number' ? y : null; },
    async readDate(id) { reads.push(`date:${id}`); return column ? rows[id]?.date ?? null : null; },
    async writeDate(id, ymd) {
      if (!column || !rows[id] || rows[id].date) return false;
      rows[id].date = ymd;
      return true;
    },
  };
}

type YearDb = { user: { findUnique(args: { where: { id: string }; select: { dobYear: true } }): Promise<{ dobYear: number | null } | null> } };

/** The real store. The year by the generated client, the date by lib/age/userDob.ts (raw SQL behind a probe). */
export function prismaBirthStore(db: YearDb): BirthStore {
  const raw = db as unknown as RawDb;
  return {
    async readYear(userId) {
      try {
        const row = await db.user.findUnique({ where: { id: userId }, select: { dobYear: true } });
        return typeof row?.dobYear === 'number' ? row.dobYear : null;
      } catch {
        return null;
      }
    },
    readDate: (userId) => (typeof raw.$queryRawUnsafe === 'function' ? readUserDob(raw, userId) : Promise.resolve(null)),
    writeDate: (userId, ymd) => (typeof raw.$executeRawUnsafe === 'function' ? writeUserDob(raw, userId, ymd) : Promise.resolve(false)),
  };
}

/** The account's birth for the age rule: the date when it may be used, else the year, else null. */
export async function accountBirth(store: BirthStore, userId: string, opts: { dateOn: boolean }): Promise<Birth> {
  if (typeof userId !== 'string' || !userId) return null;
  const year = await store.readYear(userId);
  if (year === null) return null;
  if (opts.dateOn !== true) return year;
  const date = parseBirthDate(await store.readDate(userId));
  return date && date.year === year ? formatBirthDate(date) : year;
}

/**
 * Is this birth a known adult at the instant `now`? Unknown is false.
 *   - A year alone: by the server's calendar year, exactly as every door reads it today (lib/privacy/verifiedAdult.ts).
 *   - A full date: on the LAST "today" on Earth (UTC-12). FEL does not know where a person is, so a birthday counts
 *     once it has arrived everywhere: up to a day late for some, never a minute early for anyone.
 *     assumption: late-not-early is the right side to err on; which "today" the law wants is counsel's
 *     (docs/LEGAL-REVIEW-PACK.md §B9).
 */
export function isBirthAdult(now: Date, birth: Birth): boolean {
  if (typeof birth === 'number') return isAdultOn(now, birth);
  const day = earliestTodayOnEarth(now);
  return day !== null && isAdultOn(day, birth);
}

/** Is this account a known adult today? Unknown is false. */
export async function isAccountAdult(store: BirthStore, userId: string, opts: { dateOn: boolean; now?: Date }): Promise<boolean> {
  return isBirthAdult(opts.now ?? new Date(), await accountBirth(store, userId, opts));
}

/**
 * Would a birthday change anything for this account today? Only when the year alone leaves "18 or not" open: the
 * strict reading says 17, and the person turns 18 some time this year. Everyone else is not asked.
 */
export function birthdayWouldMatter(year: number | null, hasDate: boolean, now: Date = new Date()): boolean {
  if (hasDate || typeof year !== 'number') return false;
  const strict = ageOn(now, year);
  return strict !== null && strict === 17;
}

export type AddBirthdayResult =
  | { ok: true; adult: boolean }
  | { ok: false; why: 'off' | 'no_year' | 'under_13' | 'already' | 'bad_date' | 'not_ready' };

/**
 * Add the birthday (month and day) to an account that has a year. Set once. The year on file is the year of the date:
 * the person cannot pick another. `adult` is the new answer, so the page can say whether anything changed without
 * ever being sent the date back.
 */
export async function addBirthday(
  store: BirthStore, userId: string, input: { month: unknown; day: unknown }, opts: { dateOn: boolean; now?: Date },
): Promise<AddBirthdayResult> {
  if (opts.dateOn !== true) return { ok: false, why: 'off' };
  const now = opts.now ?? new Date();
  const year = await store.readYear(userId);
  if (year === null) return { ok: false, why: 'no_year' };
  // The under-13 block reads the year alone and stays that way: a date never opens it.
  if (now.getFullYear() - year <= 13) return { ok: false, why: 'under_13' };
  if ((await store.readDate(userId)) !== null) return { ok: false, why: 'already' };
  const date = calendarDate(year, input.month, input.day);
  if (!date || isFutureBirthDate(date, now)) return { ok: false, why: 'bad_date' };
  const ymd = formatBirthDate(date);
  if (!(await store.writeDate(userId, ymd))) {
    // Either the column is not there yet, or another request wrote first.
    return { ok: false, why: (await store.readDate(userId)) !== null ? 'already' : 'not_ready' };
  }
  return { ok: true, adult: isBirthAdult(now, ymd) };
}

/**
 * For a door that has already read the year and found it does not prove an adult: does the full date on file prove one?
 *
 * False, with no read at all, while the switch is off. So with the switch off every door answers exactly as it did
 * on the year alone. With it on this can only ever ADD people: those whose year leaves "18 or not" open and whose
 * birthday, in that same year, has passed everywhere on Earth. It never makes an adult by year into a non-adult (a
 * year that proves 18 proves it for every date in it), and it never opens anything for a blank year.
 * `db` is whatever the door holds (a route's prisma or a transaction client); a stand-in without raw queries is "no date".
 */
export async function adultByBirthday(
  db: unknown, userId: string, year: number | null | undefined, now: Date = new Date(), dateOn: boolean = isBirthDateEnabled(),
): Promise<boolean> {
  if (dateOn !== true || typeof year !== 'number' || typeof userId !== 'string' || !userId) return false;
  if (!birthdayWouldMatter(year, false, now)) return false;
  const raw = db as Partial<RawDb> | null;
  if (!raw || typeof raw.$queryRawUnsafe !== 'function') return false;
  const date = parseBirthDate(await readUserDob(raw as RawDb, userId));
  return !!date && date.year === year && isBirthAdult(now, formatBirthDate(date));
}
