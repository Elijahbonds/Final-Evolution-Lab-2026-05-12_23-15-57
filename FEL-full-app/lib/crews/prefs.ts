/**
 * lib/crews/prefs.ts — quality pass 20: where a crew's look is kept. ON THIS DEVICE ONLY: one localStorage key, versioned, the
 * same for every age. No table, no route, no network: another member does not see it (sharing a crew's look needs a column on
 * the group row, a database change only the owner can approve; docs/DESIGN-CREWS-SOCIAL.md §6).
 *
 * SAFE BY CONSTRUCTION. Nothing is read on the server (no window = no store). A value that does not parse, has another version
 * or the wrong shape is a FRESH START, never a crash. What is read back is rebuilt field by field: a colour and an emblem only
 * from their closed lists, a home place only when it has a place id's shape (the model drops one the city does not have), a
 * group id only when it has an id's shape, CREW_PREFS_MAX crews at most (the newest kept). There is no free text in it at all.
 */
import { isCrewColour, isCrewEmblem, type CrewPrefs } from './model';

export const CREW_PREFS_KEY = 'fel.crews.v1';
export const CREW_PREFS_VERSION = 1;
/** assumption: the most crews remembered (the groups-per-account limit, lib/groups/types MAX_GROUPS_PER_USER). */
export const CREW_PREFS_MAX = 10;
/** A value longer than this is never read or written (ten rebuilt rows are far smaller; this is the backstop). assumption. */
export const CREW_PREFS_MAX_CHARS = 4_000;

export interface CrewStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }
/** Crew id → what was picked, oldest first. */
export type CrewPrefsMap = Record<string, CrewPrefs>;

/** This browser's store, or null on the server or where storage is blocked. */
export function browserCrewStore(): CrewStorage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const PLACE_RE = /^[a-z]{2,4}\.[a-z]{2,12}$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const isCrewId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v);

/** One crew's picks, rebuilt from anything. */
export function cleanCrewPrefs(v: unknown): CrewPrefs {
  const out: CrewPrefs = {};
  if (!isObj(v)) return out;
  if (isCrewColour(v.colour)) out.colour = v.colour;
  if (isCrewEmblem(v.emblem)) out.emblem = v.emblem;
  if (typeof v.homePlace === 'string' && PLACE_RE.test(v.homePlace)) out.homePlace = v.homePlace;
  return out;
}

/** What this device holds, rebuilt field by field. Anything unreadable is a fresh start. */
export function readCrewPrefs(st: CrewStorage | null = browserCrewStore()): CrewPrefsMap {
  if (!st) return {};
  try {
    const raw = st.getItem(CREW_PREFS_KEY);
    if (!raw || raw.length > CREW_PREFS_MAX_CHARS) return {};
    const o: unknown = JSON.parse(raw);
    if (!isObj(o) || o.v !== CREW_PREFS_VERSION || !Array.isArray(o.crews)) return {};
    const out: CrewPrefsMap = {};
    for (const row of o.crews.slice(-CREW_PREFS_MAX)) {
      if (!isObj(row) || !isCrewId(row.id)) continue;
      const p = cleanCrewPrefs(row);
      if (Object.keys(p).length) { delete out[row.id]; out[row.id] = p; }
    }
    return out;
  } catch { return {}; }
}

const listeners = new Set<() => void>();
/** Hear about a crew look saved on this device. Returns the way to stop. */
export function subscribeCrewPrefs(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/**
 * Keep one crew's picks (an empty pick forgets the crew). Returns false when nothing was written: no store, a bad id, storage
 * full or blocked, or over the cap.
 */
export function writeCrewPrefs(id: string, prefs: CrewPrefs, st: CrewStorage | null = browserCrewStore()): boolean {
  if (!st || !isCrewId(id)) return false;
  try {
    const all = readCrewPrefs(st);
    delete all[id];
    const clean = cleanCrewPrefs(prefs);
    if (Object.keys(clean).length) all[id] = clean;
    const crews = Object.entries(all).slice(-CREW_PREFS_MAX).map(([cid, p]) => ({ id: cid, ...p }));
    const raw = JSON.stringify({ v: CREW_PREFS_VERSION, crews });
    if (raw.length > CREW_PREFS_MAX_CHARS) return false;
    st.setItem(CREW_PREFS_KEY, raw);
  } catch { return false; }
  for (const fn of Array.from(listeners)) { try { fn(); } catch { /* a listener's own trouble */ } }
  return true;
}
