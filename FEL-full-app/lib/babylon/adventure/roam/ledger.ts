/**
 * QUALITY PASS 18: the day's ledger, so roaming cannot be farmed. THIS DEVICE ONLY: one versioned localStorage key, rebuilt
 * field by field, anything unreadable read as a fresh day. Nothing is sent anywhere and no account, table or save field is
 * touched. No new currency: the only things counted are the day's groups and the day's challenge starts.
 *
 *   slots    groups the player has started restoring today (a slot is spent at the first restored foe): the spawner stops
 *            at the day's count, so the XP the fights themselves pay (stats/index.ts XP_MONSTER_KO a foe) is bounded too.
 *   paid     groups paid their restore reward today, and `xp` the XP this pass has paid today (groups and challenges).
 *   starts   challenges started today, all of them together. A retry is free and is a start.
 *   cleared  the challenges already paid today: a second clear the same day pays nothing.
 *
 * A cleared device store resets the day: that is a known hole of device-only storage, the same one the other device ledgers
 * of this app have. Closing it needs the account, which is a schema decision this pass does not take.
 */

import { ROAM_CHALLENGES_DATA, ROAM_ENCOUNTERS_DATA } from './data';

export const ROAM_STORAGE_KEY = 'fel.adv.roam.v1';
export const ROAM_LEDGER_VERSION = 1;

export interface RoamLedger { day: number; slots: number; paid: number; xp: number; starts: number; cleared: string[] }

export const emptyLedger = (day = 0): RoamLedger => ({ day, slots: 0, paid: 0, xp: 0, starts: 0, cleared: [] });

const whole = (v: unknown, max: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : 0);

/** Read a stored ledger for `day`: another day, another version or junk is a fresh day. */
export function parseLedger(raw: string | null | undefined, day: number): RoamLedger {
  if (!raw) return emptyLedger(day);
  try {
    const v = JSON.parse(raw) as Record<string, unknown> | null;
    if (!v || typeof v !== 'object' || Array.isArray(v) || v.v !== ROAM_LEDGER_VERSION || v.day !== day) return emptyLedger(day);
    const known = new Set(ROAM_CHALLENGES_DATA.map((c) => c.id));
    const cleared = Array.isArray(v.cleared) ? [...new Set(v.cleared.filter((x): x is string => typeof x === 'string' && known.has(x)))] : [];
    return { day, slots: whole(v.slots, 1000), paid: whole(v.paid, 1000), xp: whole(v.xp, 1_000_000), starts: whole(v.starts, 1000), cleared };
  } catch { return emptyLedger(day); }
}

export const serializeLedger = (l: RoamLedger): string => JSON.stringify({ v: ROAM_LEDGER_VERSION, day: l.day, slots: l.slots, paid: l.paid, xp: l.xp, starts: l.starts, cleared: l.cleared });

export interface RoamStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }

export interface LedgerStore {
  /** The ledger for `day` (a new day starts empty). The same object until the day changes. */
  of(day: number): RoamLedger;
  /** Keep it (best effort: a full or closed store is not an error). */
  keep(): void;
}

/** A ledger kept in `storage` (null = kept in memory for this visit only). */
export function ledgerStore(storage: RoamStorage | null): LedgerStore {
  let cur: RoamLedger | null = null;
  return {
    of(day) {
      if (cur && cur.day === day) return cur;
      let raw: string | null = null;
      try { raw = storage ? storage.getItem(ROAM_STORAGE_KEY) : null; } catch { raw = null; }
      cur = parseLedger(raw, day);
      return cur;
    },
    keep() {
      if (!cur || !storage) return;
      try { storage.setItem(ROAM_STORAGE_KEY, serializeLedger(cur)); } catch { /* best effort */ }
    },
  };
}

/** This device's store, or null outside a browser. */
export function deviceStorage(): RoamStorage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

/** The player's own day, as a whole number (local midnight to local midnight). */
export function dayOf(now: Date): number {
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
}

/** The most XP this pass can pay in one day: every slot's richest group, and each challenge once. */
export function maxPassXpPerDay(groupsPerDay: number): number {
  const richest = Math.max(...ROAM_ENCOUNTERS_DATA.map((e) => e.xp));
  return Math.max(0, Math.floor(groupsPerDay)) * richest + ROAM_CHALLENGES_DATA.reduce((s, c) => s + c.xp, 0);
}
