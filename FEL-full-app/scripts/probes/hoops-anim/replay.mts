// lane/hoops-anim: replay a rig run's raw rotations (anim-ext.mjs AE_DUMP=1) offline — through the pop guard's own step — and meter
// both, so a guard change is measured on the game's real pose stream without a browser.
//   npx tsx scripts/probes/hoops-anim/replay.mts <dump.json> [hz]
// Prints per body: the meter's pops on the drawn stream as recorded, and on that stream replayed through guardStep (which is what the
// drawn stream would be with the guard on, IF the layers fed it this). A guard-on dump's drawn stream should already meter like the replay.
import fs from 'node:fs';
import { Quaternion } from '@babylonjs/core';
import * as FixNs from '../../../lib/babylon/anim/hoopsAnimFix';
// (tsx loads the .ts as CommonJS: its exports may sit on `default`)
const Fix = ((FixNs as unknown as { default?: typeof FixNs }).default ?? FixNs) as typeof FixNs;
const { guardBone, guardStep, guardReset, GUARD_HZ, TELEPORT_M } = Fix;
if (process.env.XT) Object.assign(Fix.guardTune, JSON.parse(process.env.XT));

const [file, hzArg] = process.argv.slice(2);
const D = JSON.parse(fs.readFileSync(file, 'utf8'));
const f32 = (b64: string): Float32Array => { const b = Buffer.from(b64, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const qd = f32(D.qd), qb = f32(D.qb), pos = f32(D.pos);
const { frames: n, NB, NW, K } = D; const hz = hzArg ? +hzArg : GUARD_HZ; const DT = 1 / 60;
const qAt = (arr: Float32Array, F: number, bi: number, j: number): Quaternion => { const o = ((F * NB + bi) * NW + j) * 4; return new Quaternion(arr[o], arr[o + 1], arr[o + 2], arr[o + 3]); };
const ang = (a: Quaternion, b: Quaternion): number => 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w))) * 180 / Math.PI / DT;
const cuts = new Set<number>();
for (let i = 1; i < n; i++) for (let bi = 0; bi < NB; bi++) { const o = (i * NB + bi) * K, p = ((i - 1) * NB + bi) * K; if (Math.hypot(pos[o] - pos[p], pos[o + 2] - pos[p + 2]) > TELEPORT_M) for (let d = -3; d <= 3; d++) cuts.add(i + d); }
const meter = (w: number[]): number[] => { const out: number[] = []; for (let i = 1; i < w.length; i++) { if (cuts.has(i)) continue; const nb: number[] = []; for (let k = Math.max(1, i - 6); k <= Math.min(w.length - 1, i + 6); k++) if (k !== i) nb.push(w[k]); nb.sort((a, b) => a - b); const med = nb[Math.floor(nb.length / 2)] || 0; const side = Math.max(w[i - 3] || 0, w[i + 3] || 0); if (w[i] >= 600 && w[i] >= 3.5 * Math.max(med, 60) && w[i] >= 3 * side) out.push(i); } return out; };
const res: Record<string, unknown> = {};
for (let bi = 0; bi < NB; bi++) {
  let drawn = 0, base = 0, replay = 0, missed = 0, made = 0; const devs: number[] = []; const byBone: Record<string, [number, number]> = {}; const miss: unknown[] = [];
  for (let j = 0; j < NW; j++) {
    const g = guardBone(); const wd = [0], wb = [0], wr = [0]; let prevR: Quaternion | null = null; let prevD = qAt(qd, 0, bi, j), prevB = qAt(qb, 0, bi, j);
    const o0 = new Quaternion(); guardStep(g, prevD, DT, hz, o0); prevR = o0.clone();
    for (let F = 1; F < n; F++) {
      const d = qAt(qd, F, bi, j), b = qAt(qb, F, bi, j);
      if (!isFinite(d.w)) { wd.push(0); wb.push(0); wr.push(0); continue; }
      const o = (F * NB + bi) * K, p = ((F - 1) * NB + bi) * K; if (Math.hypot(pos[o] - pos[p], pos[o + 2] - pos[p + 2]) > TELEPORT_M) guardReset(g);
      const r = new Quaternion(); guardStep(g, d, DT, hz, r);
      wd.push(ang(prevD, d)); wb.push(ang(prevB, b)); wr.push(ang(prevR!, r)); devs.push(ang(d, r) * DT); prevD = d; prevB = b; prevR = r;
    }
    const pd = meter(wd), pb = meter(wb), pr = meter(wr);
    drawn += pd.length; base += pb.length; replay += pr.length;
    const near = new Set<number>(); for (const i of pd) for (let d = -2; d <= 2; d++) near.add(i + d); for (const i of pr) { if (near.has(i)) missed++; else made++; } byBone[D.watch[j]] = [pd.length, pr.length];
    for (const i of pr.filter((x) => process.env.MADE ? !pd.some((y) => Math.abs(y - x) <= 2) : true).slice(0, 3)) miss.push([i, D.watch[j], Math.round(wr[i]), Math.round(wd[i]), wd.slice(Math.max(1, i - 3), i + 4).map(Math.round), D.names[D.clipId[i * NB + bi]] ?? '']);
  }
  const counted = n - [...cuts].filter((c) => c >= 1 && c < n).length; const pm = (x: number): number => +(x / (counted / 3600)).toFixed(1);
  res[D.ids[bi]] = { drawnPerMin: pm(drawn), basePerMin: pm(base), replayPerMin: pm(replay), devDeg: (() => { const a = devs.slice().sort((x, y) => x - y); const q = (f: number): number => +a[Math.floor(f * (a.length - 1))].toFixed(1); return { p90: q(0.9), p99: q(0.99), p999: q(0.999), over10: +(a.filter((x) => x > 10).length / a.length * 100).toFixed(2) }; })(), missedPerMin: pm(missed), madePerMin: pm(made), byBone, miss: miss.slice(0, 14) };
}
console.log(JSON.stringify(res, null, 1));
