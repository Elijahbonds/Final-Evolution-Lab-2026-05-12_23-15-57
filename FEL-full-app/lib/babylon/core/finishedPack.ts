// A GARMENT MADE FOR TODAY'S BODY, ON A FINISHED ONE (lane/builder-bar, 2026-12-25). Two store jerseys are garments of their own (kit.ts KIT_PACKS), cut to the
// kit body. The finished bodies stand on the same 22 joints and differ by up to 3 cm of flesh, so the garment is let out where the body is bigger: every point
// that would be inside the skin, or closer than its ease, moves out along it, and the points around move with it, so seams and folds stay smooth. Where the body
// is smaller it hangs looser. The garment's file is not changed; the fit is worked out once a garment and body, and kept.

import { Matrix, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Mesh, TransformNode } from '@babylonjs/core';
import { absRest, geometryKey, restSkin } from '../creator/paint/surfaceMap';
import { findBone } from '../anim/boneLookup';
import { packInstance, type KitSlot } from './kit';
import type { FinishedRef } from './finishedRef';

/** The least room between skin and cloth (m), and how far a point of the cloth looks for skin. assumption: by eye, a shirt's ease. */
export const PACK_EASE = 0.006, PACK_REACH = 0.05;
const CELL = 0.025;

class Near {
  private grid = new Map<number, number[]>();
  constructor(readonly P: ArrayLike<number>, use?: (v: number) => boolean) { for (let v = 0; v < P.length / 3; v++) if (!use || use(v)) { const k = this.key(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]), g = this.grid.get(k); if (g) g.push(v); else this.grid.set(k, [v]); } }
  private key(x: number, y: number, z: number): number { return (Math.floor(x / CELL) + 512) * 1048576 + (Math.floor(y / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512; }
  /** the nearest point within reach, or -1 */
  at(x: number, y: number, z: number, reach: number): number {
    let best = -1, bd = reach * reach; const R = Math.ceil(reach / CELL);
    for (let r = 0; r <= R; r++) {
      if (best >= 0 && bd < ((r - 1) * CELL) ** 2) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
        if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
        for (const v of this.grid.get(this.key(x + i * CELL, y + j * CELL, z + k * CELL)) ?? []) { const d = (this.P[v * 3] - x) ** 2 + (this.P[v * 3 + 1] - y) ** 2 + (this.P[v * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = v; } }
      }
    }
    return best;
  }
}

/** Pure: `G` (the cloth at rest, three numbers a point) let out round the skin `P` with outward normals `N`. */
export function letOut(G: Float32Array, F: ArrayLike<number>, P: ArrayLike<number>, N: ArrayLike<number>, ease = PACK_EASE): Float32Array {
  const n = G.length / 3, near = new Near(P), need = new Float32Array(n), dir = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const x = G[v * 3], y = G[v * 3 + 1], z = G[v * 3 + 2], s = near.at(x, y, z, PACK_REACH); if (s < 0) continue;
    const d = (x - P[s * 3]) * N[s * 3] + (y - P[s * 3 + 1]) * N[s * 3 + 1] + (z - P[s * 3 + 2]) * N[s * 3 + 2];
    for (let k = 0; k < 3; k++) dir[v * 3 + k] = N[s * 3 + k]; need[v] = Math.min(PACK_REACH, Math.max(0, ease - d));
  }
  // points at one place are one point (the file splits them at its picture's seams), or the cloth would open there
  const weld = new Int32Array(n), seen = new Map<string, number>(); for (let v = 0; v < n; v++) { const k = `${Math.round(G[v * 3] * 1e4)},${Math.round(G[v * 3 + 1] * 1e4)},${Math.round(G[v * 3 + 2] * 1e4)}`, h = seen.get(k); if (h === undefined) { seen.set(k, v); weld[v] = v; } else { weld[v] = h; if (need[v] > need[h]) { need[h] = need[v]; for (let i = 0; i < 3; i++) dir[h * 3 + i] = dir[v * 3 + i]; } } }
  const to: Set<number>[] = Array.from({ length: n }, () => new Set<number>()); for (let t = 0; t + 2 < F.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = weld[F[t + a]], q = weld[F[t + b]]; if (p !== q) { to[p].add(q); to[q].add(p); } }
  let D = new Float32Array(n * 3); for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) D[v * 3 + k] = dir[v * 3 + k] * need[v];
  for (let pass = 0; pass < 10; pass++) {
    const E = new Float32Array(D);
    for (let v = 0; v < n; v++) {
      if (weld[v] !== v || !to[v].size) continue; let a = 0, b = 0, c = 0; for (const q of to[v]) { a += D[q * 3]; b += D[q * 3 + 1]; c += D[q * 3 + 2]; } const m = to[v].size;
      let x = D[v * 3] * 0.4 + a / m * 0.6, y = D[v * 3 + 1] * 0.4 + b / m * 0.6, z = D[v * 3 + 2] * 0.4 + c / m * 0.6;
      const got = x * dir[v * 3] + y * dir[v * 3 + 1] + z * dir[v * 3 + 2], short = need[v] - got; if (short > 0) { x += dir[v * 3] * short; y += dir[v * 3 + 1] * short; z += dir[v * 3 + 2] * short; }   // never less than it needs
      E[v * 3] = x; E[v * 3 + 1] = y; E[v * 3 + 2] = z;
    }
    D = E;
  }
  const out = new Float32Array(n * 3); for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) out[v * 3 + k] = G[v * 3 + k] + D[weld[v] * 3 + k];
  return out;
}
/** Pure: which skin lies under the cloth (1), so it is not drawn through it. */
export function under(G: ArrayLike<number>, P: ArrayLike<number>, N: ArrayLike<number>, reach = PACK_REACH): Uint8Array {
  const near = new Near(G), out = new Uint8Array(P.length / 3);
  for (let v = 0; v < out.length; v++) {
    const g = near.at(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], reach); if (g < 0) continue;
    const x = G[g * 3] - P[v * 3], y = G[g * 3 + 1] - P[v * 3 + 1], z = G[g * 3 + 2] - P[v * 3 + 2], d = Math.hypot(x, y, z); if (d < 1e-6 || x * N[v * 3] + y * N[v * 3 + 1] + z * N[v * 3 + 2] > d * 0.45) out[v] = 1;
  }
  return out;
}

export interface FittedPack { item: string; mesh: Mesh; hide: Uint8Array }
const fits = new Map<string, { pos: Float32Array; hide: Uint8Array }>();
const worn = new WeakMap<TransformNode, { item: string; pack: FittedPack | null; want: string }>();
/** The pack garment on this body now, if it is the one asked for. */
export const packOn = (root: TransformNode, item: string | null): FittedPack | null => { const w = worn.get(root); return w && item && w.item === item ? w.pack : null; };

/** Bring a pack garment, let it out and hang it on the body; `then` runs once it is there. Asking for none, or another, takes the last one off. */
export function wearPack(root: TransformNode, R: FinishedRef, slot: KitSlot, item: string | null, then: () => void): void {
  let w = worn.get(root); if (!w) { w = { item: '', pack: null, want: '' }; worn.set(root, w); root.onDisposeObservable.addOnce(() => worn.delete(root)); }
  if (w.want === (item ?? '')) return; w.want = item ?? '';
  if (w.pack) { w.pack.mesh.dispose(); w.pack = null; w.item = ''; }
  if (!item) return; const me = w;
  void packInstance(R.parts[0].mesh, slot, item).then((mesh) => {
    if (!mesh) return; if (me.want !== item || root.isDisposed()) { mesh.dispose(); return; }
    const key = `${item}>${geometryKey(R.body)}`; let fit = fits.get(key);
    if (!fit) { fit = cut(mesh, R) ?? undefined; if (!fit) { mesh.dispose(); return; } fits.set(key, fit); }
    mesh.makeGeometryUnique(); mesh.setVerticesData('position', fit.pos, false); mesh.metadata = { ...(mesh.metadata ?? {}), felFinishedPack: true };
    mesh.isVisible = true;   // (its template is hidden)
    me.item = item; me.pack = { item, mesh, hide: fit.hide }; then();
  }).catch((e: unknown) => console.warn(`[FEL-KIT] ${item} does not fit the finished body: ${(e as Error)?.message ?? e}`));
}
function cut(mesh: Mesh, R: FinishedRef): { pos: Float32Array; hide: Uint8Array } | null {
  const skin = restSkin(R.body), body = R.body.skeleton, own = mesh.skeleton, pos = mesh.getVerticesData('position'), J = mesh.getVerticesData('matricesIndices'), W = mesh.getVerticesData('matricesWeights'), F = mesh.getIndices(); if (!skin || !body || !own || !pos || !J || !W || !F) return null;
  // the garment at rest on THIS body's bones, and the way back into its own space
  const M = own.bones.map((b) => { const h = findBone(body, b.name); return h ? b.getAbsoluteInverseBindMatrix().multiply(absRest(h)) : Matrix.Identity(); }), back = M.map((m) => m.clone().invert()), n = pos.length / 3, G = new Float32Array(n * 3), main = new Uint8Array(n);
  for (let v = 0; v < n; v++) {
    let s = 0, top = -1; const p = Vector3.FromArray(pos as number[], v * 3); for (let k = 0; k < 4; k++) { const w = W[v * 4 + k]; if (!w) continue; const q = Vector3.TransformCoordinates(p, M[J[v * 4 + k]]); G[v * 3] += q.x * w; G[v * 3 + 1] += q.y * w; G[v * 3 + 2] += q.z * w; s += w; if (w > top) { top = w; main[v] = J[v * 4 + k]; } }
    if (s > 0) for (let k = 0; k < 3; k++) G[v * 3 + k] /= s;
  }
  const N = outward(skin.P, R.body.getIndices()!), H = letOut(G, F, skin.P, N), out = Float32Array.from(pos), d = new Vector3();
  for (let v = 0; v < n; v++) { d.set(H[v * 3] - G[v * 3], H[v * 3 + 1] - G[v * 3 + 1], H[v * 3 + 2] - G[v * 3 + 2]); const q = Vector3.TransformNormal(d, back[main[v]]); out[v * 3] += q.x; out[v * 3 + 1] += q.y; out[v * 3 + 2] += q.z; }
  return { pos: out, hide: under(H, skin.P, N) };
}
/** Outward normals of the skin at rest: from its triangles, turned to point away from the body whichever way they are wound. */
function outward(P: ArrayLike<number>, F: ArrayLike<number>): Float32Array {
  const N = new Float32Array(P.length); let vol = 0;
  for (let t = 0; t + 2 < F.length; t += 3) {
    const [a, b, c] = [F[t] * 3, F[t + 1] * 3, F[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { N[i] += x; N[i + 1] += y; N[i + 2] += z; } vol += P[a] * x + P[a + 1] * y + P[a + 2] * z;
  }
  const s = vol < 0 ? -1 : 1; for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] *= s / l; N[i + 1] *= s / l; N[i + 2] *= s / l; }
  return N;
}
export function isPackMesh(m: AbstractMesh): boolean { return !!(m.metadata as { felFinishedPack?: boolean } | null)?.felFinishedPack; }
