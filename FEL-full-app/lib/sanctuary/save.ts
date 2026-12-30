/**
 * THE SANCTUARY'S SAVE, slices 1–2 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.6). The garden's state lives in the Adventure save, the
 * same document and path as the rest of Adventure progress (device first; the account only under the save policy, off until the
 * owner applies the Adventure save table). Like the Coast's creature log (lib/adventure/coast/creatureLog.ts), it is STORY FLAGS:
 * the save already sanitises, caps (256) and migrates them, so the garden needs no new field, no save version and NO SCHEMA CHANGE.
 *
 *   sanctuary.c.<id>     one creature's care: "1|mood|full|aff|affDay|day|atMin" (a short string; junk reads as a fresh creature)
 *   sanctuary.basket     the fruit you carry: "red|blue|gold" counts
 *
 * Pure: the save in, a new save out (the keeper below loads and stores it).
 */

import type { AdventureSave } from '@/lib/babylon/adventure/contracts';
import { loadAdventureSave, storeAdventureSave, type SaveStorage } from '@/lib/babylon/adventure/save/deviceStore';
import type { SavePolicy } from '@/lib/babylon/adventure/save/policy';
import { freshCare, type CareState } from './care';
import { FRUIT_KINDS, type FruitKind } from './layout';

export const CARE_PREFIX = 'sanctuary.c.';
export const BASKET_FLAG = 'sanctuary.basket';
export const careFlag = (id: string): string => `${CARE_PREFIX}${id}`;
/** The basket holds at most this many fruit in all (sanctuary.basketMax). */
export const BASKET_MAX = 6;

export type Basket = Record<FruitKind, number>;
export const emptyBasket = (): Basket => ({ red: 0, blue: 0, gold: 0 });

const fin = (s: string | undefined, lo: number, hi: number): number | null => {
  if (s === undefined || s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

export function encodeCare(s: CareState): string {
  return ['1', s.mood, s.full, s.aff, s.affDay, s.day, s.atMin].join('|');
}

/** A stored care string, or null for anything that is not one (the caller then starts the creature fresh). */
export function decodeCare(v: unknown): CareState | null {
  if (typeof v !== 'string' || v.length > 80) return null;
  const p = v.split('|');
  if (p.length !== 7 || p[0] !== '1') return null;
  const mood = fin(p[1], 0, 100), full = fin(p[2], 0, 100), aff = fin(p[3], 0, 100), affDay = fin(p[4], 0, 100);
  const day = fin(p[5], 0, 1e7), atMin = fin(p[6], 0, 1e10);
  if (mood === null || full === null || aff === null || affDay === null || day === null || atMin === null) return null;
  return { mood, full, aff, affDay, day: Math.floor(day), atMin: Math.floor(atMin) };
}

export function readCare(save: Pick<AdventureSave, 'story'>, id: string, nowMs: number, partner: boolean): CareState {
  return decodeCare(save.story.flags[careFlag(id)]) ?? freshCare(nowMs, partner);
}

export function withCare(save: AdventureSave, id: string, s: CareState): AdventureSave {
  return { ...save, story: { ...save.story, flags: { ...save.story.flags, [careFlag(id)]: encodeCare(s) } } };
}

export function readBasket(save: Pick<AdventureSave, 'story'>): Basket {
  const v = save.story.flags[BASKET_FLAG];
  const out = emptyBasket();
  if (typeof v !== 'string' || v.length > 32) return out;
  const p = v.split('|');
  let total = 0;
  FRUIT_KINDS.forEach((k, i) => {
    const n = Math.floor(fin(p[i], 0, BASKET_MAX) ?? 0);
    const take = Math.min(n, BASKET_MAX - total);
    out[k] = take; total += take;
  });
  return out;
}

export function withBasket(save: AdventureSave, b: Basket): AdventureSave {
  return { ...save, story: { ...save.story, flags: { ...save.story.flags, [BASKET_FLAG]: FRUIT_KINDS.map((k) => b[k]).join('|') } } };
}

export const basketTotal = (b: Basket): number => b.red + b.blue + b.gold;

/**
 * One visit's keeper: the Adventure save loaded once; a change folded in and stored the Adventure's way. It never writes when the
 * device copy could not be read cleanly (a corrupt save is the Adventure's to recover), as the Coast's LogKeeper does.
 */
export class GardenKeeper {
  private save: AdventureSave;
  readonly canStore: boolean;
  stores = 0;
  constructor(private readonly o: { now: () => number; policy: SavePolicy; storage?: SaveStorage | null }) {
    const r = loadAdventureSave({ now: o.now(), storage: o.storage });
    this.save = r.save;
    this.canStore = r.status === 'loaded' || r.status === 'migrated' || r.status === 'empty';
  }

  /** lane/travel: read the device's save again (the garden was built while you were still elsewhere). A copy that cannot be read cleanly changes nothing. */
  reload(): void { const r = loadAdventureSave({ now: this.o.now(), storage: this.o.storage }); if (r.status === 'loaded' || r.status === 'migrated') this.save = r.save; }

  get doc(): AdventureSave { return this.save; }

  update(fn: (save: AdventureSave) => AdventureSave | null): boolean {
    const next = fn(this.save);
    if (!next) return false;
    this.save = next;
    if (this.canStore) { storeAdventureSave(next, { now: this.o.now(), policy: this.o.policy, storage: this.o.storage }); this.stores++; }
    return true;
  }
}
