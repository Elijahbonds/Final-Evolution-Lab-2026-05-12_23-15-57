/**
 * lib/performance-grade/store.ts — THE LAST GRADE, PER MODE, ON THIS DEVICE ONLY (lane/perf-grade).
 *
 * The brief: "Store the last grade per mode locally only … no new table and no server write; history and leaderboards are a later call
 * for the owner." So: one localStorage entry (try/catch everywhere: private windows, blocked storage, previews), read back by the end
 * card for "last time: B". Nothing here is ever sent anywhere.
 */
import type { GradeLetter } from './scale';
import { GRADE_LETTERS } from './scale';

export const PERF_GRADE_STORE_KEY = 'fel.perfGrade.last.v1';

export interface StoredGrade { letter: GradeLetter; score: number; at: number }

export interface GradeStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }

function browserStore(): GradeStorage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

function readAll(st: GradeStorage | null): Record<string, StoredGrade> {
  if (!st) return {};
  try {
    const raw = st.getItem(PERF_GRADE_STORE_KEY);
    const obj = raw ? JSON.parse(raw) : {};
    const out: Record<string, StoredGrade> = {};
    if (obj && typeof obj === 'object') {
      for (const [mode, v] of Object.entries(obj as Record<string, unknown>)) {
        const g = v as Partial<StoredGrade> | null;
        if (g && (GRADE_LETTERS as readonly string[]).includes(String(g.letter)) && Number.isFinite(g.score) && Number.isFinite(g.at)) {
          out[mode] = { letter: g.letter as GradeLetter, score: Number(g.score), at: Number(g.at) };
        }
      }
    }
    return out;
  } catch { return {}; }
}

/** The last grade this device kept for `mode`, or null. */
export function lastGrade(mode: string, st: GradeStorage | null = browserStore()): StoredGrade | null {
  return readAll(st)[mode] ?? null;
}

/** Keep this run's grade as the mode's last (returns the one it replaced, or null). Never throws. */
export function keepGrade(mode: string, g: StoredGrade, st: GradeStorage | null = browserStore()): StoredGrade | null {
  if (!st) return null;
  const all = readAll(st);
  const before = all[mode] ?? null;
  all[mode] = g;
  try { st.setItem(PERF_GRADE_STORE_KEY, JSON.stringify(all)); } catch { /* storage full or blocked: the card still shows the grade */ }
  return before;
}
