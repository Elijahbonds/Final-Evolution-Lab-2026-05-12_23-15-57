// modeBudgets — ONE TABLE OF WHAT EACH MODE MAY COST A PHONE (quality pass 8, plan #55; docs/QA-GATE-RUNBOOK.md).
//
// Plan #55: "Keep added look effects within the planned budget (about 1.5 ms per frame on phones), keep phone texture
// memory within the per-mode limit, and stream arenas so first play starts fast."
//
// The measured half of this table already exists and stays where it is: lib/babylon/config/mobileBudget.json, written by
// scripts/probes/_perf-sweep.mts and guarded by scripts/mobile-budget-tests.ts (draw calls, active meshes, skinned bodies,
// texture MB, live particles; budget = measured x headroom, capped at the phone ceiling). This file adds NO measured number.
// It joins each of those rows to the three bars that are the same for every mode (the frame rate, the look-effect
// allowance, the load time), so a proof has one row to be read against, and it names the modes that have no row.
//
// Pure: the table (parsed JSON) in, rows out. The callers read the file.

import { FPS_FLOOR, FPS_TARGET, type ReportLimits } from './frameGate';
import { isDunkMode } from './qaModes';

/** Plan #55: "about 1.5 ms per frame on phones" for the look effects the quality plan adds, all of them together. */
export const LOOK_EFFECTS_BUDGET_MS = 1.5;
/** The owner's load budget (docs/OWNER-DECISIONS.md 2026-10-20, perfReadout.READY_BUDGET_MS): playable in 8 s on a mid-range phone. */
export const FIRST_PLAY_BUDGET_MS = 8000;

export const BUDGET_METRICS = ['drawCalls', 'activeMeshes', 'skinnedBodies', 'textureMb', 'particles'] as const;
export type BudgetMetric = (typeof BUDGET_METRICS)[number];
type Nums = Record<BudgetMetric, number>;

/** The part of mobileBudget.json this file reads. */
export interface MobileBudgetTable {
  measuredAt: string | null;
  ceiling: Nums;
  modes: Record<string, { measured: Nums; budget: Nums }>;
  knownOver?: Record<string, BudgetMetric[]>;
}

export interface ModeBudgetRow {
  modeId: string;
  /** The mode's own limits (mobileBudget.json `budget`). */
  limits: Nums;
  /** Metrics the mode is already over the phone ceiling on (mobileBudget.json `knownOver`): frozen, a finding for its lane. */
  overCeiling: BudgetMetric[];
  /** The same for every mode. */
  fpsTarget: number;
  fpsFloor: number;
  lookEffectsMs: number;
  firstPlayMs: number;
}

export interface ModeBudgetTable {
  measuredAt: string | null;
  rows: ModeBudgetRow[];
  /** Asked-for modes with no measured row: their budgets are OWED (run the sweep), never invented here. */
  missing: string[];
}

/** Pure: the gate's table for `modeIds` (dunk modes are refused: the plan puts them out of scope). */
export function modeBudgetTable(table: MobileBudgetTable, modeIds: readonly string[]): ModeBudgetTable {
  const rows: ModeBudgetRow[] = [];
  const missing: string[] = [];
  for (const id of modeIds) {
    if (isDunkMode(id)) throw new Error(`modeBudgets: "${id}" is a dunk mode, outside the quality plan`);
    const r = table.modes[id];
    if (!r) { missing.push(id); continue; }
    rows.push({
      modeId: id,
      limits: { ...r.budget },
      overCeiling: [...(table.knownOver?.[id] ?? [])],
      fpsTarget: FPS_TARGET, fpsFloor: FPS_FLOOR,
      lookEffectsMs: LOOK_EFFECTS_BUDGET_MS, firstPlayMs: FIRST_PLAY_BUDGET_MS,
    });
  }
  return { measuredAt: table.measuredAt, rows, missing };
}

/** Pure: what a phone report is held to for one mode, or null when the mode has no row. */
export function reportLimitsFor(table: MobileBudgetTable, modeId: string): ReportLimits | null {
  const r = table.modes[modeId];
  if (!r) return null;
  return { drawCalls: r.budget.drawCalls, activeMeshes: r.budget.activeMeshes, textureMb: r.budget.textureMb, readyMs: FIRST_PLAY_BUDGET_MS };
}

// ── the look effects' cost registry ────────────────────────────────────────────────────────────────────────────────────────
/**
 * One look effect the quality plan adds, and what it costs a phone frame.
 *   measuredMs  null until someone measures it on the phone rig or a phone (a before/after of `knob` with the PERF tab,
 *               docs/QA-GATE-RUNBOOK.md "Look-effect cost"). NEVER filled in from a guess.
 *   allowanceMs this effect's share of the 1.5 ms. assumption: every share below is the agent's split, not the plan's and
 *               not a measurement; the plan gives only the total.
 */
export interface LookEffectCost {
  id: string;
  /** The plan item. */
  item: number;
  what: string;
  /** The feel knob that turns it on, once its pass names one; null = not wired to a knob in this registry yet. */
  knob: string | null;
  allowanceMs: number;
  measuredMs: number | null;
  measuredOn?: string;
}

/** assumption: the split of the plan's 1.5 ms across Phase 5's look items (#25–#30). Sums to 1.5. No row is measured. */
export const LOOK_EFFECT_COSTS: readonly LookEffectCost[] = [
  { id: 'keyLight', item: 25, what: 'one clear key light per time of day, with warm or cool fill', knob: null, allowanceMs: 0.2, measuredMs: null },
  { id: 'contactShadows', item: 26, what: 'a contact shadow under every character and grounded prop', knob: null, allowanceMs: 0.4, measuredMs: null },
  { id: 'skyHaze', item: 27, what: 'gradient skies, horizon haze, silhouette foliage', knob: null, allowanceMs: 0.2, measuredMs: null },
  { id: 'floorMaterials', item: 28, what: 'court and floor surface detail and light response', knob: null, allowanceMs: 0.3, measuredMs: null },
  { id: 'nightLights', item: 29, what: 'floodlight pools, floor sheen, the backboard edge light', knob: null, allowanceMs: 0.2, measuredMs: null },
  { id: 'livingArenas', item: 30, what: 'crowd and background life, benches, fences, signage', knob: null, allowanceMs: 0.2, measuredMs: null },
];

export interface LookCostVerdict {
  /** 'pass' only when every effect that is on has a measurement and their sum is inside the budget. */
  verdict: 'pass' | 'over' | 'unproven';
  measuredSumMs: number;
  budgetMs: number;
  unmeasured: string[];
  overAllowance: string[];
}

/** Pure: the effects that are on (by id) against the budget. An effect with no measurement makes the answer 'unproven', never 'pass'. */
export function lookCostVerdict(on: readonly string[], costs: readonly LookEffectCost[] = LOOK_EFFECT_COSTS, budgetMs = LOOK_EFFECTS_BUDGET_MS): LookCostVerdict {
  const live = costs.filter((c) => on.includes(c.id));
  const unknown = on.filter((id) => !costs.some((c) => c.id === id));
  if (unknown.length) throw new Error(`modeBudgets: no look effect "${unknown.join('", "')}" in the registry`);
  const unmeasured = live.filter((c) => c.measuredMs === null).map((c) => c.id);
  const measuredSumMs = Math.round(live.reduce((a, c) => a + (c.measuredMs ?? 0), 0) * 1000) / 1000;
  const overAllowance = live.filter((c) => c.measuredMs !== null && c.measuredMs > c.allowanceMs).map((c) => c.id);
  const verdict = measuredSumMs > budgetMs ? 'over' : unmeasured.length ? 'unproven' : 'pass';
  return { verdict, measuredSumMs, budgetMs, unmeasured, overAllowance };
}
