/**
 * lib/performance-grade/grade.ts — THE PURE FUNCTION: components in, a grade out (lane/perf-grade).
 *
 *   score  = 100 × Σ(weight × value) / Σ(weight), over the parts the run could read (value !== null);
 *   letter = scale.letterFor(score);
 *   top    = the 2–3 parts that counted most (weight first, then the better score), the end card's rows;
 *   tips   = the 1–2 "next time" lines of the parts that cost the most (weight × (1 − value)), only parts under TIP_BELOW.
 *
 * Nothing here pays anything: the grade is shown and kept on this device (store.ts), never sent (owner rule for this lane: no XP,
 * credits or shards until the rewards plan decides).
 */
import { letterFor } from './scale';
import type { ComponentScore, PerformanceGrade, GradeFamily } from './types';

/** A part at or above this value is not worth a "next time" line. TUNED (new, flagged). */
export const TIP_BELOW = 0.8;
/** The end card shows this many parts behind the grade. */
export const TOP_PARTS = 3;
/** The line when every part was strong: still a "next time", never a verdict. */
export const KEEP_GOING_TIP = 'Next time, keep the same plan and try a tougher rival.';

export const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** Linear 0..1 between `lo` (0) and `hi` (1), clamped; `lo > hi` reads downhill (fewer is better). */
export function ramp(x: number, lo: number, hi: number): number {
  if (!Number.isFinite(x)) return 0;
  if (hi === lo) return x >= hi ? 1 : 0;
  return clamp01((x - lo) / (hi - lo));
}

/** The weighted score (0..100) of the parts that have a value; null when none does. */
export function weightedScore(components: readonly ComponentScore[]): number | null {
  let num = 0, den = 0;
  for (const c of components) {
    if (c.value === null || !(c.weight > 0)) continue;
    num += c.weight * clamp01(c.value);
    den += c.weight;
  }
  return den > 0 ? (100 * num) / den : null;
}

export function gradeFromComponents(mode: string, family: GradeFamily, components: readonly ComponentScore[]): PerformanceGrade | null {
  const read = components.filter((c) => c.value !== null && c.weight > 0);
  const score = weightedScore(read);
  if (score === null) return null;
  const rounded = Math.round(score * 10) / 10;
  const top = [...read]
    .sort((a, b) => b.weight - a.weight || (b.value ?? 0) - (a.value ?? 0))
    .slice(0, TOP_PARTS);
  const costs = read
    .filter((c) => (c.value ?? 0) < TIP_BELOW)
    .map((c) => ({ c, cost: c.weight * (1 - (c.value ?? 0)) }))
    .sort((a, b) => b.cost - a.cost);
  const tips: string[] = [];
  for (const { c } of costs) { if (!tips.includes(c.tip)) tips.push(c.tip); if (tips.length === 2) break; }
  if (tips.length === 0) tips.push(KEEP_GOING_TIP);
  return { mode, family, letter: letterFor(rounded), score: rounded, components: [...read], top, tips };
}
