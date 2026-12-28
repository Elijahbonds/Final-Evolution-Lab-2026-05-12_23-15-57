// hoops-step-route (2026-12-25): read def-feet-ext.mjs dumps. Any number of files are POOLED (seeds, modes).
//   node scripts/probes/hoops-gap/def-feet-read.mjs <deffeet-*.json>... [--body ai|me|all] [--by clip|dir|speed|clipdir|dirspeed|sdir|clipsdir|sdirspeed|all3|deg|clipdeg] (deg = 10-degree bins off the chest, slow / fast at 2.8 m/s) (sdir = the side too: L / R of the chest) [--min 20]
// `ai` = every body but the hero (the AI defenders; the default), `me` = the hero. See def-feet-ext.mjs for the planted test.
// Prints `all` (every defending frame moving >= 0.5 m/s: the judge) and `clipNamed` (the old meter's /defend|backpedal|closeout/ set).
import fs from 'node:fs';
const args = process.argv.slice(2); const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const files = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const BODY = opt('--body', 'ai'), BY = opt('--by', 'clipdir'), MIN = Number(opt('--min', '20'));
const pct = (a, p) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
const r2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
const dirOf = (deg) => { const d = Math.abs(deg); return d < 30 ? 'fwd' : d < 60 ? 'fwd-diag' : d <= 120 ? 'side' : d <= 150 ? 'back-diag' : 'back'; };
const spOf = (v) => (v < 1.2 ? '0.5-1.2' : v < 2.0 ? '1.2-2.0' : v < 2.8 ? '2.0-2.8' : v < 3.6 ? '2.8-3.6' : '3.6+');
const rows = [];   // { cm, clip, dir, sp, deg, named }
let defFrames = 0, movFrames = 0;
for (const f of files) {
  const D = JSON.parse(fs.readFileSync(f, 'utf8')); const b = Buffer.from(D.pos, 'base64'); const pos = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  const { frames: n, NB, K } = D;
  const cuts = new Set(); for (let i = 1; i < n; i++) for (let bi = 0; bi < NB; bi++) { const o = (i * NB + bi) * K, p = ((i - 1) * NB + bi) * K; if (Math.hypot(pos[o] - pos[p], pos[o + 1] - pos[p + 1]) > 0.5) for (let d = -3; d <= 3; d++) cuts.add(i * 16 + bi + d * 16); }
  for (let bi = 0; bi < NB; bi++) {
    const id = D.ids[bi]; if (BODY === 'ai' ? id === 'me' : BODY === 'me' ? id !== 'me' : false) continue;
    const fy = []; for (let i = 0; i < n; i++) { const o = (i * NB + bi) * K; fy.push(pos[o + 4], pos[o + 7]); } fy.sort((a, c) => a - c); const floorY = fy[Math.floor(fy.length * 0.05)] ?? 0.06;
    for (let i = 1; i < n; i++) {
      const o = (i * NB + bi) * K, p = ((i - 1) * NB + bi) * K; if (cuts.has(i * 16 + bi) || !pos[o + 9]) continue;
      defFrames++;
      const dx = pos[o] - pos[p], dz = pos[o + 1] - pos[p + 1]; const v = Math.hypot(dx, dz) * 60; if (v < 0.5) continue;
      movFrames++;
      let a = Math.atan2(dx, dz) - pos[o + 2]; a = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; const deg = a * 180 / Math.PI;
      const clip = D.names[pos[o + 10]] ?? '(none)';
      for (const [fa, ob] of [[3, 6], [6, 3]]) {
        const y = pos[o + fa + 1], yWas = pos[p + fa + 1], yo = pos[o + ob + 1];
        if (y < floorY + 0.05 && y <= yo && !(y - yWas > 0.002)) rows.push({ cm: Math.hypot(pos[o + fa] - pos[p + fa], pos[o + fa + 2] - pos[p + fa + 2]) * 100, clip, dir: dirOf(deg), deg10: `${String(Math.floor(Math.abs(deg) / 10) * 10).padStart(3, '0')}-${Math.floor(Math.abs(deg) / 10) * 10 + 10}`, fast: v >= 2.8 ? 'fast' : 'slow', sdir: dirOf(deg) + (Math.abs(deg) < 30 || Math.abs(deg) > 150 ? '' : deg > 0 ? ' R' : ' L'), sp: spOf(v), named: /defend|backpedal|closeout/.test(clip) });
      }
    }
  }
}
const line = (nm, a) => `${nm.padEnd(58)} ${String(a.length).padStart(6)}  p50 ${r2(pct(a.map((r) => r.cm), 0.5)).padStart(5)}  p90 ${r2(pct(a.map((r) => r.cm), 0.9)).padStart(6)}  >3cm ${(a.length ? 100 * a.filter((r) => r.cm > 3).length / a.length : NaN).toFixed(1).padStart(5)} %`;
console.log(`${files.length} file(s), body ${BODY}: ${defFrames} defending body-frames, ${movFrames} of them moving >= 0.5 m/s`);
console.log(line('ALL (every defending frame moving: the judge)', rows));
console.log(line('clipNamed (/defend|backpedal|closeout/: the old meter)', rows.filter((r) => r.named)));
const key = (r) => (BY === 'clip' ? r.clip : BY === 'dir' ? r.dir : BY === 'speed' ? r.sp : BY === 'dirspeed' ? `${r.dir} | ${r.sp}` : BY === 'clipdeg' ? `${r.clip} | ${r.deg10} | ${r.fast}` : BY === 'deg' ? `${r.deg10} | ${r.fast}` : BY === 'sdir' ? r.sdir : BY === 'clipsdir' ? `${r.clip} | ${r.sdir}` : BY === 'sdirspeed' ? `${r.sdir} | ${r.sp}` : BY === 'all3' ? `${r.clip} | ${r.dir} | ${r.sp}` : `${r.clip} | ${r.dir}`);
const by = new Map(); for (const r of rows) { const k = key(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
console.log(`\nby ${BY} (planted frames >= ${MIN}), most sliding first`);
for (const [k, a] of [...by.entries()].filter(([, a]) => a.length >= MIN).sort((x, y) => y[1].filter((r) => r.cm > 3).length - x[1].filter((r) => r.cm > 3).length)) console.log(line('  ' + k, a));
if (args.includes('--json')) console.log(JSON.stringify({ n: rows.length, p50: pct(rows.map((r) => r.cm), 0.5), p90: pct(rows.map((r) => r.cm), 0.9) }));
