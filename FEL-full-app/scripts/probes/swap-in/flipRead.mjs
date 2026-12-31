// flip.sh's reading: node flipRead.mjs <dir with frames-flip-*.json>. Every block of frames against the mean of the two blocks round it, over all runs.
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2], mid = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };
const groups = {};
for (const f of fs.readdirSync(dir).filter((x) => /^frames-flip-.*\.json$/.test(x))) {
  const F = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), skip = Number(/-skip(\d+)/.exec(f)?.[1] ?? 0), G = (groups[f.replace(/^frames-flip-/, '').replace(/-run\d+/, '').replace(/\.json$/, '')] ??= { d: {}, base: {}, own: [], runs: 0, n: 0, F: [] });
  const B = []; for (const x of F) { const last = B[B.length - 1]; if (!last || last.on !== x.flipOn) B.push({ on: x.flipOn, x: [] }); if (x.flipSince >= skip) B[B.length - 1].x.push(x); }
  G.F.push(F.filter((x) => x.flipSince >= skip)); G.runs++; G.n = Math.max(G.n, F[F.length - 1].flipN); G.own.push(...F.filter((x) => x.flipOn).map((x) => x.flipMs));
  for (const k of ['work', 'update', 'anim', 'render', 'whole']) { if (F[0][k] === undefined) continue; const v = B.map((b) => mid(b.x.map((x) => Math.log(Math.max(x[k], 0.05)))));   // ratios: a busy spell slows both sides by the same part
    for (let i = 2; i < B.length - 1; i++) { const n = (v[i - 1] + v[i + 1]) / 2; if (!Number.isFinite(v[i] - n)) continue; (G.d[k] ??= []).push((B[i].on ? 1 : -1) * (v[i] - n)); (G.base[k] ??= []).push(Math.exp(B[i].on ? n : v[i])); } }
}
// how sure: the middle of the same number of differences drawn at random from them, 400 times (blocks beside each other are not quite independent, so read it as at least this wide)
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
for (const [name, G] of Object.entries(groups)) {
  console.log(`${name}: ${G.runs} runs, ${G.n} mounted${G.own.some((x) => x > 0) ? `, its own time ${mid(G.own).toFixed(2)} ms a frame` : ''}`);
  for (const k of Object.keys(G.d)) { const r = seeded(7), d = G.d[k], base = mid(G.base[k]), m = Array.from({ length: 400 }, () => mid(d.map(() => d[Math.floor(r() * d.length)]))).sort((a, b) => a - b), pc = (x) => (100 * (Math.exp(x) - 1)).toFixed(1);
    console.log(`  ${k.padEnd(7)} off ${base.toFixed(1).padStart(6)} ms   on adds ${((Math.exp(mid(d)) - 1) * base).toFixed(2).padStart(6)} ms = ${pc(mid(d))} %   (between ${pc(m[10])} and ${pc(m[389])} %, ${d.length} blocks)`); }
  // the heavy moments: the play is the same in every run, so what it costs on average says which moments are heavy by themselves and which the machine only stalled in
  const key = G.F[0][0]?.whole === undefined ? 'work' : 'whole', P = new Map(); for (const F of G.F) { const m = mid(F.map((x) => x[key])); for (const x of F) { if (!P.has(x.g)) P.set(x.g, []); P.get(x.g).push(x[key] / m); } }
  for (const [g, v] of P) P.set(g, Math.log(mid(v))); const d = [];
  for (const F of G.F) { const B = []; for (const x of F) { const last = B[B.length - 1]; if (!last || last.on !== x.flipOn) B.push({ on: x.flipOn, x: [] }); B[B.length - 1].x.push(x); }
    const v = B.map((b) => ({ on: b.on, t: mid(b.x.map((x) => Math.log(x[key]))), p: mid(b.x.map((x) => P.get(x.g))) }));
    for (let i = 1; i < v.length - 1; i++) d.push([v[i].p, (v[i].on ? 1 : -1) * (v[i].t - v[i].p - (v[i - 1].t - v[i - 1].p + v[i + 1].t - v[i + 1].p) / 2)]); }
  d.sort((a, b) => b[0] - a[0]); const h = d.slice(0, Math.ceil(d.length / 5)).map((x) => x[1]);
  console.log(`  in the heaviest fifth of the play: on adds ${(100 * (Math.exp(mid(h)) - 1)).toFixed(1)} % of ${key}   (${h.length} blocks; with nothing taken away this strays by 2.8 over 4 runs, 1.7 over 8)`);
}
