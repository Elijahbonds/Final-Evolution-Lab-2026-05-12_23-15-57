#!/usr/bin/env -S npx tsx
// WORLDS BUDGET GUARD (quality pass 26, 2026-12-23; docs/WORLDS-AND-PLANETS.md §3). No browser, no phone: it reads the data and
// calls the shipped counting rules. It is ARITHMETIC, NOT A MEASUREMENT.
//
// WHAT IT HOLDS, for every world in the registry (lib/babylon/adventure/worlds/registry.ts), whether its switch is on or off:
//   * the world names a row of lib/babylon/config/mobileBudget.json, and that row exists;
//   * the numbers in its spec are the numbers the story view's rules make for it (worlds/budget.ts countWorldView), so the spec
//     and the doc cannot drift from the code;
//   * the row's measured worst frame PLUS the whole undressed world still fits the row (as if all of it were in view on that frame);
//   * a world that says a phone has measured it names the date and the probe.
// WHAT IT DOES NOT HOLD: the dressing (story.worldDressed, ships 1) adds trims and nature-kit props to every story world, and the
// party, foes and particles are not in a world's count. It PRINTS the dressing's count beside the row's room; a world whose
// dressed count does not fit on paper and has no phone measurement is reported as OWED, not failed, because only a phone can say.
// ITS OWN CONTROL: the same world with 20 decor boxes must come out over the row. A guard that cannot see a regression fails.
//
//   npx tsx scripts/worlds-budget-tests.ts
import budget from '../lib/babylon/config/mobileBudget.json';
import { countWorldView, rowHeadroom, type BudgetRow } from '../lib/babylon/adventure/worlds/budget';
import { WORLD_REGISTRY } from '../lib/babylon/adventure/worlds/registry';
import { compileWorld } from '../lib/babylon/adventure/worlds/spec';
import { dressPlan } from '../lib/babylon/adventure/world/dress';

let failed = 0, passed = 0;
const ok = (c: boolean, msg: string) => { if (c) passed++; else { failed++; console.error(`  ✗ ${msg}`); } };
const rows = (budget as unknown as { modes: Record<string, BudgetRow> }).modes;

for (const { spec } of WORLD_REGISTRY) {
  const c = compileWorld(spec), row = rows[spec.budget.row];
  ok(!!row, `${spec.id}: its budget row "${spec.budget.row}" is not in mobileBudget.json`);
  if (!row) continue;
  const n = countWorldView(c.world, c.hubGate), b = spec.budget.counted;
  ok(b.meshes === n.meshes && b.draws === n.draws && b.triangles === n.triangles, `${spec.id}: the spec says ${JSON.stringify(b)}, the code makes ${JSON.stringify(n)}`);
  const bare = rowHeadroom(row, n);
  ok(bare.problems.length === 0, `${spec.id}: the undressed world does not fit its row: ${bare.problems.join('; ')}`);
  const m = spec.budget.phoneMeasured;
  ok(m === null || (/^\d{4}-\d{2}-\d{2}$/.test(m.date) && m.probe.length > 0), `${spec.id}: a phone measurement names its date and its probe`);
  // the control
  const many = { ...c.world, decor: Array.from({ length: 20 }, (_, i) => ({ x: i, z: 0, w: 1, d: 1, h: 1, color: '#ffffff' })) };
  ok(rowHeadroom(row, countWorldView(many, c.hubGate)).problems.length > 0, `${spec.id}: CONTROL: twenty more draws must come out over the row`);
  // the dressing: printed, and owed when it does not fit on paper
  const plan = dressPlan(c.world), models = new Set(plan.map((p) => p.model)).size;
  const trims = (c.world.pieces.some((p) => p.kind === 'flat') ? 1 : 0) + (c.world.pieces.some((p) => p.kind === 'block') ? 1 : 0);
  const dressed = rowHeadroom(row, { ...n, meshes: n.meshes + trims + models, draws: n.draws + trims + models });
  console.log(`  ${spec.id} (${spec.art.state}) in row ${spec.budget.row}: counted ${n.meshes} meshes / ${n.draws} draws / ${n.triangles} triangles; room on paper ${bare.draws} draws, ${bare.meshes} meshes.`);
  console.log(`    dressed (story.worldDressed): +${trims} trim meshes, +${plan.length} props over ${models} kit models (at least one draw each) → room on paper ${dressed.draws} draws.`);
  if (dressed.problems.length && !m) console.log(`    OWED: a phone measurement of the row with ${spec.id} in it. This is a count from code, not a measurement.`);
}

console.log(`\nworlds-budget-tests: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
