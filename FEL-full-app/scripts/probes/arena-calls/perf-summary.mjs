// lane/arena-calls: the phone-tier rounds of perf-calls.sh, summed up: for each side (control / off / on / arms) and mode, the range
// over the rounds of the load (s), the frame p50 and p95 (ms, the JS work a frame at 4x throttle) and the draws.
//   node scripts/probes/arena-calls/perf-summary.mjs <outDir>
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
if (!dir) { console.error('usage: node perf-summary.mjs <outDir>'); process.exit(2); }
const rows = new Map();
for (const f of fs.readdirSync(dir).filter((x) => /^sweep-r\d+-.+\.jsonl$/.test(x))) {
  const [, round, side] = f.match(/^sweep-r(\d+)-(.+)\.jsonl$/);
  for (const line of fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n')) {
    if (!line) continue;
    const j = JSON.parse(line);
    if (!j.ok) continue;
    const k = `${side.padEnd(8)} ${j.mode}`;
    if (!rows.has(k)) rows.set(k, []);
    rows.get(k).push({ round: Number(round), load: j.loadS, p50: j.workP50, p95: j.workP95, draws: j.draws });
  }
}
const rng = (xs, d = 1) => { const a = Math.min(...xs), b = Math.max(...xs); return a === b ? a.toFixed(d) : `${a.toFixed(d)}–${b.toFixed(d)}`; };
console.log('side     mode                   rounds  load s       p50 ms       p95 ms       draws');
for (const [k, v] of [...rows].sort()) {
  console.log(`${k.padEnd(31)} ${String(v.length).padStart(5)}  ${rng(v.map((x) => x.load)).padEnd(12)} ${rng(v.map((x) => x.p50)).padEnd(12)} ${rng(v.map((x) => x.p95)).padEnd(12)} ${rng(v.map((x) => x.draws), 0)}`);
}
