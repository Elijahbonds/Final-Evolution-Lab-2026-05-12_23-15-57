/**
 * lib/progress/consistency.ts — quality pass 5, item #61: THE YEAR OF TRAINING. A grid with one square per day, shaded by the
 * training done that day; a bar per month of training hours; and a training-block timeline that counts down to the athlete's next
 * target date (a tryout, a dunk showcase, a season opener). Behind progress.yearGrid, off by default.
 *
 * WHAT IT READS.
 *   - `logs`: minutes of training per calendar day. They are the athlete's own entries, kept on this device (the store at the end
 *     of this file). FEL stores no training durations today: the training-day reader (lib/training-day) answers yes or no per day
 *     and says a number never leaves the server.
 *   - `trainedDays` (optional): the days the server's "Trained today" tick already knows (the last 12 weeks, when that line is
 *     on). A ticked day with no minutes logged still shades its square (the lightest shade) and adds 0 hours.
 *   - the target date and its kind, saved on this device. A kind from a short list, never free text.
 *
 * Every day here is a calendar date string (YYYY-MM-DD). The caller says what today is (the Pacific day, lib/wallet/dailyKey.ts
 * ptDay, the training tick's own day). Pure but for the two storage helpers. No network, no payout, no health claim.
 */

export interface TrainingLog { day: string; minutes: number }

const DAY_MS = 86_400_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const utcOf = (day: string): number => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** A real calendar date in YYYY-MM-DD (2026-02-30 is not one). */
export function isDay(v: unknown): v is string {
  return typeof v === 'string' && DAY_RE.test(v) && Number.isFinite(utcOf(v)) && dayOf(utcOf(v)) === v;
}
export const addDays = (day: string, n: number): string => dayOf(utcOf(day) + n * DAY_MS);
/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string): number => Math.round((utcOf(to) - utcOf(from)) / DAY_MS);

/** Squares in the grid: today and the 364 days before it. */
export const GRID_DAYS = 365;
/** The most minutes one day can hold (10 hours: a guard against a typo). (new) */
export const MINUTES_DAY_MAX = 600;
/** assumption: (new) the shade steps. A day with this many minutes or more reads shade 1, 2, 3, 4. */
export const SHADE_MINUTES: readonly number[] = [1, 20, 40, 60];
export const SHADE_LEVELS = SHADE_MINUTES.length;

/** Pure: minutes per day, entries for the same day added, each day held to MINUTES_DAY_MAX. Junk rows are skipped. */
export function dayTotals(logs: readonly TrainingLog[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of logs) {
    if (!l || !isDay(l.day) || typeof l.minutes !== 'number' || !Number.isFinite(l.minutes) || l.minutes <= 0) continue;
    out.set(l.day, Math.min(MINUTES_DAY_MAX, (out.get(l.day) ?? 0) + Math.floor(l.minutes)));
  }
  return out;
}

/** Pure: the shade (0 = none … SHADE_LEVELS) of a day. A day the server ticked with no minutes logged reads the lightest shade. */
export function shadeOf(minutes: number, ticked = false): number {
  let level = 0;
  for (const m of SHADE_MINUTES) if (minutes >= m) level += 1;
  return level === 0 && ticked ? 1 : level;
}

export interface GridDay {
  day: string;
  /** Minutes logged that day. */
  minutes: number;
  /** Trained that day: minutes logged, or the server's tick. */
  trained: boolean;
  /** 0 … SHADE_LEVELS. */
  level: number;
}

export interface YearGrid {
  /** GRID_DAYS squares, oldest first, the last one today. */
  days: GridDay[];
  /** The same squares in Monday-to-Sunday columns (null pads the first and last week). */
  weeks: (GridDay | null)[][];
  /** Days trained in the grid. */
  trainedDays: number;
}

/** Pure: the year's grid on `today`. Days after today are never drawn or counted. */
export function yearGrid(logs: readonly TrainingLog[], today: string, trainedDays: readonly string[] = []): YearGrid {
  const totals = dayTotals(logs);
  const ticked = new Set(trainedDays.filter(isDay));
  const days: GridDay[] = [];
  for (let i = GRID_DAYS - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const minutes = totals.get(day) ?? 0;
    const tick = ticked.has(day);
    days.push({ day, minutes, trained: minutes > 0 || tick, level: shadeOf(minutes, tick) });
  }
  const weeks: (GridDay | null)[][] = [];
  let col: (GridDay | null)[] = [];
  for (const d of days) {
    const dow = (new Date(utcOf(d.day)).getUTCDay() + 6) % 7;   // 0 Monday … 6 Sunday
    if (col.length === 0 && dow > 0) col = Array.from({ length: dow }, () => null);
    col.push(d);
    if (dow === 6) { weeks.push(col); col = []; }
  }
  if (col.length) { while (col.length < 7) col.push(null); weeks.push(col); }
  return { days, weeks, trainedDays: days.filter((d) => d.trained).length };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
/** Bars in the chart: this month and the 11 before it. */
export const MONTH_BARS = 12;

export interface MonthBar {
  /** YYYY-MM. */
  month: string;
  label: string;
  minutes: number;
  /** minutes / 60, to one decimal. */
  hours: number;
}

/** Pure: training hours per month, the last MONTH_BARS months, oldest first. Each bar is that month's logged total up to today. */
export function monthlyHours(logs: readonly TrainingLog[], today: string): MonthBar[] {
  const totals = dayTotals(logs);
  const [ty, tm] = today.split('-').map(Number);
  const bars: MonthBar[] = [];
  for (let i = MONTH_BARS - 1; i >= 0; i--) {
    const idx = ty * 12 + (tm - 1) - i;
    const y = Math.floor(idx / 12), m = idx % 12;
    bars.push({ month: `${y}-${String(m + 1).padStart(2, '0')}`, label: MONTHS[m], minutes: 0, hours: 0 });
  }
  const byMonth = new Map(bars.map((b) => [b.month, b]));
  for (const [day, minutes] of totals) {
    if (day > today) continue;
    const b = byMonth.get(day.slice(0, 7));
    if (b) b.minutes += minutes;
  }
  for (const b of bars) b.hours = Math.round((b.minutes / 60) * 10) / 10;
  return bars;
}

// ── the target date and the blocks that lead to it ─────────────────────────────────────────────────────────────────────────────
export const TARGET_KINDS = ['tryout', 'showcase', 'opener'] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];
export const TARGET_LABEL: Readonly<Record<TargetKind, string>> = { tryout: 'tryout', showcase: 'dunk showcase', opener: 'season opener' };

export interface Target {
  /** The day of the event. */
  date: string;
  kind: TargetKind;
  /** The day the target was saved: where the timeline starts. */
  setOn: string;
}

/** Pure: whole days from today to the target (0 on the day, negative after it). */
export function daysLeft(target: Pick<Target, 'date'>, today: string): number {
  return daysBetween(today, target.date);
}

/** Pure: the countdown's words. */
export function countdownText(target: Pick<Target, 'date' | 'kind'>, today: string): string {
  const n = daysLeft(target, today), what = TARGET_LABEL[target.kind];
  if (n > 1) return `${n} days to your ${what}`;
  if (n === 1) return `1 day to your ${what}`;
  if (n === 0) return `Your ${what} is today`;
  return `Your ${what} was ${-n} ${n === -1 ? 'day' : 'days'} ago`;
}

/** assumption: (new) the blocks, counted back from the target day: a week to rest up, two weeks to sharpen, four weeks to build,
 *  and base training before that. Names and lengths are this pass's; a coach's own plan would replace them. */
export const BLOCKS: readonly { id: 'base' | 'build' | 'sharpen' | 'rest'; name: string; days: number | null }[] = [
  { id: 'base', name: 'Base', days: null },
  { id: 'build', name: 'Build', days: 28 },
  { id: 'sharpen', name: 'Sharpen', days: 14 },
  { id: 'rest', name: 'Rest up', days: 7 },
];

export interface TimelineBlock {
  id: string;
  name: string;
  /** First and last day of the block (both inside it). */
  from: string;
  to: string;
  days: number;
  /** Today is inside this block. */
  current: boolean;
}

export interface Timeline {
  daysLeft: number;
  text: string;
  /** The blocks from the day the target was set to the day before the event, oldest first. Empty once the event has passed or
   *  when the target day is the day it was set. */
  blocks: TimelineBlock[];
}

/** Pure: the timeline to a target. The blocks are cut back from the event day; whatever time is left before them is Base. */
export function blockTimeline(target: Target, today: string): Timeline {
  const left = daysLeft(target, today);
  const text = countdownText(target, today);
  const start = target.setOn <= target.date ? target.setOn : target.date;
  const total = daysBetween(start, target.date);   // days of training before the event day
  if (left < 0 || total <= 0) return { daysLeft: left, text, blocks: [] };
  const blocks: TimelineBlock[] = [];
  let end = addDays(target.date, -1);              // the last training day
  let room = total;
  for (const b of [...BLOCKS].reverse()) {
    if (room <= 0) break;
    const days = b.days === null ? room : Math.min(b.days, room);
    const from = addDays(end, -(days - 1));
    blocks.unshift({ id: b.id, name: b.name, from, to: end, days, current: today >= from && today <= end });
    end = addDays(from, -1);
    room -= days;
  }
  return { daysLeft: left, text, blocks };
}

// ── the device store (the athlete's own minutes and target; never sent anywhere) ───────────────────────────────────────────────
export const YEAR_STORE_KEY = 'fel.progress.year.v1';

export interface YearState { v: 1; minutes: Record<string, number>; target: Target | null }
export interface YearStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }

export const emptyYearState = (): YearState => ({ v: 1, minutes: {}, target: null });

function browserStore(): YearStorage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

/** Pure: the state with `minutes` more on `day` (added to that day's total, held to MINUTES_DAY_MAX). Junk leaves it unchanged. */
export function addMinutes(s: YearState, day: string, minutes: number): YearState {
  if (!isDay(day) || typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) return s;
  return { ...s, minutes: { ...s.minutes, [day]: Math.min(MINUTES_DAY_MAX, (s.minutes[day] ?? 0) + Math.floor(minutes)) } };
}

/** Pure: the state with a target saved on `today`, or cleared (null). A date that is not a day or a kind off the list is refused. */
export function setTarget(s: YearState, target: { date: unknown; kind: unknown } | null, today: string): YearState {
  if (target === null) return { ...s, target: null };
  if (!isDay(target.date) || !(TARGET_KINDS as readonly unknown[]).includes(target.kind)) return s;
  return { ...s, target: { date: target.date, kind: target.kind as TargetKind, setOn: today } };
}

/** The state's logs, oldest first. */
export function logsOf(s: YearState): TrainingLog[] {
  return Object.entries(s.minutes).map(([day, minutes]) => ({ day, minutes })).sort((a, b) => (a.day < b.day ? -1 : 1));
}

/** The stored state rebuilt field by field (junk dropped). */
export function readYearState(st: YearStorage | null = browserStore()): YearState {
  const fresh = emptyYearState();
  if (!st) return fresh;
  try {
    const raw = st.getItem(YEAR_STORE_KEY);
    const o = raw ? (JSON.parse(raw) as Partial<YearState> | null) : null;
    if (!o || typeof o !== 'object' || o.v !== 1) return fresh;
    const minutes: Record<string, number> = {};
    if (o.minutes && typeof o.minutes === 'object') {
      for (const [day, m] of Object.entries(o.minutes as Record<string, unknown>)) {
        if (isDay(day) && typeof m === 'number' && Number.isFinite(m) && m > 0) minutes[day] = Math.min(MINUTES_DAY_MAX, Math.floor(m));
      }
    }
    const t = o.target as Partial<Target> | null | undefined;
    const target = t && isDay(t.date) && isDay(t.setOn) && (TARGET_KINDS as readonly unknown[]).includes(t.kind)
      ? { date: t.date, kind: t.kind as TargetKind, setOn: t.setOn } : null;
    return { v: 1, minutes, target };
  } catch { return fresh; }
}

/** Never throws. */
export function writeYearState(s: YearState, st: YearStorage | null = browserStore()): void {
  if (!st) return;
  try { st.setItem(YEAR_STORE_KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}
