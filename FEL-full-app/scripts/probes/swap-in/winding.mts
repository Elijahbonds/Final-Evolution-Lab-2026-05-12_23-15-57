// swap-in: per part of the finished bodies, how many triangles face against their own surface directions, and which of the two points outward
// (volume > 0: the triangles do; out: the share of points whose direction leads away from the middle of their own rope or sheet).
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer'; import fs from 'node:fs'; import path from 'node:path';
const D = path.resolve('public/models/players'); await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const d of fs.readdirSync(D)) for (const f of fs.existsSync(path.join(D, d)) && fs.statSync(path.join(D, d)).isDirectory() ? fs.readdirSync(path.join(D, d)) : []) {
  if (!/(cast|hero|owner)-one[\w.]*\.glb$/.test(f)) continue;
  const doc = await io.read(path.join(D, d, f)); const out: string[] = [];
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const P = p.getAttribute('POSITION')!, N = p.getAttribute('NORMAL')!, I = p.getIndices()!; if (!N || !I) continue; let good = 0, bad = 0;
    const e = (a: any, i: number) => a.getElement(i, [0, 0, 0]);
    for (let t = 0; t < I.getCount(); t += 3) { const [a, b, c] = [0, 1, 2].map((k) => I.getScalar(t + k)), A = e(P, a), B = e(P, b), C = e(P, c), u = [0,1,2].map((k) => B[k]-A[k]), v = [0,1,2].map((k) => C[k]-A[k]);
      const g = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]], n = [0,1,2].map((k) => e(N,a)[k]+e(N,b)[k]+e(N,c)[k]), s = g[0]*n[0]+g[1]*n[1]+g[2]*n[2]; s >= 0 ? good++ : bad++; }
    let vol = 0, away = 0, all = 0; const comp = Array.from({ length: P.getCount() }, (_, i) => i), top = (i: number): number => { while (comp[i] !== i) { comp[i] = comp[comp[i]]; i = comp[i]; } return i; };
    if (/^hair\.(?!brows)/.test(p.getMaterial()?.getName() ?? '')) {
      const at = new Map<string, number>(); for (let i = 0; i < P.getCount(); i++) { const k = e(P, i).map((x: number) => x.toFixed(4)).join(); if (at.has(k)) comp[top(i)] = top(at.get(k)!); else at.set(k, i); }
      for (let t = 0; t < I.getCount(); t += 3) { const [a, b, c] = [0, 1, 2].map((k) => I.getScalar(t + k)), A = e(P, a), B = e(P, b), C = e(P, c); vol += A[0]*(B[1]*C[2]-B[2]*C[1]) + A[1]*(B[2]*C[0]-B[0]*C[2]) + A[2]*(B[0]*C[1]-B[1]*C[0]); comp[top(a)] = top(b); comp[top(b)] = top(c); }
      // the middle of a rope here: the mean of its own points within 1.5 cm
      const by = new Map<number, number[]>(); for (let i = 0; i < P.getCount(); i++) { const r = top(i); (by.get(r) ?? by.set(r, []).get(r)!).push(i); }
      for (const L of by.values()) for (let q = 0; q < L.length; q += 7) { const A = e(P, L[q]), n = e(N, L[q]); let k = 0; const m = [0, 0, 0]; for (const j of L) { const B = e(P, j); if (Math.hypot(B[0]-A[0], B[1]-A[1], B[2]-A[2]) < 0.015) { k++; for (let z = 0; z < 3; z++) m[z] += B[z]; } }
        const d = [0,1,2].map((z) => A[z] - m[z] / k); if (Math.hypot(d[0], d[1], d[2]) < 0.0005) continue; all++; if (d[0]*n[0]+d[1]*n[1]+d[2]*n[2] > 0) away++; }
    }
    out.push(`${p.getMaterial()?.getName()}${p.getMaterial()?.getDoubleSided() ? '(2s)' : ''} ${(100 * bad / (good + bad)).toFixed(0)}% of ${good + bad}${all ? ` [volume ${(vol / 6 * 1e6).toFixed(0)} cm3, out ${(100 * away / all).toFixed(0)}%]` : ''}`);
  }
  console.log(`${d}/${f}: ${out.join(' | ')}`);
}
