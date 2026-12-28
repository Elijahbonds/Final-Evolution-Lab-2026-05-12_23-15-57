// modeBudgets — one row per non-dunk mode, and the look effects' cost registry (quality pass 8, plan #55).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { READY_BUDGET_MS } from '@/lib/babylon/core/perfReadout';
import { MOBILE_BUDGET } from '@/lib/babylon/core/PerfMonitor';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import {
  BUDGET_METRICS, FIRST_PLAY_BUDGET_MS, LOOK_EFFECTS_BUDGET_MS, LOOK_EFFECT_COSTS, lookCostVerdict, modeBudgetTable, reportLimitsFor,
  type LookEffectCost, type MobileBudgetTable,
} from './modeBudgets';
import { nonDunkModes, parseRegistry } from './qaModes';

const TABLE = JSON.parse(readFileSync('lib/babylon/config/mobileBudget.json', 'utf8')) as MobileBudgetTable;
const KEYS = parseRegistry(readFileSync('lib/babylon/modes/registry.ts', 'utf8'));

describe('#55: the per-mode budget table', () => {
  it('EVERY enabled non-dunk mode has a measured row (a new mode without one fails here, not in a printout)', () => {
    const t = modeBudgetTable(TABLE, nonDunkModes(KEYS));
    expect(t.missing).toEqual([]);
    expect(t.rows.map((r) => r.modeId)).toEqual(nonDunkModes(KEYS));
    expect(t.rows.length).toBeGreaterThanOrEqual(28);
    expect(t.measuredAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('every row carries the mode\'s own limits and the three bars every mode shares', () => {
    for (const r of modeBudgetTable(TABLE, nonDunkModes(KEYS)).rows) {
      for (const m of BUDGET_METRICS) expect(r.limits[m], `${r.modeId}.${m}`).toBe(TABLE.modes[r.modeId].budget[m]);
      expect(r).toMatchObject({ fpsTarget: 60, fpsFloor: 30, lookEffectsMs: 1.5, firstPlayMs: 8000 });
      // inside the phone ceiling, or named as already over it (a finding for the mode's lane, frozen: never a silent pass)
      for (const m of BUDGET_METRICS) if (!r.overCeiling.includes(m)) expect(r.limits[m], `${r.modeId}.${m}`).toBeLessThanOrEqual(TABLE.ceiling[m]);
    }
  });

  it('the shared bars are the plan\'s and the owner\'s numbers, held in one place each', () => {
    expect(LOOK_EFFECTS_BUDGET_MS).toBe(1.5);                 // plan #55
    expect(FIRST_PLAY_BUDGET_MS).toBe(READY_BUDGET_MS);       // OWNER-DECISIONS 2026-10-20: playable in 8 s
    expect(TABLE.ceiling.drawCalls).toBe(MOBILE_BUDGET.drawCalls);
  });

  it('the registered places that are not enabled: a row where one was measured, named as missing where not', () => {
    const t = modeBudgetTable(TABLE, nonDunkModes(KEYS, 'registered'));
    expect(t.rows.map((r) => r.modeId)).toEqual(expect.arrayContaining(['city', 'sanctuary', 'venice_hub']));
    for (const id of t.missing) expect(TABLE.modes[id]).toBeUndefined();
  });

  it('a mode with no row is reported, never given an invented budget; a dunk mode is refused', () => {
    const t = modeBudgetTable(TABLE, ['onevone', 'not_a_mode']);
    expect(t.missing).toEqual(['not_a_mode']);
    expect(t.rows).toHaveLength(1);
    expect(reportLimitsFor(TABLE, 'not_a_mode')).toBeNull();
    expect(reportLimitsFor(TABLE, 'onevone')).toEqual({ drawCalls: TABLE.modes.onevone.budget.drawCalls, activeMeshes: TABLE.modes.onevone.budget.activeMeshes, textureMb: TABLE.modes.onevone.budget.textureMb, readyMs: 8000 });
    expect(() => modeBudgetTable(TABLE, ['dunk'])).toThrow(/dunk mode/);
  });
});

describe('#55: the look effects\' cost registry', () => {
  it('covers Phase 5\'s look items once each, and its allowances add up to the plan\'s 1.5 ms', () => {
    expect(LOOK_EFFECT_COSTS.map((c) => c.item).sort()).toEqual([25, 26, 27, 28, 29, 30]);
    expect(new Set(LOOK_EFFECT_COSTS.map((c) => c.id)).size).toBe(LOOK_EFFECT_COSTS.length);
    expect(LOOK_EFFECT_COSTS.reduce((a, c) => a + c.allowanceMs, 0)).toBeCloseTo(LOOK_EFFECTS_BUDGET_MS, 6);
  });

  it('NO NUMBER IS INVENTED: an effect is measured (with where) or null; a named knob is a real knob', () => {
    for (const c of LOOK_EFFECT_COSTS) {
      if (c.measuredMs !== null) { expect(c.measuredMs).toBeGreaterThanOrEqual(0); expect(c.measuredOn, c.id).toBeTruthy(); }
      if (c.knob !== null) expect(FEEL_KNOB_BY_ID.has(c.knob), `${c.id}: ${c.knob}`).toBe(true);
    }
  });

  it('unmeasured effects that are on are "unproven", never a pass; nothing on is a pass', () => {
    expect(lookCostVerdict([]).verdict).toBe('pass');
    const none: LookEffectCost[] = [{ id: 'x', item: 25, what: '', knob: null, allowanceMs: 1.5, measuredMs: null }];
    expect(lookCostVerdict(['x'], none)).toMatchObject({ verdict: 'unproven', unmeasured: ['x'], measuredSumMs: 0 });
    // today's registry: whatever is still unmeasured keeps "all on" from passing
    const unmeasured = LOOK_EFFECT_COSTS.filter((c) => c.measuredMs === null).map((c) => c.id);
    expect(lookCostVerdict(LOOK_EFFECT_COSTS.map((c) => c.id)).unmeasured).toEqual(unmeasured);
    if (unmeasured.length) expect(lookCostVerdict(LOOK_EFFECT_COSTS.map((c) => c.id)).verdict).not.toBe('pass');
    expect(() => lookCostVerdict(['nope'])).toThrow(/no look effect/);
  });

  it('with measurements: inside the budget passes, over it fails, and an effect over its own share is named', () => {
    const costs: LookEffectCost[] = [
      { id: 'a', item: 25, what: '', knob: null, allowanceMs: 0.5, measuredMs: 0.4, measuredOn: 'test' },
      { id: 'b', item: 26, what: '', knob: null, allowanceMs: 0.5, measuredMs: 0.7, measuredOn: 'test' },
      { id: 'c', item: 27, what: '', knob: null, allowanceMs: 0.5, measuredMs: 0.6, measuredOn: 'test' },
      { id: 'd', item: 28, what: '', knob: null, allowanceMs: 0.5, measuredMs: null },
    ];
    expect(lookCostVerdict(['a', 'b'], costs)).toMatchObject({ verdict: 'pass', measuredSumMs: 1.1, overAllowance: ['b'], unmeasured: [] });
    expect(lookCostVerdict(['a', 'b', 'c'], costs)).toMatchObject({ verdict: 'over', measuredSumMs: 1.7 });
    expect(lookCostVerdict(['a', 'd'], costs)).toMatchObject({ verdict: 'unproven', unmeasured: ['d'] });
    expect(lookCostVerdict(['a', 'b', 'c', 'd'], costs).verdict).toBe('over');   // over already, whatever d turns out to cost
  });
});
