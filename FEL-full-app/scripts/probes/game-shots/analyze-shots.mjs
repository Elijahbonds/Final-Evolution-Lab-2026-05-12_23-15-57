// lane/game-shots — the shots scenario (shots-ext.mjs), before | after: per segment, the shot the game picked, its contest, its green,
// whether it went in, and the POSE JUMP at the shot clip's start: the largest one-frame turn of any key bone (spine, neck, head, arms,
// legs; as drawn, after every layer) in the 8 frames from the squeeze, against the same read over the segment's other frames.
//   node scripts/probes/game-shots/analyze-shots.mjs <before.json> <after.json>      --selftest
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const WIN = 8;
export function segments(run) {
  const rows = run.sg || [], log = run.log || [];
  const out = {};
  const tags = [...new Set(rows.map((r) => r.tag))];
  for (const tag of tags) {
    const R = rows.filter((r) => r.tag === tag); if (!R.length) continue;
    const f0 = R[0].f, f1 = R[R.length - 1].f;
    const L = log.filter((l) => l.f >= f0 && l.f <= f1);
    const sq = L.find((l) => /\[1V1-SHOT\] gather|\[1V1-MOVE\] footwork|\[1V1-CONTACT\] drive contest/.test(l.m));
    const rel = L.map((l) => /\[1V1-DEF\] my release (\w+) contest ([0-9.]+).* made (true|false)(?:.* label (\S*))?/.exec(l.m)).find(Boolean);
    const rim = L.map((l) => /\[1V1-RIM\] release (\w+): (-?\d+) ms off, green ±(\d+) ms/.exec(l.m)).find(Boolean);
    const pick = L.map((l) => /\[1V1-SHOT\] pick (\w+) ([^(]+)/.exec(l.m)).find(Boolean);
    const entries = L.map((l) => /\[1V1-ENTRY\] (\S+) from ([0-9.]+) pose ([0-9.]+) -> ([0-9.]+)/.exec(l.m)).filter(Boolean).map((m) => ({ clip: m[1], from01: +m[2], pose0: +m[3], pose: +m[4] }));
    const fs0 = sq ? sq.f : null;
    const inWin = (r) => fs0 !== null && r.f >= fs0 && r.f <= fs0 + WIN;
    const win = R.filter(inWin), rest = R.filter((r) => !inWin(r));
    const sorted = rest.map((r) => r.mx).sort((a, b) => a - b);
    out[tag] = {
      shot: rel ? (rel[4] || rel[1]).replace(/_/g, ' ') : (L.some((l) => /drive contest/.test(l.m)) ? 'DUNK' : '—'), style: rel?.[1] ?? '', contest: rel ? +rel[2] : null, made: rel ? rel[3] === 'true' : null,
      green: rim ? +rim[3] : null, offMs: rim ? +rim[2] : null, pick: pick ? `${pick[1]} ${pick[2].trim()}` : '',
      jumpMax: win.length ? Math.max(...win.map((r) => r.mx)) : null, jumpBone: win.length ? win.reduce((a, r) => (r.mx > a.mx ? r : a), win[0]).bone : '',
      jumpSum: win.length ? Math.max(...win.map((r) => r.sum)) : null,
      steadyP50: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null, steadyP95: sorted.length ? sorted[Math.floor(sorted.length * 0.95)] : null,
      entries,
    };
  }
  return out;
}
const f1 = (x) => (x === null || x === undefined ? '—' : typeof x === 'number' ? x.toFixed(1) : x);
if (process.argv.includes('--selftest')) {
  const run = { sg: [{ f: 10, tag: 'a', mx: 1, sum: 3, bone: 'Spine' }, { f: 11, tag: 'a', mx: 9, sum: 20, bone: 'LeftArm' }, { f: 30, tag: 'a', mx: 2, sum: 4, bone: 'Neck' }],
    log: [{ f: 10, m: '[1V1-SHOT] gather floater rim 3 speed 4 contest 0.3' }, { f: 12, m: '[1V1-RIM] release green: 5 ms off, green ±40 ms → IN' }, { f: 12, m: '[1V1-DEF] my release floater contest 0.30 x made true dist 1 oldContest 0.3 label RUNNER front 0.9' }, { f: 10, m: '[1V1-ENTRY] bball_floater from 0.10 pose 20.0 -> 8.0 deg (12 bones)' }] };
  const s = segments(run).a;
  const ok = s.shot === 'RUNNER' && s.jumpMax === 9 && s.jumpBone === 'LeftArm' && s.green === 40 && s.made === true && s.entries[0].from01 === 0.1 && s.steadyP50 === 2;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify(s)); process.exit(ok ? 0 : 1);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
const [bf, af] = process.argv.slice(2);
const B = segments(JSON.parse(fs.readFileSync(bf, 'utf8'))), A = af ? segments(JSON.parse(fs.readFileSync(af, 'utf8'))) : {};
console.log('segment | shot before → after | contest | green ±ms | made | pose jump at the squeeze, deg/frame (bone) | steady p50/p95 | entry (after)');
for (const tag of Object.keys(B)) {
  const b = B[tag], a = A[tag] || {};
  const ent = (a.entries || []).map((e) => `${e.clip.replace('bball_', '')} @${e.from01.toFixed(2)} ${e.pose0.toFixed(0)}→${e.pose.toFixed(0)}°`).join('; ');
  console.log(`${tag} | ${b.shot} → ${a.shot ?? '—'} | ${f1(b.contest)} → ${f1(a.contest)} | ${f1(b.green)} → ${f1(a.green)} | ${b.made} → ${a.made} | ${f1(b.jumpMax)} (${b.jumpBone}) → ${f1(a.jumpMax)} (${a.jumpBone ?? ''}) | ${f1(b.steadyP50)}/${f1(b.steadyP95)} → ${f1(a.steadyP50)}/${f1(a.steadyP95)} | ${ent}`);
}
console.log('JSON ' + JSON.stringify({ before: B, after: A }));
}
