// ART-PIPELINE: the hoops phone rows, perf.autoLod off against on, from the sweep's JSONL (run.sh sweep:off-rN / sweep:on-rN).
// Per run, the row's own rule: the worse of upright and sideways for each metric (draws, active meshes, texture MB as the rows count
// it, RGBA8; texture MB at the GPU's rate, textureBytes.ts; skinned bodies), and the load time (the sweep's loadS, the worse of the
// two). Printed: each run, and the worst of the runs, off → on, beside the row's budget.
//   node scripts/probes/art-pipeline/table.mjs <rigOut>/sweep
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
const budget = JSON.parse(fs.readFileSync(new URL('../../../lib/babylon/config/mobileBudget.json', import.meta.url), 'utf8')).modes;
const runs = {};   // tag -> mode -> metrics
for (const f of fs.readdirSync(dir).filter((f) => /^sweep-.*\.jsonl$/.test(f))) {
  const tag = f.replace(/^sweep-|\.jsonl$/g, '');
  for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(line); if (!r.ok) { console.log(`not ok: ${tag} ${r.mode} ${r.profile} ${r.note ?? ''}`); continue; }
    const m = { draws: Math.round(r.drawsMax), meshes: Math.round(r.meshesMax), texMb: Math.round(r.texMb), texGpuMb: Math.round(r.texGpuMb ?? r.texMb), bodies: r.bodies, loadS: +Number(r.loadS).toFixed(1) };
    const w = ((runs[tag] ??= {})[r.mode]);
    runs[tag][r.mode] = w ? Object.fromEntries(Object.keys(m).map((k) => [k, Math.max(w[k], m[k])])) : m;
  }
}
const modes = ['onevone', 'threevthree', 'threepoint', 'dunk'];
const keys = ['draws', 'meshes', 'texMb', 'texGpuMb', 'bodies', 'loadS'];
for (const tag of Object.keys(runs).sort()) for (const mode of modes) if (runs[tag][mode]) console.log(`${tag.padEnd(8)} ${mode.padEnd(12)} ${keys.map((k) => `${k} ${runs[tag][mode][k]}`).join(' · ')}`);
const worstOf = (side) => { const out = {}; for (const [tag, ms] of Object.entries(runs)) if (tag.startsWith(side + '-')) for (const [mode, m] of Object.entries(ms)) { const w = out[mode]; out[mode] = w ? Object.fromEntries(keys.map((k) => [k, Math.max(w[k], m[k])])) : { ...m }; } return out; };
const medianOf = (side) => { const out = {}; for (const mode of modes) { const xs = Object.entries(runs).filter(([t]) => t.startsWith(side + '-')).map(([, ms]) => ms[mode]).filter(Boolean); if (!xs.length) continue; out[mode] = Object.fromEntries(keys.map((k) => { const v = xs.map((x) => x[k]).sort((a, b) => a - b); return [k, v[Math.floor(v.length / 2)]]; })); } return out; };
const off = worstOf('off'), on = worstOf('on'), offM = medianOf('off'), onM = medianOf('on');
const nOff = Object.keys(runs).filter((t) => t.startsWith('off-')).length, nOn = Object.keys(runs).filter((t) => t.startsWith('on-')).length;
console.log(`\n| Row (budget draws / meshes / tex MB) | draws off → on | active meshes off → on | texture MB, RGBA8 count, off → on | texture MB at GPU rate, off → on | load s (median) off → on | runs |`);
console.log('|---|---|---|---|---|---|---|');
for (const mode of modes) {
  const a = off[mode], b = on[mode], bu = budget[mode]?.budget; if (!a || !b) continue;
  console.log(`| \`${mode}\` (${bu.drawCalls} / ${bu.activeMeshes} / ${bu.textureMb}) | ${a.draws} → ${b.draws} | ${a.meshes} → ${b.meshes} | ${a.texMb} → ${b.texMb} | ${a.texGpuMb} → ${b.texGpuMb} | ${offM[mode].loadS} → ${onM[mode].loadS} | ${nOff} / ${nOn} |`);
}
const holds = modes.filter((m) => off[m] && on[m]).every((m) => on[m].draws <= off[m].draws && on[m].meshes <= off[m].meshes && on[m].texMb <= off[m].texMb && on[m].texGpuMb <= off[m].texGpuMb);
console.log(`\nevery number holds or drops (worst of the runs): ${holds}`);
