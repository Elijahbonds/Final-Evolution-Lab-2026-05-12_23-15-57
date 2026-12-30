/**
 * lib/mirror-loop/strainMap.ts — quality pass 6, item #59: THE FRONT/BACK MUSCLE MAP AND THE 7-DAY STRAIN SUMMARY, pure but for
 * the two storage helpers at the end. Behind mirrorLoop.strainMap, off by default.
 *
 * A front and a back body diagram whose muscles are shaded by the work logged in the last few days, beside a 7-day summary split
 * by lifts, plyometrics and court work. Three labels and no others: "Worked hard", "Recovering", "Rested".
 *
 * WHAT IT READS.
 *   - the athlete's own workout entries, kept on this device (the store below): a day, a kind (lift, plyometrics, court), what was
 *     worked, how hard it felt (1 to 3) and the minutes;
 *   - the Mirror sets this phone already keeps (lib/mirror/deviceProgress.ts: a movement and a time, nothing else). A Mirror set
 *     counts as a light lift (effort 1) of that movement's muscles.
 *   Nothing is sent, and nothing is read from the server: an under-18's training stays on the device (owner 2026-10-07).
 *   - quality pass 30 (wave 8): the sets the athlete logged for their coach, read from their own Today
 *     (lib/mirror-loop/strainCoachRows.ts; an existing read of rows the server already holds). Still nothing is SENT, and the
 *     device's own log and Mirror sets still never leave it.
 *
 * THE RULE (one place, so a fixed log gives a fixed picture). A session adds its effort to every muscle it worked. That fades over
 * FADE_DAYS: all of it on the day, then a quarter less each day, none from day 4. A muscle's total is the sum over its sessions:
 * WORKED_HARD_MIN or more reads "Worked hard", RECOVERING_MIN or more "Recovering", less "Rested".
 *
 * A guide to what you trained, in training words. It names no condition and gives no health advice.
 */
import { addDays, daysBetween, isDay } from '@/lib/progress/consistency';

export type MuscleId =
  | 'chest' | 'shoulders' | 'biceps' | 'abs' | 'hipFlexors' | 'quads' | 'shins'
  | 'upperBack' | 'lats' | 'triceps' | 'lowerBack' | 'glutes' | 'hamstrings' | 'calves';
export type BodySide = 'front' | 'back';

export const MUSCLES: readonly { id: MuscleId; side: BodySide; label: string }[] = [
  { id: 'shoulders', side: 'front', label: 'Shoulders' },
  { id: 'chest', side: 'front', label: 'Chest' },
  { id: 'biceps', side: 'front', label: 'Biceps' },
  { id: 'abs', side: 'front', label: 'Abs' },
  { id: 'hipFlexors', side: 'front', label: 'Hip flexors' },
  { id: 'quads', side: 'front', label: 'Quads' },
  { id: 'shins', side: 'front', label: 'Shins' },
  { id: 'upperBack', side: 'back', label: 'Upper back' },
  { id: 'lats', side: 'back', label: 'Lats' },
  { id: 'triceps', side: 'back', label: 'Triceps' },
  { id: 'lowerBack', side: 'back', label: 'Lower back' },
  { id: 'glutes', side: 'back', label: 'Glutes' },
  { id: 'hamstrings', side: 'back', label: 'Hamstrings' },
  { id: 'calves', side: 'back', label: 'Calves' },
];
export const MUSCLE_IDS: readonly MuscleId[] = MUSCLES.map((m) => m.id);
const isMuscle = (v: unknown): v is MuscleId => typeof v === 'string' && (MUSCLE_IDS as readonly string[]).includes(v);

export type StrainKind = 'lift' | 'plyo' | 'court';
export const STRAIN_KINDS: readonly StrainKind[] = ['lift', 'plyo', 'court'];
export const KIND_LABEL: Readonly<Record<StrainKind, string>> = { lift: 'Lifts', plyo: 'Plyometrics', court: 'Court work' };

export type StrainLevel = 'worked' | 'recovering' | 'rested';
/** The three labels, exactly as the plan words them. */
export const LEVEL_LABEL: Readonly<Record<StrainLevel, string>> = { worked: 'Worked hard', recovering: 'Recovering', rested: 'Rested' };

/** What the athlete picks when logging: a kind and an area. Each area is a fixed list of muscles. */
export type AreaId = 'legs' | 'push' | 'pull' | 'core' | 'fullBody' | 'jumps' | 'court';
export const AREAS: Readonly<Record<AreaId, { label: string; kind: StrainKind; muscles: readonly MuscleId[] }>> = {
  legs: { label: 'Legs', kind: 'lift', muscles: ['quads', 'glutes', 'hamstrings', 'calves', 'lowerBack'] },
  push: { label: 'Push (chest, shoulders)', kind: 'lift', muscles: ['chest', 'shoulders', 'triceps'] },
  pull: { label: 'Pull (back, arms)', kind: 'lift', muscles: ['lats', 'upperBack', 'biceps'] },
  core: { label: 'Core', kind: 'lift', muscles: ['abs', 'lowerBack', 'hipFlexors'] },
  fullBody: { label: 'Full body', kind: 'lift', muscles: ['quads', 'glutes', 'hamstrings', 'chest', 'shoulders', 'lats', 'upperBack', 'abs'] },
  jumps: { label: 'Jumps and bounds', kind: 'plyo', muscles: ['quads', 'glutes', 'hamstrings', 'calves', 'shins'] },
  court: { label: 'Court session', kind: 'court', muscles: ['quads', 'glutes', 'hamstrings', 'calves', 'hipFlexors', 'shins'] },
};
export const AREA_IDS = Object.keys(AREAS) as AreaId[];

/** The muscles a Mirror movement works (lib/mirror/progressReading.ts ProgressMovement). */
export const MIRROR_MUSCLES: Readonly<Record<string, readonly MuscleId[]>> = {
  squat: ['quads', 'glutes', 'lowerBack'],
  lunge: ['quads', 'glutes', 'hamstrings'],
  hinge: ['hamstrings', 'glutes', 'lowerBack'],
  pushup: ['chest', 'shoulders', 'triceps', 'abs'],
  pressRow: ['shoulders', 'chest', 'lats', 'upperBack', 'abs'],
};

export interface StrainSession {
  /** YYYY-MM-DD. */
  day: string;
  kind: StrainKind;
  muscles: readonly MuscleId[];
  /** How hard it felt: 1 easy, 2 solid, 3 hard. */
  effort: number;
  minutes: number;
  /** 'coach' (quality pass 30): a set logged for the athlete's coach, read from their own Today (lib/mirror-loop/strainCoachRows.ts). */
  source: 'log' | 'mirror' | 'coach';
}

/** assumption: (new) a session's work fades to nothing over this many days. */
export const FADE_DAYS = 4;
/** assumption: (new) a muscle's faded total at or over this reads "Worked hard". */
export const WORKED_HARD_MIN = 2;
/** assumption: (new) at or over this (and under WORKED_HARD_MIN) reads "Recovering". */
export const RECOVERING_MIN = 0.5;
/** The summary's window: today and the 6 days before it. */
export const SUMMARY_DAYS = 7;
export const EFFORT_MAX = 3;
export const SESSION_MINUTES_MAX = 600;
/** A Mirror set's effort and minutes. assumption: (new) a bodyweight form set is a light lift of about 5 minutes. */
export const MIRROR_EFFORT = 1;
export const MIRROR_MINUTES = 5;

/** How much of a session is still in the muscle `daysAgo` days later: 1, 0.75, 0.5, 0.25, then 0. Never for a future day. */
export function fade(daysAgo: number): number {
  if (!Number.isFinite(daysAgo) || daysAgo < 0 || daysAgo >= FADE_DAYS) return 0;
  return (FADE_DAYS - Math.floor(daysAgo)) / FADE_DAYS;
}

export function levelOf(total: number): StrainLevel {
  return total >= WORKED_HARD_MIN ? 'worked' : total >= RECOVERING_MIN ? 'recovering' : 'rested';
}

/** A session that can be counted: a real day, a known kind, an effort 1..3, at least one known muscle. Else null. */
export function cleanSession(s: unknown): StrainSession | null {
  const r = s as Partial<StrainSession> | null;
  if (!r || !isDay(r.day) || !STRAIN_KINDS.includes(r.kind as StrainKind)) return null;
  const muscles = Array.isArray(r.muscles) ? [...new Set(r.muscles.filter(isMuscle))] : [];
  const effort = Math.floor(Number(r.effort)), minutes = Math.floor(Number(r.minutes));
  if (!muscles.length || !(effort >= 1 && effort <= EFFORT_MAX) || !(minutes >= 0 && minutes <= SESSION_MINUTES_MAX)) return null;
  return { day: r.day, kind: r.kind as StrainKind, muscles, effort, minutes, source: r.source === 'mirror' ? 'mirror' : r.source === 'coach' ? 'coach' : 'log' };
}

export interface MuscleStrain { id: MuscleId; side: BodySide; label: string; total: number; level: StrainLevel; levelLabel: string; sessions: StrainSession[] }

/** Every muscle with its faded total, its level and the sessions behind it (newest first). */
export function muscleStrain(sessions: readonly unknown[], today: string): MuscleStrain[] {
  const clean = sessions.map(cleanSession).filter((s): s is StrainSession => !!s);
  return MUSCLES.map((m) => {
    const mine = clean.filter((s) => s.muscles.includes(m.id) && fade(daysBetween(s.day, today)) > 0).sort((a, b) => b.day.localeCompare(a.day));
    const total = Math.round(mine.reduce((sum, s) => sum + s.effort * fade(daysBetween(s.day, today)), 0) * 100) / 100;
    const level = levelOf(total);
    return { ...m, total, level, levelLabel: LEVEL_LABEL[level], sessions: mine };
  });
}

export interface KindTotal { kind: StrainKind; label: string; sessions: number; minutes: number; effort: number }
export interface StrainSummary { from: string; to: string; kinds: KindTotal[]; sessions: number; minutes: number }

/** The last 7 days (today and the 6 before), split by lifts, plyometrics and court work: sessions, minutes and effort, added up exactly. */
export function strainSummary(sessions: readonly unknown[], today: string): StrainSummary {
  const from = addDays(today, -(SUMMARY_DAYS - 1));
  const clean = sessions.map(cleanSession).filter((s): s is StrainSession => !!s && s.day >= from && s.day <= today);
  const kinds = STRAIN_KINDS.map((kind): KindTotal => {
    const mine = clean.filter((s) => s.kind === kind);
    return { kind, label: KIND_LABEL[kind], sessions: mine.length, minutes: mine.reduce((a, s) => a + s.minutes, 0), effort: mine.reduce((a, s) => a + s.effort, 0) };
  });
  return { from, to: today, kinds, sessions: clean.length, minutes: clean.reduce((a, s) => a + s.minutes, 0) };
}

/** The phone's kept Mirror sets as sessions (lib/mirror/deviceProgress.ts entries: { at, value } per movement). */
export function mirrorSessions(byMovement: Readonly<Record<string, readonly { at: number }[] | null | undefined>>, dayOf: (at: number) => string): StrainSession[] {
  const out: StrainSession[] = [];
  for (const [movement, entries] of Object.entries(byMovement)) {
    const muscles = MIRROR_MUSCLES[movement];
    if (!muscles || !entries) continue;
    for (const e of entries) {
      if (!e || !Number.isFinite(e.at)) continue;
      out.push({ day: dayOf(e.at), kind: 'lift', muscles, effort: MIRROR_EFFORT, minutes: MIRROR_MINUTES, source: 'mirror' });
    }
  }
  return out;
}

// ── the device's own workout log ──

export const STRAIN_STORE_KEY = 'fel.mirrorLoop.strain.v1';
/** Entries kept at most (the map reads 4 days and the summary 7; the rest is for the Athlete Brain). */
export const STRAIN_LOG_CAP = 120;
export interface StrainLogEntry { id: string; day: string; area: AreaId; effort: number; minutes: number; note?: string }
export interface StrainState { v: 1; entries: StrainLogEntry[] }
export interface StrainStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }
export const NOTE_MAX = 140;

export const emptyStrainState = (): StrainState => ({ v: 1, entries: [] });

function cleanEntry(e: unknown): StrainLogEntry | null {
  const r = e as Partial<StrainLogEntry> | null;
  if (!r || typeof r.id !== 'string' || !isDay(r.day) || !AREA_IDS.includes(r.area as AreaId)) return null;
  const effort = Math.floor(Number(r.effort)), minutes = Math.floor(Number(r.minutes));
  if (!(effort >= 1 && effort <= EFFORT_MAX) || !(minutes >= 1 && minutes <= SESSION_MINUTES_MAX)) return null;
  const note = typeof r.note === 'string' ? r.note.trim().slice(0, NOTE_MAX) : '';
  return { id: r.id, day: r.day, area: r.area as AreaId, effort, minutes, ...(note ? { note } : {}) };
}

/** Add one entry (refused, state unchanged, when it is not a real entry). The id is the day, the area and its place in the day. */
export function addEntry(s: StrainState, e: { day: unknown; area: unknown; effort: unknown; minutes: unknown; note?: unknown }): StrainState {
  const n = s.entries.filter((x) => x.day === e.day && x.area === e.area).length;
  const entry = cleanEntry({ ...e, id: `${String(e.day)}:${String(e.area)}:${n + 1}` });
  if (!entry) return s;
  return { v: 1, entries: [...s.entries, entry].slice(-STRAIN_LOG_CAP) };
}

export const sessionsOf = (s: StrainState): StrainSession[] =>
  s.entries.map((e) => ({ day: e.day, kind: AREAS[e.area].kind, muscles: AREAS[e.area].muscles, effort: e.effort, minutes: e.minutes, source: 'log' as const }));

const browserStore = (): StrainStorage | null => { try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; } };

export function readStrainState(st: StrainStorage | null = browserStore()): StrainState {
  try {
    const o = JSON.parse(st?.getItem(STRAIN_STORE_KEY) ?? 'null') as { v?: unknown; entries?: unknown } | null;
    if (!o || o.v !== 1 || !Array.isArray(o.entries)) return emptyStrainState();
    return { v: 1, entries: o.entries.map(cleanEntry).filter((e): e is StrainLogEntry => !!e).slice(-STRAIN_LOG_CAP) };
  } catch { return emptyStrainState(); }
}

export function writeStrainState(s: StrainState, st: StrainStorage | null = browserStore()): void {
  try { st?.setItem(STRAIN_STORE_KEY, JSON.stringify(s)); } catch { /* private browsing: the page keeps it for this visit */ }
}
