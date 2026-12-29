/**
 * lib/training-day/core.ts — THE "TRAINED TODAY" TICK, pure (lane/rewards-a, bundle L1: R1 and R10 of the rewards plan; owner
 * 2026-12-17, rw1 "approve the training loop").
 *
 * A TRAINING DAY is a Pacific calendar day (the wallet's day, lib/wallet/dailyKey.ts ptDay) with at least one of: the daily drill
 * done, a FEL program session done, a coach's session done, a Mirror set saved, a movement screen graded. ONE tick a day: more
 * training the same day adds nothing (plan 3.7 rule 1). A TRAINING WEEK is 3 or more training days in a Monday-to-Sunday Pacific
 * week (Camp's 3 sessions a week, the referral week's 3 active days). Rest days are part of training: a week with fewer than 3
 * ends the run of weeks, and nothing is lost but the count.
 *
 * What leaves the server is yes or no per day and the KIND of training, never a number (the training-buddies privacy shape,
 * docs/DAILY-DRILL.md). No DOM, no database.
 */
import { ptDay } from '@/lib/wallet/dailyKey';

export type TrainingSource = 'drill' | 'program' | 'coach' | 'mirror' | 'screen';
export type TrainingKind = 'jump' | 'form' | 'strength' | 'conditioning' | 'mobility';

export const TRAINING_SOURCES: readonly TrainingSource[] = ['drill', 'program', 'coach', 'mirror', 'screen'];
export const TRAINING_KINDS: readonly TrainingKind[] = ['jump', 'form', 'strength', 'conditioning', 'mobility'];

/** Training days in a Monday-to-Sunday week that make it a training week. (new) */
export const TRAINING_WEEK_DAYS = 3;
/** Account XP a training day pays, once a Pacific day (R3): the FEL program session's SESSION_XP (lib/signature/server.ts). (new) */
export const TRAINING_DAY_XP = 20;
/** How many weeks back the reader and the route look (the Train line's run of weeks is counted inside this). */
export const TRAINING_LOOKBACK_WEEKS = 12;

export interface TrainingStamp {
  at: Date | string | number;
  source: TrainingSource;
  /** The daily drill's focus (lib/daily-drill/plan.ts Focus), when the row carries one. */
  focus?: string | null;
}

export interface TrainingDay {
  /** YYYY-MM-DD, Pacific. */
  day: string;
  /** The kinds trained that day, in TRAINING_KINDS order. */
  kinds: TrainingKind[];
}

/**
 * The kind of a stamp. assumption: (new) the daily drill by its focus (jump → jump; form, shot and the starter drill → form;
 * mobility → mobility); a coach's session and a FEL program session → strength; a Mirror set → form; a movement screen → mobility.
 * The owner may re-map; nothing pays by kind here (L2's partner reads it).
 */
export function kindOf(s: Pick<TrainingStamp, 'source' | 'focus'>): TrainingKind {
  switch (s.source) {
    case 'drill':
      if (s.focus === 'jump') return 'jump';
      if (s.focus === 'mobility') return 'mobility';
      return 'form';
    case 'mirror': return 'form';
    case 'screen': return 'mobility';
    case 'coach':
    case 'program':
    default: return 'strength';
  }
}

const timeOf = (v: TrainingStamp['at']): number => (v instanceof Date ? v.getTime() : typeof v === 'number' ? v : Date.parse(String(v)));

/** One entry per Pacific day with any training, oldest first. Unreadable stamps are skipped. */
export function trainingDays(stamps: readonly TrainingStamp[]): TrainingDay[] {
  const byDay = new Map<string, Set<TrainingKind>>();
  for (const s of stamps) {
    const t = timeOf(s.at);
    if (!Number.isFinite(t) || !TRAINING_SOURCES.includes(s.source)) continue;
    const day = ptDay(new Date(t));
    let set = byDay.get(day);
    if (!set) { set = new Set(); byDay.set(day, set); }
    set.add(kindOf(s));
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([day, set]) => ({ day, kinds: TRAINING_KINDS.filter((k) => set.has(k)) }));
}

const DAY_MS = 86_400_000;
const utcOf = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
};
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** The Monday that starts `day`'s week (both YYYY-MM-DD calendar dates; the zone is already in the date). */
export function weekStartOf(day: string): string {
  const ms = utcOf(day);
  const dow = new Date(ms).getUTCDay();           // 0 Sunday … 6 Saturday
  return dayOf(ms - ((dow + 6) % 7) * DAY_MS);   // back to Monday
}

/** The Monday `n` weeks before (negative) or after the week starting `monday`. */
export const shiftWeek = (monday: string, n: number): string => dayOf(utcOf(monday) + n * 7 * DAY_MS);

export interface TrainingWeeks {
  /** Training days so far in this Monday-to-Sunday week. */
  thisWeek: number;
  /** TRAINING_WEEK_DAYS: what a week needs. */
  need: number;
  /** Training weeks in a row, up to the last finished week, plus this week once it has TRAINING_WEEK_DAYS. A week still under way
   *  never breaks the run. */
  run: number;
  /** Training weeks in the days given (any order). */
  weeksDone: number;
}

/** The weeks behind `days` (YYYY-MM-DD Pacific dates, repeats ignored), on the day `today`. */
export function trainingWeeks(days: readonly string[], today: string): TrainingWeeks {
  const perWeek = new Map<string, Set<string>>();
  for (const d of days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today) continue;
    const w = weekStartOf(d);
    let set = perWeek.get(w);
    if (!set) { set = new Set(); perWeek.set(w, set); }
    set.add(d);
  }
  const count = (w: string) => perWeek.get(w)?.size ?? 0;
  const current = weekStartOf(today);
  let run = 0;
  let w = count(current) >= TRAINING_WEEK_DAYS ? current : shiftWeek(current, -1);
  while (count(w) >= TRAINING_WEEK_DAYS) { run += 1; w = shiftWeek(w, -1); }
  let weeksDone = 0;
  for (const set of perWeek.values()) if (set.size >= TRAINING_WEEK_DAYS) weeksDone += 1;
  return { thisWeek: count(current), need: TRAINING_WEEK_DAYS, run, weeksDone };
}

/** What GET /api/training-days and the Train line show: yes or no per day, the kinds, the weeks. Never a number from a row. */
export interface TrainingView {
  today: string;
  trainedToday: boolean;
  kindsToday: TrainingKind[];
  days: TrainingDay[];
  weeks: TrainingWeeks;
}

export function trainingView(stamps: readonly TrainingStamp[], now: Date): TrainingView {
  const today = ptDay(now);
  const days = trainingDays(stamps).filter((d) => d.day <= today);
  const todayRow = days.find((d) => d.day === today) ?? null;
  return { today, trainedToday: !!todayRow, kindsToday: todayRow?.kinds ?? [], days, weeks: trainingWeeks(days.map((d) => d.day), today) };
}

/** The ledger key of a training day's tick (its XP): one per player per Pacific day, the dailyKey shape. */
export const trainingDayKey = (userId: string, day: string): string => `training_day:${day}:${userId}`;

/** The Train line's words. Warm and plain: never a shaming line, never a health promise. */
export function trainLineText(v: Pick<TrainingView, 'trainedToday' | 'weeks'>): { today: string; week: string } {
  const today = v.trainedToday ? 'Trained today' : 'Not trained yet today. The daily drill, your program, a coach session or a Mirror set all count.';
  const { thisWeek, need, run } = v.weeks;
  const weekPart = thisWeek >= need ? `This week counts: ${thisWeek} training days` : `This week: ${thisWeek} of ${need} training days`;
  const runPart = run > 0 ? ` · ${run} training week${run === 1 ? '' : 's'} in a row` : '';
  return { today, week: `${weekPart}${runPart}` };
}
