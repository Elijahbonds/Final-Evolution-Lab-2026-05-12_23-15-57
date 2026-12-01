/**
 * GARDEN EXHIBITIONS, slice 5 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.5): a cosmetic run between the garden's creatures on a fixed
 * course — out across the plaza, round the sand pit, past the climb wall's foot, along the pond's bank and home. The result comes from
 * the creatures' stats and the course alone: no luck roll, no currency, no XP, no item. A win adds a ribbon to the partner's card
 * (`sanctuary.ribbons`, a story flag), and that is all. `[PLACEHOLDER]` "Garden run". PLANNED: the model and its test; the race on
 * screen comes with sanctuary.exhibitionsOn (OFF until measured on the phone rig).
 *
 * Pure: no Babylon, no clock, no Math.random.
 */

import type { AdventureSave } from '@/lib/babylon/adventure/contracts';
import type { PrqAttr } from '@/lib/prq';
import type { Shape } from './roster';

export const SANCTUARY_EXHIBITIONS_ON = 0;
export const RACE_LABEL = '[PLACEHOLDER] Garden run';
export const RIBBONS_FLAG = 'sanctuary.ribbons';

/** The course: the plaza, round the sand pit, the climb wall's foot, the pond's bank, home (m). Every leg on open ground. */
export const COURSE: readonly (readonly [number, number])[] = [[0, -9], [-11, -8], [-18, -11], [-12, 5], [6, 4], [14, -4], [10, 9], [2, 8], [0, -9]];
/** Turns slow a runner by (1 − agility/100) × this per radian of turn. */
export const CORNER_COST = 0.35;
/** Endurance: past this fraction of the course a runner with low endurance tires. */
export const TIRE_FROM = 0.6;
const SHAPE_RUN: Readonly<Record<Shape, number>> = { quad: 4.2, strider: 4.8, round: 3.0, person: 4.5 };

export interface Runner { id: string; shape: Shape; attrs: Partial<Record<PrqAttr, number>> }
export interface RaceResult { order: string[]; times: Record<string, number> }

const stat = (r: Runner, k: PrqAttr): number => Math.max(0, Math.min(100, r.attrs[k] ?? 30));

/** One runner's time on the course (s): leg by leg, its speed from its body and its speed stat, its corners from its agility, its
 *  last stretch from its endurance. */
export function runTime(r: Runner): number {
  const top = SHAPE_RUN[r.shape] * (0.8 + 0.4 * stat(r, 'speed') / 100);
  let total = 0, len = 0, done = 0;
  for (let i = 1; i < COURSE.length; i++) len += Math.hypot(COURSE[i][0] - COURSE[i - 1][0], COURSE[i][1] - COURSE[i - 1][1]);
  for (let i = 1; i < COURSE.length; i++) {
    const [ax, az] = COURSE[i - 1], [bx, bz] = COURSE[i];
    const d = Math.hypot(bx - ax, bz - az);
    const tired = done / len > TIRE_FROM ? 1 - 0.25 * (1 - stat(r, 'endurance') / 100) : 1;
    total += d / (top * tired);
    if (i + 1 < COURSE.length) {
      const [cx, cz] = COURSE[i + 1];
      let turn = Math.abs(Math.atan2(cx - bx, cz - bz) - Math.atan2(bx - ax, bz - az));
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      total += turn * CORNER_COST * (1 - stat(r, 'agility') / 100);
    }
    done += d;
  }
  return Math.round(total * 1000) / 1000;
}

/** The race: every runner's time, fastest first (a tie goes by id, so it never depends on luck or order). */
export function race(runners: readonly Runner[]): RaceResult {
  const times: Record<string, number> = {};
  for (const r of runners) times[r.id] = runTime(r);
  return { order: [...runners].map((r) => r.id).sort((a, b) => times[a] - times[b] || a.localeCompare(b)), times };
}

export function readRibbons(save: Pick<AdventureSave, 'story'>): number {
  const v = save.story.flags[RIBBONS_FLAG];
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(999, Math.floor(v)) : 0;
}
/** A win's ribbon: the save's only change. */
export function withRibbon(save: AdventureSave): AdventureSave {
  return { ...save, story: { ...save.story, flags: { ...save.story.flags, [RIBBONS_FLAG]: readRibbons(save) + 1 } } };
}
