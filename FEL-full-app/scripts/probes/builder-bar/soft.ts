// A quick look at paint on a body with no browser and no GPU: the rest pose, lit by one lamp, through a z-buffer. For judging where ink lands, not how skin looks.
//   npx tsx scripts/probes/builder-bar/soft.ts <plan.json> <out.jpg>      plan: { cols, w, h, shots: [{ body, skin, layers, at:[x,y,z], yaw, pitch, wide }] }
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { NullEngine, Scene, SceneLoader, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { chartForBody, fullIndices, restSkin, faceOf, surfaceForBody, surfaceMapSteps, wrapForBody } from '../../../lib/babylon/creator/paint/surfaceMap';
import { compileLayers, compositeDirty, type ChartInfo } from '../../../lib/babylon/creator/paint/composite';
import { sanitizePaintLayer, sanitizeSkin } from '../../../lib/creator/look/sanitize';

interface Shot { body: string; skin: string; layers: Record<string, unknown>[]; own?: Record<string, unknown>; at: [number, number, number]; yaw: number; pitch?: number; wide: number }
const plan = JSON.parse(readFileSync(process.argv[2], 'utf8')) as { cols: number; w: number; h: number; size?: number; shots: Shot[] };
const SIZE = plan.size ?? 2048;
async function main(): Promise<void> {
  const { cols, w, h, shots } = plan, rows = Math.ceil(shots.length / cols), img = Buffer.alloc(cols * w * rows * h * 3, 40), bodies = new Map<string, { m: Mesh; eyes: Mesh; map: ReturnType<typeof run>; info: ChartInfo; P: Float32Array }>();
  for (let s = 0; s < shots.length; s++) {
    const S = shots[s]; let B = bodies.get(S.body);
    if (!B) {
      const g = await SceneLoader.ImportMeshAsync('', `data:model/gltf-binary;base64,${readFileSync(S.body).toString('base64')}`, '', new Scene(new NullEngine()), undefined, '.glb'), m = g.meshes.find((q) => q.name === 'Body') as Mesh, a = chartForBody(m)!, b = wrapForBody(m)!;
      B = { m, eyes: g.meshes.find((q) => q.name === 'eyes') as Mesh, map: run(surfaceMapSteps(m, a, SIZE, b)!), info: { radius: a.groups.map((q) => q.radius), extent: a.extent, wrap: { radius: b.groups.map((q) => q.radius), extent: b.extent, round: b.wrap! } }, P: Float32Array.from(restSkin(m)!.P) };
      bodies.set(S.body, B);
    }
    const { m, map, info, P } = B, hex = parseInt(S.skin.slice(1), 16), gam = (v: number): number => Math.pow(v / 255, 1 / 1), flat: [number, number, number] = [gam(hex >> 16), gam((hex >> 8) & 255), gam(hex & 255)];
    const layers = S.layers.map((l, i) => sanitizePaintLayer({ id: `l${i}`, colours: ['#1A1D22'], ...l })!).filter(Boolean), out = new Uint8Array(SIZE * SIZE * 4), t0 = performance.now();
    const c = compileLayers(layers, info, { target: 'skin', suit: false, aa: map.metresPerTexel, skin: { surface: surfaceForBody(m)!, map }, own: S.own ? { K: sanitizeSkin(S.own)!, F: faceOf(m, B.eyes) } : null }), t1 = performance.now();
    compositeDirty({ map, base: null, flat, tint: [1, 1, 1], out, aa: map.metresPerTexel, radius: info.radius }, c, new Uint8Array(map.tiles.n ** 2).fill(1));
    console.log(s, 'compile ms', (t1 - t0).toFixed(0), 'draw ms', (performance.now() - t1).toFixed(0), 'mm/texel', (map.metresPerTexel * 1000).toFixed(2));
    const F = fullIndices(m)!, uv = m.getVerticesData('uv')!, cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch ?? 0), sp = Math.sin(S.pitch ?? 0), k = w / S.wide, n = P.length / 3, V = new Float32Array(n * 3), N = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) { const x = P[v * 3] - S.at[0], y = P[v * 3 + 1] - S.at[1], z = P[v * 3 + 2] - S.at[2], X = x * cy - z * sy, Z = x * sy + z * cy; V[v * 3] = w / 2 + X * k; V[v * 3 + 1] = h / 2 - (y * cp - Z * sp) * k; V[v * 3 + 2] = y * sp + Z * cp; }
    for (let i = 0; i < F.length; i += 3) { const [a, b, c2] = [F[i], F[i + 1], F[i + 2]], ux = V[b * 3] - V[a * 3], uy = -(V[b * 3 + 1] - V[a * 3 + 1]), uz = (V[b * 3 + 2] - V[a * 3 + 2]) * k, vx = V[c2 * 3] - V[a * 3], vy = -(V[c2 * 3 + 1] - V[a * 3 + 1]), vz = (V[c2 * 3 + 2] - V[a * 3 + 2]) * k; const q = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const p of [a, b, c2]) for (let j = 0; j < 3; j++) N[p * 3 + j] += q[j]; }
    const zb = new Float32Array(w * h).fill(-Infinity), ox = (s % cols) * w, oy = Math.floor(s / cols) * h;
    for (let i = 0; i < F.length; i += 3) {
      const t = [F[i], F[i + 1], F[i + 2]], x = t.map((v) => V[v * 3]), y = t.map((v) => V[v * 3 + 1]), A = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(A) < 1e-9) continue;
      for (let py = Math.max(0, Math.ceil(Math.min(...y))); py <= Math.min(h - 1, Math.max(...y)); py++) for (let px = Math.max(0, Math.ceil(Math.min(...x))); px <= Math.min(w - 1, Math.max(...x)); px++) {
        const l1 = ((px - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (py - y[0])) / A, l2 = ((x[1] - x[0]) * (py - y[0]) - (px - x[0]) * (y[1] - y[0])) / A, l0 = 1 - l1 - l2; if (l0 < -1e-5 || l1 < -1e-5 || l2 < -1e-5) continue;
        const z = V[t[0] * 3 + 2] * l0 + V[t[1] * 3 + 2] * l1 + V[t[2] * 3 + 2] * l2; if (z <= zb[py * w + px]) continue; zb[py * w + px] = z;
        const nn = [0, 1, 2].map((j) => N[t[0] * 3 + j] * l0 + N[t[1] * 3 + j] * l1 + N[t[2] * 3 + j] * l2), L = Math.hypot(nn[0], nn[1], nn[2]) || 1, sgn = nn[2] < 0 ? -1 : 1, d = 0.42 + 0.6 * Math.max(0, ((nn[0] * 0.45 + nn[1] * 0.45 + nn[2] * 0.77) * sgn) / L);
        const U = (uv[t[0] * 2] * l0 + uv[t[1] * 2] * l1 + uv[t[2] * 2] * l2) * SIZE - 0.5, W = (uv[t[0] * 2 + 1] * l0 + uv[t[1] * 2 + 1] * l1 + uv[t[2] * 2 + 1] * l2) * SIZE - 0.5, u0 = Math.floor(U), w0 = Math.floor(W), fu = U - u0, fw = W - w0, o = ((oy + py) * cols * w + ox + px) * 3;
        for (let c3 = 0; c3 < 3; c3++) { const g = (a: number, b: number): number => out[((((b % SIZE) + SIZE) % SIZE) * SIZE + (((a % SIZE) + SIZE) % SIZE)) * 4 + c3]; img[o + c3] = Math.min(255, d * ((g(u0, w0) * (1 - fu) + g(u0 + 1, w0) * fu) * (1 - fw) + (g(u0, w0 + 1) * (1 - fu) + g(u0 + 1, w0 + 1) * fu) * fw)); }
      }
    }
  }
  await sharp(img, { raw: { width: cols * w, height: rows * h, channels: 3 } }).jpeg({ quality: 90 }).toFile(process.argv[3]);
}
const run = (it: ReturnType<typeof surfaceMapSteps>): NonNullable<Extract<ReturnType<NonNullable<typeof it>['next']>, { done: true }>['value']> => { for (;;) { const r = it!.next(); if (r.done) return r.value; } };
void main().then(() => process.exit(0));
