#!/usr/bin/env tsx
/**
 * scripts/agents-survey.mts — take the fleet's pulse from git and print it (docs/AGENT-YARD.md).
 *
 *   npx tsx scripts/agents-survey.mts                     # the readout
 *   npx tsx scripts/agents-survey.mts --json              # the same, as JSON
 *   npx tsx scripts/agents-survey.mts --out .agents-survey.json
 *
 * The work is in lib/agents/surveyRun.ts, which the dev-only route uses too, so there is one implementation.
 * It is read-only and offline: see that file's header for exactly which git commands run and why none of them write.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// (a .mts shell reads the repo's CommonJS-shaped TypeScript through its default export: tsx's ESM interop, as
//  scripts/nexus-hub-request.mts does)
type FleetMod = typeof import('../lib/agents/fleet');
type StateMod = typeof import('../lib/agents/agentState');
type RunMod = typeof import('../lib/agents/surveyRun');
const fleetMod = (await import('../lib/agents/fleet.ts')) as unknown as { default?: FleetMod } & FleetMod;
const stateMod = (await import('../lib/agents/agentState.ts')) as unknown as { default?: StateMod } & StateMod;
const runMod = (await import('../lib/agents/surveyRun.ts')) as unknown as { default?: RunMod } & RunMod;
const { FLEET } = fleetMod.default ?? fleetMod;
const { agentStateOf, agentLineOf, tally } = stateMod.default ?? stateMod;
const { takeSurvey } = runMod.default ?? runMod;
type AgentState = import('../lib/agents/agentState').AgentState;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const survey = await takeSurvey({ cwd: ROOT });

if (argv.includes('--out')) {
  const abs = path.resolve(ROOT, argv[argv.indexOf('--out') + 1]);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, `${JSON.stringify(survey, null, 2)}\n`);
  process.stdout.write(`wrote ${path.relative(ROOT, abs)}\n`);
}

if (argv.includes('--json')) {
  process.stdout.write(`${JSON.stringify(survey, null, 2)}\n`);
  process.exit(0);
}

const byId = new Map(survey.facts.map((f) => [f.id, f]));
const states: AgentState[] = [];
const line = (name: string, state: AgentState, what: string) => `  ${state.padEnd(8)} ${name.padEnd(18)} ${what}`;
const out: string[] = [`fleet survey, against ${survey.against}, taken ${new Date(survey.takenMs).toISOString()}`, ''];
for (const def of FLEET) {
  const f = byId.get(def.id) ?? null;
  const s = agentStateOf(def, f, survey.takenMs);
  states.push(s);
  out.push(line(def.name, s, agentLineOf(def, f, s)));
}
if (survey.laneWorkers.length) {
  out.push('', '  lane workers, newest first');
  for (const w of survey.laneWorkers) {
    const def = { id: w.id, name: w.name, post: 'lane', tier: 'mixed', owns: '', refuses: '', feed: 'branch', source: 'git', hue: 0 } as const;
    const s = agentStateOf(def, w.facts, survey.takenMs);
    states.push(s);
    out.push(line(w.name, s, agentLineOf(def, w.facts, s)));
  }
}
const t = tally(states);
out.push('', `  ${t.working} working, ${t.review} waiting on a merge, ${t.blocked} blocked, ${t.idle} idle, ${t.offline} offline`);
if (survey.notes.length) { out.push('', '  notes'); for (const n of survey.notes) out.push(`    - ${n}`); }
process.stdout.write(`${out.join('\n')}\n`);
