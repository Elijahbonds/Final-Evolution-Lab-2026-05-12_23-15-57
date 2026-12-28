/**
 * QUALITY PASS 13 (audit Phase 12, first third) — the city's named people remember you (`city.peopleRemember`, ships 0).
 *
 *   what      per named person (cityLifePeople NPC_SCHEDULES, the voice cast's original characters): the days you met, the last day,
 *             and the last thing they saw you do. A "meeting" counts once a person a day, so the count is days, not taps.
 *   tier      stranger → familiar face → knows you → friend, from the days met (MEMORY_TIER_DAYS).
 *   where     THIS DEVICE ONLY: localStorage under one versioned key. No server, no schema, no network, nothing about who you are
 *             (the design doc's rules 5 and 6: no names, no places, no ages; everything on the device for under 18).
 *   safety    capped in people and in bytes; anything that does not parse, or is too big, is a fresh start; never throws (no
 *             window on the server, a storage that refuses, a full disk).
 *   reload    a person greets you from what they knew WHEN THE CITY LOADED (`tierAtLoad`, `seenAtLoad`): meeting someone now does
 *             not make them say "back again" a minute later; the next visit does.
 *
 * Pure apart from the storage handed in. Every number here is the agent's first cut (`assumption:`), unseen and unplayed.
 */

import { NPC_SCHEDULES } from './cityLifePeople';

/** city.peopleRemember: 1 = the named people remember you on this device; 0 = everyone is a stranger and the storage is untouched. */
export const CITY_PEOPLE_REMEMBER = 0;

/** The storage key. The version is in the key AND in the value: a later shape reads this one as a fresh start. */
export const CITY_MEMORY_KEY = 'fel.city.people.v1';
export const CITY_MEMORY_VERSION = 1;
/** assumption: at most this many people remembered (there are nine named today), the longest-unseen dropped first. */
export const MEMORY_MAX_PEOPLE = 32;
/** assumption: a stored value longer than this (characters) is not parsed: a fresh start. */
export const MEMORY_MAX_CHARS = 4096;
/** assumption: the days met at which a person is a familiar face, knows you, and is a friend. */
export const MEMORY_TIER_DAYS = [1, 3, 7] as const;

/** 0 stranger, 1 familiar face, 2 knows you, 3 friend. */
export type MemoryTier = 0 | 1 | 2 | 3;
export const MEMORY_TIER_NAMES = ['stranger', 'familiar face', 'knows you', 'friend'] as const;

/** The last thing a person saw you do. Later in this list wins within one day (a game is remembered over a walk past). */
export const SAW_KINDS = ['visit', 'run', 'hello', 'ride', 'jump', 'game'] as const;
export type SawKind = (typeof SAW_KINDS)[number];

/** What one person remembers: days met, the last day (whole local days since 1970), the last thing seen. */
export interface PersonMemory { met: number; day: number; saw: SawKind }
export interface MemoryStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

/** The people who remember: the named ones (a court regular is nobody in particular). */
export const MEMORY_PEOPLE: readonly string[] = NPC_SCHEDULES.filter((n) => n.name !== 'a court regular').map((n) => n.id);

export function tierOfDays(met: number): MemoryTier {
  return met >= MEMORY_TIER_DAYS[2] ? 3 : met >= MEMORY_TIER_DAYS[1] ? 2 : met >= MEMORY_TIER_DAYS[0] ? 1 : 0;
}

/** The local day of a moment (whole days since 1970 on the player's own clock). */
export function dayOf(now: Date): number {
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
}

const localStore = (): MemoryStore | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };
const isSaw = (v: unknown): v is SawKind => typeof v === 'string' && (SAW_KINDS as readonly string[]).includes(v);
const wholeIn = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** Pure: a stored value as people's memories; anything wrong (not JSON, another version, too big, a bad row) is dropped. */
export function parseMemory(raw: string | null | undefined): Map<string, PersonMemory> {
  const out = new Map<string, PersonMemory>();
  if (!raw || raw.length > MEMORY_MAX_CHARS) return out;
  try {
    const v = JSON.parse(raw) as { v?: unknown; p?: unknown } | null;
    if (!v || typeof v !== 'object' || v.v !== CITY_MEMORY_VERSION || !v.p || typeof v.p !== 'object' || Array.isArray(v.p)) return out;
    for (const [id, row] of Object.entries(v.p as Record<string, unknown>)) {
      if (out.size >= MEMORY_MAX_PEOPLE || !MEMORY_PEOPLE.includes(id) || !row || typeof row !== 'object') continue;
      const r = row as { met?: unknown; day?: unknown; saw?: unknown };
      if (!wholeIn(r.met, 1, 100_000) || !wholeIn(r.day, 0, 10_000_000) || !isSaw(r.saw)) continue;
      out.set(id, { met: r.met, day: r.day, saw: r.saw });
    }
  } catch { out.clear(); }
  return out;
}

/** Pure: what is written (the longest-unseen dropped past the cap). */
export function serializeMemory(people: ReadonlyMap<string, PersonMemory>): string {
  const rows = [...people.entries()].sort((a, b) => b[1].day - a[1].day).slice(0, MEMORY_MAX_PEOPLE);
  return JSON.stringify({ v: CITY_MEMORY_VERSION, p: Object.fromEntries(rows) });
}

export interface CityMemory {
  /** Whether anything is kept (false: the switch is off; nobody remembers and the storage is never touched). */
  readonly on: boolean;
  /** What this person knew of you when the city loaded (null: a stranger). */
  seenAtLoad(id: string): PersonMemory | null;
  tierAtLoad(id: string): MemoryTier;
  /** What they know now (this visit's meeting included). */
  now(id: string): PersonMemory | null;
  /** They met you today and saw this. Once a person a day counts as a day met; a bigger thing seen today replaces a smaller. */
  note(id: string, day: number, saw: SawKind): void;
  /** Forget everyone on this device. */
  clear(): void;
}

/** A memory nobody keeps (the switch off): every person a stranger, the storage never read or written. */
export const NO_MEMORY: CityMemory = { on: false, seenAtLoad: () => null, tierAtLoad: () => 0, now: () => null, note: () => {}, clear: () => {} };

/** The city's memory on this device, read once here. `on` false returns NO_MEMORY without touching the storage. */
export function openCityMemory(on: boolean, store: MemoryStore | null = on ? localStore() : null): CityMemory {
  if (!on) return NO_MEMORY;
  let loaded = new Map<string, PersonMemory>();
  try { loaded = parseMemory(store?.getItem(CITY_MEMORY_KEY)); } catch { loaded = new Map(); }
  const live = new Map<string, PersonMemory>([...loaded].map(([k, v]) => [k, { ...v }]));
  const write = (): void => { try { store?.setItem(CITY_MEMORY_KEY, serializeMemory(live)); } catch { /* a full or refused storage: this visit is not remembered */ } };
  return {
    on: true,
    seenAtLoad: (id) => loaded.get(id) ?? null,
    tierAtLoad: (id) => tierOfDays(loaded.get(id)?.met ?? 0),
    now: (id) => live.get(id) ?? null,
    note(id, day, saw) {
      if (!MEMORY_PEOPLE.includes(id) || !wholeIn(day, 0, 10_000_000) || !isSaw(saw)) return;
      const was = live.get(id);
      if (was && was.day === day) {
        if (SAW_KINDS.indexOf(saw) <= SAW_KINDS.indexOf(was.saw)) return;   // the same day, nothing bigger: no write
        live.set(id, { ...was, saw });
      } else if (was && was.day > day) return;   // a clock set back: keep what is there
      else live.set(id, { met: (was?.met ?? 0) + 1, day, saw });
      write();
    },
    clear() { live.clear(); loaded = new Map(); try { store?.removeItem(CITY_MEMORY_KEY); } catch { /* fine */ } },
  };
}
