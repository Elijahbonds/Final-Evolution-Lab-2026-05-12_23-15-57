// phone-report — a real phone's PERF reports against the gate (quality pass 8, plan #53, #55, #70; docs/QA-GATE-RUNBOOK.md).
//
//   node --import tsx scripts/qa/phone-report.mts <reports.txt> [--device "iPhone 12, iOS 18.2"] [--label "city, lifeTime on"] [--out <dir>]
//
// <reports.txt> is the text the owner's PERF tab copies ("Copy report", docs/PHONE-PERF-CHECK.md), one report per game
// played, pasted one after another. Each is judged against:
//   #53  60 fps where the phone holds it, 30 fps the floor, no freeze          (lib/qa/frameGate.ts)
//   #55  the mode's own draw-call, active-mesh and texture-memory limits       (lib/babylon/config/mobileBudget.json)
//        and first play inside 8 s                                             (the owner's load budget, 2026-10-20)
// Dunk modes are reported but not judged (outside the quality plan).
// The phone is the proof; this only reads what it said. A software-GPU rig's report is refused by its tier and frame rate.
//
// Exit: 0 every judged report passed · 1 one failed · 2 one could not be judged (no budget row, no first-play time) · 3 could not start.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { APP_DIR, outRoot, parseArgs, stop, str, cjs } from './_args.mts';
import * as frameGateNs from '../../lib/qa/frameGate.ts';
const { judgePhoneReport, parsePerfReports } = cjs(frameGateNs);
import * as modeBudgetsNs from '../../lib/qa/modeBudgets.ts';
import type { MobileBudgetTable } from '../../lib/qa/modeBudgets.ts';
const { reportLimitsFor } = cjs(modeBudgetsNs);
import * as qaModesNs from '../../lib/qa/qaModes.ts';
const { isDunkMode } = cjs(qaModesNs);
import * as shotPlanNs from '../../lib/qa/shotPlan.ts';
const { datedFolder } = cjs(shotPlanNs);

const args = parseArgs(process.argv.slice(2));
const file = args._[0];
if (!file || !existsSync(file)) stop('phone-report: give the file of pasted PERF reports.\n  node --import tsx scripts/qa/phone-report.mts reports.txt --device "iPhone 12, iOS 18.2"');
const table = JSON.parse(readFileSync(join(APP_DIR, 'lib/babylon/config/mobileBudget.json'), 'utf8')) as MobileBudgetTable;
const { reports, bad } = parsePerfReports(readFileSync(file, 'utf8'));
if (!reports.length) stop(`phone-report: no "FEL perf report" block in ${file}.`);

const judged = reports.filter((r) => !isDunkMode(r.modeId)).map((r) => ({ report: r, ...judgePhoneReport(r, reportLimitsFor(table, r.modeId)) }));
const skipped = reports.filter((r) => isDunkMode(r.modeId)).map((r) => r.modeId);
for (const j of judged) {
  console.log(`${j.verdict.toUpperCase().padEnd(9)} ${j.modeId} · ${j.report.fps} fps · p95 ${j.report.frameP95} ms · guard ${j.report.guard ? `cap ${j.report.guard.cap ?? 'off'} L${j.report.guard.level}` : 'off'}`);
  for (const c of j.checks.filter((x) => x.ok !== true)) console.log(`    ${c.ok === false ? '✗' : '?'} ${c.name}: ${c.detail}`);
}
if (skipped.length) console.log(`not judged (dunk modes, outside the plan): ${skipped.join(', ')}`);
for (const b of bad) console.log(`could not read a report: ${b}`);

const out = resolve(str(args.out) || join(outRoot(), 'phone', datedFolder(new Date())));
mkdirSync(out, { recursive: true });
const name = `phone-report-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
writeFileSync(join(out, name), JSON.stringify({ version: 1, at: new Date().toISOString(), device: str(args.device), label: str(args.label), source: resolve(file), budgetsMeasuredAt: table.measuredAt, judged, skipped, unreadable: bad }, null, 2) + '\n');
console.log(`→ ${join(out, name)}`);
if (!str(args.device)) console.log('note: no --device given. A proof names the phone (model and OS version).');
process.exit(judged.some((j) => j.verdict === 'fail') || bad.length ? 1 : judged.some((j) => j.verdict === 'unproven') ? 2 : 0);
