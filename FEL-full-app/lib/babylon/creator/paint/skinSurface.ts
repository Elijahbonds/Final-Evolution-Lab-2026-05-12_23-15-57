// A TATTOO LAID ON THE SKIN ITSELF (lane/builder-bar, 2026-12-25). Pure maths over typed arrays.
//
// The body chart unrolls each part round its own line, so a design is cut where one part meets the next (chest to shoulder, thigh to hip) and stretched where a
// part is not a tube. A tattoo artist's stencil has neither problem: it is pressed on at one spot and follows the skin outwards from there. This does the same.
// From the spot, the skin's own triangles are walked outwards in order of distance, each vertex getting its place on the flat stencil (right, up, in metres)
// from the neighbours already placed: a discrete exponential map. Over the size of a tattoo it neither folds nor tears, and it does not know what a seam is:
// vertices that share a place are one vertex, whichever part or mesh they belong to.
//
// Then the triangles the stencil reached are filled into the paint texture's texels (a few past every UV edge, for the texture filter), tile by tile.

import { ATOM_COUNT, ATOM_GROUP, GROUPS, GROUP_COUNT, REGION_ATOMS, atomIndex, type BodyChart, type Classified } from './bodyChart';
import { TILE, type SurfaceMap } from './rasterise';
import type { PaintRegion } from '../../../creator/look/doc';

export interface SkinSurface {
  /** rest positions (3), UVs (2) and triangles of all the skin, seams split as the mesh has them */
  P: Float32Array; uv: Float32Array; F: Uint32Array;
  /** the triangles this picture holds (a finished body's face has a picture of its own): all of them when left out. The walk over the skin always uses F. */
  draw?: Uint32Array;
  /** vertex → its welded twin's id; welded positions, normals (3) and neighbours (CSR) */
  weld: Uint32Array; Q: Float32Array; N: Float32Array; at: Uint32Array; to: Uint32Array;
  /** each vertex on the second chart */
  chart: BodyChart; cls: Classified;
  /** +1 / −1: which way round is a viewer's right */
  hand: number;
}
/** Per tile: (right, up) in metres for its TILE² texels, NaN off the stencil. */
export type Stencil = Map<number, Float32Array>;

/** `bridge` (m): a body in separate parts whose edges lie near each other but share no vertices: an edge vertex is joined to the skin it nearly touches,
 *  so a tattoo runs on from one part to the next. */
export function buildSurface(P: Float32Array, uv: Float32Array, F: Uint32Array, chart: BodyChart, cls: Classified, bridge = 0): SkinSurface {
  const n = P.length / 3, ids = new Map<string, number>(), weld = new Uint32Array(n), q: number[] = [];
  for (let v = 0; v < n; v++) {
    const k = `${Math.round(P[v * 3] * 5e3)},${Math.round(P[v * 3 + 1] * 5e3)},${Math.round(P[v * 3 + 2] * 5e3)}`;
    let i = ids.get(k); if (i === undefined) { i = q.length / 3; ids.set(k, i); q.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
    weld[v] = i;
  }
  const Q = Float32Array.from(q), m = q.length / 3, N = new Float32Array(m * 3), near: Set<number>[] = Array.from({ length: m }, () => new Set());
  for (let i = 0; i + 2 < F.length; i += 3) {
    const a = weld[F[i]], b = weld[F[i + 1]], c = weld[F[i + 2]]; if (a === b || b === c || a === c) continue;
    const ux = Q[b * 3] - Q[a * 3], uy = Q[b * 3 + 1] - Q[a * 3 + 1], uz = Q[b * 3 + 2] - Q[a * 3 + 2], vx = Q[c * 3] - Q[a * 3], vy = Q[c * 3 + 1] - Q[a * 3 + 1], vz = Q[c * 3 + 2] - Q[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const [p, r, s] of [[a, b, c], [b, a, c], [c, a, b]]) { N[p * 3] += nx; N[p * 3 + 1] += ny; N[p * 3 + 2] += nz; near[p].add(r); near[p].add(s); }
  }
  for (let v = 0; v < m; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; N[v * 3] /= l; N[v * 3 + 1] /= l; N[v * 3 + 2] /= l; }
  if (bridge > 0) joinEdges(Q, N, F, weld, near, bridge);
  const at = new Uint32Array(m + 1), to: number[] = []; for (let v = 0; v < m; v++) { at[v] = to.length; to.push(...near[v]); } at[m] = to.length;
  // the triangles' winding may face in: point every normal out of the trunk (all of one mesh's agree)
  const g = GROUPS.indexOf('torso'), G = chart.groups[g]; let out = 0;
  for (let v = 0; v < n; v += 3) { if (cls.atomW[v * ATOM_COUNT + atomIndex('torsoFront')] < 0.8) continue; const w = weld[v]; out += N[w * 3] * G.f[0] + N[w * 3 + 1] * G.f[1] + N[w * 3 + 2] * G.f[2]; }
  if (out < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i];
  // the chart runs left to right as you look at the chest: at its front that is +r with up +a
  const c = cross(G.a, G.f), hand = c[0] * G.r[0] + c[1] * G.r[1] + c[2] * G.r[2] >= 0 ? 1 : -1;
  return { P, uv, F, weld, Q, N, at, to: Uint32Array.from(to), chart, cls, hand };
}
/** Join every open edge's vertices to the nearest skin they are not already part of (four each, facing the same way). */
function joinEdges(Q: Float32Array, N: Float32Array, F: Uint32Array, weld: Uint32Array, near: Set<number>[], reach: number): void {
  const m = near.length, seen = new Map<number, number>(), rim = new Set<number>();
  for (let i = 0; i + 2 < F.length; i += 3) for (const [x, y] of [[0, 1], [1, 2], [2, 0]]) { const a = weld[F[i + x]], b = weld[F[i + y]]; if (a !== b) { const k = Math.min(a, b) * m + Math.max(a, b); seen.set(k, (seen.get(k) ?? 0) + 1); } }
  for (const [k, n] of seen) if (n === 1) { rim.add(Math.floor(k / m)); rim.add(k % m); }
  // which piece of skin each vertex belongs to: an edge is joined only to another piece
  const piece = new Int32Array(m).fill(-1); let pieces = 0;
  for (let v = 0; v < m; v++) { if (piece[v] >= 0 || !near[v].size) continue; const stack = [v]; piece[v] = pieces; while (stack.length) for (const q of near[stack.pop()!]) if (piece[q] < 0) { piece[q] = pieces; stack.push(q); } pieces++; }
  if (pieces < 2) return;
  const cell = (v: number): string => `${Math.floor(Q[v * 3] / reach)},${Math.floor(Q[v * 3 + 1] / reach)},${Math.floor(Q[v * 3 + 2] / reach)}`, grid = new Map<string, number[]>();
  for (let v = 0; v < m; v++) if (piece[v] >= 0) { const k = cell(v), g = grid.get(k); if (g) g.push(v); else grid.set(k, [v]); }
  const joins: [number, number][] = [];
  for (const v of rim) {
    const cx = Math.floor(Q[v * 3] / reach), cy = Math.floor(Q[v * 3 + 1] / reach), cz = Math.floor(Q[v * 3 + 2] / reach), hit: [number, number][] = [];
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const q of grid.get(`${cx + x},${cy + y},${cz + z}`) ?? []) {
      if (piece[q] === piece[v] || N[q * 3] * N[v * 3] + N[q * 3 + 1] * N[v * 3 + 1] + N[q * 3 + 2] * N[v * 3 + 2] < 0.5) continue;
      const d = Math.hypot(Q[q * 3] - Q[v * 3], Q[q * 3 + 1] - Q[v * 3 + 1], Q[q * 3 + 2] - Q[v * 3 + 2]); if (d <= reach) hit.push([d, q]);
    }
    hit.sort((a, b) => a[0] - b[0]); for (const [, q] of hit.slice(0, 4)) joins.push([v, q]);
  }
  for (const [a, b] of joins) { near[a].add(b); near[b].add(a); }
}
type V = [number, number, number];
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const wrapA = (a: number): number => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));

export interface Spot { p: V; n: V; tri: [number, number, number] }
/** The skin at a chart place (the outermost, where the chart passes through more than one layer: the lips, a nostril), or the nearest there is. */
export function spotAt(S: SkinSurface, group: number, ang: number, t: number): Spot | null {
  const { cls, F, P } = S, A = cls.ang, T = cls.t, g = group, R = S.chart.groups[g].radius || 0.1;
  const own = (v: number): number => { let w = 0; for (let a = 0; a < ATOM_COUNT; a++) if (ATOM_GROUP[a] === g) w += cls.atomW[v * ATOM_COUNT + a]; return w; };
  const O = S.chart.groups[g].o, axis = S.chart.groups[g].a; let best: Spot | null = null, far = -1, near = -1, nd = Infinity;
  const put = (i: number, l1: number, l2: number): Spot => {
    const v = [F[i], F[i + 1], F[i + 2]], l0 = 1 - l1 - l2, p: V = [0, 0, 0], n: V = [0, 0, 0];
    v.forEach((q, k) => { const l = [l0, l1, l2][k], w = S.weld[q]; for (let j = 0; j < 3; j++) { p[j] += P[q * 3 + j] * l; n[j] += S.N[w * 3 + j] * l; } });
    return { p, n: unit(n), tri: [S.weld[v[0]], S.weld[v[1]], S.weld[v[2]]] };
  };
  for (let i = 0; i + 2 < F.length; i += 3) {
    const a = F[i], b = F[i + 1], c = F[i + 2], ta = T[a * GROUP_COUNT + g] - t, tb = T[b * GROUP_COUNT + g] - t, tc = T[c * GROUP_COUNT + g] - t;
    if (Math.min(Math.abs(ta), Math.abs(tb), Math.abs(tc)) > 0.05 && ((ta > 0) === (tb > 0)) && ((tb > 0) === (tc > 0))) continue;
    if (own(a) + own(b) + own(c) < 1.2) continue;
    const sa = wrapA(A[a * GROUP_COUNT + g] - ang), sb = sa + wrapA(A[b * GROUP_COUNT + g] - A[a * GROUP_COUNT + g]), sc = sa + wrapA(A[c * GROUP_COUNT + g] - A[a * GROUP_COUNT + g]);
    const area = (sb - sa) * (tc - ta) - (sc - sa) * (tb - ta);
    if (Math.abs(area) > 1e-12) {
      const l1 = (-sa * (tc - ta) + (sc - sa) * ta) / area, l2 = (-(sb - sa) * ta + sa * (tb - ta)) / area;
      if (l1 >= -1e-4 && l2 >= -1e-4 && l1 + l2 <= 1.0002) {
        const s = put(i, l1, l2), d: V = [s.p[0] - O[0], s.p[1] - O[1], s.p[2] - O[2]], h = dot(d, axis), r = Math.hypot(d[0] - axis[0] * h, d[1] - axis[1] * h, d[2] - axis[2] * h);
        if (r > far) { far = r; best = s; }
      }
    }
    const e = Math.hypot(sa * R, ta); if (e < nd) { nd = e; near = i; }
  }
  return best ?? (near >= 0 ? put(near, 0, 0) : null);
}

/** The stencil's own right and up at a spot: up is the part's own up (towards the shoulder, the head), right a viewer's right. */
export function frameAt(S: SkinSurface, group: number, spot: Spot): { right: V; up: V } {
  const a = S.chart.groups[group].a, n = spot.n; let u: V = [a[0] - n[0] * dot(a, n), a[1] - n[1] * dot(a, n), a[2] - n[2] * dot(a, n)];
  if (Math.hypot(u[0], u[1], u[2]) < 0.15) { const f = S.chart.groups[group].f; u = [-f[0] + n[0] * dot(f, n), -f[1] + n[1] * dot(f, n), -f[2] + n[2] * dot(f, n)]; }   // on a top (a shoulder): up points back over it
  u = unit(u); const r = cross(u, n);
  return { up: u, right: [r[0] * S.hand, r[1] * S.hand, r[2] * S.hand] };
}

/** Turn a vector by the smallest turn that takes the unit normal a to b. */
function carry(v: ArrayLike<number>, a: ArrayLike<number>, b: ArrayLike<number>): V {
  const c = dot(a, b); if (c > 0.99999 || c < -0.98) return [v[0], v[1], v[2]];
  const k = cross(a, b), kv = cross(k, v), h = dot(k, v) / (1 + c);
  return [v[0] * c + kv[0] + k[0] * h, v[1] * c + kv[1] + k[1] * h, v[2] * c + kv[2] + k[2] * h];
}

/** The least a place on the stencil may be from its middle, of the straight line there. */
const STENCIL_TRUE = 0.86;
/** Every welded vertex's (right, up) on the stencil out to `reach` metres; NaN beyond. */
export function layOut(S: SkinSurface, spot: Spot, frame: { right: V; up: V }, reach: number): Float32Array {
  const { Q, N, at, to } = S, m = Q.length / 3, uv = new Float32Array(m * 2).fill(NaN), E = new Float32Array(m * 3), done = new Uint8Array(m), D = new Float32Array(m).fill(Infinity);
  // a small binary heap of [distance, vertex]
  const hd: number[] = [], hv: number[] = [];
  const push = (d: number, v: number): void => { let i = hd.length; hd.push(d); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hd[i] = hd[p]; hv[i] = hv[p]; i = p; } hd[i] = d; hv[i] = v; };
  const pop = (): number => { const v = hv[0], d = hd.pop()!, w = hv.pop()!; if (hd.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hd.length) break; if (c + 1 < hd.length && hd[c + 1] < hd[c]) c++; if (hd[c] >= d) break; hd[i] = hd[c]; hv[i] = hv[c]; i = c; } hd[i] = d; hv[i] = w; } return v; };
  /** where vertex q falls, seen from a placed place (its position, normal, right vector and uv) */
  const step = (px: number, py: number, pz: number, n: ArrayLike<number>, e: ArrayLike<number>, u: number, v: number, q: number): [number, number] => {
    const dx = Q[q * 3] - px, dy = Q[q * 3 + 1] - py, dz = Q[q * 3 + 2] - pz, L = Math.hypot(dx, dy, dz), f = cross(e, n);
    const a = dx * e[0] + dy * e[1] + dz * e[2], b = (dx * f[0] + dy * f[1] + dz * f[2]) * -S.hand, l = Math.hypot(a, b) || 1; void f;
    return [u + (a / l) * (l > 1e-9 ? L : 0), v + (b / l) * L];
  };
  for (const v of spot.tri) { const [a, b] = step(spot.p[0], spot.p[1], spot.p[2], spot.n, frame.right, 0, 0, v); uv[v * 2] = a; uv[v * 2 + 1] = b; const e = carry(frame.right, spot.n, N.subarray(v * 3, v * 3 + 3)); E.set(e, v * 3); D[v] = Math.hypot(a, b); push(D[v], v); }
  const cap = reach + 0.03;
  while (hd.length) {
    const r = pop(); if (done[r]) continue;
    // settle it on the average of its placed neighbours (one path's error does not travel)
    if (!spot.tri.includes(r)) {
      let u = 0, v = 0, w = 0; const e: V = [0, 0, 0], nr = N.subarray(r * 3, r * 3 + 3);
      for (let k = at[r]; k < at[r + 1]; k++) {
        const q = to[k]; if (!done[q]) continue;
        const nq = N.subarray(q * 3, q * 3 + 3), eq = E.subarray(q * 3, q * 3 + 3), [a, b] = step(Q[q * 3], Q[q * 3 + 1], Q[q * 3 + 2], nq, eq, uv[q * 2], uv[q * 2 + 1], r), c = 1 / (Math.hypot(Q[r * 3] - Q[q * 3], Q[r * 3 + 1] - Q[q * 3 + 1], Q[r * 3 + 2] - Q[q * 3 + 2]) + 1e-4);
        if (w && Math.hypot(u / w - a, v / w - b) > 0.02) continue;   // the far side of a limb, met from the other way round
        const ce = carry(eq, nq, nr); u += a * c; v += b * c; w += c; for (let j = 0; j < 3; j++) e[j] += ce[j] * c;
      }
      if (w) { uv[r * 2] = u / w; uv[r * 2 + 1] = v / w; const d = dot(e, nr), x = unit([e[0] - nr[0] * d, e[1] - nr[1] * d, e[2] - nr[2] * d]); E.set(x, r * 3); }
    }
    done[r] = 1;
    if (Math.hypot(uv[r * 2], uv[r * 2 + 1]) > cap) continue;
    const nr = N.subarray(r * 3, r * 3 + 3), er = E.subarray(r * 3, r * 3 + 3);
    for (let k = at[r]; k < at[r + 1]; k++) {
      const q = to[k]; if (done[q]) continue;
      const [a, b] = step(Q[r * 3], Q[r * 3 + 1], Q[r * 3 + 2], nr, er, uv[r * 2], uv[r * 2 + 1], q), d = Math.hypot(a, b);
      if (d < D[q] - 1e-7) { D[q] = d; uv[q * 2] = a; uv[q * 2 + 1] = b; const e = carry(er, nr, N.subarray(q * 3, q * 3 + 3)); E.set(e, q * 3); push(d, q); }
    }
  }
  // no way over the skin is shorter than the straight line: a place the stencil calls nearer than that is folded over (past a neck, into an armpit)
  for (let v = 0; v < m; v++) if (!done[v] || Math.hypot(uv[v * 2], uv[v * 2 + 1]) < STENCIL_TRUE * Math.hypot(Q[v * 3] - spot.p[0], Q[v * 3 + 1] - spot.p[1], Q[v * 3 + 2] - spot.p[2])) uv[v * 2] = NaN;
  return uv;
}

/** Fill two numbers per vertex (`val`, welded or not by `id`) into texels, tile by tile, `pad` texels past every UV edge. */
function fill(S: SkinSurface, map: SurfaceMap, val: Float32Array, id: (v: number) => number, keep: (F: Uint32Array, i: number) => boolean, pad: number): Stencil {
  const F = S.draw ?? S.F, { uv } = S, size = map.size, n = map.tiles.n, out: Stencil = new Map(), gap = new Map<number, Float32Array>();
  for (let i = 0; i + 2 < F.length; i += 3) {
    if (!keep(F, i)) continue;
    const v = [F[i], F[i + 1], F[i + 2]], x = v.map((q) => uv[q * 2] * size), y = v.map((q) => uv[q * 2 + 1] * size), a = v.map((q) => val[id(q) * 2]), b = v.map((q) => val[id(q) * 2 + 1]);
    const area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(area) < 1e-9) continue;
    const X0 = Math.max(0, Math.floor(Math.min(...x) - pad)), X1 = Math.min(size - 1, Math.ceil(Math.max(...x) + pad)), Y0 = Math.max(0, Math.floor(Math.min(...y) - pad)), Y1 = Math.min(size - 1, Math.ceil(Math.max(...y) + pad));
    for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
      const px = X + 0.5, py = Y + 0.5, l1 = ((px - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (py - y[0])) / area, l2 = ((x[1] - x[0]) * (py - y[0]) - (px - x[0]) * (y[1] - y[0])) / area, l0 = 1 - l1 - l2;
      const inside = l0 >= -1e-6 && l1 >= -1e-6 && l2 >= -1e-6, t = Y * size + X; let d = 0;
      if (!inside) {
        if (map.covered[t] || !map.label[t]) continue;   // past the edge only where no triangle is
        d = Infinity; for (let k = 0; k < 3; k++) { const j = (k + 1) % 3, ex = x[j] - x[k], ey = y[j] - y[k], s = Math.min(1, Math.max(0, ((px - x[k]) * ex + (py - y[k]) * ey) / (ex * ex + ey * ey || 1))); d = Math.min(d, Math.hypot(px - x[k] - ex * s, py - y[k] - ey * s)); }
        if (d > pad) continue;
      }
      const k = ((Y / TILE) | 0) * n + ((X / TILE) | 0), o = (Y % TILE) * TILE + (X % TILE); const T: Float32Array = out.get(k) ?? new Float32Array(TILE * TILE * 2).fill(NaN), g: Float32Array = gap.get(k) ?? new Float32Array(TILE * TILE).fill(Infinity);
      if (!out.has(k)) { out.set(k, T); gap.set(k, g); }
      if (d >= g[o]) continue;
      g[o] = d; T[o * 2] = a[0] * l0 + a[1] * l1 + a[2] * l2; T[o * 2 + 1] = b[0] * l0 + b[1] * l1 + b[2] * l2;
    }
  }
  return out;
}
const padOf = (map: SurfaceMap): number => Math.max(2, Math.round(map.size / 512));

const stencils = new WeakMap<SkinSurface, Map<string, Stencil>>();
function cached(S: SkinSurface, key: string, make: () => Stencil): Stencil {
  let c = stencils.get(S); if (!c) { c = new Map(); stencils.set(S, c); }
  let s = c.get(key); if (s) { c.delete(key); c.set(key, s); return s; }
  s = make(); c.set(key, s); while (c.size > 48) c.delete(c.keys().next().value!);
  return s;
}
/** The stencil pressed on at a chart place, out to `reach` metres. Kept while it is asked for again (a colour, a size within the reach, an undo). */
export function stencilAt(S: SkinSurface, map: SurfaceMap, group: number, ang: number, t: number, reach: number): Stencil {
  const r = Math.ceil(reach * 40) / 40;   // 2.5 cm steps, so a size slider does not lay it out again every pixel
  return cached(S, `${map.size}:${group}:${ang.toFixed(4)}:${t.toFixed(4)}:${r}`, () => {
    const spot = spotAt(S, group, ang, t); if (!spot) return new Map();
    const uv = layOut(S, spot, frameAt(S, group, spot), r), { weld, Q } = S;
    return fill(S, map, uv, (v) => weld[v], (F, i) => {
      const w = [weld[F[i]], weld[F[i + 1]], weld[F[i + 2]]]; let least = Infinity;
      for (const q of w) { if (Number.isNaN(uv[q * 2])) return false; least = Math.min(least, Math.hypot(uv[q * 2], uv[q * 2 + 1])); }
      if (least > r) return false;
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const p = w[a], q = w[b], L = Math.hypot(Q[p * 3] - Q[q * 3], Q[p * 3 + 1] - Q[q * 3 + 1], Q[p * 3 + 2] - Q[q * 3 + 2]); if (Math.hypot(uv[p * 2] - uv[q * 2], uv[p * 2 + 1] - uv[q * 2 + 1]) > L * 2.5 + 0.004) return false; }   // where the two ways round a limb meet
      return true;
    }, padOf(map));
  });
}
/** How far inside a region each texel is: the region's own share of the skin there (1 inside, 0.5 at its edge). A sleeve fades out over it. */
export function regionFade(S: SkinSurface, map: SurfaceMap, regions: readonly PaintRegion[]): Stencil {
  return cached(S, `${map.size}:fade:${regions.join()}`, () => {
    const n = S.P.length / 3, w = new Float32Array(n * 2), ids = [...new Set(regions.flatMap((r) => REGION_ATOMS[r].map(atomIndex)))];
    for (let v = 0; v < n; v++) for (const a of ids) w[v * 2] += S.cls.atomW[v * ATOM_COUNT + a];
    return fill(S, map, w, (v) => v, (F, i) => w[F[i] * 2] + w[F[i + 1] * 2] + w[F[i + 2] * 2] > 0.6, padOf(map));
  });
}
