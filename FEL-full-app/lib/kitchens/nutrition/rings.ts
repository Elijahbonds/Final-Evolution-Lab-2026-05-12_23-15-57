/**
 * lib/kitchens/nutrition/rings.ts — quality pass 6, item #60: THE DAY'S LOG AND THE FOUR RINGS (calories, protein, carbs, fat).
 * Pure but for the two storage helpers at the end.
 *
 * THE RINGS ADD UP CONFIRMED FOODS ONLY. A food is confirmed when the athlete adds it to the day: a matched food by "Add to
 * today", an unmatched part only after they pick a food and an amount for it (./parse.ts confirmFood). Nothing else reaches a
 * total, so each ring is exactly the sum of the confirmed rows under it.
 *
 * NO TARGET IS SET BY FEL. A ring fills against the athlete's OWN daily number when they have typed one, and is a plain total when
 * they have not. FEL suggests no calorie or macro goal, no deficit, no diet: this is a log, not advice about what to eat.
 *
 * ADULTS ONLY: it is mounted on the adult Fuel floor only (app/kitchens/fuel/page.tsx, lib/kitchens/audience.ts: under 18 or an
 * unknown age sees no calorie or macro number anywhere in Kitchens). Kept on this device; nothing is sent.
 */
import { isDay } from '@/lib/progress/consistency';
import type { Macros } from '../types';
import { foodById, macrosFor } from './foods';
import type { ParsedFood } from './parse';

export type RingId = 'kcal' | 'proteinG' | 'carbG' | 'fatG';
export const RING_IDS: readonly RingId[] = ['kcal', 'proteinG', 'carbG', 'fatG'];
export const RING_LABEL: Readonly<Record<RingId, string>> = { kcal: 'Calories', proteinG: 'Protein', carbG: 'Carbs', fatG: 'Fat' };
export const RING_UNIT: Readonly<Record<RingId, string>> = { kcal: 'kcal', proteinG: 'g', carbG: 'g', fatG: 'g' };

/** One confirmed food in a day's log. The macros are worked out again from the food list on every read, never trusted from storage. */
export interface LogRow { id: string; foodId: string; grams: number; label: string }
export interface NutritionState { v: 1; days: Record<string, LogRow[]>; targets: Partial<Macros> | null }
export interface NutritionStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }

export const NUTRITION_STORE_KEY = 'fel.kitchens.nutrition.v1';
/** Days kept on the device, newest first. */
export const NUTRITION_DAYS_KEPT = 60;
export const ROWS_DAY_MAX = 60;
/** The most a typed daily target can be (a guard against a typo, not a recommendation). */
export const TARGET_MAX: Readonly<Macros> = { kcal: 10000, proteinG: 1000, carbG: 2000, fatG: 1000 };

export const emptyNutritionState = (): NutritionState => ({ v: 1, days: {}, targets: null });

const ZERO: Macros = { kcal: 0, proteinG: 0, carbG: 0, fatG: 0 };
const r1 = (v: number): number => Math.round(v * 10) / 10;

/** The macros of one row, from the food list. A row whose food is no longer on the list counts nothing. */
export function rowMacros(row: Pick<LogRow, 'foodId' | 'grams'>): Macros {
  const food = foodById(row.foodId);
  return food && row.grams > 0 ? macrosFor(food, row.grams) : ZERO;
}

/** The sum of the rows: each ring's total is exactly the sum of its confirmed foods. */
export function totalsOf(rows: readonly Pick<LogRow, 'foodId' | 'grams'>[]): Macros {
  const t = rows.map(rowMacros).reduce((a, m) => ({ kcal: a.kcal + m.kcal, proteinG: a.proteinG + m.proteinG, carbG: a.carbG + m.carbG, fatG: a.fatG + m.fatG }), ZERO);
  return { kcal: Math.round(t.kcal), proteinG: r1(t.proteinG), carbG: r1(t.carbG), fatG: r1(t.fatG) };
}

export interface Ring { id: RingId; label: string; unit: string; total: number; target: number | null; /** 0..1 of the athlete's own target; null with none. */ share: number | null; text: string }

export function ringsFor(totals: Macros, targets: Partial<Macros> | null | undefined): Ring[] {
  return RING_IDS.map((id): Ring => {
    const t = targets?.[id];
    const target = typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : null;
    const total = totals[id];
    return {
      id, label: RING_LABEL[id], unit: RING_UNIT[id], total, target,
      share: target ? Math.min(1, total / target) : null,
      text: target ? `${RING_LABEL[id]}: about ${total} of your ${target} ${RING_UNIT[id]}` : `${RING_LABEL[id]}: about ${total} ${RING_UNIT[id]}`,
    };
  });
}

/** Add confirmed foods to a day. Rows past ROWS_DAY_MAX, and anything that is not a food on the list, are not added. */
export function addConfirmed(s: NutritionState, day: string, foods: readonly Pick<ParsedFood, 'foodId' | 'grams' | 'name'>[]): NutritionState {
  if (!isDay(day)) return s;
  const have = s.days[day] ?? [];
  const next = [...have];
  for (const f of foods) {
    if (next.length >= ROWS_DAY_MAX) break;
    if (!foodById(f.foodId) || !(f.grams > 0)) continue;
    next.push({ id: `${day}:${next.length + 1}:${f.foodId}`, foodId: f.foodId, grams: f.grams, label: f.name });
  }
  if (next.length === have.length) return s;
  return prune({ ...s, days: { ...s.days, [day]: next } });
}

export function removeRow(s: NutritionState, day: string, rowId: string): NutritionState {
  const have = s.days[day];
  if (!have || !have.some((r) => r.id === rowId)) return s;
  return { ...s, days: { ...s.days, [day]: have.filter((r) => r.id !== rowId) } };
}

/** The athlete's own daily numbers. A blank, zero or out-of-range field clears that ring's target. */
export function setTargets(s: NutritionState, raw: Partial<Record<RingId, unknown>>): NutritionState {
  const out: Partial<Macros> = {};
  for (const id of RING_IDS) {
    const v = Math.round(Number(raw[id]));
    if (Number.isFinite(v) && v > 0 && v <= TARGET_MAX[id]) out[id] = v;
  }
  return { ...s, targets: Object.keys(out).length ? out : null };
}

function prune(s: NutritionState): NutritionState {
  const keep = Object.keys(s.days).sort().reverse().slice(0, NUTRITION_DAYS_KEPT);
  return { ...s, days: Object.fromEntries(keep.map((d) => [d, s.days[d]])) };
}

const browserStore = (): NutritionStorage | null => { try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; } };

export function readNutritionState(st: NutritionStorage | null = browserStore()): NutritionState {
  try {
    const o = JSON.parse(st?.getItem(NUTRITION_STORE_KEY) ?? 'null') as { v?: unknown; days?: unknown; targets?: unknown } | null;
    if (!o || o.v !== 1 || !o.days || typeof o.days !== 'object') return emptyNutritionState();
    const days: Record<string, LogRow[]> = {};
    for (const [day, rows] of Object.entries(o.days as Record<string, unknown>)) {
      if (!isDay(day) || !Array.isArray(rows)) continue;
      days[day] = rows.filter((r): r is LogRow => !!r && typeof r.id === 'string' && !!foodById(r.foodId) && typeof r.grams === 'number' && r.grams > 0 && typeof r.label === 'string').slice(0, ROWS_DAY_MAX);
    }
    return prune(setTargets({ v: 1, days, targets: null }, (o.targets ?? {}) as Partial<Record<RingId, unknown>>));
  } catch { return emptyNutritionState(); }
}

export function writeNutritionState(s: NutritionState, st: NutritionStorage | null = browserStore()): void {
  try { st?.setItem(NUTRITION_STORE_KEY, JSON.stringify(s)); } catch { /* private browsing: kept for this visit only */ }
}
