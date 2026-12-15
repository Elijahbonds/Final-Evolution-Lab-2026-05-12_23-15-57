// finish-p10 (NEX-07, docs/NEXUS-ROADMAP.md §2.6–§2.7): the "AI drafts a mode" bar, OFFLINE, as a headless suite (ci-suite finds
// it). The ten fixed descriptions (tests/helpers/aiMode.ts), each with a HAND-WRITTEN draft standing in for a model's answer — no
// model is called, nothing leaves the machine — through the sanitiser, the one-command compiler and the scripted bot, on two seeds.
// Prints the table, labelled OFFLINE, and fails under 8 of 10. Also: the first milestone (a seeded scripted run is bit-identical
// twice) and the practice-only result.
//
// The owner's REAL-model pass is a separate script that calls the paid model: scripts/probes/nexus-mode-drafts/real-model.ts.
//
//   npx tsx scripts/nexus-mode-drafts-tests.ts
import { compileAiModeEdits, sanitizeAiModeEdits } from '../lib/nexus-studio/aiModeEdits';
import { describeMode, modeProblems } from '../lib/nexus-studio/modeDef';
import { playWithBot, playedToEnd } from '../lib/nexus-studio/modeBot';
import { MODE_DESCRIPTIONS, OFFLINE_DRAFTS } from '../tests/helpers/aiMode';

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = '') => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} ${x}`); } };

console.log('[nexus-mode-drafts] OFFLINE — hand-written drafts, no model called. This measures the pipeline, not a model.');
let passed = 0;
MODE_DESCRIPTIONS.forEach((description, i) => {
  const { edits, dropped } = sanitizeAiModeEdits(OFFLINE_DRAFTS[i]);
  const c = compileAiModeEdits({ activeVenueId: 'venue_offline' }, edits, description);
  if (!c) { console.log(`  ${String(i + 1).padStart(2)}. NO DRAFT (${dropped} dropped) — ${description}`); return; }
  const a = playWithBot(c.def, 7), b = playWithBot(c.def, 7), other = playWithBot(c.def, 8);
  const end = playedToEnd(a.result) && playedToEnd(other.result);
  if (end) passed++;
  const r = a.result;
  const problems = modeProblems(c.def);
  console.log(`  ${String(i + 1).padStart(2)}. ${end ? 'PLAYED' : 'NOT PLAYED'} ${r.reason} ${r.score} pts ${r.won ? 'won' : 'lost'} ${r.hits}/${r.shots} in ${r.elapsed.toFixed(1)} s | ${edits.length} edits, ${dropped} dropped | ${describeMode(c.def)}${problems.length ? ` | publish would refuse: ${problems.join(' ')}` : ''}`);
  ok(`draft ${i + 1}: the same seed plays bit-identically twice`, JSON.stringify(a) === JSON.stringify(b));
  ok(`draft ${i + 1}: practice only (no rewards)`, r.practice === true && r.rewards === 'none' && other.result.rewards === 'none');
});
console.log(`[nexus-mode-drafts] OFFLINE: ${passed}/10 sanitised and played to the end (bar: 8/10 on the real model)`);
ok('offline: at least 8 of 10 sanitise and play to the end', passed >= 8, `${passed}/10`);
ok('offline: draft 9 (the wrong-shape control) gives no draft', !compileAiModeEdits({}, sanitizeAiModeEdits(OFFLINE_DRAFTS[8]).edits, 'x'));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
