/**
 * lib/reminders/eligibility.ts — may this reminder be sent to this person now? (owner, 2026-12-26: "Installable web
 * app with reminders, soon"; notifications to under-18s stay off.)
 *
 * GROUNDWORK. Nothing sends a reminder today: there is no push code, no subscription store and no scheduler
 * (docs/PROPOSAL-INSTALLABLE-APP.md). Nothing imports this file. It exists so the rule is written and tested before
 * the first sender is.
 *
 * The rule, in the order it is checked. The first that fails is the answer.
 *   1. off          reminders are switched off (REMINDERS_ENABLED, false).
 *   2. not_adult    THE HARD RULE. The person is under 18, or their age is not known. No reminder of any type, ever,
 *                   whatever they or a parent chose. The age is read by the one age rule (lib/age/ageOn), so a birth
 *                   year alone gets the strict reading.
 *   3. not_opted_in the person has not said yes to reminders on this device.
 *   4. type_off     the person switched this type off.
 *   5. bad_clock    the time or the time zone cannot be read. A reminder at an unknown local hour is not sent.
 *   6. quiet_hours  it is inside quiet hours where the person is.
 *   7. daily_limit  they already had the day's limit.
 *
 * NO PRESSURE TYPES. The list below has no "you will lose your streak", no countdown, no "your friends are ahead".
 * A reminder says what the person planned or what is waiting for them. A new type is added here, on purpose.
 *
 * THE NUMBERS ARE THE OWNER'S (quiet hours, the daily limit). The defaults are placeholders, flagged in the proposal.
 *
 * Pure: no DOM, no database, no network. Intl is used to read a time zone.
 */
import { isAdultOn, type Birth } from '@/lib/age/ageOn';

/** The switch. False: every answer is 'off'. */
export const REMINDERS_ENABLED = false;

/** Every kind of reminder there is. None presses: see the header. */
export const REMINDER_TYPES = ['training_day', 'coach_message', 'session_soon', 'checkin_due', 'review_ready'] as const;
export type ReminderType = (typeof REMINDER_TYPES)[number];

/** Quiet hours, local time, as hours 0 to 23. From `start` up to but not including `end`; may pass midnight. */
export interface QuietHours { start: number; end: number }
/** assumption: 9 pm to 8 am. The owner sets it. */
export const DEFAULT_QUIET_HOURS: QuietHours = { start: 21, end: 8 };
/** assumption: at most 2 reminders a local day. The owner sets it. */
export const DEFAULT_DAILY_LIMIT = 2;

export type ReminderRefusal = 'off' | 'not_adult' | 'not_opted_in' | 'type_off' | 'bad_clock' | 'quiet_hours' | 'daily_limit';
export type ReminderDecision = { send: true } | { send: false; why: ReminderRefusal };

export interface ReminderInput {
  type: ReminderType;
  /** The moment of sending. */
  now: Date;
  /** The account's birth year or date of birth, from the database. Unknown is null. */
  birth: Birth;
  /** The person said yes to reminders on this device. */
  optedIn: boolean;
  /** Types the person switched off. */
  typesOff?: readonly ReminderType[];
  /** The person's IANA time zone, saved when they opted in (for example "America/Los_Angeles"). */
  timeZone: string | null | undefined;
  /** Reminders already sent to this person in their local day. */
  sentToday: number;
  quietHours?: QuietHours;
  dailyLimit?: number;
  /** For tests and for the switch-on: defaults to REMINDERS_ENABLED. */
  enabled?: boolean;
}

/** The local hour (0 to 23) and calendar day in `timeZone` at `now`, or null when either cannot be read. */
export function localClock(now: Date, timeZone: string | null | undefined): { hour: number; year: number; month: number; day: number } | null {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return null;
  if (typeof timeZone !== 'string' || timeZone.trim() === '') return null;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric',
    }).formatToParts(now);
    const n = (k: string) => Number(parts.find((p) => p.type === k)?.value);
    const out = { hour: n('hour'), year: n('year'), month: n('month'), day: n('day') };
    return Object.values(out).every((v) => Number.isInteger(v)) && out.hour >= 0 && out.hour <= 23 ? out : null;
  } catch {
    return null;               // a time zone name the runtime does not know
  }
}

const isHour = (h: unknown): h is number => typeof h === 'number' && Number.isInteger(h) && h >= 0 && h <= 23;

/**
 * Is `hour` inside quiet hours? `start === end` means no quiet hours. Hours that are not 0 to 23 read as QUIET:
 * a broken setting must never let a reminder through at night.
 */
export function inQuietHours(hour: number, q: QuietHours = DEFAULT_QUIET_HOURS): boolean {
  if (!isHour(hour) || !q || !isHour(q.start) || !isHour(q.end)) return true;
  if (q.start === q.end) return false;
  return q.start < q.end ? hour >= q.start && hour < q.end : hour >= q.start || hour < q.end;
}

/** The whole rule. See the header for the order. */
export function reminderDecision(i: ReminderInput): ReminderDecision {
  const no = (why: ReminderRefusal): ReminderDecision => ({ send: false, why });
  if (!(i.enabled ?? REMINDERS_ENABLED)) return no('off');
  if (!(REMINDER_TYPES as readonly string[]).includes(i.type)) return no('type_off');
  const clock = localClock(i.now, i.timeZone);
  // Adult on the person's own calendar day when it is known; the server's day otherwise. Unknown age is not an adult.
  const adult = Number.isFinite(i.now?.getTime?.()) && isAdultOn(clock ? { year: clock.year, month: clock.month, day: clock.day } : i.now, i.birth);
  if (!adult) return no('not_adult');
  if (i.optedIn !== true) return no('not_opted_in');
  if (i.typesOff?.includes(i.type)) return no('type_off');
  if (!clock) return no('bad_clock');
  if (inQuietHours(clock.hour, i.quietHours ?? DEFAULT_QUIET_HOURS)) return no('quiet_hours');
  const limit = i.dailyLimit ?? DEFAULT_DAILY_LIMIT;
  const sent = i.sentToday;
  if (!Number.isInteger(limit) || limit < 0 || !Number.isInteger(sent) || sent < 0 || sent >= limit) return no('daily_limit');
  return { send: true };
}

/** True only when every check passes. */
export function mayRemind(i: ReminderInput): boolean {
  return reminderDecision(i).send;
}
