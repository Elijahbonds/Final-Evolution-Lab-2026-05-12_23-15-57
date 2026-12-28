/**
 * lib/tournaments/progress.ts — quality pass 21: where a solo tournament's progress is kept. ON THIS DEVICE ONLY: one
 * localStorage key, versioned, the same for every age. No table, no route, no network.
 *
 * WHAT IS KEPT is small and holds no bracket: which tournament (a key from the closed list in solo.ts), the day it was entered,
 * the player's own results in order (won or lost and two numbers), whether they left, a short list of finished ones, and a short
 * list of run marks so one run counts once. The bracket is worked out again from those every time (solo.ts). There is no text in it.
 *
 * SAFE BY CONSTRUCTION. Nothing is read on the server (no window = no store). A value that does not parse, has another version or
 * the wrong shape is a FRESH START, never a crash. What is read back is rebuilt field by field and capped.
 */
import { SOLO_RESULTS_MAX, soloDefByKey, type SoloResult } from './solo';

export const TOURNEY_KEY = 'fel.tournaments.v1';
export const TOURNEY_VERSION = 1;
/** assumption: the most finished tournaments remembered, and the most run marks. */
export const TOURNEY_PAST_MAX = 12;
export const TOURNEY_SEEN_MAX = 40;
/** A value longer than this is never read or written (a full record is far smaller; this is the backstop). assumption. */
export const TOURNEY_MAX_CHARS = 6_000;

export interface TourneyStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }

export interface SoloActive { key: string; day: number; results: SoloResult[]; left: boolean }
export interface SoloPast { key: string; day: number; rank: number; of: number }
export interface TourneySaved { active: SoloActive | null; past: SoloPast[]; seen: string[] }
export const emptySaved = (): TourneySaved => ({ active: null, past: [], seen: [] });

/** This browser's store, or null on the server or where storage is blocked. */
export function browserTourneyStore(): TourneyStorage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.floor(v) : null);
const DAY_MAX = 10_000_000;
const MARK_RE = /^[a-z0-9]{1,16}$/;

function cleanResult(v: unknown): SoloResult | null {
  if (!isObj(v) || typeof v.won !== 'boolean') return null;
  const score = whole(v.score, 0, 9999);
  if (score === null) return null;
  return { won: v.won, score, opp: v.opp === null || v.opp === undefined ? null : whole(v.opp, 0, 9999) };
}
function cleanActive(v: unknown): SoloActive | null {
  if (!isObj(v) || typeof v.key !== 'string' || !soloDefByKey(v.key)) return null;
  const day = whole(v.day, 0, DAY_MAX);
  if (day === null) return null;
  const results = (Array.isArray(v.results) ? v.results : []).map(cleanResult).filter((r): r is SoloResult => !!r).slice(0, SOLO_RESULTS_MAX);
  return { key: v.key, day, results, left: v.left === true };
}
function cleanPast(v: unknown): SoloPast | null {
  if (!isObj(v) || typeof v.key !== 'string' || !soloDefByKey(v.key)) return null;
  const day = whole(v.day, 0, DAY_MAX), of = whole(v.of, 2, 16), rank = whole(v.rank, 1, 16);
  if (day === null || of === null || rank === null || rank > of) return null;
  return { key: v.key, day, rank, of };
}

/** Anything, rebuilt as a saved record (a fresh one when it is not one). */
export function cleanSaved(o: unknown): TourneySaved {
  if (!isObj(o) || o.v !== TOURNEY_VERSION) return emptySaved();
  return {
    active: cleanActive(o.active),
    past: (Array.isArray(o.past) ? o.past : []).map(cleanPast).filter((p): p is SoloPast => !!p).slice(-TOURNEY_PAST_MAX),
    seen: (Array.isArray(o.seen) ? o.seen : []).filter((s): s is string => typeof s === 'string' && MARK_RE.test(s)).slice(-TOURNEY_SEEN_MAX),
  };
}

/** What this device holds. Anything unreadable is a fresh start. */
export function readTourney(st: TourneyStorage | null = browserTourneyStore()): TourneySaved {
  if (!st) return emptySaved();
  try {
    const raw = st.getItem(TOURNEY_KEY);
    if (!raw || raw.length > TOURNEY_MAX_CHARS) return emptySaved();
    return cleanSaved(JSON.parse(raw));
  } catch { return emptySaved(); }
}

const listeners = new Set<() => void>();
/** Hear about a change kept on this device. Returns the way to stop. */
export function subscribeTourney(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Keep the record. Returns false when nothing was written: no store, storage full or blocked, or over the cap. */
export function writeTourney(saved: TourneySaved, st: TourneyStorage | null = browserTourneyStore()): boolean {
  if (!st) return false;
  try {
    const raw = JSON.stringify({ v: TOURNEY_VERSION, ...cleanSaved({ v: TOURNEY_VERSION, ...saved }) });
    if (raw.length > TOURNEY_MAX_CHARS) return false;
    st.setItem(TOURNEY_KEY, raw);
  } catch { return false; }
  for (const fn of Array.from(listeners)) { try { fn(); } catch { /* a listener's own trouble */ } }
  return true;
}
