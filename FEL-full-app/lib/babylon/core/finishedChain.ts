// lane/rivals-one: A CHAIN THAT HANGS (2026-12-29). finishedAcc.chainOf laid the chain at a set height round the neck; on a heavy man that height is inside his
// shoulders, and it stood out of his shirt sideways. Here the same loop is let down over what he wears: over the collar, round the back of the neck, its front on the chest.
// Pure: a loop of points of one length, pulled down, kept outside the skin and the shirt. The same input gives the same loop. The result moves with whatever it lies on.

/** What the loop may lie on: points of the shirt and the skin (m), which way each faces, and the joints that move one (asked only where the chain lies). */
export interface Lie { P: number[]; N: number[]; add(i: number, w: Float64Array, f: number): void }
type V3 = readonly [number, number, number];
/** The frame of the head (HeadField's): origin, left, up, forward; and the neck in it. */
export interface NeckFrame { c: V3; X: V3; Y: V3; Z: V3; base: number; r: number; z: number }

/** How much longer the loop is than the neck is round: how low its front hangs. assumption: by eye, two fingers under the collar (0.17 lay on the
 *  collar's own edge and read as its trim). Today's piece is at the collarbones too, but inside the shirt, where nobody sees it. */
export const CHAIN_SLACK = 0.235;
/** Half the chain's thickness where it hangs over a shirt, seen from the court. assumption: by eye; round a bare neck it is 2.1 mm. */
export const CHAIN_THICK = 0.0031;
/** Off the cloth or the skin it lies on. assumption: enough that a raised arm's folds stay under it. */
export const CHAIN_OFF = 0.005;
const CELL = 0.016, POINTS = 56, STEPS = 240, EVERY = 0.009, SPAN = 4;

/** Points every few millimetres over the triangles round the neck, from the meshes of `on`: a phone's shirt has corners 3 cm apart, too far to rest a chain on. */
export function lieOf(on: readonly { P: ArrayLike<number>; I: ArrayLike<number>; J: ArrayLike<number>; W: ArrayLike<number> }[], k: NeckFrame): Lie {
  const P: number[] = [], N: number[] = [], B: number[] = [], [cx, cy, cz] = k.c, [ux, uy, uz] = k.Y;
  // the middle of the chest: what faces it is the inside of a collar, or a hem's, and holds nothing
  const mx = cx + ux * (k.base - 0.09) + k.Z[0] * k.z, my = cy + uy * (k.base - 0.09) + k.Z[1] * k.z, mz = cz + uz * (k.base - 0.09) + k.Z[2] * k.z;
  on.forEach(({ P: Q, I }, which) => { let turn = 0; const T: number[] = [];
    for (let t = 0; t + 2 < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = Q[a], ay = Q[a + 1], az = Q[a + 2], y = (ax - cx) * ux + (ay - cy) * uy + (az - cz) * uz; if (y > k.base + 0.07 || y < k.base - 0.16 || (ax - mx) ** 2 + (ay - my) ** 2 + (az - mz) ** 2 > 0.05) continue;
      const ex = Q[b] - ax, ey = Q[b + 1] - ay, ez = Q[b + 2] - az, fx = Q[c] - ax, fy = Q[c + 1] - ay, fz = Q[c + 2] - az, nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-9) continue;
      const o = nx * (ax - mx) + ny * (ay - my) + nz * (az - mz); turn += o; T.push(t, nx / l, ny / l, nz / l, o / l, Math.sqrt(Math.max(ex * ex + ey * ey + ez * ez, fx * fx + fy * fy + fz * fz, (fx - ex) ** 2 + (fy - ey) ** 2 + (fz - ez) ** 2)));
    }
    const way = turn < 0 ? -1 : 1;
    for (let q = 0; q < T.length; q += 6) { if (T[q + 4] * way < 0.012) continue; const t = T[q], a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, cut = Math.min(6, Math.ceil(T[q + 5] / EVERY));
      for (let i = 0; i < cut; i++) for (let j = 0; j < cut - i; j++) { const s = (i + 1 / 3) / cut, r = (j + 1 / 3) / cut, o = 1 - s - r; for (let x = 0; x < 3; x++) { P.push(Q[a + x] * o + Q[b + x] * s + Q[c + x] * r); N.push(T[q + 1 + x] * way); } B.push(which, t, s, r); } }
  });
  return { P, N, add: (i, w, f) => { const { I, J, W } = on[B[i * 4]], t = B[i * 4 + 1], s = B[i * 4 + 2], r = B[i * 4 + 3]; [1 - s - r, s, r].forEach((g, q) => { const v = I[t + q] * 4; for (let e = 0; e < 4; e++) w[J[v + e]] += W[v + e] * g * f; }); } };
}
/** The four joints that count most, onto the ends of J and W, less what the fifth counts: where the fourth and the fifth change places along the chain
 *  both are at nothing. (Cut off sharp, one link followed the upper arm and the next the head, and the chain stepped a centimetre aside between them.) */
function four(w: Float64Array, J: number[], W: number[]): void {
  const o = [0, 0, 0, 0, 0], h = [0, 0, 0, 0, 0]; for (let i = 0; i < w.length; i++) for (let r = 0; r < 5; r++) if (w[i] > h[r]) { o.splice(r, 0, i); h.splice(r, 0, w[i]); o.pop(); h.pop(); break; }
  const flat = h[0] - h[4] > 1e-6 ? h[4] : 0, s = h[0] + h[1] + h[2] + h[3] - 4 * flat || 1; for (let r = 0; r < 4; r++) { J.push(o[r]); W.push((h[r] - flat) / s); }
}
const NONE: number[] = [];
class Grid {
  private at = new Map<number, number[]>();
  constructor(private S: Lie) { for (let i = 0; i < S.P.length / 3; i++) { const k = this.key(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2], 0, 0, 0); (this.at.get(k) ?? this.at.set(k, []).get(k)!).push(i); } }
  private key(x: number, y: number, z: number, a: number, b: number, c: number): number { return ((Math.floor(x / CELL) + a + 512) * 1024 + Math.floor(y / CELL) + b + 512) * 1024 + Math.floor(z / CELL) + c + 512; }
  near(x: number, y: number, z: number): number { let b = -1, bd = 9; const P = this.S.P; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const q of this.at.get(this.key(x, y, z, i, j, k)) ?? NONE) { const d = (P[q * 3] - x) ** 2 + (P[q * 3 + 1] - y) ** 2 + (P[q * 3 + 2] - z) ** 2; if (d < bd) { bd = d; b = q; } } return b; }
}

/** The loop at rest: its points (m, in the rest space) and the joints that move each. */
export function hang(S: Lie, k: NeckFrame, joints: number, slack = CHAIN_SLACK): { P: number[][]; J: number[]; W: number[] } {
  const G = new Grid(S), n = POINTS, L = (Math.PI * 2 * k.r + slack) / n, p: number[][] = [], old: number[][] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = (L * n) / Math.PI / 2, x = Math.sin(a) * r, z = Math.cos(a) * r + k.z, y = k.base + 0.05 - 0.02 * Math.cos(a); p.push([0, 1, 2].map((j) => k.c[j] + k.X[j] * x + k.Y[j] * y + k.Z[j] * z)); old.push([...p[i]]); }
  const last = new Int32Array(n).fill(-1), out = (q: number[], i: number, look: boolean): number => { const b = look ? (last[i] = G.near(q[0], q[1], q[2])) : last[i]; if (b < 0) return -1; const d = (q[0] - S.P[b * 3]) * S.N[b * 3] + (q[1] - S.P[b * 3 + 1]) * S.N[b * 3 + 1] + (q[2] - S.P[b * 3 + 2]) * S.N[b * 3 + 2]; if (d < CHAIN_OFF) for (let j = 0; j < 3; j++) q[j] += S.N[b * 3 + j] * (CHAIN_OFF - d); return b; };
  // (the back of it stays up at the nape, where a chain sits: let go, it slid down the back and its front lay along the collar like trim)
  const nape = k.base + 0.012, heavy = p.map((_, i) => 0.0004 * (0.5 + 0.5 * Math.cos((i / n) * Math.PI * 2)));
  for (let s = 0; s < STEPS; s++) {
    for (const i of [n / 2 - 1, n / 2, n / 2 + 1]) { const y = (p[i][0] - k.c[0]) * k.Y[0] + (p[i][1] - k.c[1]) * k.Y[1] + (p[i][2] - k.c[2]) * k.Y[2], up = (nape - y) * 0.5; for (let j = 0; j < 3; j++) p[i][j] += k.Y[j] * up + k.Z[j] * 0.0006; }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const q = p[i][j], v = (q - old[i][j]) * 0.9; old[i][j] = q; p[i][j] = q + v - k.Y[j] * heavy[i]; }
    for (let r = 0; r < 5; r++) for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.sqrt(x * x + y * y + z * z) || 1, g = ((l - L) / l) * 0.5; a[0] += x * g; a[1] += y * g; a[2] += z * g; b[0] -= x * g; b[1] -= y * g; b[2] -= z * g; }
    // (it lies still where it touches: links do not slide sideways down a shoulder)
    for (let i = 0; i < n; i++) { const was = [...p[i]]; out(p[i], i, s % 3 === 0); if (Math.hypot(p[i][0] - was[0], p[i][1] - was[1], p[i][2] - was[2]) > 1e-6) for (let j = 0; j < 3; j++) old[i][j] += (p[i][j] - old[i][j]) * 0.15; }
  }
  // (where it steps off the collar on to the neck the chain spans the step, it does not climb it: what lifts one point lifts its neighbours too, less
  //  the further off they are; the last rounds leave it rounded)
  for (let r = 0; r < 30; r++) {
    const q = p.map((_, i) => [0, 1, 2].map((j) => (p[(i + n - 1) % n][j] + 2 * p[i][j] + p[(i + 1) % n][j]) / 4)); q.forEach((x, i) => { p[i] = x; }); if (r > 26) continue;
    const lift = p.map((x, i) => { const y = [...x]; out(y, i, true); return y.map((v, j) => v - x[j]); }), size = lift.map((d) => Math.hypot(d[0], d[1], d[2]));
    for (let i = 0; i < n; i++) { let best = 0, by = i; for (let o = -SPAN; o <= SPAN; o++) { const g = size[(i + o + n) % n] * (1 - Math.abs(o) / (SPAN + 1)); if (g > best) { best = g; by = (i + o + n) % n; } } if (best > 0) for (let j = 0; j < 3; j++) p[i][j] += (lift[by][j] * best) / size[by]; }
  }
  const J: number[] = [], W: number[] = [], at = p.map((q) => G.near(q[0], q[1], q[2])), w = new Float64Array(joints);
  // moved by what lies under it and by its neighbours', so two links never go different ways
  for (let i = 0; i < n; i++) { w.fill(0); let some = false; for (let o = -7; o <= 7; o++) { const b = at[(i + o + n) % n], f = 8 - Math.abs(o); if (b >= 0) { some = true; S.add(b, w, f); } } if (!some) { const b = at.find((q) => q >= 0) ?? -1; if (b >= 0) S.add(b, w, 1); } four(w, J, W); }
  return { P: p, J, W };
}
/** The loop as many links long as asked: a smooth curve through its points, the joints blended with it. */
export function linksOf(h: { P: number[][]; J: number[]; W: number[] }, rings: number, joints: number): { P: number[][]; J: number[]; W: number[] } {
  const n = h.P.length, P: number[][] = [], J: number[] = [], W: number[] = [], w = new Float64Array(joints);
  for (let i = 0; i < rings; i++) { const u = (i / rings) * n, a = Math.floor(u), t = u - a, q = [-1, 0, 1, 2].map((o) => (a + o + n) % n), c = [(-t + 2 * t * t - t ** 3) / 2, (2 - 5 * t * t + 3 * t ** 3) / 2, (t + 4 * t * t - 3 * t ** 3) / 2, (-t * t + t ** 3) / 2];
    P.push([0, 1, 2].map((j) => q.reduce((s, k, o) => s + h.P[k][j] * c[o], 0))); w.fill(0); for (const [o, f] of [[1, 1 - t], [2, t]] as const) for (let r = 0; r < 4; r++) w[h.J[q[o] * 4 + r]] += h.W[q[o] * 4 + r] * f; four(w, J, W); }
  return { P, J, W };
}
