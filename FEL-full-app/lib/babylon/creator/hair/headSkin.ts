// HOW A HAIR FOLLOWS THE HEAD (lane/hair-fit, 2026-12-24; knob `art.hairFollow`). Pure: no Babylon.
//
// WHAT WAS WRONG. build.bindAt shares a hair vertex between the Head, Neck and Spine2 joints by its HEIGHT, and its head band ran from
// the neck's top less 3 cm up to the chin. On both kit bodies the neck's top is HIGHER than that (male: neck top -6.3 cm, chin -10.8 cm
// from the cranium's centre), so the band was upside down and every vertex above it, the whole hairstyle and every beard, got the Neck
// and none of the Head. At rest nothing shows; as soon as the head turns, nods or looks up against the neck, the hair stays behind and
// the skull comes out of it (the bald patch at the back of the guest's head). LOD1 of the male kit has a slightly lower neck top, its
// band is the right way up, and its hair follows: that is why models-q's LOD1 picture had no patch.
//
// WHAT FOLLOWS NOW. A hair vertex near the skin is bound the way the skin under it is (the nearest point on the body's own triangles, its
// three corners' weights mixed), so hair and scalp move as one wherever the head goes, the nape included, where the skin itself is part
// Head and part Neck. Away from the skin (a long drape, a tail) it is shared by height, with the band the right way up. A beard's free
// end belongs to the jaw: it is the Head's.
import type { V3 } from './geo';
import { clamp, smooth } from './geo';

export const HAIR_FOLLOW = 1;
/** Up to NEAR m off the skin a hair vertex moves as the skin under it; from FAR on, by height alone. TUNED (2026-12-24). */
export const FOLLOW_NEAR = 0.015, FOLLOW_FAR = 0.045;
/** The least height (m) the Head hands over to the Neck in. */
export const HEAD_BAND_MIN = 0.03;
const CELL = 0.015;

/** The head and neck's skin in the head frame: triangles, and per vertex its share on the Head, the Neck and everything below. */
export interface HeadSkin { P: Float32Array; W: Float32Array; tri: Uint32Array; cells: Map<number, number[]>;
  /** blocks of FOLLOW_FAR m that have skin in them or beside them: a point in any other has none in reach */
  reach: Set<number>;
  /** above this height (m) every skin vertex is the Head's alone */
  headOnly: number;
  /** the last triangle found: strands run on, so the next vertex's is near it */
  last: number }

const cellKey = (i: number, j: number, k: number): number => (i + 64) * 16384 + (j + 64) * 128 + (k + 64);
const cellOf = (v: number): number => clamp(Math.floor(v / CELL), -64, 63);

const blockOf = (cell: number, B: number): number => Math.floor(cell / B);

/** The skin a hair can follow. `Q` = every body vertex in the head frame; `J`/`W` its four joints and weights. */
export function buildHeadSkin(Q: Float32Array, ind: ArrayLike<number>, J: ArrayLike<number>, W: ArrayLike<number>, head: number, neck: number): HeadSkin | null {
  const n = Q.length / 3; if (!n || J.length < n * 4 || W.length < n * 4) return null;
  const w = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    let h = 0, k = 0, s = 0;
    for (let i = 0; i < 4; i++) { const x = W[v * 4 + i], j = J[v * 4 + i]; s += x; if (j === head) h += x; else if (j === neck) k += x; }
    if (s > 0) { w[v * 3] = h / s; w[v * 3 + 1] = k / s; w[v * 3 + 2] = Math.max(0, 1 - (h + k) / s); }
  }
  const tri: number[] = [], cells = new Map<number, number[]>();
  for (let t = 0; t + 2 < ind.length; t += 3) {
    const a = ind[t], b = ind[t + 1], c = ind[t + 2];
    if (Math.max(w[a * 3] + w[a * 3 + 1], w[b * 3] + w[b * 3 + 1], w[c * 3] + w[c * 3 + 1]) < 0.05) continue;
    const id = tri.length / 3; tri.push(a, b, c);
    const lo = [0, 1, 2].map((k) => cellOf(Math.min(Q[a * 3 + k], Q[b * 3 + k], Q[c * 3 + k]))), hi = [0, 1, 2].map((k) => cellOf(Math.max(Q[a * 3 + k], Q[b * 3 + k], Q[c * 3 + k])));
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
      const key = cellKey(i, j, k); const list = cells.get(key); if (list) list.push(id); else cells.set(key, [id]);
    }
  }
  const reach = new Set<number>(), B = Math.round(FOLLOW_FAR / CELL);
  for (const key of cells.keys()) {
    const i = blockOf(Math.floor(key / 16384) - 64, B), j = blockOf(Math.floor((key % 16384) / 128) - 64, B), k = blockOf((key % 128) - 64, B);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) reach.add(cellKey(i + a, j + b, k + c));
  }
  let headOnly = -Infinity; for (const v of tri) if (w[v * 3] < 0.9999 && Q[v * 3 + 1] > headOnly) headOnly = Q[v * 3 + 1];
  return tri.length ? { P: Q, W: w, tri: Uint32Array.from(tri), cells, reach, headOnly, last: -1 } : null;
}

/** The nearest point of triangle abc to p, as barycentric weights of b and c, and its squared distance (Ericson, Real-Time Collision Detection 5.1.5). */
export function nearest(P: Float32Array, a: number, b: number, c: number, x: number, y: number, z: number, out: Float64Array): number {
  const ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
  const px = x - ax, py = y - ay, pz = z - az;
  const d1 = ux * px + uy * py + uz * pz, d2 = vx * px + vy * py + vz * pz;
  let s: number, t: number;
  if (d1 <= 0 && d2 <= 0) { s = 0; t = 0; } else {
    const qx = px - ux, qy = py - uy, qz = pz - uz, d3 = ux * qx + uy * qy + uz * qz, d4 = vx * qx + vy * qy + vz * qz;
    const rx = px - vx, ry = py - vy, rz = pz - vz, d5 = ux * rx + uy * ry + uz * rz, d6 = vx * rx + vy * ry + vz * rz;
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) { s = 1; t = 0; }
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) { s = d1 / (d1 - d3); t = 0; }
    else if (d6 >= 0 && d5 <= d6) { s = 0; t = 1; }
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) { s = 0; t = d2 / (d2 - d6); }
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { t = (d4 - d3) / (d4 - d3 + (d5 - d6)); s = 1 - t; }
    else { const k = 1 / (va + vb + vc); s = vb * k; t = vc * k; }
  }
  out[0] = s; out[1] = t;
  const ex = px - ux * s - vx * t, ey = py - uy * s - vy * t, ez = pz - uz * s - vz * t;
  return ex * ex + ey * ey + ez * ez;
}

const bary = new Float64Array(2);
/** The skin's shares under a point (Head, Neck, below) and how far off it the point is; null with no skin `within` m. */
export function skinUnder(S: HeadSkin, x: number, y: number, z: number, within = FOLLOW_FAR): { w: V3; d: number } | null {
  let best = within * within, bt = -1, bs = 0, bu = 0;
  const ci = cellOf(x), cj = cellOf(y), ck = cellOf(z), R = Math.ceil(within / CELL), B = Math.round(FOLLOW_FAR / CELL);
  if (within <= FOLLOW_FAR && !S.reach.has(cellKey(blockOf(ci, B), blockOf(cj, B), blockOf(ck, B)))) return null;
  // start from the last answer: a tight first bound ends the walk after a shell or two
  if (S.last >= 0) { const t = S.last, d = nearest(S.P, S.tri[t * 3] * 3, S.tri[t * 3 + 1] * 3, S.tri[t * 3 + 2] * 3, x, y, z, bary); if (d < best) { best = d; bt = t; bs = bary[0]; bu = bary[1]; } }
  for (let r = 0; r <= R; r++) {
    if (r > 0 && (r - 1) * CELL * ((r - 1) * CELL) > best) break;   // every cell of this shell is farther than the best so far
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
      const list = S.cells.get(cellKey(ci + i, cj + j, ck + k)); if (!list) continue;
      for (const t of list) { const d = nearest(S.P, S.tri[t * 3] * 3, S.tri[t * 3 + 1] * 3, S.tri[t * 3 + 2] * 3, x, y, z, bary); if (d < best) { best = d; bt = t; bs = bary[0]; bu = bary[1]; } }
    }
  }
  S.last = bt;
  if (bt < 0) return null;
  const a = S.tri[bt * 3] * 3, b = S.tri[bt * 3 + 1] * 3, c = S.tri[bt * 3 + 2] * 3, q = 1 - bs - bu, W = S.W;
  return { w: [W[a] * q + W[b] * bs + W[c] * bu, W[a + 1] * q + W[b + 1] * bs + W[c + 1] * bu, W[a + 2] * q + W[b + 2] * bs + W[c + 2] * bu], d: Math.sqrt(best) };
}

/** The Head / Neck / Spine2 shares of a hair vertex: the skin under it near the head, by height (`far`) away from it. */
export function followSkin(S: HeadSkin | null, x: number, y: number, z: number, far: V3): V3 {
  // high on the head: every skin point in reach is the Head's, and so is the height share
  if (S && far[0] === 1 && y - FOLLOW_FAR > S.headOnly) return far;
  const hit = S ? skinUnder(S, x, y, z) : null; if (!hit) return far;
  const t = smooth(FOLLOW_NEAR, FOLLOW_FAR, hit.d);
  return [hit.w[0] + (far[0] - hit.w[0]) * t, hit.w[1] + (far[1] - hit.w[1]) * t, hit.w[2] + (far[2] - hit.w[2]) * t];
}

const GRID = 0.007;
const grids = new WeakMap<HeadSkin, Map<number, Float32Array>>();
/** followSkin for the finished heads (lane/builder-bar): their skin is so fine that asking it per hair took most of a style's making. Asked on a 7 mm grid instead, once per
 *  head, and read between its corners; the shares change over centimetres, so the hair moves as it did (fineStyles.test.ts holds the difference). */
export function followSkinQuick(S: HeadSkin | null, x: number, y: number, z: number, far: V3): V3 {
  if (!S || (far[0] === 1 && y - FOLLOW_FAR > S.headOnly)) return far;
  let g = grids.get(S); if (!g) grids.set(S, (g = new Map()));
  const X = x / GRID, Y = y / GRID, Z = z / GRID, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), fx = X - i, fy = Y - j, fz = Z - k; let d = 0, s = 0, a = 0, b = 0, c = 0;
  for (let q = 0; q < 8; q++) {
    const w = (q & 1 ? fx : 1 - fx) * (q & 2 ? fy : 1 - fy) * (q & 4 ? fz : 1 - fz), I = i + (q & 1), J = j + ((q >> 1) & 1), K = k + (q >> 2), key = (I + 512) * 1048576 + (J + 512) * 1024 + (K + 512);
    let e = g.get(key); if (!e) { const h = skinUnder(S, I * GRID, J * GRID, K * GRID); g.set(key, (e = h ? Float32Array.of(...h.w, h.d) : Float32Array.of(0, 0, 0, FOLLOW_FAR))); }
    d += w * e[3]; if (e[3] < FOLLOW_FAR) { s += w; a += w * e[0]; b += w * e[1]; c += w * e[2]; }
  }
  if (s < 1e-4) return far; const t = smooth(FOLLOW_NEAR, FOLLOW_FAR, d); a /= s; b /= s; c /= s;
  return [a + (far[0] - a) * t, b + (far[1] - b) * t, c + (far[2] - c) * t];
}
