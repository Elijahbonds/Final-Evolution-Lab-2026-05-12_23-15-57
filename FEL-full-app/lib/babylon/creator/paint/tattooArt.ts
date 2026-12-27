// THE TATTOO STARTER SET (lane/builder-bar, 2026-12-25; owner: "make sure the builder for the ... tattoos etc meet the bar"). Our own art, drawn here in code:
// no picture files, no brands, nobody's mark, no person, and nothing of gangs, hate, sex or drugs.
//
// Each design is drawn the way a tattooist builds one: every shape clears what is behind it, is shaded, then outlined, so petals and feathers overlap properly.
// It ends as three small ink maps: LINE (the black work: outlines and grey shading) and two COLOUR maps, so the same design is black and grey with one
// ink, or coloured with two or three. A piece sits in a square (x right, y up, -1..1); a SLEEVE tile repeats in both directions and has no edge.

import type { TattooArt } from '../../../creator/look/doc';

export const ART_SIZE = 256;
export interface InkArt { size: number; tile: boolean; line: Float32Array; a: Float32Array; b: Float32Array }

type P2 = readonly [number, number];
type Shade = (x: number, y: number, inside: number) => number;
interface Look { line?: number; shade?: Shade | number; a?: Shade | number; b?: Shade | number; solid?: number; keep?: boolean }
const TAU = Math.PI * 2;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number): number => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const val = (s: Shade | number | undefined, x: number, y: number, d: number): number => (s === undefined ? 0 : typeof s === 'number' ? s : clamp01(s(x, y, d)));
/** A small, repeatable random (every device draws the same art). */
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

class Sheet {
  readonly line: Float32Array; readonly a: Float32Array; readonly b: Float32Array;
  constructor(readonly tile = false, readonly n = ART_SIZE) { this.line = new Float32Array(n * n); this.a = new Float32Array(n * n); this.b = new Float32Array(n * n); }
  private each(x0: number, y0: number, x1: number, y1: number, f: (i: number, x: number, y: number) => void): void {
    const n = this.n, c = (v: number): number => ((v + 1) / 2) * n, i0 = Math.floor(c(x0)), i1 = Math.ceil(c(x1)), j0 = Math.floor(c(y0)), j1 = Math.ceil(c(y1));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (!this.tile && (i < 0 || j < 0 || i >= n || j >= n)) continue;
      f((((j % n) + n) % n) * n + (((i % n) + n) % n), ((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1);
    }
  }
  /** A closed shape: clears what is behind it, shades and colours its inside, draws its outline. */
  shape(p: readonly P2[], l: Look = {}): this {
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const w = l.line ?? 0.026, m = w + 0.02, px = 1.4 / this.n;
    this.each(x0 - m, y0 - m, x1 + m, y1 + m, (i, x, y) => {
      let d = 9, inside = false;
      for (let k = 0, j = p.length - 1; k < p.length; j = k++) {
        const ax = p[j][0], ay = p[j][1], bx = p[k][0], by = p[k][1], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp01((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-9));
        d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t)); if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      if (inside) {
        const c = smooth(0, px, d);
        const keep = l.keep ? 1 : 1 - c;
        this.line[i] = Math.max(this.line[i] * keep, (l.solid ?? val(l.shade, x, y, d)) * c);
        this.a[i] = this.a[i] * keep + val(l.a, x, y, d) * c * (1 - keep || 1); this.b[i] = this.b[i] * keep + val(l.b, x, y, d) * c * (1 - keep || 1);
      }
      if (w > 0) this.line[i] = Math.max(this.line[i], 1 - smooth(w / 2 - px, w / 2 + px, d));
    });
    return this;
  }
  /** A line, tapering from one width to another (widths at the start, the middle and the end). */
  stroke(p: readonly P2[], w0: number, w1 = w0, w2 = w0, dark = 1): this {
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const m = Math.max(w0, w1, w2) + 0.02, px = 1.4 / this.n, len = [0]; for (let k = 1; k < p.length; k++) len.push(len[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
    const L = len[len.length - 1] || 1;
    this.each(x0 - m, y0 - m, x1 + m, y1 + m, (i, x, y) => {
      let best = 0;
      for (let k = 1; k < p.length; k++) {
        const ax = p[k - 1][0], ay = p[k - 1][1], ex = p[k][0] - ax, ey = p[k][1] - ay, t = clamp01(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1e-9));
        const d = Math.hypot(x - ax - ex * t, y - ay - ey * t), s = (len[k - 1] + (len[k] - len[k - 1]) * t) / L, w = s < 0.5 ? w0 + (w1 - w0) * s * 2 : w1 + (w2 - w1) * (s * 2 - 1);
        best = Math.max(best, 1 - smooth(w / 2 - px, w / 2 + px, d));
      }
      this.line[i] = Math.max(this.line[i], best * dark);
    });
    return this;
  }
  /** Soft grey (or colour) laid over a patch, keeping what is there. */
  mist(cx: number, cy: number, r: number, k: number, ch: 'line' | 'a' | 'b' = 'line'): this {
    this.each(cx - r, cy - r, cx + r, cy + r, (i, x, y) => { const d = Math.hypot(x - cx, y - cy) / r; if (d < 1) this[ch][i] = Math.max(this[ch][i], k * (1 - d * d) ** 2); }); return this;
  }
  dot(x: number, y: number, r: number, k = 1): this { return this.stroke([[x, y], [x + 1e-4, y]], r * 2, r * 2, r * 2, k); }
  done(): InkArt { return { size: this.n, tile: this.tile, line: this.line, a: this.a, b: this.b }; }
}

// ── the shapes the designs are made of ──
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 24, ry = r): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry] as P2; });
const ring = (cx: number, cy: number, r: number, n = 40, ry = r): P2[] => arc(cx, cy, r, 0, TAU * (1 - 1 / n), n - 1, ry);
const at = (cx: number, cy: number, a: number, x: number, y: number): P2 => [cx + Math.cos(a) * x - Math.sin(a) * y, cy + Math.sin(a) * x + Math.cos(a) * y];
/** A petal or a leaf from (cx, cy) along `a`: `w` wide at `belly` of its length, its tip `sharp` (0 round .. 1 pointed), bent by `bend`. */
const leaf = (cx: number, cy: number, a: number, len: number, w: number, belly = 0.5, sharp = 1, bend = 0, n = 14): P2[] => {
  const half = (t: number): number => { const u = t < belly ? t / belly : 1 - ((t - belly) / (1 - belly)); return (w / 2) * (t < belly ? Math.sin((u * Math.PI) / 2) : sharp * Math.pow(Math.sin((u * Math.PI) / 2), 1.35) + (1 - sharp) * Math.pow(Math.sin((u * Math.PI) / 2), 0.5)); };
  const up: P2[] = [], dn: P2[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, b = bend * len * t * t; up.push(at(cx, cy, a, len * t, b + half(t))); dn.push(at(cx, cy, a, len * t, b - half(t))); }
  return [...up, ...dn.reverse().slice(1, -1)];
};
const spine = (cx: number, cy: number, a: number, len: number, bend = 0, from = 0, to = 1, n = 12): P2[] => Array.from({ length: n + 1 }, (_, i) => { const t = from + ((to - from) * i) / n; return at(cx, cy, a, len * t, bend * len * t * t); });
const drawLeaf = (s: Sheet, cx: number, cy: number, a: number, len: number, w: number, bend = 0.12, col: 'a' | 'b' = 'b'): void => {
  s.shape(leaf(cx, cy, a, len, w, 0.42, 1, bend), {
    line: 0.022, [col]: 0.8, shade: (x, y) => { const dx = x - cx, dy = y - cy, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a) - bend * len * (u / len) ** 2; return v < 0 ? 0.25 + 0.5 * smooth(0, -w * 0.45, v) : 0.12 * smooth(len * 0.5, 0, u); },
  });
  s.stroke(spine(cx, cy, a, len, bend, 0, 0.94), 0.022, 0.016, 0.008);
  for (const t of [0.28, 0.46, 0.64]) for (const side of [1, -1]) { const p = spine(cx, cy, a, len, bend, t, t + 0.001, 1)[0], q = at(p[0], p[1], a + side * 0.72, len * 0.19 * (1.1 - t * 0.6), 0); s.stroke([p, q], 0.012, 0.01, 0.005); }
};
/** A rose seen from above: rings of cupped petals, the outer ones first, each darker where it tucks under the next. */
const drawRose = (s: Sheet, cx: number, cy: number, R: number, turn = 0, seed = 3): void => {
  const r = rng(seed);
  for (const [k, n, far, wide] of [[0, 5, 1, 1.02], [1, 5, 0.78, 0.86], [2, 4, 0.57, 0.68], [3, 3, 0.37, 0.5]] as const) {
    for (let i = 0; i < n; i++) {
      const a = turn + k * 0.62 + (i / n) * TAU + (r() - 0.5) * 0.16, len = R * far, w = R * wide * 1.08;
      const p: P2[] = []; const N = 18;
      for (let j = 0; j <= N; j++) { const u = (j / N) * 2 - 1, lift = Math.pow(1 - Math.abs(u) ** 2.6, 0.55), lip = 1 + 0.05 * Math.cos(u * 5.2 + i); p.push(at(cx, cy, a, len * (0.32 + 0.68 * lift * lip), (w / 2) * u * (0.62 + 0.38 * lift))); }
      p.push(at(cx, cy, a, 0, 0));
      s.shape(p, { line: Math.max(0.016, 0.024 * Math.min(1, R * 2)), a: 0.9, shade: (x, y) => { const d = Math.hypot(x - cx, y - cy) / len; return 0.82 * smooth(0.98, 0.42, d) * (0.85 + 0.15 * Math.cos(a * 3)) + 0.12 * smooth(0.9, 1, d); } });
      // the rolled lip
      s.stroke(Array.from({ length: 9 }, (_, j) => { const u = (j / 8) * 1.1 - 0.55, lift = Math.pow(1 - Math.abs(u) ** 2.6, 0.55); return at(cx, cy, a, len * (0.24 + 0.66 * lift), (w / 2) * u * (0.62 + 0.38 * lift)); }), 0.004, 0.013, 0.004, 0.7);
    }
  }
  const bud = (t: number): P2 => { const a = turn + 0.4 + t * TAU * 1.7; return at(cx, cy, a, R * (0.03 + 0.17 * t), 0); };
  s.shape(ring(cx, cy, R * 0.2, 24), { line: 0.018, a: 0.95, shade: 0.55 });
  s.stroke(Array.from({ length: 40 }, (_, i) => bud(i / 39)), 0.012, 0.02, 0.016);
};
/** One rolling breaker: a rounded back, the lip thrown over, claws of foam, the face lined with its own curve. */
const drawWave = (s: Sheet, cx: number, cy: number, k: number, flip = 1): void => {
  const q = (x: number, y: number): P2 => [cx + x * k * flip, cy + y * k], fine = Math.min(1, k + 0.25);
  const back = (t: number): P2 => [-1 + 1.28 * t, -0.62 + 1.3 * Math.pow(Math.sin((t * Math.PI) / 2), 1.7)], lip = (t: number): P2 => [0.28 + 0.52 * Math.sin(t * 2.5), 0.68 - 0.62 * t * t - 0.02 * t], face = (t: number): P2 => [0.5 - 0.42 * Math.sin(t * Math.PI * 0.62) + 0.5 * t * t, 0.22 - 0.84 * t];
  const pts = (f: (t: number) => P2, n = 18, a = 0, b = 1): P2[] => Array.from({ length: n + 1 }, (_, i) => { const p = f(a + ((b - a) * i) / n); return q(p[0], p[1]); });
  s.shape([...pts(back), ...pts(lip, 14, 0.04), ...pts(face, 16)], { line: 0.03 * fine, a: 0.8, shade: (x, y) => 0.78 * smooth(cy + 0.62 * k, cy - 0.62 * k, y) + 0.1 });
  for (const o of [0.16, 0.32, 0.48, 0.64]) s.stroke(Array.from({ length: 17 }, (_, i) => { const t = i / 16, a = back(t), b = t < 0.5 ? face(1 - t * 1.4) : face(Math.max(0, 0.3 - (t - 0.5) * 0.6)); return q(a[0] + (b[0] - a[0]) * o, a[1] + (b[1] - a[1]) * o); }), 0.006, 0.024 * fine, 0.004);
  // the claws: little hooks of foam off the lip, each with beads thrown ahead of it
  for (let i = 0; i < 7; i++) { const t = 0.1 + i * 0.145, p = lip(t), a = 0.75 - t * 2.5, r = 0.15 - i * 0.006, b = q(p[0], p[1]); s.shape(leaf(b[0], b[1], flip > 0 ? a : Math.PI - a, r * 1.5 * k, r * 1.05 * k, 0.4, 0.7, flip * -0.55, 10), { line: 0.02 * fine, shade: (x, y) => 0.18 * smooth(b[1] + 0.04 * k, b[1] - 0.09 * k, y) }); s.shape(ring(b[0], b[1], r * 0.52 * k, 14), { line: 0.018 * fine, shade: 0.04 }); if (k > 0.6) { const d = q(p[0] + Math.cos(a) * 0.33, p[1] + Math.sin(a) * 0.33 - 0.03); s.shape(ring(d[0], d[1], (0.03 - (i % 3) * 0.007) * k, 10), { line: 0.012, shade: 0 }); } }
  s.stroke([...pts(back)].filter((_, i) => i > 6).map((p) => [p[0] + 0.05 * k * flip, p[1] - 0.05 * k] as P2), 0.004, 0.02 * fine, 0.008);
};
const drawBall = (s: Sheet, cx: number, cy: number, r: number): void => {
  s.shape(ring(cx, cy, r, 48), { line: 0.034, a: 0.85, shade: (x, y) => 0.7 * smooth(r * 0.35, r * 1.02, Math.hypot(x - cx + r * 0.32, y - cy - r * 0.32) * 0.82) });
  const t = 0.45, c = (x: number, y: number): P2 => at(cx, cy, t, x * r, y * r);
  s.stroke([c(-1, 0), c(-0.5, 0.05), c(0, 0.07), c(0.5, 0.05), c(1, 0)], 0.026); s.stroke([c(0, -1), c(0.06, -0.5), c(0.08, 0), c(0.06, 0.5), c(0, 1)], 0.026);
  for (const g of [1, -1]) s.stroke(arc(0, 0, 1, -0.9, 0.9, 18).map(([x, y]) => c(g * (1.42 - x * 0.98), y * 0.86)).filter((p) => Math.hypot(p[0] - cx, p[1] - cy) < r * 0.99), 0.026);
};
const cloud = (cx: number, cy: number, k: number): P2[] => { const p: P2[] = []; for (const [x, y, r, a0, a1] of [[-0.62, -0.06, 0.26, 3.9, 1.5], [-0.24, 0.22, 0.34, 2.9, 0.75], [0.26, 0.2, 0.3, 2.3, 0.3], [0.64, -0.04, 0.26, 1.7, -0.95]] as const) p.push(...arc(cx + x * k, cy + y * k, r * k, a0, a1, 10)); return p; };
const star = (cx: number, cy: number, r: number, n: number, inner: number, turn = Math.PI / 2): P2[] => Array.from({ length: n * 2 }, (_, i) => { const a = turn + (i / (n * 2)) * TAU, q = i % 2 ? r * inner : r; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q] as P2; });

// ── the pieces ──
const PIECES: Record<Exclude<TattooArt, `sleeve${string}` | `band${string}`>, (s: Sheet) => void> = {
  rose: (s) => { for (const [a, l] of [[3.55, 0.62], [5.75, 0.66], [2.2, 0.55], [0.55, 0.56]] as const) drawLeaf(s, Math.cos(a) * 0.38, 0.12 + Math.sin(a) * 0.38, a, l * 0.95, 0.3); s.stroke([[0.02, -0.4], [-0.03, -0.66], [0.05, -0.96]], 0.05, 0.045, 0.03); drawRose(s, 0, 0.14, 0.64); },
  roseStem: (s) => {
    s.stroke([[0.02, 0.35], [-0.06, 0], [0.05, -0.4], [-0.02, -0.97]], 0.055, 0.05, 0.03);
    for (const [y, side] of [[-0.12, 1], [-0.38, -1], [-0.62, 1]] as const) drawLeaf(s, -0.01, y, side > 0 ? 0.55 : Math.PI - 0.55, 0.46, 0.22, side * 0.1);
    for (const [y, side] of [[-0.02, -1], [-0.26, 1], [-0.52, -1], [-0.78, 1]] as const) s.shape([[0, y + 0.05], [side * 0.09, y + 0.06], [0, y - 0.03]], { line: 0.012, solid: 0.9 });
    drawRose(s, 0, 0.55, 0.42, 0.3, 8);
  },
  lotus: (s) => {
    for (const [ring_, n, len, w] of [[0, 9, 0.92, 0.36], [1, 7, 0.76, 0.34], [2, 5, 0.58, 0.32]] as const) for (let i = 0; i < n; i++) {
      const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, order = i % 2 ? 1 : 0; void order; const a = Math.PI / 2 - u * (1.42 - ring_ * 0.2);
      const cx = u * 0.1, cy = -0.42;
      s.shape(leaf(cx, cy, a, len, w, 0.55, 1, u * -0.12), { line: 0.024, a: (x, y) => 0.35 + 0.6 * smooth(0.25, 0.95, Math.hypot(x - cx, y - cy) / len), shade: (x, y) => 0.7 * smooth(0.75, 0.2, Math.hypot(x - cx, y - cy) / len) });
      s.stroke(spine(cx, cy, a, len, u * -0.12, 0.35, 0.86), 0.012, 0.012, 0.004);
    }
    s.shape(leaf(0, -0.42, Math.PI / 2, 0.44, 0.3, 0.52), { line: 0.024, a: 0.9, shade: (_x, y) => 0.6 * smooth(-0.05, -0.42, y) });
    for (const [r, k] of [[0.62, 0.026], [0.42, 0.02], [0.22, 0.014]] as const) s.stroke(arc(0, -0.36, r, Math.PI * 1.12, Math.PI * 1.88, 20, r * 0.42), 0.004, k, 0.004);
    for (let i = 0; i < 5; i++) s.dot(0, -0.72 - i * 0.055, 0.017 - i * 0.0025);
  },
  wave: (s) => { s.shape(ring(-0.52, 0.5, 0.28, 40), { line: 0.024, b: 0.9, shade: (_x, y) => 0.35 * smooth(0.7, 0.24, y) }); drawWave(s, -0.04, 0.08, 0.9); drawWave(s, 0.5, -0.56, 0.44, -1); drawWave(s, -0.48, -0.6, 0.46); },
  peaks: (s) => {
    s.shape(ring(0.1, 0.42, 0.33, 40), { line: 0.022, b: 0.85, shade: (_x, y) => 0.3 * smooth(0.6, 0.2, y) });
    const M = (pts: P2[], dark: number): void => { s.shape(pts, { line: 0.026, a: 0.5, shade: (x, y) => { const top = pts.reduce((m, p) => (p[1] > m[1] ? p : m)); return (x > top[0] + Math.sin(y * 17) * 0.05 ? dark : dark * 0.22) * smooth(-0.62, 0.2, y); } }); };
    M([[-0.96, -0.5], [-0.7, -0.14], [-0.58, -0.2], [-0.4, 0.2], [-0.26, 0.02], [0.05, -0.5]], 0.6); M([[0.05, -0.5], [0.3, -0.06], [0.42, -0.12], [0.62, 0.24], [0.76, 0.02], [0.96, -0.5]], 0.6);
    M([[-0.56, -0.52], [-0.24, 0.06], [-0.14, 0], [0.08, 0.62], [0.2, 0.34], [0.3, 0.38], [0.66, -0.52]], 0.9);
    s.shape([[0.08, 0.62], [-0.01, 0.34], [0.06, 0.4], [0.1, 0.27], [0.15, 0.4], [0.2, 0.34]], { line: 0.018, shade: 0 });
    for (const x of [-0.8, -0.62, -0.42, -0.2, 0.05, 0.28, 0.5, 0.7, 0.86]) { const h = 0.2 + 0.07 * Math.sin(x * 9); s.shape([[x, -0.52 + h], [x + 0.075, -0.6], [x - 0.075, -0.6]], { line: 0.01, solid: 0.95 }); }
    s.stroke([[-0.98, -0.6], [0, -0.61], [0.98, -0.6]], 0.012, 0.024, 0.012); for (const [y, w] of [[-0.7, 0.7], [-0.78, 0.45], [-0.86, 0.2]] as const) s.stroke([[-w, y], [0, y], [w, y]], 0.004, 0.018, 0.004);
  },
  compass: (s) => {
    for (const [r, w] of [[0.95, 0.022], [0.87, 0.01], [0.62, 0.014]] as const) s.stroke([...ring(0, 0, r, 72), [r, 0]], w);
    for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU, long = i % 8 === 0 ? 0.8 : i % 2 ? 0.85 : 0.83; s.stroke([[Math.cos(a) * long, Math.sin(a) * long], [Math.cos(a) * 0.875, Math.sin(a) * 0.875]], i % 8 === 0 ? 0.02 : 0.009); }
    for (const [turn, len, w] of [[Math.PI / 4, 0.6, 0.13], [0, 0.94, 0.15]] as const) for (let i = 0; i < 4; i++) {
      const a = turn + (i * Math.PI) / 2, tip = at(0, 0, a, len, 0), l = at(0, 0, a + Math.PI / 4, w * 1.42, 0), r = at(0, 0, a - Math.PI / 4, w * 1.42, 0);
      s.shape([[0, 0], l, tip], { line: 0.016, a: 0.3, shade: 0.06 }); s.shape([[0, 0], tip, r], { line: 0.016, a: 0.95, shade: (x, y) => 0.95 - 0.35 * smooth(0.1, len, Math.hypot(x, y)) });
    }
    s.shape(ring(0, 0, 0.095, 28), { line: 0.02, b: 0.8, shade: 0 }); s.dot(0, 0, 0.03);
  },
  swallow: (s) => {
    const wing = (tipx: number, tipy: number, rootx: number, rooty: number, n: number, back: number): void => { for (let i = n; i >= 0; i--) { const t = i / n, a = Math.atan2(tipy - rooty, tipx - rootx) + back * (1 - t) * 0.95, len = Math.hypot(tipx - rootx, tipy - rooty) * (0.42 + 0.58 * t); const cx = rootx + (tipx - rootx) * 0.1 * t, cy = rooty + (tipy - rooty) * 0.1 * t; s.shape(leaf(cx, cy, a, len, 0.17, 0.62, 0.7, back * 0.07), { line: 0.017, a: 0.85, shade: (x, y) => 0.88 * smooth(0.25, 0.95, Math.hypot(x - cx, y - cy) / len) + 0.1 }); } };
    for (const [a, b] of [[-2.35, 0.14], [-2.02, -0.14]] as const) s.shape(leaf(-0.12, -0.3, a, 0.72, 0.13, 0.35, 1, b), { line: 0.018, a: 0.85, shade: 0.8 });
    wing(-0.86, 0.74, -0.06, 0.02, 6, 1); wing(0.72, 0.88, 0.14, 0.14, 6, -1);
    s.shape([[0.62, 0.1], [0.52, 0.2], [0.4, 0.24], [0.26, 0.2], [0.08, 0.06], [-0.08, -0.12], [-0.22, -0.38], [0.02, -0.3], [0.22, -0.18], [0.38, -0.02], [0.5, 0.06]], { line: 0.022, b: 0.7, shade: (x, y) => 0.85 * smooth(-0.02, 0.12, y - x * 0.55 + 0.06) });
    s.shape([[0.62, 0.1], [0.53, 0.19], [0.5, 0.1]], { line: 0.012, solid: 0.95 }); s.dot(0.43, 0.155, 0.02, 1); s.shape(ring(0.435, 0.16, 0.012, 8), { line: 0, shade: 0 });
  },
  feather: (s) => {
    const mid = (t: number): P2 => [0.16 * Math.sin(t * 2.4) - 0.12, -0.95 + t * 1.86]; const L: P2[] = [], R: P2[] = [];
    for (let i = 0; i <= 26; i++) { const t = 0.16 + (i / 26) * 0.84, m = mid(t), w = 0.27 * Math.pow(Math.sin(Math.PI * Math.pow((i + 0.4) / 27, 0.72)), 0.62); const cut = i === 9 || i === 17 ? 0.45 : 1; L.push([m[0] - w * cut, m[1] + 0.07]); R.push([m[0] + w * (i === 13 ? 0.5 : 1), m[1] + 0.07]); }
    s.shape([...L, ...R.reverse()], { line: 0.018, a: (_x, y) => smooth(-0.3, 0.7, y), b: (_x, y) => smooth(0.1, -0.7, y), shade: (x, y) => { const t = (y + 0.95) / 1.86, m = mid(t); return 0.18 + 0.62 * smooth(0.45, 0.95, t) + (x > m[0] ? 0.12 : 0); } });
    for (let i = 0; i < 30; i++) { const t = 0.18 + (i / 30) * 0.76, m = mid(t), w = 0.25 * Math.pow(Math.sin(Math.PI * Math.pow((i + 1) / 31, 0.72)), 0.62); for (const g of [1, -1]) s.stroke([m, [m[0] + g * w * 0.55, m[1] + 0.05], [m[0] + g * w * 0.95, m[1] + 0.12]], 0.009, 0.011, 0.005, 0.85); }
    s.stroke(Array.from({ length: 24 }, (_, i) => mid(i / 25)), 0.036, 0.026, 0.008);
  },
  moons: (s) => {
    const xs = [-0.82, -0.44, 0, 0.44, 0.82], rs = [0.13, 0.17, 0.25, 0.17, 0.13], off = [0.085, 0.09, 0, -0.09, -0.085];
    xs.forEach((x, i) => { const r = rs[i], o = off[i]; s.shape(ring(x, 0, r, 36), { line: 0.02, a: 0.75, shade: (px, py) => { const lit = o ? Math.hypot(px - x + o * 1.5, py) > r * 0.92 ? 0.08 : 0.93 : 0.06; return lit + (o ? 0 : 0.4 * smooth(0.07, 0.03, Math.hypot(px + 0.07, py - 0.06)) + 0.3 * smooth(0.06, 0.02, Math.hypot(px - 0.09, py + 0.07)) + 0.24 * smooth(0.04, 0.01, Math.hypot(px - 0.03, py - 0.12))); } }); });
    for (const g of [1, -1]) { s.stroke(arc(0, g * -1.2, 1.62, Math.PI / 2 - g * 0 - 0.42 + (g < 0 ? Math.PI : 0), Math.PI / 2 + 0.42 + (g < 0 ? Math.PI : 0), 24), 0.004, 0.016, 0.004); for (const x of [-0.62, -0.22, 0.22, 0.62]) s.shape(star(x, g * 0.3 * (1 - x * x * 0.3), 0.045, 4, 0.3), { line: 0.006, solid: 0.95 }); }
  },
  mandala: (s) => {
    for (const [n, r0, len, w, turn, sh] of [[16, 0.6, 0.36, 0.24, 0, 0.8], [16, 0.5, 0.26, 0.19, Math.PI / 16, 0.45], [8, 0.3, 0.36, 0.25, 0, 0.75], [8, 0.2, 0.26, 0.2, Math.PI / 8, 0.5]] as const) for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * TAU, c = at(0, 0, a, r0, 0);
      s.shape(leaf(c[0], c[1], a, len, w, 0.45, 1), { line: 0.016, a: 0.7, shade: (x, y) => sh * smooth(len * 0.75, 0, Math.hypot(x - c[0], y - c[1])) }); s.shape(leaf(c[0], c[1], a, len * 0.55, w * 0.4, 0.45, 1), { line: 0.01, b: 0.8, shade: 0.1 }); s.dot(...at(0, 0, a, r0 + len + 0.035, 0), 0.014);
    }
    for (const [r, w] of [[0.19, 0.018], [0.13, 0.01]] as const) s.shape(ring(0, 0, r, 36), { line: w, shade: 0.05 }); for (let i = 0; i < 12; i++) s.dot(...at(0, 0, (i / 12) * TAU, 0.16, 0), 0.011); s.shape(star(0, 0, 0.105, 8, 0.5), { line: 0.01, solid: 0.9 });
  },
  koi: (s) => {
    const mid = (t: number): P2 => [0.42 * Math.sin(t * 4.1 - 0.5) * (0.4 + 0.6 * t), 0.86 - t * 1.42], w = (t: number): number => (0.21 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)), 0.8) + 0.02) * Math.pow(smooth(-0.004, 0.1, t), 0.5);
    const dir = (t: number): number => { const a = mid(t - 0.01), b = mid(t + 0.01); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
    const end = mid(1), da = dir(0.98); for (const [o, l, b] of [[0.42, 0.5, 0.18], [-0.42, 0.52, -0.18], [0, 0.4, 0]] as const) s.shape(leaf(end[0], end[1], da + o, l, 0.2, 0.6, 0.8, b), { line: 0.016, a: 0.5, shade: (x, y) => 0.2 + 0.5 * smooth(0.45, 0.05, Math.hypot(x - end[0], y - end[1])) });
    for (const [t, g] of [[0.26, 1], [0.26, -1], [0.62, 1], [0.62, -1]] as const) { const m = mid(t), a = dir(t) + g * 0.95; s.shape(leaf(m[0], m[1], a, t < 0.5 ? 0.46 : 0.28, 0.2, 0.62, 0.55, g * 0.1), { line: 0.016, a: 0.4, shade: (x, y) => 0.6 * smooth(0.4, 0.1, Math.hypot(x - m[0], y - m[1])) }); for (const e of [-0.15, 0, 0.15]) s.stroke([m, at(m[0], m[1], a + e, t < 0.5 ? 0.4 : 0.24, g * 0.02)], 0.008, 0.008, 0.004, 0.8); }
    const L: P2[] = [], R: P2[] = []; for (let i = 0; i <= 40; i++) { const t = (i / 40) ** 1.35, m = mid(t), a = dir(t) + Math.PI / 2; L.push([m[0] + Math.cos(a) * w(t), m[1] + Math.sin(a) * w(t)]); R.push([m[0] - Math.cos(a) * w(t), m[1] - Math.sin(a) * w(t)]); }
    const patch = (x: number, y: number): number => (Math.sin(x * 9 + 1) + Math.sin(y * 7.5 + x * 3) > 0.15 ? 0.95 : 0.05);
    s.shape([...L, ...R.reverse()], { line: 0.026, a: patch, shade: 0.04 });
    for (let i = 4; i < 25; i++) { const t = 0.24 + (i / 25) * 0.7, m = mid(t), a = dir(t); for (let j = -2; j <= 2; j++) { const u = (j + (i % 2 ? 0.5 : 0)) / 2.6; if (Math.abs(u) > 0.92) continue; const c = at(m[0], m[1], a, 0, u * w(t)), r = w(t) * 0.27; s.stroke(arc(c[0], c[1], r, a - 1.25, a + 1.25, 8), 0.004, 0.012, 0.004, 0.9); } }
    const h = mid(0.14), ha = dir(0.14); s.stroke(arc(h[0], h[1], w(0.18) * 1.02, ha - 1.35, ha + 1.35, 14), 0.01, 0.02, 0.01); for (const g of [1, -1]) { const e = at(h[0], h[1], ha, -0.05, g * 0.1); s.shape(ring(e[0], e[1], 0.026, 12), { line: 0.012, shade: 0 }); s.dot(e[0], e[1], 0.011); const b = at(h[0], h[1], ha, -0.15, g * 0.06); s.stroke([b, at(b[0], b[1], ha + Math.PI - g * 0.8, 0.1, 0), at(b[0], b[1], ha + Math.PI - g * 1.35, 0.17, 0)], 0.016, 0.01, 0.004); }
    for (const [x, y, r] of [[0.62, 0.62, 0.05], [0.72, 0.48, 0.03], [-0.66, 0.2, 0.045], [-0.58, 0.34, 0.025]] as const) s.shape(ring(x, y, r, 16), { line: 0.012, shade: 0.05 });
  },
  hoopFire: (s) => {
    // licks of flame: each an S from the ball's shoulder to a hooked tip
    const lick = (x: number, y: number, h: number, w: number, lean: number, hook: number, sh: number, ch: 'a' | 'b'): void => {
      const c = (t: number): P2 => [x + lean * t + hook * Math.sin(t * Math.PI * 1.35) * h * 0.2, y + h * t], L: P2[] = [], R: P2[] = [];
      for (let i = 0; i <= 20; i++) { const t = i / 20, p = c(t), k = (w / 2) * Math.pow(1 - t, 0.8) * (0.72 + 0.5 * Math.sin(Math.min(1, t * 2.1) * Math.PI) ** 2); L.push([p[0] - k, p[1]]); R.push([p[0] + k, p[1]]); }
      s.shape([...L, ...R.reverse().slice(1)], { line: 0.024, [ch]: 0.9, shade: (_x, py) => sh * smooth(y + h * 0.8, y + h * 0.1, py) });
    };
    for (const [x, h, w, lean, hook] of [[-0.5, 0.74, 0.34, -0.2, -0.9], [0.5, 0.7, 0.34, 0.2, 0.9], [-0.3, 1.02, 0.4, -0.12, 0.9], [0.32, 0.98, 0.4, 0.1, -0.9], [0, 1.3, 0.46, 0.03, 0.8]] as const) lick(x, -0.36, h, w, lean, hook, 0.7, 'b');
    for (const [x, h, w, lean, hook] of [[-0.3, 0.72, 0.18, -0.08, 0.9], [0.3, 0.7, 0.18, 0.07, -0.9], [0, 0.96, 0.22, 0.02, 0.8]] as const) lick(x, -0.36, h, w, lean, hook, 0.15, 'a');
    drawBall(s, 0, -0.4, 0.52);
    for (const [x, y] of [[-0.62, 0.52], [0.66, 0.44], [0.3, 0.86], [-0.24, 0.9]] as const) s.shape(leaf(x, y, 1.5, 0.12, 0.055, 0.35), { line: 0.012, b: 0.8, shade: 0.2 });
  },
  crown: (s) => {
    const base = (x: number): number => -0.36 - 0.08 * (1 - x * x);
    s.shape([[-0.8, 0.28], [-0.52, -0.02], [-0.38, 0.46], [-0.18, 0.08], [0, 0.66], [0.18, 0.08], [0.38, 0.46], [0.52, -0.02], [0.8, 0.28], [0.64, base(0.6)], [0.3, base(0.3)], [0, base(0)], [-0.3, base(-0.3)], [-0.64, base(-0.6)]], { line: 0.03, a: 0.8, shade: (x, y) => 0.55 * smooth(0.1, -0.4, y) + 0.12 * Math.cos(x * 14) });
    const p: P2[] = [...Array.from({ length: 11 }, (_, i) => { const x = -0.66 + i * 0.132; return [x, base(x) + 0.03] as P2; }), ...Array.from({ length: 11 }, (_, i) => { const x = 0.66 - i * 0.132; return [x, base(x) - 0.13] as P2; })];
    s.shape(p, { line: 0.026, a: 0.9, shade: 0.35 }); for (let i = 0; i < 7; i++) { const x = -0.54 + i * 0.18; s.shape(i % 2 ? ring(x, base(x) - 0.05, 0.034, 14) : star(x, base(x) - 0.05, 0.055, 4, 0.72), { line: 0.012, b: 0.9, shade: i % 2 ? 0 : 0.7 }); }
    for (const [x, y] of [[-0.8, 0.28], [-0.38, 0.46], [0, 0.66], [0.38, 0.46], [0.8, 0.28]] as const) s.shape(ring(x, y + 0.05, 0.055, 18), { line: 0.018, b: 0.85, shade: (_x, py) => 0.6 * smooth(y + 0.07, y, py) });
    for (const g of [1, -1]) { drawLeaf(s, g * 0.1, -0.66, g > 0 ? 0.12 : Math.PI - 0.12, 0.42, 0.13, g * 0.14); drawLeaf(s, g * 0.42, -0.64, g > 0 ? 0.42 : Math.PI - 0.42, 0.4, 0.13, g * 0.12); } s.dot(0, -0.68, 0.03);
  },
  moth: (s) => {
    for (const g of [1, -1]) {
      const q = (x: number, y: number): P2 => [g * x, y];
      const low = [q(0.05, -0.08), q(0.3, -0.06), q(0.56, -0.16), q(0.64, -0.38), q(0.5, -0.62), q(0.36, -0.6), q(0.3, -0.82), q(0.2, -0.6), q(0.08, -0.34)], up = [q(0.05, 0.12), q(0.24, 0.42), q(0.52, 0.66), q(0.86, 0.74), q(0.97, 0.62), q(0.88, 0.42), q(0.9, 0.2), q(0.7, 0.04), q(0.38, -0.06), q(0.06, -0.08)];
      for (const [p, cx, cy, r] of [[low, 0.4, -0.36, 0.11], [up, 0.6, 0.36, 0.14]] as const) {
        const S = smoothLoop(p); s.shape(S, { line: 0.026, a: 0.7, shade: (x, y, d) => 0.75 * smooth(0.13, 0.02, d) + 0.6 * smooth(0.32, 0.02, Math.hypot(x, y - 0.02)) });
        s.shape(ring(g * cx, cy, r, 26), { line: 0.018, b: 0.9, shade: 0.05 }); s.shape(ring(g * cx, cy, r * 0.55, 20), { line: 0.012, solid: 0.92 }); s.shape(ring(g * (cx - 0.02), cy + 0.025, r * 0.17, 10), { line: 0, shade: 0 });
      }
      for (const [x, y] of [[0.3, 0.42], [0.52, 0.55], [0.74, 0.6]] as const) s.stroke([q(0.1, 0.08), q(x * 0.6, y * 0.62), q(x, y)], 0.012, 0.01, 0.004);
      s.stroke([q(0.03, 0.26), q(0.12, 0.48), q(0.28, 0.6)], 0.018, 0.012, 0.006); for (let i = 1; i < 6; i++) { const t = i / 6; const p = q(0.03 + 0.25 * t, 0.26 + 0.34 * Math.sqrt(t)); s.stroke([p, [p[0] + g * 0.05, p[1] - 0.035]], 0.008); }
    }
    s.shape(ring(0, 0.2, 0.085, 20), { line: 0.02, solid: 0.6 }); for (let i = 6; i >= 0; i--) s.shape(ring(0, 0.1 - i * 0.085, 0.085 - i * 0.006, 18, 0.062), { line: 0.016, a: 0.5, shade: 0.35 + (i % 2) * 0.35 });
  },
  arrow: (s) => {
    s.stroke([[0, 0.7], [0, -0.72]], 0.03); s.shape([[0, 0.98], [0.13, 0.62], [0, 0.7], [-0.13, 0.62]], { line: 0.018, a: 0.8, shade: (x) => (x > 0 ? 0.85 : 0.25) });
    for (const g of [1, -1]) for (let i = 0; i < 7; i++) { const y = -0.5 - i * 0.055; s.shape([[0, y], [g * 0.15, y + 0.11 - i * 0.004], [g * 0.15, y + 0.055], [0, y - 0.055]], { line: 0.01, b: 0.7, shade: i % 3 === 1 ? 0.85 : 0.2 }); }
    for (const y of [0.42, 0.36, -0.3, -0.36]) s.stroke([[-0.035, y], [0.035, y]], 0.022); for (const g of [1, -1]) for (const y of [0.12, 0]) s.shape(star(g * 0.09, y, 0.032, 4, 0.4), { line: 0.004, solid: 0.9 });
  },
  storm: (s) => {
    for (const [x, y, k, sh] of [[0.2, 0.5, 0.52, 0.5], [-0.12, 0.32, 0.8, 0.75]] as const) { s.shape(cloud(x, y, k), { line: 0.026, a: 0.6, shade: (px, py) => sh * smooth(y + 0.3 * k, y - 0.3 * k, py) * (0.75 + 0.25 * Math.sin(px * 8)) }); s.stroke(arc(x - 0.24 * k, y + 0.12 * k, 0.2 * k, 2.8, 0.9, 10), 0.004, 0.016, 0.004); s.stroke(arc(x + 0.26 * k, y + 0.1 * k, 0.17 * k, 2.6, 0.7, 10), 0.004, 0.014, 0.004); }
    s.shape([[0.02, 0.16], [0.22, 0.16], [0.08, -0.16], [0.26, -0.16], [-0.2, -0.92], [-0.04, -0.34], [-0.24, -0.34]], { line: 0.026, b: 0.95, shade: (x) => 0.35 * smooth(-0.05, 0.15, x) });
    for (const [x, y] of [[-0.6, 0], [-0.44, -0.14], [-0.66, -0.3], [0.5, -0.02], [0.4, -0.3], [0.62, -0.22], [-0.42, -0.46]] as const) s.stroke([[x, y], [x - 0.05, y - 0.16]], 0.006, 0.016, 0.02);
  },
};
/** A closed outline through its corners, rounded. */
function smoothLoop(p: readonly P2[], rounds = 2): P2[] { let q = p.slice(); for (let r = 0; r < rounds; r++) q = q.flatMap((a, i) => { const b = q[(i + 1) % q.length]; return [[a[0] * 0.78 + b[0] * 0.22, a[1] * 0.78 + b[1] * 0.22], [a[0] * 0.22 + b[0] * 0.78, a[1] * 0.22 + b[1] * 0.78]] as P2[]; }); return q; }

/** A sleeve's grey ground: slow, even shading that meets itself on every side. */
const ground = (s: Sheet, mean: number, swing: number, seed: number): void => { const n = s.n, r = rng(seed), k = Array.from({ length: 6 }, () => [1 + Math.floor(r() * 3), 1 + Math.floor(r() * 3) * (r() < 0.5 ? -1 : 1), r() * TAU]); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = 0; for (const [a, b, p] of k) v += Math.sin((TAU * (a * i + b * j)) / n + p); s.line[j * n + i] = clamp01(mean + (swing * v) / 2.4); } };
// ── the sleeves and bands: tiles with no edge (the sheet wraps, so a shape across a side comes back in on the other) ──
const TILES: Record<Extract<TattooArt, `sleeve${string}` | `band${string}`>, (s: Sheet) => void> = {
  sleeveRose: (s) => {
    ground(s, 0.5, 0.2, 3);
    for (const [x, y, a] of [[-0.05, -0.02, 0.5], [0.05, 0.05, 2.4], [0.4, 0.02, 5.2], [-0.5, 0.05, 3.6], [0.95, 0.98, 2.2], [-0.95, -0.92, 5.4], [0.95, -0.1, 1.2], [0.1, 0.95, 4.2], [-0.45, 0.5, 1.9], [0.45, -0.5, 5], [0.5, 0.45, 0.4], [-0.5, -0.5, 3.4]] as const) drawLeaf(s, x, y, a, 0.62, 0.27);
    drawRose(s, -0.45, 0.02, 0.44, 0.2, 4); drawRose(s, 0.52, 0.98, 0.46, 0.9, 9); drawRose(s, 0.42, 0.06, 0.27, 1.6, 12); drawRose(s, -0.42, 0.94, 0.26, 2.2, 15);
  },
  sleeveWave: (s) => {
    const R = 0.4; for (let row = 9; row >= 0; row--) for (let i = 0; i < 5; i++) { const cx = -1 + i * R + (row % 2 ? R / 2 : 0), cy = -1 + row * 0.2; for (const [k, sh] of [[1, 0.88], [0.76, 0.05], [0.54, 0.75], [0.32, 0.08]] as const) s.shape(ring(cx, cy, (R / 2) * 1.02 * k, 30), { line: 0.014, a: 0.75, shade: (_x, y) => sh * (0.55 + 0.45 * smooth(cy + R / 2, cy, y)) }); }
  },
  sleeveSky: (s) => {
    const r = rng(21); ground(s, 0.74, 0.16, 11);
    const lift = (x: number, y: number, q: number): void => { s.shape(ring(x, y, q, 12), { line: 0, shade: 0 }); }; for (let i = 0; i < 46; i++) lift(r() * 2 - 1, r() * 2 - 1, 0.007 + r() * 0.011);
    for (let i = 0; i < 8; i++) s.shape(star(r() * 2 - 1, r() * 2 - 1, 0.07, 4, 0.22), { line: 0, shade: 0 });
    s.shape(ring(-0.35, 0.38, 0.34, 44), { line: 0.02, b: 0.6, shade: (x, y) => 0.06 + 0.4 * smooth(0.08, 0.04, Math.hypot(x + 0.45, y - 0.46)) + 0.3 * smooth(0.07, 0.03, Math.hypot(x + 0.24, y - 0.32)) + 0.35 * smooth(0.2, 0.34, Math.hypot(x + 0.42, y - 0.46)) });
    for (const [x, y, k] of [[0.55, 0.62, 0.5], [-0.62, 0.02, 0.52], [0.3, -0.08, 0.6], [0.78, -0.46, 0.46], [-0.3, -0.62, 0.62], [0.35, -0.9, 0.48]] as const) { s.shape(cloud(x, y, k), { line: 0.02, a: 0.5, shade: (_px, py) => 0.55 * smooth(y + 0.12 * k, y - 0.3 * k, py) }); s.stroke(arc(x - 0.22 * k, y + 0.12 * k, 0.2 * k, 2.9, 0.8, 10), 0.004, 0.014, 0.004); }
  },
  sleeveGeo: (s) => {
    const n = 4, w = 2 / n, h = 2 / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = -1 + i * w + (j % 2 ? w / 2 : 0), y = -1 + j * h; const A: P2 = [x, y], B: P2 = [x + w, y], C: P2 = [x + w / 2, y + h], D: P2 = [x + w * 1.5, y + h], m: P2 = [x + w / 2, y + h / 3], q: P2 = [x + w, y + (2 * h) / 3];
      const T = (p: P2[], sh: number, g: number): void => { s.shape(p, { line: 0.013, a: 0.6, shade: (_x, yy) => clamp01(sh + g * ((yy - y) / h - 0.5)) }); };
      T([A, B, m], 0.92, 0); T([B, C, m], 0.45, 0.5); T([C, A, m], 0.12, 0.1); T([C, q, D], 0.1, 0); T([B, q, C], 0.62, -0.5); T([B, D, q], 0.24, 0.35); s.dot(...m, 0.02); }
  },
  sleeveFern: (s) => {
    for (const x0 of [-0.5, 0.5]) { const mid = (y: number): number => x0 + 0.13 * Math.sin(y * Math.PI + x0 * 3); s.stroke(Array.from({ length: 33 }, (_, i) => { const y = -1 + i / 16; return [mid(y), y] as P2; }), 0.026); for (let i = 0; i < 12; i++) { const y = -1 + i / 6; for (const g of [1, -1]) drawLeaf(s, mid(y), y + (g > 0 ? 0 : 0.08), g > 0 ? 0.62 : Math.PI - 0.62, 0.44, 0.145, g * 0.18); } }
  },
  bandSolid: (s) => { s.stroke([[-1.1, 0], [1.1, 0]], 0.68, 0.68, 0.68, 0.98); for (const y of [0.46, -0.46]) s.stroke([[-1.1, y], [1.1, y]], 0.05); },
  bandKnot: (s) => {
    for (const y of [0.62, -0.62]) s.stroke([[-1.1, y], [1.1, y]], 0.05);
    const A = 0.36, w = 0.19, strand = (ph: number, x0: number, x1: number): void => { const c = (x: number): P2 => [x, A * Math.sin(Math.PI * x * 2 + ph)], N = 18, L: P2[] = [], R: P2[] = []; for (let i = 0; i <= N; i++) { const x = x0 + ((x1 - x0) * i) / N, p = c(x), q = c(x + 0.004), a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2; L.push([p[0] + (Math.cos(a) * w) / 2, p[1] + (Math.sin(a) * w) / 2]); R.push([p[0] - (Math.cos(a) * w) / 2, p[1] - (Math.sin(a) * w) / 2]); } s.shape([...L, ...R.slice().reverse()], { line: 0, a: 0.7, shade: (x) => 0.1 + 0.5 * Math.abs(Math.sin(Math.PI * x * 2)) ** 3 }); s.stroke(L, 0.04); s.stroke(R, 0.04); };
    for (const ph of [0, Math.PI]) strand(ph, -1, 1); for (let i = 0; i < 4; i++) strand(i % 2 ? 0 : Math.PI, -1 + i * 0.5 - 0.17, -1 + i * 0.5 + 0.17); for (let i = 0; i < 4; i++) s.dot(-0.75 + i * 0.5, 0, 0.05);
  },
  bandLeaf: (s) => { s.stroke([[-1.1, 0], [1.1, 0]], 0.035); for (let i = 0; i < 6; i++) { const x = -1 + i / 3; for (const g of [1, -1]) { drawLeaf(s, x, 0, g * 0.62, 0.52, 0.2, g * -0.1); s.shape(ring(x + 0.13, g * 0.42 * -1, 0.045, 14), { line: 0.02, a: 0.9, shade: 0.4 }); } } },
};

const cache = new Map<string, InkArt>();
export const isWrapArt = (id: TattooArt): boolean => id in TILES;
/** Bands go once round the limb and stand this many tiles tall; sleeves fill their region. */
export const isBandArt = (id: TattooArt): boolean => id.startsWith('band');
/** A design's ink, drawn once per size (`size` 128 is a quarter of the work: a phone, a picker's thumbnail). */
export function inkArt(id: TattooArt, size: number = ART_SIZE): InkArt {
  const key = `${id}@${size}`; let a = cache.get(key);
  if (!a) { const t = (TILES as Record<string, (s: Sheet) => void>)[id], s = new Sheet(!!t, size); (t ?? (PIECES as Record<string, (s: Sheet) => void>)[id])(s); a = s.done(); cache.set(key, a); }
  return a;
}
/** The same design at half the size, and half again: what a coarser texture can hold (a line finer than a texel would break into steps). */
const half = (A: InkArt): InkArt => {
  const n = A.size / 2, f = (s: Float32Array): Float32Array => { const o = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * 2 * A.size + x * 2; o[y * n + x] = (s[i] + s[i + 1] + s[i + A.size] + s[i + A.size + 1]) / 4; } return o; };
  return { size: n, tile: A.tile, line: f(A.line), a: f(A.a), b: f(A.b) };
};
const small = new Map<string, InkArt>();
/** The design at the size whose cells are about one texel: `texel` in the design's own square (2 = the whole square). */
export function inkArtFor(id: TattooArt, texel: number): InkArt {
  const level = Math.min(4, Math.max(0, Math.round(Math.log2((texel / 2) * ART_SIZE))));
  let A = inkArt(id, level ? ART_SIZE / 2 : ART_SIZE); for (let k = 2; k <= level; k++) { const key = `${id}${k}`; let h = small.get(key); if (!h) { h = half(A); small.set(key, h); } A = h; }
  return A;
}
/** Read a design at (x, y) in its square, smoothly. `out`: line, colour a, colour b. False off the square. */
export function sampleInk(A: InkArt, x: number, y: number, out: Float32Array): boolean {
  if (!A.tile && (x <= -1 || x >= 1 || y <= -1 || y >= 1)) return false;
  const n = A.size, gx = ((x + 1) / 2) * n - 0.5, gy = ((y + 1) / 2) * n - 0.5, fx = Math.floor(gx), fy = Math.floor(gy), tx = gx - fx, ty = gy - fy;
  const w = A.tile ? (v: number): number => ((v % n) + n) % n : (v: number): number => (v < 0 ? 0 : v >= n ? n - 1 : v);
  const x0 = w(fx), x1 = w(fx + 1), y0 = w(fy) * n, y1 = w(fy + 1) * n, a = (1 - tx) * (1 - ty), b = tx * (1 - ty), c = (1 - tx) * ty, d = tx * ty;
  out[0] = A.line[y0 + x0] * a + A.line[y0 + x1] * b + A.line[y1 + x0] * c + A.line[y1 + x1] * d;
  out[1] = A.a[y0 + x0] * a + A.a[y0 + x1] * b + A.a[y1 + x0] * c + A.a[y1 + x1] * d;
  out[2] = A.b[y0 + x0] * a + A.b[y0 + x1] * b + A.b[y1 + x0] * c + A.b[y1 + x1] * d;
  return out[0] > 0.003 || out[1] > 0.003 || out[2] > 0.003;
}
