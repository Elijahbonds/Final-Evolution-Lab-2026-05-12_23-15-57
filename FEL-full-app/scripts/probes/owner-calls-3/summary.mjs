// owner-calls-3: the record rounds of record.sh summed up: for each side (control / hub-off / hub-on), mode and profile (upright,
// sideways), every round's load (s, to playing), worst-frame draws, worst-frame active meshes, frame p95 (ms, the JS work a frame at
// 4x throttle) and texture MB.
//   node scripts/probes/owner-calls-3/summary.mjs <outDir>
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
    const k = `${side.padEnd(8)} ${j.mode.padEnd(11)} ${j.profile === 'landscape' ? 'sideways' : 'upright '}`;
    if (!rows.has(k)) rows.set(k, []);
    rows.get(k).push({ round: Number(round), ok: j.ok, note: j.note, load: j.loadS, p95: j.workP95, p50: j.workP50, dmax: j.drawsMax, mmax: j.meshesMax, tex: j.texMb, err: j.errors });
  }
}
const each = (v, k, d = 1) => [...v].sort((a, b) => a.round - b.round).map((x) => (typeof x[k] === 'number' ? x[k].toFixed(d) : '-')).join(' / ');
console.log('side     mode        profile   n  load s                  worst draws    worst meshes   p95 ms                  p50 ms                tex MB         errors');
for (const [k, v0] of [...rows].sort()) {
  const v = v0.filter((x) => x.ok);
  if (!v.length) { console.log(`${k} not ok: ${v0.map((x) => x.note).join(' | ')}`); continue; }
  console.log(`${k}  ${v.length}  ${each(v, 'load').padEnd(23)} ${each(v, 'dmax', 0).padEnd(14)} ${each(v, 'mmax', 0).padEnd(14)} ${each(v, 'p95').padEnd(23)} ${each(v, 'p50').padEnd(21)} ${each(v, 'tex', 0).padEnd(14)} ${each(v, 'err', 0)}`);
}
