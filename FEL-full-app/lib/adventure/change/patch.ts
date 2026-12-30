/**
 * THE GROUND PATCH (lane/world-change; docs/WORLD-CHANGE-PLAN.md §5): the pieces of land a change touches, drawn finer.
 *
 * The Coast draws its near land on a 2 m grid; a crater on that grid would be up to 29 cm away from the feet. So the 2 m squares a
 * change touches are cut out of that mesh (`cutIndices`) and drawn here at DIV steps a square, from the SAME function the body stands
 * on. A square's outer edge, where the next square is the old mesh, lies on that mesh's straight line: no crack. Marks (scorch, frost,
 * flowers' turf, puddles) are colour on the same squares: no draw of their own.
 *
 * Pure: arrays in, arrays out.
 */
import { RIM_OUT, amountOf, familyOf, reachOf, type ChangeField, type Stamp } from './state';

export const QUAD_M = 2;
/** Steps a square: 0.5 m, each little square split along the diagonal that lies closer to the ground. */
export const DIV = 4;
/** The most squares drawn fine at once (32 triangles each). Craters come first, then the newest marks. */
export const MAX_QUADS = 120;
export const QUAD_VERTS = (DIV + 1) * (DIV + 1);
export const QUAD_TRIS = DIV * DIV * 2;

export interface Rgb { r: number; g: number; b: number }
export interface PatchGround {
  /** The place's own height at a point as its mesh draws it at a grid corner (m). */
  cornerY(x: number, z: number): number;
  /** The true height (m). */
  trueY(x: number, z: number): number;
  /** The land's own colour. */
  color(y: number, x: number, z: number, out: Rgb): void;
  /** May this square be cut from the drawn land now? (its fine mesh is up) */
  open(i: number, j: number): boolean;
}

export const quadKey = (i: number, j: number): string => `${i},${j}`;

/** The 2 m squares the field's stamps touch, in order of who needs them most. */
export function quadsFor(list: readonly Stamp[], open: (i: number, j: number) => boolean, cap = MAX_QUADS): [number, number][] {
  const out: [number, number][] = [], had = new Set<string>();
  const order = list.filter((s) => { const f = familyOf(s.k); return f === 'land' || f === 'mark'; })
    .sort((a, b) => Number(b.k === 'crater') - Number(a.k === 'crater') || b.t0 - a.t0);
  for (const s of order) {
    const R = reachOf(s);
    for (let j = Math.floor((s.z - R) / QUAD_M); j <= Math.floor((s.z + R) / QUAD_M); j++) for (let i = Math.floor((s.x - R) / QUAD_M); i <= Math.floor((s.x + R) / QUAD_M); i++) {
      // the square's nearest point to the stamp's middle
      const nx = Math.min((i + 1) * QUAD_M, Math.max(i * QUAD_M, s.x)), nz = Math.min((j + 1) * QUAD_M, Math.max(j * QUAD_M, s.z));
      if (Math.hypot(nx - s.x, nz - s.z) >= R) continue;
      const k = quadKey(i, j);
      if (had.has(k) || !open(i, j)) continue;
      if (out.length >= cap) return out;
      had.add(k); out.push([i, j]);
    }
  }
  return out;
}

/** The indices of a `div` x `div` Babylon ground with these squares left out (col from -x, row from +z). */
export function cutIndices(baseIdx: ArrayLike<number>, div: number, cut: ReadonlySet<number>): number[] {
  const out: number[] = [];
  for (let q = 0; q < div * div; q++) if (!cut.has(q)) for (let k = 0; k < 6; k++) out.push(baseIdx[q * 6 + k]);
  return out;
}

/** A steady value in 0..1 for a point (no generator). */
export const noise = (x: number, z: number): number => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise, about 1 m across. */
export function soft(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (noise(i, j) * (1 - a) + noise(i + 1, j) * a) * (1 - b) + (noise(i, j + 1) * (1 - a) + noise(i + 1, j + 1) * a) * b;
}
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** What each mark does to the land's colour: toward this, by this much at its heart. */
const PAINT: Partial<Record<Stamp['k'], { c: Rgb; k: number; ragged: number }>> = {
  scorch: { c: { r: 0.24, g: 0.19, b: 0.16 }, k: 0.86, ragged: 0.55 },
  bare: { c: { r: 0.24, g: 0.19, b: 0.14 }, k: 0.85, ragged: 0.4 },
  glaze: { c: { r: 0.82, g: 1.02, b: 1.3 }, k: 0.8, ragged: 0.3 },
  puddle: { c: { r: 0.36, g: 0.42, b: 0.46 }, k: 0.8, ragged: 0.18 },
  bloom: { c: { r: 0.36, g: 0.72, b: 0.28 }, k: 0.8, ragged: 0.4 },
  charge: { c: { r: 1.1, g: 1.05, b: 0.5 }, k: 0.45, ragged: 0.5 },
  dim: { c: { r: 0.2, g: 0.16, b: 0.3 }, k: 0.75, ragged: 0.3 },
  chalk: { c: { r: 1.25, g: 1.22, b: 1.15 }, k: 0.5, ragged: 0.5 },
};

/** Paint the changes over the land's colour at a point. `t` in the field's clock. */
export function paint(list: readonly Stamp[], t: number, x: number, z: number, c: Rgb): void {
  for (const s of list) {
    const d = Math.hypot(x - s.x, z - s.z) / s.r;
    if (s.k === 'crater') {
      if (d >= RIM_OUT) continue;
      const a = amountOf(s, t);
      // turned-over damp ground in the bowl, dry thrown-up ground in streaks on the rim
      const wet = clamp01(1.05 - d) * a, ang = Math.atan2(z - s.z, x - s.x);
      const ray = clamp01((Math.sin(ang * 7 + s.x) + Math.sin(ang * 11 + s.z)) * 0.5) * clamp01((d - 0.75) * 4) * clamp01((RIM_OUT - d) * 5) * a;
      const m = 1 - 0.42 * Math.min(1, wet * 1.5) + 0.22 * ray;
      c.r *= m; c.g *= m * (1 - 0.05 * wet); c.b *= m * (1 - 0.1 * wet);
      continue;
    }
    const p = PAINT[s.k];
    if (!p || d >= 1) continue;
    const edge = clamp01((1 - d - p.ragged * soft(x * 1.7 + s.x, z * 1.7)) * 2.6), a = edge * p.k * amountOf(s, t);
    c.r += (p.c.r - c.r) * a; c.g += (p.c.g - c.g) * a; c.b += (p.c.b - c.b) * a;
  }
}

/** One square's fixed part, kept while it is drawn. `flat` / `nrm`: the old mesh's own surface over it, for a square with only colour on it. */
interface Quad { flat: Float32Array; nrm: Float32Array; dug: boolean; i: number; j: number; at: number; y: Float32Array; col: Float32Array; edge: Uint8Array }

/** The patch's arrays, filled in place. */
export class GroundPatch {
  readonly positions = new Float32Array(MAX_QUADS * QUAD_VERTS * 3);
  readonly normals = new Float32Array(MAX_QUADS * QUAD_VERTS * 3);
  readonly colors = new Float32Array(MAX_QUADS * QUAD_VERTS * 4);
  readonly uvs = new Float32Array(MAX_QUADS * QUAD_VERTS * 2);
  /** Every square's triangles, wound as Babylon's ground is; rewritten by `fill`. */
  readonly index = new Uint32Array(MAX_QUADS * QUAD_TRIS * 3);
  private quads = new Map<string, Quad>();
  /** Squares drawn now: 0..count-1 are packed. */
  count = 0;

  /** `uvM`: the land mesh's texture runs 0..1 over this many metres, from a corner at a whole multiple of it. */
  constructor(private readonly g: PatchGround, private readonly uvM: number) {}

  /** The land's own colour has changed: read it again for every square (the heights stay). */
  recolor(): void { for (const q of this.quads.values()) this.readColor(q.i, q.j, q.col); }

  /** Which squares to draw. Returns true when the set changed. */
  set(want: readonly [number, number][]): boolean {
    const keys = new Set(want.map(([i, j]) => quadKey(i, j)));
    if (keys.size === this.quads.size && [...keys].every((k) => this.quads.has(k))) return false;
    const next = new Map<string, Quad>();
    want.forEach(([i, j]) => { const k = quadKey(i, j); next.set(k, this.quads.get(k) ?? this.make(i, j)); });
    let n = 0;
    for (const q of next.values()) {
      q.at = n++;
      // an edge is held to the old mesh's line where the next square is not drawn here
      const no = (di: number, dj: number) => (next.has(quadKey(q.i + di, q.j + dj)) ? 0 : 1);
      q.edge[0] = no(-1, 0); q.edge[1] = no(1, 0); q.edge[2] = no(0, -1); q.edge[3] = no(0, 1);
      this.layFixed(q);
    }
    this.quads = next; this.count = n;
    return true;
  }

  private make(i: number, j: number): Quad {
    const W = DIV + 1, y = new Float32Array((W + 2) * (W + 2)), col = new Float32Array(QUAD_VERTS * 3);
    const s = QUAD_M / DIV;
    for (let r = -1; r <= W; r++) for (let q = -1; q <= W; q++) y[(r + 1) * (W + 2) + q + 1] = this.g.trueY(i * QUAD_M + q * s, j * QUAD_M + r * s);
    this.readColor(i, j, col);
    const q: Quad = { flat: new Float32Array(QUAD_VERTS), nrm: new Float32Array(QUAD_VERTS * 3), dug: false, i, j, at: 0, y, col, edge: new Uint8Array(4) };
    this.readShape(q);
    return q;
  }
  /** The old mesh over a square: its two triangles, and its corners' normals blended. A mark is colour only: the hill keeps its shape. */
  private readShape(q: Quad): void {
    const W = DIV + 1, S = QUAD_M, x0 = q.i * S, z0 = q.j * S, Y = this.g.cornerY.bind(this.g);
    const n = [0, 1, 2, 3].map((k) => { const x = x0 + (k & 1) * S, z = z0 + (k >> 1) * S, nx = Y(x - S, z) - Y(x + S, z), nz = Y(x, z - S) - Y(x, z + S), l = Math.hypot(nx, 2 * S, nz); return [nx / l, (2 * S) / l, nz / l]; });
    const a = Y(x0, z0), b = Y(x0 + S, z0), d = Y(x0, z0 + S), e = Y(x0 + S, z0 + S);
    for (let r = 0; r < W; r++) for (let c = 0; c < W; c++) {
      const u = c / DIV, w = r / DIV, v = r * W + c;
      q.flat[v] = u + w <= 1 ? a + (b - a) * u + (d - a) * w : e + (d - e) * (1 - u) + (b - e) * (1 - w);
      for (let k = 0; k < 3; k++) q.nrm[v * 3 + k] = (n[0][k] * (1 - u) + n[1][k] * u) * (1 - w) + (n[2][k] * (1 - u) + n[3][k] * u) * w;
    }
  }
  /** The old mesh's seams moved: read its surface again. */
  reshape(): void { for (const q of this.quads.values()) this.readShape(q); }
  /** The drawn land at a point that only colour lies on (flowers stand on it), or null outside or in a crater's square. */
  flatAt(x: number, z: number): number | null { const q = this.quads.get(quadKey(Math.floor(x / QUAD_M), Math.floor(z / QUAD_M))); return q && !q.dug ? this.drawnAt(x, z) : null; }

  private readColor(i: number, j: number, col: Float32Array): void {
    const W = DIV + 1, c: Rgb = { r: 0, g: 0, b: 0 };
    // the old mesh colours its corners and blends between them: the same here, so no square shows
    const corner = [0, 1, 2, 3].map((n) => { const x = (i + (n & 1)) * QUAD_M, z = (j + (n >> 1)) * QUAD_M; this.g.color(this.g.cornerY(x, z), x, z, c); return [c.r, c.g, c.b]; });
    for (let r = 0; r < W; r++) for (let q = 0; q < W; q++) for (let n = 0; n < 3; n++) {
      const u = q / DIV, v = r / DIV;
      col[(r * W + q) * 3 + n] = (corner[0][n] * (1 - u) + corner[1][n] * u) * (1 - v) + (corner[2][n] * (1 - u) + corner[3][n] * u) * v;
    }
  }

  private layFixed(q: Quad): void {
    const W = DIV + 1, s = QUAD_M / DIV;
    for (let r = 0; r < W; r++) for (let c = 0; c < W; c++) {
      const v = q.at * QUAD_VERTS + r * W + c, x = q.i * QUAD_M + c * s, z = q.j * QUAD_M + r * s;
      this.positions[v * 3] = x; this.positions[v * 3 + 2] = z;
      this.uvs[v * 2] = x / this.uvM - Math.floor((q.i * QUAD_M) / this.uvM); this.uvs[v * 2 + 1] = z / this.uvM - Math.floor((q.j * QUAD_M) / this.uvM);
    }
  }

  /** Heights, normals and colours at the field's time. */
  fill(f: ChangeField): void {
    const W = DIV + 1, P = W + 2, s = QUAD_M / DIV, tmp: Rgb = { r: 0, g: 0, b: 0 }, h = new Float32Array(P * P);
    const reach = (q: Quad, o: Stamp): boolean => Math.hypot(Math.min((q.i + 1) * QUAD_M, Math.max(q.i * QUAD_M, o.x)) - o.x, Math.min((q.j + 1) * QUAD_M, Math.max(q.j * QUAD_M, o.z)) - o.z) < reachOf(o);
    for (const q of this.quads.values()) q.dug = f.list.some((o) => o.k === 'crater' && reach(q, o));
    const flatBy = (q: Quad, di: number, dj: number, n: number): boolean => q.edge[n] === 1 || !this.quads.get(quadKey(q.i + di, q.j + dj))?.dug;
    for (const q of this.quads.values()) {
      const x0 = q.i * QUAD_M, z0 = q.j * QUAD_M;
      // an edge lies on the old mesh's line where the next square does
      const eW = flatBy(q, -1, 0, 0), eE = flatBy(q, 1, 0, 1), eN = flatBy(q, 0, -1, 2), eS = flatBy(q, 0, 1, 3);
      const near = f.list.filter((o) => familyOf(o.k) !== 'stone' && o.k !== 'floe' && Math.hypot(Math.min(x0 + QUAD_M, Math.max(x0, o.x)) - o.x, Math.min(z0 + QUAD_M, Math.max(z0, o.z)) - o.z) < reachOf(o));
      const dug = q.dug;
      for (let r = -1; r <= W; r++) for (let c = -1; c <= W; c++) { const k = (r + 1) * P + c + 1; h[k] = dug ? f.land(x0 + c * s, z0 + r * s, q.y[k]) : q.y[k]; }
      const y00 = this.g.cornerY(x0, z0), y10 = this.g.cornerY(x0 + QUAD_M, z0), y01 = this.g.cornerY(x0, z0 + QUAD_M), y11 = this.g.cornerY(x0 + QUAD_M, z0 + QUAD_M);
      for (let r = 0; r < W; r++) for (let c = 0; c < W; c++) {
        const v = q.at * QUAD_VERTS + r * W + c, k = (r + 1) * P + c + 1, u = c / DIV, w = r / DIV;
        let y = h[k];
        if (!dug) y = q.flat[r * W + c];
        else if (c === 0 && eW) y = y00 + (y01 - y00) * w;
        else if (c === DIV && eE) y = y10 + (y11 - y10) * w;
        else if (r === 0 && eN) y = y00 + (y10 - y00) * u;
        else if (r === DIV && eS) y = y01 + (y11 - y01) * u;
        this.positions[v * 3 + 1] = y;
        const nx = h[k - 1] - h[k + 1], nz = h[k - P] - h[k + P], ny = 2 * s, l = Math.hypot(nx, ny, nz);
        this.normals[v * 3] = nx / l; this.normals[v * 3 + 1] = ny / l; this.normals[v * 3 + 2] = nz / l;
        const b = (r * W + c) * 3;
        if (!dug) { this.normals[v * 3] = q.nrm[b]; this.normals[v * 3 + 1] = q.nrm[b + 1]; this.normals[v * 3 + 2] = q.nrm[b + 2]; }
        tmp.r = q.col[b]; tmp.g = q.col[b + 1]; tmp.b = q.col[b + 2];
        paint(near, f.t, x0 + c * s, z0 + r * s, tmp);
        this.colors[v * 4] = tmp.r; this.colors[v * 4 + 1] = tmp.g; this.colors[v * 4 + 2] = tmp.b; this.colors[v * 4 + 3] = 1;
      }
      for (let r = 0; r < DIV; r++) for (let c = 0; c < DIV; c++) {
        const a = q.at * QUAD_VERTS + r * W + c, b = a + 1, d = a + W, e = d + 1, Y = this.positions, o = (q.at * DIV * DIV + r * DIV + c) * 6, I = this.index;
        let along = false;   // split b-d, as the old mesh is; a-e where that lies closer
        if (dug) { const mx = x0 + (c + 0.5) * s, mz = z0 + (r + 0.5) * s, y = f.land(mx, mz, (q.y[(r + 1) * P + c + 1] + q.y[(r + 2) * P + c + 2]) / 2); along = Math.abs((Y[a * 3 + 1] + Y[e * 3 + 1]) / 2 - y) <= Math.abs((Y[b * 3 + 1] + Y[d * 3 + 1]) / 2 - y); }
        if (along) { I[o] = a; I[o + 1] = e; I[o + 2] = d; I[o + 3] = a; I[o + 4] = b; I[o + 5] = e; }
        else { I[o] = a; I[o + 1] = b; I[o + 2] = d; I[o + 3] = b; I[o + 4] = e; I[o + 5] = d; }
      }
    }
  }

  /** The drawn height at a point inside the patch (the two triangles of its little square), or null outside. For the tests. */
  drawnAt(x: number, z: number): number | null {
    const i = Math.floor(x / QUAD_M), j = Math.floor(z / QUAD_M), q = this.quads.get(quadKey(i, j));
    if (!q) return null;
    const s = QUAD_M / DIV, W = DIV + 1, fx = (x - i * QUAD_M) / s, fz = (z - j * QUAD_M) / s, c = Math.min(DIV - 1, Math.floor(fx)), r = Math.min(DIV - 1, Math.floor(fz)), u = fx - c, w = fz - r;
    const at = (cc: number, rr: number) => this.positions[(q.at * QUAD_VERTS + rr * W + cc) * 3 + 1];
    const a = at(c, r), b = at(c + 1, r), d = at(c, r + 1), e = at(c + 1, r + 1);
    const first = (q.at * DIV * DIV + r * DIV + c) * 6;
    if (this.index[first + 1] === q.at * QUAD_VERTS + r * W + c + 1) return u + w <= 1 ? a + (b - a) * u + (d - a) * w : e + (d - e) * (1 - u) + (b - e) * (1 - w);
    return u >= w ? a + (b - a) * u + (e - b) * w : a + (d - a) * w + (e - d) * u;
  }
}
