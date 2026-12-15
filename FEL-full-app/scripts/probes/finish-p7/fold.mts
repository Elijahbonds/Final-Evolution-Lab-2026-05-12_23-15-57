// FINISH-P7 (lane/finish-p7, 2026-12-15; LAUNCH-CHECKLIST B1): fold _perf-sweep.mts runs into NEW rows of mobileBudget.json, by the
// table's own rule (scripts/mobile-budget-tests.ts budgetFor, as _perf-sweep.mts WRITE_TABLE writes it): per mode the worst frame of
// every run and both profiles per metric, textureMb in the GPU's unit (texGpuMb, lane/phone-ktx2), budget = ceil(measured x headroom)
// capped at the ceiling, or frozen at the measurement and listed in knownOver when over it. It only ADDS rows: a mode that already has
// one is printed and left alone (re-measuring an existing row moves a budget, which is a separate, flagged change).
//   npx tsx scripts/probes/finish-p7/fold.mts <sweep.jsonl> [<sweep.jsonl> ...]          # prints the rows
//   WRITE=1 npx tsx scripts/probes/finish-p7/fold.mts <sweep.jsonl> ...                  # writes them
import fs from 'node:fs';

const TABLE = 'lib/babylon/config/mobileBudget.json';
const METRICS = ['drawCalls', 'activeMeshes', 'skinnedBodies', 'textureMb', 'particles'] as const;
type Nums = Record<(typeof METRICS)[number], number>;
const t = JSON.parse(fs.readFileSync(TABLE, 'utf8'));
const worst: Record<string, Nums> = {};
const sides: Record<string, string[]> = {};
const added: string[] = [];
for (const f of process.argv.slice(2)) {
  for (const line of fs.readFileSync(f, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(line);
    if (!r.ok) { console.log(`skip ${r.mode} ${r.profile}: ${String(r.note).slice(0, 80)}`); continue; }
    const m: Nums = {
      drawCalls: Math.round(Number(r.drawsMax)), activeMeshes: Math.round(Number(r.meshesMax)), skinnedBodies: Number(r.bodies),
      textureMb: Math.round(Number(r.texGpuMb ?? r.texMb)), particles: Math.round(Number(r.partsMax)),
    };
    const w = worst[r.mode];
    worst[r.mode] = w ? (Object.fromEntries(METRICS.map((k) => [k, Math.max(w[k], m[k])])) as Nums) : m;
    (sides[r.mode] ??= []).push(r.profile);
  }
}
for (const [mode, m] of Object.entries(worst).sort()) {
  const budget = Object.fromEntries(METRICS.map((k) => [k, m[k] > t.ceiling[k] ? m[k] : Math.min(t.ceiling[k], Math.ceil(m[k] * t.headroom))])) as Nums;
  const over = METRICS.filter((k) => m[k] > t.ceiling[k]);
  const has = !!t.modes[mode];
  console.log(`${has ? 'HAS ROW, left alone' : 'new'} ${mode.padEnd(18)} (${sides[mode].join(', ')}) ${METRICS.map((k) => `${k} ${m[k]}/${budget[k]}`).join('  ')}${over.length ? `  OVER ${over.join(',')}` : ''}`);
  if (has || !process.env.WRITE) continue;
  if (!sides[mode].includes('portrait') || !sides[mode].includes('landscape')) { console.log(`  not written: ${mode} needs both profiles`); continue; }
  t.modes[mode] = { measured: m, budget }; added.push(mode);
  if (over.length) t.knownOver[mode] = over;
}
if (process.env.WRITE) {
  // the existing rows keep their order (a clean diff: only the new rows show); each new row goes before the first row whose name
  // sorts after it, case and separators ignored
  const key = (s: string) => s.replace(/[-_]/g, '').toLowerCase();
  const order = Object.keys(t.modes).filter((k) => !added.includes(k));
  for (const k of [...added].sort()) { const i = order.findIndex((e) => key(e) > key(k)); order.splice(i < 0 ? order.length : i, 0, k); }
  t.modes = Object.fromEntries(order.map((k) => [k, t.modes[k]]));
  fs.writeFileSync(TABLE, JSON.stringify(t, null, 2) + '\n');
  console.log(`wrote ${TABLE}`);
}
