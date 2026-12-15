// finish-p10 (NEX-07, docs/NEXUS-ROADMAP.md §2.7): THE OWNER'S REAL-MODEL PASS for "AI drafts a mode".
//
// The bar: the ten fixed descriptions (tests/helpers/aiMode.ts), each sent to the REAL model exactly as POST /api/cell/mode sends
// a new mode (the same system words, the same user words, the same model call: lib/cell-engine.ts completeText, role 'builder',
// JSON mode, 2000 tokens); at least 8 of 10 must give a draft the sanitiser accepts AND the scripted bot plays to the end.
//
// IT CALLS A PAID MODEL. The switch and the key are the owner's; no agent runs this with --real. Without --real it refuses; with
// --offline it runs the same pipeline on the hand-written drafts and calls nothing.
//
//   Offline (no network):  npx tsx --tsconfig scripts/probes/nexus-mode-drafts/tsconfig.json scripts/probes/nexus-mode-drafts/real-model.ts --offline
//   Real (owner only):     ABACUS_ENABLED=true ABACUSAI_API_KEY=<the owner's key> \
//                          npx tsx --tsconfig scripts/probes/nexus-mode-drafts/tsconfig.json scripts/probes/nexus-mode-drafts/real-model.ts --real [--out=<dir>]
//
// Writes <out>/mode-drafts-<real|offline>.json (each description, the model's text, the sanitised edits, the mode, the problems the
// publish check names, and the bot's results on seeds 7 and 8) and prints the table. Exit 0 at 8/10 or better, 1 under it, 2 when
// the switch or the key is missing. Nothing about the account is sent: the request is the description and the default mode's data.
import 'server-only';   // it reaches the kill switch (resolved to tests/stubs/server-only.ts by this folder's tsconfig)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { completeText } from '@/lib/cell-engine';
import { abacusAvailable } from '@/lib/abacus/killSwitch';   // the one reader of the switch (lib/abacus/killSwitch.scan.test.ts)
import { aiModeSystem, aiModeUser, compileAiModeEdits, sanitizeAiModeEdits } from '@/lib/nexus-studio/aiModeEdits';
import { describeMode, modeProblems, newModeDef } from '@/lib/nexus-studio/modeDef';
import { playWithBot, playedToEnd } from '@/lib/nexus-studio/modeBot';
import { MODE_DESCRIPTIONS, OFFLINE_DRAFTS } from '@/tests/helpers/aiMode';

const args = process.argv.slice(2);
const REAL = args.includes('--real');
const OFFLINE = args.includes('--offline');
const OUT = resolve(args.find((a) => a.startsWith('--out='))?.slice(6) ?? join(process.cwd(), '.mode-drafts'));
const LABEL = REAL ? 'REAL' : 'OFFLINE';

if (REAL === OFFLINE) {
  console.error('Say which: --offline (hand-written drafts, no network) or --real (calls the paid model; the owner\'s switch and key).');
  process.exit(2);
}
if (REAL && !abacusAvailable()) {
  console.error('--real needs ABACUS_ENABLED=true and ABACUSAI_API_KEY (the owner\'s). Nothing was sent.');
  process.exit(2);
}

/** What the route sends for a new mode, to the byte (app/api/cell/mode/route.ts). */
const NEW_MODE = newModeDef('Target Attack', undefined, 'mode_draft');

async function main(): Promise<number> {
const rows: Array<Record<string, unknown>> = [];
let passed = 0, strict = 0;
for (let i = 0; i < MODE_DESCRIPTIONS.length; i++) {
  const description = MODE_DESCRIPTIONS[i];
  let text = '';
  let error: string | null = null;
  if (REAL) {
    try {
      text = await completeText({
        role: 'builder', jsonMode: true, maxTokens: 2000,
        messages: [{ role: 'system', content: aiModeSystem() }, { role: 'user', content: aiModeUser(description, NEW_MODE) }],
      });
    } catch (e) { error = e instanceof Error ? `${e.name}: ${e.message.slice(0, 200)}` : 'unknown'; }
  } else text = OFFLINE_DRAFTS[i];
  const { edits, dropped } = sanitizeAiModeEdits(text);
  const c = compileAiModeEdits({}, edits, description);
  const runs = c ? [7, 8].map((seed) => playWithBot(c.def, seed).result) : [];
  const ok = runs.length > 0 && runs.every(playedToEnd);
  const problems = c ? modeProblems(c.def) : ['no draft'];
  if (ok) passed++;
  if (ok && !problems.length) strict++;
  rows.push({
    n: i + 1, description, error, text, edits, dropped, mode: c?.def ?? null, summary: c ? describeMode(c.def) : null, problems,
    runs: runs.map(({ log: _log, ...r }) => r), playedToEnd: ok,
  });
  const r = runs[0];
  console.log(`${String(i + 1).padStart(2)}. ${ok ? 'PLAYED    ' : 'NOT PLAYED'} ${r ? `${r.reason} ${r.score} pts ${r.won ? 'won' : 'lost'} ${r.hits}/${r.shots}` : error ?? 'no draft'} | ${edits.length} edits, ${dropped} dropped${c ? ` | ${describeMode(c.def)}` : ''}${problems.length && c ? ` | publish would refuse: ${problems.join(' ')}` : ''}`);
}
mkdirSync(OUT, { recursive: true });
const file = join(OUT, `mode-drafts-${LABEL.toLowerCase()}.json`);
writeFileSync(file, JSON.stringify({ label: LABEL, at: new Date().toISOString(), bar: '>= 8 of 10 sanitised and played to the end', passed, strictPassed: strict, rows }, null, 2));
console.log(`\n[${LABEL}] ${passed}/10 sanitised and played to the end (${strict}/10 with nothing the publish check refuses). Bar: 8/10. → ${file}`);
return passed >= 8 ? 0 : 1;
}

main().then((code) => process.exit(code), (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
