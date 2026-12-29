/**
 * THE SHAPES OF RAISED STONE, ICE AND FLOWERS (lane/world-change), as plain arrays: angular columns that stand shoulder to shoulder, a
 * ramp of split slabs, a sheet of ice with a sloped lip. Each follows the footprint and top the body stands on (state.ts). Pure.
 */
import { ICE_EDGE_DROP, ICE_EDGE_M, ICE_Y, type Stamp } from './state';
import { noise, type Rgb } from './patch';

export interface Geo { pos: number[]; nrm: number[]; col: number[]; uv: number[]; idx: number[] }
export const geo = (): Geo => ({ pos: [], nrm: [], col: [], uv: [], idx: [] });
/** How far stone reaches into the ground (m). */
export const ROOT_M = 0.7;

type P3 = readonly [number, number, number];
/** A flat triangle fan with one normal: `pts` anticlockwise seen from outside, turned so the face looks along (ox, oy, oz). */
function face(g: Geo, pts: readonly P3[], out: P3, shade: number, tint: Rgb): void {
  const [a, b, c] = pts;
  let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const l = Math.hypot(nx, ny, nz) || 1, flip = nx * out[0] + ny * out[1] + nz * out[2] < 0 ? -1 : 1;
  nx *= flip / l; ny *= flip / l; nz *= flip / l;
  const at = g.pos.length / 3;
  for (const p of pts) {
    g.pos.push(p[0], p[1], p[2]); g.nrm.push(nx, ny, nz);
    // darker toward the foot: the damp ground it came out of
    const k = shade * (0.62 + 0.38 * Math.min(1, Math.max(0, p[1] / 1.1)));
    g.col.push(tint.r * k, tint.g * k, tint.b * k, 1);
    g.uv.push((Math.abs(ny) > 0.6 ? p[0] : p[0] + p[2]) * 0.45, (Math.abs(ny) > 0.6 ? p[2] : p[1]) * 0.45);
  }
  // Babylon's front faces wind clockwise in its left-handed space: so a face whose normal needed no flip is wound the other way
  for (let k = 1; k + 1 < pts.length; k++) if (flip > 0) g.idx.push(at, at + k + 1, at + k); else g.idx.push(at, at + k, at + k + 1);
}

/** An upright column: an uneven six-sided prism round (cx, cz), its top at `h`. */
function column(g: Geo, cx: number, cz: number, rx: number, rz: number, h: number, seed: number, tint: Rgb): void {
  const n = 6, ring: [number, number][] = [];
  for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * Math.PI * 2, w = 0.94 + noise(seed, k) * 0.12; ring.push([cx + Math.cos(a) * rx * w, cz + Math.sin(a) * rz * w]); }
  const bevel = 0.09;
  for (let k = 0; k < n; k++) {
    const [ax, az] = ring[k], [bx, bz] = ring[(k + 1) % n], ox = (ax + bx) / 2 - cx, oz = (az + bz) / 2 - cz, sh = 0.82 + noise(seed + k, 7) * 0.3;
    face(g, [[ax, -ROOT_M, az], [bx, -ROOT_M, bz], [bx, h - bevel, bz], [ax, h - bevel, az]], [ox, 0, oz], sh, tint);
    const s = 0.9, tx = (x: number) => cx + (x - cx) * s, tz = (z: number) => cz + (z - cz) * s;
    face(g, [[ax, h - bevel, az], [bx, h - bevel, bz], [tx(bx), h, tz(bz)], [tx(ax), h, tz(az)]], [ox, 0.6, oz], 1.22, tint);
  }
  face(g, ring.map(([x, z]) => [cx + (x - cx) * 0.9, h, cz + (z - cz) * 0.9] as P3), [0, 1, 0], 1.12, tint);
}

/** A stone in its own frame: y from its foot, turned to its heading by the caller. x across, z along the heading. */
export function stoneGeo(s: Pick<Stamp, 'k' | 'r' | 'len' | 'h' | 'x' | 'z'>, tint: Rgb): Geo {
  const g = geo(), seed = Math.round(s.x * 10) + Math.round(s.z * 7);
  if (s.k === 'wall') {
    const n = Math.max(3, Math.round(s.len / 0.72)), w = s.len / n;
    for (let k = 0; k < n; k++) { const e = Math.abs(k - (n - 1) / 2) / ((n - 1) / 2); column(g, -s.len / 2 + w * (k + 0.5), (noise(seed, k) - 0.5) * 0.12, w * 0.6, s.r * 1.15, s.h - noise(seed + 3, k) * 0.1 - e * e * 0.12, seed + k * 13, tint); }
  } else if (s.k === 'pillar') {
    column(g, 0, 0, s.r * 0.52, s.r * 0.52, s.h, seed, tint);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; column(g, Math.cos(a) * s.r * 0.66, Math.sin(a) * s.r * 0.66, s.r * 0.4, s.r * 0.4, s.h - 0.02 - noise(seed, k) * 0.05, seed + k * 17, tint); }
  } else {
    // a ramp: slabs side by side, each split across, their tops on the slope the body runs up
    const lanes = 3, cuts = 4, w = (s.r * 2) / lanes, top = (z: number) => s.h * (z / s.len + 0.5);
    for (let a = 0; a < lanes; a++) for (let b = 0; b < cuts; b++) {
      const gap = 0.025, x0 = -s.r + a * w + gap, x1 = x0 + w - gap * 2, cut = (n: number) => (n === 0 || n === cuts ? n / cuts : (n + (noise(seed + a * 9, n) - 0.5) * 0.7) / cuts), z0 = -s.len / 2 + cut(b) * s.len + gap, z1 = -s.len / 2 + cut(b + 1) * s.len - gap, sh = 0.9 + noise(seed + a * 5, b) * 0.25;
      const y0 = top(z0), y1 = top(z1);
      face(g, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], sh * 1.1, tint);
      if (a === 0) face(g, [[x0, -ROOT_M, z0], [x0, -ROOT_M, z1], [x0, y1, z1], [x0, y0, z0]], [-1, 0, 0], sh * 0.85, tint);
      if (a === lanes - 1) face(g, [[x1, -ROOT_M, z0], [x1, -ROOT_M, z1], [x1, y1, z1], [x1, y0, z0]], [1, 0, 0], sh * 0.85, tint);
      if (b === cuts - 1) face(g, [[x0, -ROOT_M, z1], [x1, -ROOT_M, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], sh * 0.85, tint);
    }
  }
  return g;
}

/** How far across a frozen path is at `u` metres along from its middle (its sim shape: round ends). */
export function pathHalf(s: Pick<Stamp, 'r' | 'len'>, u: number): number {
  const past = Math.max(0, Math.abs(u) - s.len / 2);
  return Math.sqrt(Math.max(0, s.r * s.r - past * past));
}
const ICE_STATIONS = 10;
const ICE_ACROSS = [-1, -0.72, -0.45, 0, 0.45, 0.72, 1] as const;
export const ICE_VERTS = (ICE_STATIONS + 1) * ICE_ACROSS.length;

/** A frozen path in the world, grown out to `front` (0..1 of its whole length, from the caster's end). */
export function iceGeo(s: Stamp, front: number, sink = 0): Geo {
  const g = geo(), sx = Math.sin(s.yaw), sz = Math.cos(s.yaw), L = s.len / 2 + s.r;
  for (let k = 0; k <= ICE_STATIONS; k++) {
    const u = Math.min(-L + (2 * L * k) / ICE_STATIONS, -L + 2 * L * front), w = pathHalf(s, u);
    for (const a of ICE_ACROSS) {
      // the lip's break sits where the body's slope starts, so the flat you see is the flat you run on
      const flat = Math.max(0, w - ICE_EDGE_M), v = Math.abs(a) >= 1 ? Math.sign(a) * w : Math.abs(a) > 0.6 ? Math.sign(a) * flat : (a / 0.45) * flat * 0.5;
      const past = Math.max(0, Math.abs(u) - s.len / 2), d = Math.hypot(v, past);
      const y = Math.max(ICE_Y - ICE_EDGE_DROP * Math.min(1, Math.max(0, (d - (s.r - ICE_EDGE_M)) / ICE_EDGE_M)) - sink, ICE_Y - Math.max(sink, ICE_EDGE_DROP));
      const x = s.x + sx * u + sz * v, z = s.z + sz * u - sx * v, rim = Math.min(1, Math.max(0, (d - (s.r - ICE_EDGE_M * 1.5)) / ICE_EDGE_M));
      const m = 0.86 + noise(Math.round(x * 2), Math.round(z * 2)) * 0.12;
      g.pos.push(x, y, z); g.nrm.push(0, 1, 0); g.uv.push(x / 4, z / 4);
      g.col.push(m * (0.78 + 0.22 * rim), m * (0.93 + 0.07 * rim), m, 1);
    }
  }
  const W = ICE_ACROSS.length;
  for (let k = 0; k < ICE_STATIONS; k++) for (let c = 0; c + 1 < W; c++) { const a = k * W + c; g.idx.push(a, a + W + 1, a + W, a, a + 1, a + W + 1); }
  return g;
}

/** A small flower: a stem of two blades and five petals round an eye. About a hand high. */
export function flowerGeo(): Geo {
  const g = geo(), leaf: Rgb = { r: 0.3, g: 0.62, b: 0.26 }, white: Rgb = { r: 1, g: 1, b: 1 };
  const tri = (a: P3, b: P3, c: P3, t: Rgb): void => { const at = g.pos.length / 3; for (const p of [a, b, c]) { g.pos.push(...p); g.nrm.push(0, 1, 0); g.col.push(t.r, t.g, t.b, 1); g.uv.push(0, 0); } g.idx.push(at, at + 1, at + 2); };
  for (let k = 0; k < 3; k++) { const a = k * 2.1, c = Math.cos(a), s = Math.sin(a); tri([-s * 0.03, 0, c * 0.03], [s * 0.03, 0, -c * 0.03], [c * 0.1, 0.24, s * 0.1], leaf); }
  tri([-0.012, 0, 0], [0.012, 0, 0], [0, 0.34, 0], leaf);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, b = a + 1.15; tri([0, 0.33, 0], [Math.cos(a) * 0.15, 0.37, Math.sin(a) * 0.15], [Math.cos(b) * 0.15, 0.37, Math.sin(b) * 0.15], white); }
  return g;
}
export const FLOWERS_EACH = 12;
/** The most flowers drawn at once, the newest patches first. */
export const FLOWERS_MAX = 60;
/** Where a patch's flowers stand: [x, z, size, turn, hue 0..1] each, from the middle out. */
export function flowerSpots(s: Pick<Stamp, 'x' | 'z' | 'r'>): [number, number, number, number, number][] {
  return Array.from({ length: FLOWERS_EACH }, (_, k) => {
    const a = k * 2.39996 + s.x, d = Math.sqrt((k + 0.5) / FLOWERS_EACH) * s.r * 0.82;
    return [s.x + Math.cos(a) * d, s.z + Math.sin(a) * d, 0.8 + noise(k, s.x) * 0.9, noise(k, 5) * 6.28, noise(k, s.z)];
  });
}
