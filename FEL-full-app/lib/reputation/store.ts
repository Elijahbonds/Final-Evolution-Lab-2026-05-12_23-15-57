/**
 * lib/reputation/store.ts — quality pass 14: where Reputation and Rivalries are kept. ON THIS DEVICE ONLY: one localStorage key,
 * versioned, the same for every age. No table, no route, no network. It does not follow the player to another device (that needs
 * a place on the account: a database change only the owner can approve; see the pass report).
 *
 * SAFE BY CONSTRUCTION. Nothing is read on the server (no window = no store). A value that does not parse, has another version or
 * the wrong shape is a FRESH START, never a crash. What is read back is rebuilt field by field: only known places, only cast
 * rivals, every number finite and inside its range, the remembered ids capped. So the stored value cannot grow past a few
 * kilobytes, and a value over REP_STORE_MAX_CHARS is not written at all.
 */
import {
  REP_ID_MAX, REP_MAX, REP_SEEN_MAX, REP_SOURCES, REP_TIERS, emptyRepState, type RepPlaceState, type RepSource, type RepState,
} from './ledger';
import { REP_PLACE_IDS } from './places';
import { HEAT_MAX, RIVAL_IDS, emptyRivalState, type Margin, type RivalRecord, type RivalState } from './rivals';

export const REP_STORE_KEY = 'fel.reputation.v1';
export const REP_STORE_VERSION = 1;
/** A value longer than this is never written (the rebuilt state is far smaller; this is the backstop). */
export const REP_STORE_MAX_CHARS = 24_000;
/** Counts are kept under this (a head-to-head record, a day's tally). */
const COUNT_MAX = 100_000;

export interface RepStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }
export interface RepSaved { rep: RepState; rivals: RivalState }
export const emptySaved = (): RepSaved => ({ rep: emptyRepState(), rivals: emptyRivalState() });

/** This browser's store, or null on the server or where storage is blocked. */
export function browserStore(): RepStorage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number, fallback = lo): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);
const int = (v: unknown, lo: number, hi: number, fallback = lo): number => Math.round(num(v, lo, hi, fallback));
const DAY_MAX = 10_000_000;

function tally(v: unknown, hi: number): Partial<Record<RepSource, number>> {
  const out: Partial<Record<RepSource, number>> = {};
  if (isObj(v)) for (const s of REP_SOURCES) { const n = num(v[s], 0, hi, 0); if (n > 0) out[s] = n; }
  return out;
}
function placeFrom(v: unknown): RepPlaceState | null {
  if (!isObj(v)) return null;
  return {
    pts: num(v.pts, 0, REP_MAX), peak: int(v.peak, 0, REP_TIERS.length - 1), last: int(v.last, 0, DAY_MAX), settled: int(v.settled, 0, DAY_MAX),
    day: int(v.day, 0, DAY_MAX), n: tally(v.n, COUNT_MAX), got: tally(v.got, REP_MAX), total: num(v.total, 0, REP_MAX),
  };
}
function repFrom(v: unknown): RepState {
  const fresh = emptyRepState();
  if (!isObj(v)) return fresh;
  const places: Record<string, RepPlaceState> = {};
  if (isObj(v.places)) for (const id of REP_PLACE_IDS) { const p = placeFrom(v.places[id]); if (p) places[id] = p; }
  const st = isObj(v.streak) ? v.streak : {};
  const seen = Array.isArray(v.seen) ? v.seen.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= REP_ID_MAX).slice(-REP_SEEN_MAX) : [];
  return {
    places, cityDay: int(v.cityDay, 0, DAY_MAX), cityTotal: num(v.cityTotal, 0, REP_MAX * REP_PLACE_IDS.length),
    streak: { last: int(st.last, 0, DAY_MAX), run: int(st.run, 0, COUNT_MAX), paid: int(st.paid, 0, COUNT_MAX) }, seen,
  };
}
const MARGINS: readonly Margin[] = ['close', 'clear', 'wide'];
function rivalFrom(v: unknown): RivalRecord | null {
  if (!isObj(v)) return null;
  return {
    wins: int(v.wins, 0, COUNT_MAX), losses: int(v.losses, 0, COUNT_MAX), met: int(v.met, 0, COUNT_MAX), heat: num(v.heat, 0, HEAT_MAX),
    streak: int(v.streak, -COUNT_MAX, COUNT_MAX, 0), lastDay: int(v.lastDay, 0, DAY_MAX),
    lastResult: v.lastResult === 'won' || v.lastResult === 'lost' ? v.lastResult : null,
    lastMargin: MARGINS.includes(v.lastMargin as Margin) ? (v.lastMargin as Margin) : null,
    live: v.live === true, day: int(v.day, 0, DAY_MAX), dayHeat: num(v.dayHeat, 0, HEAT_MAX), cooled: int(v.cooled, 0, COUNT_MAX),
    settled: v.settled === true, eased: v.eased === true,
  };
}
function rivalsFrom(v: unknown): RivalState {
  const rivals: Record<string, RivalRecord> = {};
  if (isObj(v) && isObj(v.rivals)) for (const id of RIVAL_IDS) { const r = rivalFrom(v.rivals[id]); if (r) rivals[id] = r; }
  return { rivals };
}

/** What this device holds, rebuilt field by field. Anything unreadable is a fresh start. */
export function readSaved(st: RepStorage | null = browserStore()): RepSaved {
  if (!st) return emptySaved();
  try {
    const raw = st.getItem(REP_STORE_KEY);
    if (!raw || raw.length > REP_STORE_MAX_CHARS) return emptySaved();
    const o: unknown = JSON.parse(raw);
    if (!isObj(o) || o.v !== REP_STORE_VERSION) return emptySaved();
    return { rep: repFrom(o.rep), rivals: rivalsFrom(o.rivals) };
  } catch { return emptySaved(); }
}

/** Keep it on this device. Returns false when nothing was written (no store, storage full or blocked, or over the cap). */
export function writeSaved(s: RepSaved, st: RepStorage | null = browserStore()): boolean {
  if (!st) return false;
  try {
    const raw = JSON.stringify({ v: REP_STORE_VERSION, rep: s.rep, rivals: s.rivals });
    if (raw.length > REP_STORE_MAX_CHARS) return false;
    st.setItem(REP_STORE_KEY, raw);
    return true;
  } catch { return false; }
}
