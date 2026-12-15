// map the GLB Body's 14,517 vertices to MakeHuman hm08 base.obj indices by UV, then compare the GLB's jawOpen morph with the
// CC0 faceunit jawOpen target (read-only)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { readFileSync } from 'node:fs';
const [glb, baseObj, fuDir] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(glb);
const node = doc.getRoot().listNodes().find((n) => n.getName() === 'Body');
const prim = node.getMesh().listPrimitives()[0];
const dq = (a) => { const arr = a.getArray(); if (!a.getNormalized()) return Float64Array.from(arr); const d = arr instanceof Int16Array ? 32767 : arr instanceof Uint16Array ? 65535 : arr instanceof Int8Array ? 127 : arr instanceof Uint8Array ? 255 : 1; return Float64Array.from(arr, (x) => Math.max(x / d, -1)); };
const P = dq(prim.getAttribute('POSITION')), UV = dq(prim.getAttribute('TEXCOORD_0'));
const n = P.length / 3;
// base.obj
const txt = readFileSync(baseObj, 'utf8').split('\n');
const v = [], vt = [], pairs = new Map();
for (const l of txt) {
  if (l.startsWith('v ')) v.push(l.split(/\s+/).slice(1, 4).map(Number));
  else if (l.startsWith('vt ')) vt.push(l.split(/\s+/).slice(1, 3).map(Number));
  else if (l.startsWith('f ')) for (const c of l.trim().split(/\s+/).slice(1)) { const [a, b] = c.split('/').map((x) => +x - 1); if (a < 13380) pairs.set(b, a); }
}
const G = 200, grid = new Map(); const cell = (u, w) => `${Math.floor(u * G)},${Math.floor(w * G)}`;
for (const [t, vi] of pairs) { const k = cell(vt[t][0], vt[t][1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([vt[t][0], vt[t][1], vi]); }
const map = new Int32Array(n).fill(-1); let amb = 0, miss = 0, maxd = 0; const hist = [0, 0, 0, 0];
for (let i = 0; i < n; i++) {
  const u = UV[i * 2], w = 1 - UV[i * 2 + 1]; let best = Infinity, bi = -1, second = Infinity;
  const cu = Math.floor(u * G), cw = Math.floor(w * G);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [x, y, vi] of grid.get(`${cu + a},${cw + b}`) ?? []) { const d = Math.hypot(x - u, y - w); if (d < best) { second = best; best = d; bi = vi; } else if (d < second) second = d; }
  if (bi < 0) { miss++; continue; } map[i] = bi; maxd = Math.max(maxd, best); hist[best < 1e-4 ? 0 : best < 1e-3 ? 1 : best < 1e-2 ? 2 : 3]++; if (second < 1e-4) amb++;
}
console.log('uv nearest max', maxd, 'hist <1e-4,<1e-3,<1e-2,more', hist);
console.log({ n, baseVerts: v.length, bodyPairs: pairs.size, miss, amb });
// scale/offset fit: GLB pos ≈ s * base + t (least squares per axis on all mapped)
let sx = 0, sy = 0, sxx = 0, sxy = 0, m = 0;
for (let i = 0; i < n; i++) if (map[i] >= 0) for (let k = 0; k < 3; k++) { const a = v[map[i]][k], b = P[i * 3 + k]; sx += a; sy += b; sxx += a * a; sxy += a * b; m++; }
const s = (m * sxy - sx * sy) / (m * sxx - sx * sx); console.log('scale fit', s);
let err = 0; const off = [0, 0, 0], cnt = [0, 0, 0];
for (let i = 0; i < n; i++) if (map[i] >= 0) for (let k = 0; k < 3; k++) { off[k] += P[i * 3 + k] - s * v[map[i]][k]; cnt[k]++; }
for (let k = 0; k < 3; k++) off[k] /= cnt[k]; console.log('offset', off);
for (let i = 0; i < n; i++) if (map[i] >= 0) { let d = 0; for (let k = 0; k < 3; k++) d += (P[i * 3 + k] - s * v[map[i]][k] - off[k]) ** 2; err = Math.max(err, Math.sqrt(d)); }
console.log('max shape diff (m)', err.toFixed(4));
// jawOpen compare
const names = node.getMesh().getExtras().targetNames ?? [];
const ti = names.indexOf('jawOpen');
if (ti >= 0 && fuDir) {
  const D = dq(prim.listTargets()[ti].getAttribute('POSITION'));
  const fu = new Map(); for (const l of readFileSync(`${fuDir}/jawOpen.target`, 'utf8').split('\n')) { const p = l.trim().split(/\s+/); if (p.length === 4 && !l.startsWith('#')) fu.set(+p[0], p.slice(1).map(Number)); }
  let dot = 0, aa = 0, bb = 0, maxg = 0, maxf = 0;
  for (let i = 0; i < n; i++) { const g = [D[i * 3], D[i * 3 + 1], D[i * 3 + 2]]; const f = (map[i] >= 0 && fu.get(map[i])) || [0, 0, 0];
    for (let k = 0; k < 3; k++) { dot += g[k] * f[k]; aa += g[k] * g[k]; bb += f[k] * f[k]; } maxg = Math.max(maxg, Math.hypot(...g)); maxf = Math.max(maxf, Math.hypot(...f)); }
  console.log('jawOpen cos', (dot / Math.sqrt(aa * bb)).toFixed(3), 'max glb', maxg.toFixed(4), 'max fu', maxf.toFixed(4), 'ratio', (maxg / maxf).toFixed(4));
}
// head-only per-axis fit: base (dm) → GLB mesh space
{
  const head = []; for (let i = 0; i < n; i++) if (map[i] >= 0 && v[map[i]][1] > 6.6) head.push(i);
  const sc = [0, 0, 0], of = [0, 0, 0];
  for (let k = 0; k < 3; k++) { let sx = 0, sy = 0, sxx = 0, sxy = 0; for (const i of head) { const a = v[map[i]][k], b = P[i * 3 + k]; sx += a; sy += b; sxx += a * a; sxy += a * b; } const m = head.length; sc[k] = (m * sxy - sx * sy) / (m * sxx - sx * sx); of[k] = (sy - sc[k] * sx) / m; }
  let mx = 0, mean = 0; for (const i of head) { let d = 0; for (let k = 0; k < 3; k++) d += (P[i * 3 + k] - sc[k] * v[map[i]][k] - of[k]) ** 2; d = Math.sqrt(d); mx = Math.max(mx, d); mean += d; }
  console.log('head verts', head.length, 'scale', sc, 'off', of, 'resid max', mx, 'mean', mean / head.length);
  if (ti >= 0) {
    const D = dq(prim.listTargets()[ti].getAttribute('POSITION'));
    const fu = new Map(); for (const l of readFileSync(`${fuDir}/jawOpen.target`, 'utf8').split('\n')) { const p = l.trim().split(/\s+/); if (p.length === 4 && !l.startsWith('#')) fu.set(+p[0], p.slice(1).map(Number)); }
    let dot = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { const f = (map[i] >= 0 && fu.get(map[i])) || [0, 0, 0]; for (let k = 0; k < 3; k++) { const g = D[i * 3 + k], ff = f[k] * sc[k]; dot += g * ff; aa += g * g; bb += ff * ff; } }
    console.log('jawOpen cos (scaled)', (dot / Math.sqrt(aa * bb)).toFixed(3), 'norm ratio glb/fu', Math.sqrt(aa / bb).toFixed(3));
  }
}
