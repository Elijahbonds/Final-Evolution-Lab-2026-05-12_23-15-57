// owner-calls-2: the record rounds of record.sh summed up: for each side (control / arena-off / arena-on / haze-off / haze-on) and
// mode, every round's load (s), frame p50 and p95 (ms, the JS work a frame at 4x throttle), draws and texture MB, then the range.
//   node scripts/probes/owner-calls-2/summary.mjs <outDir>
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
if (!dir) { console.error('usage: node summary.mjs <outDir>'); process.exit(2); }
const rows = new Map();
for (const f of fs.readdirSync(dir).filter((x) => /^sweep-\d+-.+\.jsonl$/.test(x))) {
  const [, round, side] = f.match(/^sweep-(\d+)-(.+)\.jsonl$/);
  for (const line of fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n')) {
    if (!line) continue;
    const j = JSON.parse(line);
    const k = `${side.padEnd(10)} ${j.mode}`;
    if (!rows.has(k)) rows.set(k, []);
    rows.get(k).push({ round: Number(round), ok: j.ok, load: j.loadS, p50: j.workP50, p95: j.workP95, draws: j.draws, tex: j.texMb });
  }
}
const rng = (xs, d = 1) => { const a = Math.min(...xs), b = Math.max(...xs); return a === b ? a.toFixed(d) : `${a.toFixed(d)}–${b.toFixed(d)}`; };
const each = (v, k, d = 1) => v.sort((a, b) => a.round - b.round).map((x) => (x[k] ?? NaN).toFixed(d)).join(' / ');
console.log('side       mode                    n  load s (each round)      p95 ms (each round)      p50 ms        draws   tex MB');
for (const [k, v0] of [...rows].sort()) {
  const v = v0.filter((x) => x.ok);
  if (!v.length) { console.log(`${k.padEnd(34)} not ok`); continue; }
  console.log(`${k.padEnd(34)} ${v.length}  ${each(v, 'load').padEnd(24)} ${each(v, 'p95').padEnd(24)} ${rng(v.map((x) => x.p50)).padEnd(13)} ${rng(v.map((x) => x.draws), 0).padEnd(7)} ${rng(v.map((x) => x.tex), 0)}`);
}
