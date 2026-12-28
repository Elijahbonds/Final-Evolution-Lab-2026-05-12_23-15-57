// budget-table — the one table a mode's phone cost is read against (quality pass 8, plan #55; docs/QA-GATE-RUNBOOK.md).
//
//   node --import tsx scripts/qa/budget-table.mts [--scope enabled|registered] [--json]
//
// Prints, for every non-dunk mode, its limits from lib/babylon/config/mobileBudget.json beside the bars every mode shares
// (60 / 30 fps, 1.5 ms of look effects, first play in 8 s), the modes with no measured row, and the look-effect cost
// registry with what is still unmeasured. It measures nothing: scripts/probes/_perf-sweep.mts does.
//
// Exit: 0 every mode in scope has a row · 2 a mode has no row (its budget is owed) · 3 could not start.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_DIR, parseArgs, str, cjs } from './_args.mts';
import * as modeBudgetsNs from '../../lib/qa/modeBudgets.ts';
import type { MobileBudgetTable } from '../../lib/qa/modeBudgets.ts';
const { BUDGET_METRICS, LOOK_EFFECT_COSTS, LOOK_EFFECTS_BUDGET_MS, lookCostVerdict, modeBudgetTable } = cjs(modeBudgetsNs);
import * as qaModesNs from '../../lib/qa/qaModes.ts';
const { nonDunkModes, parseRegistry } = cjs(qaModesNs);

const args = parseArgs(process.argv.slice(2));
const table = JSON.parse(readFileSync(join(APP_DIR, 'lib/babylon/config/mobileBudget.json'), 'utf8')) as MobileBudgetTable;
const keys = parseRegistry(readFileSync(join(APP_DIR, 'lib/babylon/modes/registry.ts'), 'utf8'));
const t = modeBudgetTable(table, nonDunkModes(keys, str(args.scope, 'enabled') === 'registered' ? 'registered' : 'enabled'));
const look = lookCostVerdict(LOOK_EFFECT_COSTS.map((c) => c.id));
if (args.json === true) console.log(JSON.stringify({ ...t, lookEffects: LOOK_EFFECT_COSTS, lookVerdictAllOn: look }, null, 2));
else {
  console.log(`per-mode phone budgets (measured ${t.measuredAt}; every mode: ${t.rows[0]?.fpsTarget} fps target, ${t.rows[0]?.fpsFloor} floor, look effects ${LOOK_EFFECTS_BUDGET_MS} ms, first play ${(t.rows[0]?.firstPlayMs ?? 0) / 1000} s)`);
  console.log(`  ${'mode'.padEnd(26)} ${BUDGET_METRICS.map((m) => m.padStart(14)).join('')}`);
  for (const r of t.rows) console.log(`  ${r.modeId.padEnd(26)} ${BUDGET_METRICS.map((m) => String(r.limits[m]).padStart(14)).join('')}${r.overCeiling.length ? `   over the phone ceiling: ${r.overCeiling.join(', ')}` : ''}`);
  if (t.missing.length) console.log(`  no measured row (budget owed): ${t.missing.join(', ')}`);
  console.log(`\nlook effects (plan #25–#30), all on: ${look.verdict}; measured ${look.measuredSumMs} of ${look.budgetMs} ms; unmeasured: ${look.unmeasured.join(', ') || 'none'}`);
  for (const c of LOOK_EFFECT_COSTS) console.log(`  #${c.item} ${c.id.padEnd(16)} allowance ${c.allowanceMs} ms (assumption) · measured ${c.measuredMs === null ? 'no' : `${c.measuredMs} ms`} · knob ${c.knob ?? 'none named yet'}`);
}
process.exit(t.missing.length ? 2 : 0);
