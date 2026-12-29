// lane/rewards-b (owner 2026-12-17 rw5; rewards plan R17/G5): "a scan can only raise a ceiling", behind rewards.scanOnlyRaises,
// shipped 0. The brief's proof: the knob at 0 gives bit-identical caps.
import { describe, expect, it } from 'vitest';
import { ATTRIBUTES } from './attributes';
import { MIN_CEILING, NO_PRQ_CAP, PRQ_HEADROOM, ceilingFor, ceilingForRule, ceilingNote, clampToCeiling, withinCeiling } from './ceilings';
import type { PrqAxisId, RatedRow } from './types';
import { CREATOR_ROW_FOR, ratingCeilings } from '../hoops/hoopsBuild';
import { HOOPS_RATING_IDS, RATING_MAX } from '../../babylon/hoops/ratings';
import { REWARDS_SCAN_ONLY_RAISES } from '@/lib/rewards/switches';

/** ceilingFor exactly as it was (2026-09-14 rule, at 317e46b42): the reference. */
function oldCeiling(row: Pick<RatedRow, 'prqAxis' | 'max'>, axes?: Partial<Record<PrqAxisId, number>> | null): number {
  if (!row.prqAxis) return row.max;
  const measured = axes?.[row.prqAxis];
  if (!Number.isFinite(measured as number)) return NO_PRQ_CAP;
  const v = Math.max(0, Math.min(100, measured as number));
  return Math.max(MIN_CEILING, Math.min(row.max, Math.round(v + PRQ_HEADROOM)));
}

const AXES: PrqAxisId[] = ['strength', 'speed', 'endurance', 'agility', 'power', 'flexibility', 'recovery', 'mental'];
const rated = ATTRIBUTES.rows.filter((r) => (r as RatedRow).kind === 'rated') as RatedRow[];
const VALUES: Array<number | undefined> = [undefined, NaN, -5, 0, 1, 10, 30, 32.5, 33, 50, 60, 76, 77, 77.4, 80, 99, 100, 140, Infinity];

describe('rewards.scanOnlyRaises at 0 (shipped): bit for bit the old caps', () => {
  it('ships 0', () => { expect(REWARDS_SCAN_ONLY_RAISES).toBe(0); });
  it('every rated row, every axis value, as before', () => {
    expect(rated.length).toBeGreaterThan(10);
    let n = 0;
    for (const row of rated) for (const v of VALUES) {
      const axes = Object.fromEntries(AXES.map((a) => [a, v])) as Partial<Record<PrqAxisId, number>>;
      expect(ceilingFor(row, axes), `${row.id} ${v}`).toBe(oldCeiling(row, axes));
      expect(ceilingForRule(row, axes, false)).toBe(oldCeiling(row, axes));
      n++;
    }
    for (const row of rated) { expect(ceilingFor(row, null)).toBe(oldCeiling(row, null)); expect(ceilingFor(row)).toBe(oldCeiling(row)); }
    expect(n).toBeGreaterThan(200);
  });
  it('the hoops ceilings, the clamp, the check and the note, as before', () => {
    for (const v of VALUES) {
      const axes = Object.fromEntries(AXES.map((a) => [a, v])) as Partial<Record<PrqAxisId, number>>;
      const want = Object.fromEntries(HOOPS_RATING_IDS.map((id) => {
        const row = rated.find((r) => r.id === CREATOR_ROW_FOR[id]);
        return [id, Math.min(RATING_MAX, row ? oldCeiling(row, axes) : RATING_MAX)];
      }));
      expect(ratingCeilings(axes)).toEqual(want);
      for (const row of rated.slice(0, 12)) {
        expect(clampToCeiling(row, 999, axes)).toBe(Math.max(row.min, Math.min(oldCeiling(row, axes), 999)));
        expect(withinCeiling(row, oldCeiling(row, axes), axes)).toBe(row.min <= oldCeiling(row, axes));
        if (row.prqAxis && Number.isFinite(v as number)) expect(ceilingNote(row, axes)).toBe(`CEILING ${oldCeiling(row, axes)} · train to raise ${row.prqAxis}`);
      }
    }
  });
});

describe('the rule on (rw5, for the lane that turns it on)', () => {
  it('a scan never puts a ceiling under the no-scan line; a scan above it changes nothing either', () => {
    for (const row of rated.filter((r) => r.prqAxis)) for (const v of VALUES) {
      const axes = Object.fromEntries(AXES.map((a) => [a, v])) as Partial<Record<PrqAxisId, number>>;
      const on = ceilingForRule(row, axes, true);
      expect(on).toBeGreaterThanOrEqual(ceilingForRule(row, null, true));   // never below no scan
      expect(on).toBeGreaterThanOrEqual(oldCeiling(row, axes));             // never below the old rule
    }
  });
  it('the low-scan case the plan names (G5): measured 30 → 55 before, the no-scan cap with the rule', () => {
    const speed = rated.find((r) => r.prqAxis === 'speed')!;
    expect(ceilingForRule(speed, { speed: 30 }, false)).toBe(55);
    expect(ceilingForRule(speed, { speed: 30 }, true)).toBe(NO_PRQ_CAP);
  });
});
