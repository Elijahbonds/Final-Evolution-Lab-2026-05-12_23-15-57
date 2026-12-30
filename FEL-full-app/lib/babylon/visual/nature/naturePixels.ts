/**
 * NATURE SET: the painted textures, as plain pixels (RGBA bytes, row 0 at v = 0). Pure: no canvas, no engine, so the
 * same picture is painted in a test, on a phone and on a computer. Everything is drawn here from noise and small
 * shapes; no photograph and no outside file is read.
 *
 *   paintAtlas     one sheet for every plant and stone: fronds, leaf sprays, blossom, needles, grass, bark, rock
 *   paintSurface   one ground surface (sand, grass, dirt, paving): colour, with its height in the alpha channel
 *   packNormals    two surfaces' slopes in one picture
 *   paintControl   where each surface lies (rgb) and where the trees' shade falls (a)
 */
import { cells, clamp01, fbm, hash2, lerp, rngOf, smooth, type Rng } from './natureMath';

export interface Pixels { w: number; h: number; data: Uint8Array }
export type C3 = readonly [number, number, number];

/** A tile's place on the sheet: u, v of its lower-left corner, then width and height, all 0..1. */
export type Tile = readonly [u: number, v: number, w: number, h: number];
export const TILES = {
  frond: [0, 0.75, 0.5, 0.25], leaf: [0.5, 0.75, 0.25, 0.25], blossom: [0.75, 0.75, 0.25, 0.25],
  needle: [0, 0.5, 0.25, 0.25], bush: [0.25, 0.5, 0.25, 0.25], grass: [0.5, 0.5, 0.25, 0.25], bushBloom: [0.75, 0.5, 0.25, 0.25],
  palmBark: [0, 0.25, 0.25, 0.25], treeBark: [0.25, 0.25, 0.25, 0.25], rock: [0.5, 0.25, 0.25, 0.25], plain: [0.75, 0.25, 0.25, 0.25],
  dryFrond: [0, 0, 0.5, 0.25], flowers: [0.5, 0, 0.25, 0.25], hull: [0.75, 0, 0.25, 0.25],
} as const satisfies Record<string, Tile>;
export type TileName = keyof typeof TILES;
/** The tiles whose picture has holes (drawn with a cut-out); the rest are solid. */
export const CUTOUT_TILES: readonly TileName[] = ['frond', 'dryFrond', 'leaf', 'blossom', 'needle', 'bush', 'bushBloom', 'grass', 'flowers'];

export const mixC = (a: C3, b: C3, t: number): [number, number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const scaleC = (a: C3, s: number): [number, number, number] => [a[0] * s, a[1] * s, a[2] * s];
const byte = (v: number): number => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));

/**
 * A tapered stroke from (x0, y0) to (x1, y1) in pixels, `w0` to `w1` half-wide. `leafy` pinches both ends to a point.
 * `plot` gets every covered pixel: how covered (0..1), how far along (0..1), and where across (−1..1).
 */
function stroke(W: number, H: number, wrap: boolean, x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, leafy: boolean,
  plot: (ix: number, iy: number, cover: number, t: number, across: number) => void): void {
  const wm = Math.max(w0, w1) + 1.5, dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-6;
  const ax = Math.floor(Math.min(x0, x1) - wm), bx = Math.ceil(Math.max(x0, x1) + wm), ay = Math.floor(Math.min(y0, y1) - wm), by = Math.ceil(Math.max(y0, y1) + wm);
  for (let py = ay; py <= by; py++) {
    let iy = py; if (wrap) iy = ((py % H) + H) % H; else if (py < 0 || py >= H) continue;
    for (let px = ax; px <= bx; px++) {
      let ix = px; if (wrap) ix = ((px % W) + W) % W; else if (px < 0 || px >= W) continue;
      const qx = px + 0.5 - x0, qy = py + 0.5 - y0, t = clamp01((qx * dx + qy * dy) / L2);
      const ex = qx - dx * t, ey = qy - dy * t, d = Math.hypot(ex, ey);
      const half = lerp(w0, w1, t) * (leafy ? Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * t)), 0.62) : 1);
      const cover = clamp01(half - d + 0.5);
      if (cover > 0) plot(ix, iy, cover, t, half > 0.01 ? (ex * dy - ey * dx >= 0 ? 1 : -1) * Math.min(1, d / half) : 0);
    }
  }
}

/** A painter for one tile of the sheet. Units: the tile's height is 1, its width `aspect`. */
export class TilePaint {
  readonly x0: number; readonly y0: number; readonly W: number; readonly H: number; readonly aspect: number;
  constructor(readonly px: Pixels, tile: Tile) {
    this.x0 = Math.round(tile[0] * px.w); this.y0 = Math.round(tile[1] * px.h); this.W = Math.round(tile[2] * px.w); this.H = Math.round(tile[3] * px.h); this.aspect = this.W / this.H;
  }
  /** Fill the whole tile; alpha 0 leaves a cut-out tile empty but with the leaf colour under its edges (no dark halo). */
  fill(c: C3, a: number): void { for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) this.put(x, y, c, a, 1); }
  put(x: number, y: number, c: C3, a: number, cover: number): void {
    const i = ((this.y0 + y) * this.px.w + this.x0 + x) * 4, d = this.px.data;
    d[i] = byte(lerp(d[i], c[0], cover)); d[i + 1] = byte(lerp(d[i + 1], c[1], cover)); d[i + 2] = byte(lerp(d[i + 2], c[2], cover));
    d[i + 3] = byte(Math.max(d[i + 3], a * cover * 255));
  }
  /** A leaf or blade. `rib` lightens its middle line; one half is a little darker, as a folded leaf is. */
  blade(ax: number, ay: number, bx: number, by: number, w0: number, w1: number, base: C3, tip: C3, leafy: boolean, rib = 0.18): void {
    const s = this.H;
    stroke(this.W, this.H, false, ax * s, ay * s, bx * s, by * s, w0 * s, w1 * s, leafy, (ix, iy, cover, t, across) => {
      const c = mixC(base, tip, t), k = (across < 0 ? 0.86 : 1.04) + (Math.abs(across) < 0.16 ? rib : 0) - 0.1 * Math.abs(across);
      this.put(ix, iy, scaleC(c, k), 1, cover);
    });
  }
  disc(cx: number, cy: number, r: number, c: C3, edge: C3): void {
    const s = this.H; stroke(this.W, this.H, false, cx * s, cy * s, cx * s + 0.01, cy * s, r * s, r * s, false, (ix, iy, cover, _t, across) => this.put(ix, iy, mixC(c, edge, Math.abs(across) ** 2), 1, cover));
  }
  /** Solid tiles: every pixel from a function of the tile's own 0..1 coordinates. */
  each(fn: (u: number, v: number) => C3): void {
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) this.put(x, y, fn((x + 0.5) / this.W, (y + 0.5) / this.H), 1, 1);
  }
}

const pick = (r: Rng, a: number, b: number): number => a + (b - a) * r();
const GREENS: C3[] = [[38, 78, 34], [58, 108, 42], [86, 138, 50], [128, 164, 62]];
const leafGreen = (r: Rng, depth: number): [number, number, number] => { const g = mixC(GREENS[0], GREENS[2], depth); return mixC(g, GREENS[3], r() * 0.35 * depth); };

/** A feather frond lying along the tile, its stem to the left: a spine with leaflets both sides, short at both ends. */
function paintFrond(t: TilePaint, r: Rng, dry: boolean): void {
  t.fill(dry ? [120, 96, 62] : [62, 104, 40], 0);
  const n = 78, spine = (s: number): number => 0.5 + 0.035 * Math.sin(s * 2.2) * (dry ? 1.6 : 1);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    if (dry && r() < 0.22) continue;
    const s = (i + (side > 0 ? 0.5 : 0) + r() * 0.3) / n, x = 0.05 + s * 1.86;
    const lenK = Math.pow(Math.sin(Math.PI * Math.pow(s, 0.72)), 0.7), L = (0.1 + 0.34 * lenK) * pick(r, 0.86, 1.05) * (pass ? 1 : 0.92);
    const ang = lerp(1.05, 0.5, s) + pick(r, -0.1, 0.1) + (dry ? pick(r, -0.25, 0.1) : 0);
    const ex = Math.min(1.97, x + L * Math.cos(ang)), ey = clamp01(spine(s) + side * L * Math.sin(ang)) * 0.94 + 0.03;
    const depth = pass ? pick(r, 0.55, 1) : pick(r, 0.1, 0.45);
    const base: C3 = dry ? mixC([92, 70, 44], [150, 122, 78], depth) : leafGreen(r, depth * 0.85);
    const tip: C3 = dry ? mixC(base, [178, 150, 100], 0.5) : mixC(base, [150, 170, 70], 0.3 + 0.3 * r());
    t.blade(x, spine(s), ex, ey, 0.0105, 0.002, base, tip, false, 0.14);
  }
  t.blade(0.0, 0.5, 1.9, spine(1), 0.014, 0.003, dry ? [128, 100, 64] : [112, 136, 60], dry ? [150, 122, 80] : [150, 170, 80], false, 0.25);
}

/** A spray of leaves seen face-on: dark ones behind, lit ones in front, a ragged edge all round. */
function paintSpray(t: TilePaint, r: Rng, o: { leaves: number; len: [number, number]; wide: number; flowers?: { n: number; cols: C3[]; r: [number, number] }; twigs?: number; tone?: C3 }): void {
  t.fill(o.tone ?? [52, 92, 38], 0);
  for (let i = 0; i < (o.twigs ?? 5); i++) { const a = r() * 6.283, l = pick(r, 0.2, 0.42); t.blade(0.5, 0.5, 0.5 + Math.cos(a) * l, 0.5 + Math.sin(a) * l, 0.012, 0.004, [70, 54, 40], [96, 78, 56], false, 0); }
  for (let i = 0; i < o.leaves; i++) {
    const depth = i / o.leaves, a = r() * 6.283, rad = Math.sqrt(r()) * 0.4 * (0.82 + 0.18 * Math.sin(a * 5 + 1)), cx = 0.5 + Math.cos(a) * rad, cy = 0.5 + Math.sin(a) * rad;
    const dir = a + pick(r, -1.1, 1.1), L = pick(r, o.len[0], o.len[1]) * 0.5;
    let base = leafGreen(r, depth); if (o.tone) base = mixC(base, o.tone, 0.45);
    t.blade(cx - Math.cos(dir) * L, cy - Math.sin(dir) * L, cx + Math.cos(dir) * L, cy + Math.sin(dir) * L, o.wide, o.wide, scaleC(base, 0.82), mixC(base, [160, 178, 76], 0.25 * depth), true);
  }
  const f = o.flowers; if (!f) return;
  for (let i = 0; i < f.n; i++) {
    const a = r() * 6.283, rad = Math.sqrt(r()) * 0.4, cx = 0.5 + Math.cos(a) * rad, cy = 0.5 + Math.sin(a) * rad, col = f.cols[Math.floor(r() * f.cols.length)], rr = pick(r, f.r[0], f.r[1]);
    for (let p = 0; p < 5; p++) { const pa = a + p * 1.2566; t.disc(cx + Math.cos(pa) * rr * 0.7, cy + Math.sin(pa) * rr * 0.7, rr * 0.62, mixC(col, [255, 255, 255], 0.22 * r()), scaleC(col, 0.78)); }
    t.disc(cx, cy, rr * 0.3, [250, 226, 150], [236, 190, 90]);
  }
}

/** Blades rising from the tile's lower edge. */
function paintBlades(t: TilePaint, r: Rng, o: { n: number; tall: [number, number]; lean: number; wide: number; base: C3; tip: C3; flowers?: C3[] }): void {
  t.fill(mixC(o.base, o.tip, 0.4), 0);
  for (let i = 0; i < o.n; i++) {
    const depth = i / o.n, x = pick(r, 0.08, 0.92), h = pick(r, o.tall[0], o.tall[1]) * (0.7 + 0.3 * depth), lean = pick(r, -o.lean, o.lean), k = pick(r, 0.75, 1.1) * (0.6 + 0.4 * depth);
    const mx = x + lean * h * 0.4, tx = clamp01(x + lean * h) * 0.94 + 0.03;
    t.blade(x, 0, mx, h * 0.55, o.wide, o.wide * 0.7, scaleC(o.base, k), scaleC(mixC(o.base, o.tip, 0.5), k), false, 0.1);
    t.blade(mx, h * 0.55, tx, h, o.wide * 0.7, 0.003, scaleC(mixC(o.base, o.tip, 0.5), k), scaleC(o.tip, k), false, 0.1);
    if (o.flowers && i % 9 === 1) {
      const col = o.flowers[Math.floor(r() * o.flowers.length)], fy = Math.min(0.95, h + 0.01), rr = pick(r, 0.013, 0.021);
      for (let p = 0; p < 6; p++) { const pa = p * 1.047 + x * 9; t.disc(tx + Math.cos(pa) * rr * 0.75, fy + Math.sin(pa) * rr * 0.75, rr * 0.55, col, scaleC(col, 0.8)); }
      t.disc(tx, fy, rr * 0.36, [246, 204, 80], [220, 160, 50]);
    }
  }
}

const SUN_BAKE: C3 = [-0.55, 0.62, 0.56];
/** Lighten the slopes that face the baked sun: the height `h(u, v)` is read a little to each side. */
export const emboss = (h: (u: number, v: number) => number, u: number, v: number, e: number, k: number): number =>
  1 + k * ((h(u - e, v) - h(u + e, v)) * SUN_BAKE[0] + (h(u, v - e) - h(u, v + e)) * SUN_BAKE[1]);

/** The leaf-and-bark sheet. `size` is its side in pixels (a power of two). */
export function paintAtlas(size: number, seed = 7): Pixels {
  const px: Pixels = { w: size, h: size, data: new Uint8Array(size * size * 4) }, r = rngOf(seed), T = (n: TileName): TilePaint => new TilePaint(px, TILES[n]);
  for (let i = 0; i < size * size; i++) { px.data[i * 4] = 60; px.data[i * 4 + 1] = 98; px.data[i * 4 + 2] = 40; }
  paintFrond(T('frond'), r, false); paintFrond(T('dryFrond'), r, true);
  paintSpray(T('leaf'), r, { leaves: 520, len: [0.055, 0.095], wide: 0.015, twigs: 9 });
  paintSpray(T('blossom'), r, { leaves: 150, len: [0.05, 0.08], wide: 0.012, twigs: 12, tone: [84, 104, 58], flowers: { n: 230, cols: [[150, 112, 222], [176, 134, 236], [124, 96, 206], [206, 170, 244]], r: [0.014, 0.024] } });
  paintSpray(T('bush'), r, { leaves: 620, len: [0.045, 0.075], wide: 0.014, twigs: 5, tone: [46, 96, 44] });
  paintSpray(T('bushBloom'), r, { leaves: 520, len: [0.045, 0.075], wide: 0.014, twigs: 5, tone: [46, 96, 44], flowers: { n: 150, cols: [[224, 58, 128], [240, 96, 150], [236, 110, 70], [214, 40, 110]], r: [0.012, 0.02] } });
  { // needles: tight sprays climbing the tile, for the cypress
    const t = T('needle'); t.fill([34, 70, 44], 0);
    for (let i = 0; i < 620; i++) {
      const depth = i / 620, y = Math.pow(r(), 0.8) * 0.84 + 0.02, half = 0.4 * Math.pow(1 - y / 0.9, 0.7) * (0.75 + 0.25 * Math.sin(y * 31 + 2)), x = 0.5 + (r() * 2 - 1) * half;
      const L = pick(r, 0.05, 0.11), a = 1.5708 + (x - 0.5) * 2.4 + pick(r, -0.35, 0.35), c = mixC([20, 46, 34], [74, 118, 62], depth * pick(r, 0.4, 1));
      t.blade(x, y, x + Math.cos(a) * L, Math.min(0.975, y + Math.sin(a) * L), 0.009, 0.002, c, mixC(c, [128, 152, 80], 0.35 * depth), false, 0.05);
    }
  }
  paintBlades(T('grass'), r, { n: 210, tall: [0.4, 0.96], lean: 0.34, wide: 0.0085, base: [40, 84, 32], tip: [148, 166, 72] });
  paintBlades(T('flowers'), r, { n: 170, tall: [0.35, 0.82], lean: 0.3, wide: 0.0085, base: [44, 90, 36], tip: [140, 164, 70], flowers: [[250, 246, 236], [252, 214, 70], [244, 128, 46], [250, 246, 236]] });
  { // palm bark: ring scars round the trunk, fibres up it
    const h = (u: number, v: number): number => { const band = v * 16 + 0.5 * fbm(u, v, 5, 2, 11), f = band - Math.floor(band); return 0.2 * smooth(0, 0.3, f) * (1 - 0.5 * smooth(0.55, 1, f)) + 0.8 * fbm(u, v * 0.2, 40, 3, 12); };
    T('palmBark').each((u, v) => { const k = emboss(h, u, v, 0.008, 1.3) * (0.7 + 0.46 * h(u, v)), id = hash2(Math.floor(v * 16 + 0.5 * fbm(u, v, 5, 2, 11)), 3, 5); return scaleC(mixC([138, 118, 96], [168, 150, 128], 0.5 * id + 0.5 * fbm(u, v, 6, 3, 13)), k); });
  }
  { // tree bark: furrows running up, a little lichen
    const h = (u: number, v: number): number => { const a = fbm(u, v * 0.22, 10, 4, 21); return Math.pow(1 - Math.abs(2 * a - 1), 1.6) * 0.8 + 0.2 * fbm(u, v, 24, 2, 22); };
    T('treeBark').each((u, v) => { const k = emboss(h, u, v, 0.01, 1.8) * (0.58 + 0.62 * h(u, v)), c = mixC([112, 90, 70], [150, 128, 104], fbm(u, v, 5, 2, 23)); return scaleC(mixC(c, [132, 146, 108], 0.5 * smooth(0.6, 0.78, fbm(u, v, 6, 3, 24))), k); });
  }
  { // rock: weathered, cracked, speckled
    const h = (u: number, v: number): number => { const c = cells(u, v, 5, 31); return 0.6 * fbm(u, v, 5, 5, 32) + 0.4 * smooth(0, 0.12, c.d2 - c.d1); };
    T('rock').each((u, v) => { const k = emboss(h, u, v, 0.012, 1.6) * (0.66 + 0.5 * h(u, v)), c = mixC([150, 138, 124], [196, 182, 160], fbm(u, v, 3, 3, 33)), sp = hash2(Math.floor(u * 180), Math.floor(v * 180), 34); return scaleC(mixC(c, [150, 160, 120], 0.35 * smooth(0.62, 0.8, fbm(u, v, 4, 3, 35))), k * (sp > 0.93 ? 0.8 : 1)); });
  }
  T('plain').fill([255, 255, 255], 1);
  T('hull').each((u, v) => scaleC(mixC([20, 46, 30], [52, 96, 52], fbm(u, v, 12, 3, 41)), 0.8 + 0.4 * fbm(u, v, 40, 2, 42)));
  return px;
}

// ── the ground ──────────────────────────────────────────────────────────────────────────────────────────────────

export type SurfaceKind = 'sand' | 'grass' | 'dirt' | 'paving';
export const SURFACES: readonly SurfaceKind[] = ['sand', 'grass', 'dirt', 'paving'];
/** One repeat of every surface covers this many metres of ground. */
export const SURFACE_TILE_M = 3;
export interface Surface { kind: SurfaceKind; size: number; /** RGB colour, A height. */ pixels: Pixels; /** 0..1, row 0 at v = 0. */ height: Float32Array }

/** A float picture that tiles: colour and height, painted then turned to bytes. */
class Ground {
  readonly rgb: Float32Array; readonly h: Float32Array;
  constructor(readonly n: number) { this.rgb = new Float32Array(n * n * 3); this.h = new Float32Array(n * n); }
  each(fn: (u: number, v: number) => { c: C3; h: number }): void {
    const n = this.n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = fn((x + 0.5) / n, (y + 0.5) / n), i = y * n + x; this.rgb.set(o.c, i * 3); this.h[i] = o.h; }
  }
  /** A stroke that wraps round the edges. `lift` raises the height under it. */
  blade(ax: number, ay: number, bx: number, by: number, w0: number, w1: number, base: C3, tip: C3, lift: number, leafy = false): void {
    const n = this.n; stroke(n, n, true, ax * n, ay * n, bx * n, by * n, w0 * n, w1 * n, leafy, (ix, iy, cover, t, across) => {
      const i = iy * n + ix, c = mixC(base, tip, t), k = 1 - 0.14 * Math.abs(across);
      for (let j = 0; j < 3; j++) this.rgb[i * 3 + j] = lerp(this.rgb[i * 3 + j], c[j] * k, cover);
      this.h[i] = Math.max(this.h[i], lerp(this.h[i], lift * (1 - 0.5 * across * across), cover));
    });
  }
  at(x: number, y: number): number { const n = this.n; return this.h[(((y % n) + n) % n) * n + (((x % n) + n) % n)]; }
  /** The slope at a pixel, as a tangent-space normal's x and y (−1..1), `strength` deep. */
  slope(x: number, y: number, strength: number): [number, number] {
    const k = strength * this.n / 256, dx = (this.at(x - 1, y) - this.at(x + 1, y)) * k, dy = (this.at(x, y - 1) - this.at(x, y + 1)) * k, l = Math.hypot(dx, dy, 1);
    return [dx / l, dy / l];
  }
}

/** How deep each surface's relief reads, and how much of the late sun is painted into its colour. [TUNE] */
export const SURFACE_RELIEF: Record<SurfaceKind, number> = { sand: 2.2, grass: 1.2, dirt: 3, paving: 3.6 };

function paintGround(kind: SurfaceKind, n: number, seed: number): Ground {
  const g = new Ground(n), r = rngOf(seed * 31 + 5);
  if (kind === 'sand') {
    g.each((u, v) => {
      const ripple = 0.5 + 0.5 * Math.sin(6.2832 * (7 * v + 1.1 * fbm(u, v, 3, 3, seed) + 0.25 * fbm(u, v, 9, 2, seed + 1)));
      const grain = hash2(Math.floor(u * n), Math.floor(v * n), seed + 2), soft = fbm(u, v, 4, 4, seed + 3);
      const h = 0.35 + 0.34 * ripple * (0.5 + 0.5 * soft) + 0.14 * soft + 0.1 * grain;
      return { c: scaleC(mixC([170, 138, 94], [206, 176, 128], 0.25 + 0.5 * soft + 0.25 * ripple), 0.94 + 0.12 * grain), h };
    });
    for (let i = 0; i < 46; i++) { const x = r(), y = r(), a = r() * 6.283, s = pick(r, 0.004, 0.012), c: C3 = r() < 0.5 ? [246, 238, 222] : [150, 128, 104]; g.blade(x, y, x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.8, s * 0.5, c, scaleC(c, 0.9), 0.85); }
  } else if (kind === 'grass') {
    g.each((u, v) => { const s = fbm(u, v, 6, 4, seed); return { c: mixC([50, 72, 30], [78, 102, 42], s), h: 0.12 + 0.2 * s }; });
    const count = Math.round(11000 * (n / 512) ** 2 * (512 / n) ** 0.6);
    for (let i = 0; i < count; i++) {
      const depth = i / count, x = r(), y = r(), a = r() * 6.283, L = pick(r, 0.012, 0.03), patch = fbm(x, y, 3, 3, seed + 4), dry = smooth(0.62, 0.8, patch) * r();
      const base = mixC(mixC([58, 98, 34], [104, 148, 52], depth * pick(r, 0.4, 1)), [160, 152, 74], dry * 0.7);
      g.blade(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.0027, 0.0008, scaleC(base, 0.8), mixC(base, [170, 190, 84], 0.4), 0.3 + 0.7 * depth);
    }
  } else if (kind === 'dirt') {
    g.each((u, v) => {
      const s = fbm(u, v, 4, 5, seed), fine = fbm(u, v, 40, 2, seed + 1), c = cells(u, v, 7, seed + 2), crack = 1 - smooth(0, 0.05, c.d2 - c.d1) * 1;
      const h = 0.3 + 0.3 * s + 0.16 * fine - 0.22 * crack * smooth(0.45, 0.7, s);
      return { c: scaleC(mixC([122, 88, 58], [176, 136, 94], 0.6 * s + 0.4 * fine), 1 - 0.22 * crack * smooth(0.45, 0.7, s)), h };
    });
    const P = 22;
    for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) {
      if (hash2(i, j, seed + 6) < 0.5) continue;
      const x = (i + 0.2 + 0.6 * hash2(i, j, seed + 7)) / P, y = (j + 0.2 + 0.6 * hash2(i, j, seed + 8)) / P, s = (0.006 + 0.02 * hash2(i, j, seed + 9) ** 2), a = hash2(i, j, seed + 10) * 6.283;
      const c = mixC([146, 134, 120], [206, 194, 172], hash2(i, j, seed + 11));
      g.blade(x - Math.cos(a) * s * 0.4, y - Math.sin(a) * s * 0.4, x + Math.cos(a) * s * 0.4, y + Math.sin(a) * s * 0.4, s, s * 0.8, c, scaleC(c, 0.92), 0.95, true);
    }
    for (let i = 0; i < 26; i++) { const x = r(), y = r(), a = r() * 6.283, L = pick(r, 0.02, 0.06); g.blade(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.003, 0.0016, [84, 62, 42], [112, 88, 60], 0.75); }
  } else {
    // paving: worn pavers in a running bond, sand in the joints, the odd brick-red one
    const rows = 10, cols = 5;
    g.each((u, v) => {
      const wob = 0.012 * (fbm(u, v, 12, 2, seed) - 0.5), row = Math.floor((v + wob) * rows), fy = (v + wob) * rows - row, ux = (u + wob) * cols + (row % 2) * 0.5, col = Math.floor(ux), fx = ux - col;
      const rw = ((row % rows) + rows) % rows, id = hash2(((col % cols) + cols) % cols, rw, seed + 1), id2 = hash2(((col % cols) + cols) % cols, rw, seed + 2);
      const ex = Math.min(fx, 1 - fx) * (rows / cols) * 2, ey = Math.min(fy, 1 - fy), edge = Math.min(ex, ey), chip = 0.03 * fbm(u, v, 30, 2, seed + 3);
      const stone = smooth(0.035 + chip, 0.1 + chip, edge), wear = fbm(u, v, 8, 4, seed + 4), fine = fbm(u, v, 64, 2, seed + 5);
      let c = mixC([150, 142, 130], [196, 186, 168], id); if (id2 > 0.82) c = mixC(c, [176, 112, 84], 0.7); else if (id2 < 0.16) c = mixC(c, [126, 124, 122], 0.6);
      c = scaleC(c, 0.84 + 0.2 * fine + 0.1 * wear - 0.14 * smooth(0.55, 0.8, wear));
      const joint: C3 = mixC([104, 88, 66], [150, 130, 98], fine);
      return { c: mixC(joint, c, stone), h: lerp(0.12 + 0.1 * fine, 0.72 + 0.16 * id + 0.1 * fine - 0.1 * smooth(0.55, 0.8, wear), stone) };
    });
  }
  return g;
}

/** One ground surface. `bake` 0..1 paints the late sun's light and shade on its relief into the colour (a phone has no normal map). */
export function paintSurface(kind: SurfaceKind, size: number, bake: number, seed = 3): Surface {
  const g = paintGround(kind, size, seed + SURFACES.indexOf(kind) * 101), n = size, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, [sx, sy] = g.slope(x, y, SURFACE_RELIEF[kind]), k = 1 + bake * 0.9 * (sx * SUN_BAKE[0] + sy * SUN_BAKE[1]) - bake * 0.22 * (1 - smooth(0.1, 0.5, g.h[i]));
    data[i * 4] = byte(g.rgb[i * 3] * k); data[i * 4 + 1] = byte(g.rgb[i * 3 + 1] * k); data[i * 4 + 2] = byte(g.rgb[i * 3 + 2] * k); data[i * 4 + 3] = byte(clamp01(g.h[i]) * 255);
  }
  return { kind, size, pixels: { w: n, h: n, data }, height: g.h };
}

/** Two surfaces' slopes in one picture: rg the first, ba the second, each −1..1 stored as 0..255. */
export function packNormals(a: Surface, b: Surface): Pixels {
  const n = a.size, data = new Uint8Array(n * n * 4);
  const one = (s: Surface, o: number): void => {
    const at = (x: number, y: number): number => s.height[(((y % n) + n) % n) * n + (((x % n) + n) % n)], k = SURFACE_RELIEF[s.kind] * n / 256;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y - 1) - at(x, y + 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4 + o;
      data[i] = byte((dx / l * 0.5 + 0.5) * 255); data[i + 1] = byte((dy / l * 0.5 + 0.5) * 255);
    }
  };
  one(a, 0); one(b, 2); return { w: n, h: n, data };
}

/** How much of each surface lies at a place. They need not add to one; they are made to. */
export interface SurfaceMix { sand?: number; grass?: number; dirt?: number; paving?: number }
/** Something that throws shade: where it stands, how high and how wide its crown is, and whether the crown is fronds. */
export interface ShadeCaster { x: number; z: number; crownY: number; crownR: number; trunkR: number; fronds?: boolean }

/**
 * The ground's control picture over a rectangle of the world (`x0, z0` its low corner, `w × d` metres; row 0 at z0).
 * rgb = sand, grass, dirt (paving is what is left); a = the light that reaches the ground (255 open, low under a crown).
 * Shade is thrown along the sun: a crown `crownY` up lands `crownY / tan(elevation)` away and stretches by the same rule.
 */
export function paintControl(n: number, x0: number, z0: number, w: number, d: number, surfaceAt: (x: number, z: number) => SurfaceMix,
  casters: readonly ShadeCaster[], sunTo: readonly [number, number, number], shadeDepth = 0.82): Pixels {
  const data = new Uint8Array(n * n * 4), light = new Float32Array(n * n).fill(1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const m = surfaceAt(x0 + (i + 0.5) / n * w, z0 + (j + 0.5) / n * d), s = Math.max(0, m.sand ?? 0), g = Math.max(0, m.grass ?? 0), di = Math.max(0, m.dirt ?? 0), p = Math.max(0, m.paving ?? 0), t = s + g + di + p || 1, o = (j * n + i) * 4;
    data[o] = byte(s / t * 255); data[o + 1] = byte(g / t * 255); data[o + 2] = byte(di / t * 255);
  }
  const sy = Math.max(0.12, sunTo[1]), hl = Math.hypot(sunTo[0], sunTo[2]) || 1, ax = -sunTo[0] / hl, az = -sunTo[2] / hl, run = hl / sy, stretch = Math.min(3.2, 1 / sy);
  const mx = n / w, mz = n / d, darken = (i: number, j: number, k: number): void => { if (i >= 0 && j >= 0 && i < n && j < n) { const o = j * n + i; light[o] = Math.min(light[o], 1 - k); } };
  for (const c of casters) {
    const cx = c.x + ax * c.crownY * run, cz = c.z + az * c.crownY * run, ra = c.crownR * stretch, rb = c.crownR, reach = Math.max(ra, rb) + 1;
    for (let j = Math.floor((cz - reach - z0) * mz); j <= Math.ceil((cz + reach - z0) * mz); j++) for (let i = Math.floor((cx - reach - x0) * mx); i <= Math.ceil((cx + reach - x0) * mx); i++) {
      const px = x0 + (i + 0.5) / mx - cx, pz = z0 + (j + 0.5) / mz - cz, al = (px * ax + pz * az) / ra, ac = (-px * az + pz * ax) / rb, rr = Math.hypot(al, ac);
      if (rr >= 1) continue;
      const ang = Math.atan2(ac, al), leafy = c.fronds ? 0.35 + 0.65 * Math.pow(Math.abs(Math.cos(ang * 4.5 + c.x)), 0.7) * smooth(0.12, 0.3, rr) + 0.65 * (1 - smooth(0.12, 0.3, rr))
        : 0.62 + 0.38 * smooth(0.3, 0.62, fbm((x0 + (i + 0.5) / mx) * 0.09, (z0 + (j + 0.5) / mz) * 0.09, 8, 2, 5));
      darken(i, j, shadeDepth * leafy * (1 - smooth(c.fronds ? 0.7 : 0.55, 1, rr)));
    }
    // the trunk's own line of shade, from its foot to the crown's
    const steps = Math.ceil(Math.hypot(cx - c.x, cz - c.z) * Math.max(mx, mz)), tw = Math.max(1, Math.round(c.trunkR * 2 * mx));
    for (let s = 0; s <= steps; s++) { const t = s / (steps || 1), i = Math.floor((lerp(c.x, cx, t) - x0) * mx), j = Math.floor((lerp(c.z, cz, t) - z0) * mz); for (let k = 0; k < tw; k++) darken(i + Math.round(-az * (k - tw / 2)), j + Math.round(ax * (k - tw / 2)), shadeDepth * 0.85); }
  }
  // soften once, so no edge is a staircase
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let sum = 0, cnt = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < n && y < n) { sum += light[y * n + x]; cnt++; } }
    data[(j * n + i) * 4 + 3] = byte(sum / cnt * 255);
  }
  return { w: n, h: n, data };
}
