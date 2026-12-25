// WHAT LIVES IN A PERSON'S SKIN (lane/builder-bar, 2026-12-25): freckles, moles, vitiligo, lines of age, stubble, scars and a natural flush, drawn at close-up
// quality from a few numbers. Pure maths; no picture files, nothing fetched.
//
// Everything is read off the skin's own place in space, not a chart, so it has no seams: a patch of vitiligo runs from the jaw to the neck to the chest. The face
// marks are measured in eyes (0 between them, 1 = half the way from one to the other) and scaled to the nose, so they sit on any head this game has.
//
// A tile's marks are worked out the first time it is drawn (the compositor spreads tiles over frames), so a phone never stops for them.

import { atomIndex, type Atom } from './bodyChart';
import { TILE, type SurfaceMap } from './rasterise';
import type { SkinSurface } from './skinSurface';
import type { CreatorSkin, SkinScar } from '../../../creator/look/doc';

/** Where the face is, in rest space: the middle of the eyes, half the way between them, the nose's tip (in those halves, below the eyes). */
export interface FaceFrame { x: number; y: number; z: number; half: number; k: number }
const NOSE = 1.4;
/** From the eyeballs' rest vertices and the skin's. Null for a body without eyes: it gets no face marks. */
export function faceFrame(eyes: ArrayLike<number>, skin: ArrayLike<number>): FaceFrame | null {
  const c = [[0, 0, 0, 0], [0, 0, 0, 0]]; for (let i = 0; i + 2 < eyes.length; i += 3) { const s = c[eyes[i] > 0 ? 0 : 1]; s[0] += eyes[i]; s[1] += eyes[i + 1]; s[2] += eyes[i + 2]; s[3]++; }
  if (!c[0][3] || !c[1][3]) return null;
  const [a, b] = c.map((s) => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]), half = Math.abs(a[0] - b[0]) / 2, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, z = (a[2] + b[2]) / 2; if (half < 0.01 || half > 0.08) return null;
  let far = -Infinity, tip = -NOSE; for (let i = 0; i + 2 < skin.length; i += 3) { const v = (skin[i + 1] - y) / half; if (Math.abs(skin[i] - x) < half * 0.2 && v < -0.9 && v > -1.8 && skin[i + 2] > far) { far = skin[i + 2]; tip = v; } }
  return { x, y, z, half, k: NOSE / Math.max(0.9, -tip) };
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, x: number): number => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bell = (d: number, w: number): number => Math.exp(-(d * d) / (w * w));
/** A repeatable 0..1 from a cell and a seed (32-bit integer maths: the same on every device). */
const hash = (x: number, y: number, z: number, s: number): number => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s + 1, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
/** Smooth noise, 0..1. */
function noise(x: number, y: number, z: number, s: number): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(l(l(hash(X, Y, Z, s), hash(X + 1, Y, Z, s), u), l(hash(X, Y + 1, Z, s), hash(X + 1, Y + 1, Z, s), u), v), l(l(hash(X, Y, Z + 1, s), hash(X + 1, Y, Z + 1, s), u), l(hash(X, Y + 1, Z + 1, s), hash(X + 1, Y + 1, Z + 1, s), u), v), w);
}
/** Round spots scattered through space: `cell` apart (m), each there with chance `p`, `r0` to `r1` big. Returns the darkest spot's cover at a place, soft over `soft`. */
function spots(x: number, y: number, z: number, cell: number, p: number, r0: number, r1: number, soft: number, s: number): number {
  if (p <= 0) return 0; const X = Math.floor(x / cell), Y = Math.floor(y / cell), Z = Math.floor(z / cell); let best = 0;
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const a = X + i, b = Y + j, c = Z + k; if (hash(a, b, c, s) > p) continue;
    const dx = (a + hash(a, b, c, s + 1)) * cell - x, dy = (b + hash(a, b, c, s + 2)) * cell - y, dz = (c + hash(a, b, c, s + 3)) * cell - z, q = hash(a, b, c, s + 4), r = r0 + (r1 - r0) * q * q, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < r + soft) best = Math.max(best, (1 - smooth(Math.max(0, r - soft), r + soft, d)) * (0.55 + 0.45 * hash(a, b, c, s + 5)));
  }
  return best;
}
type Line = { p: readonly (readonly [number, number])[]; w: number; a: number; both?: boolean };
/** Lines of age, in eyes (both: on the other side too). The first to come are the strongest. */
const AGE: readonly Line[] = [
  { p: [[0.52, -1.22], [0.78, -1.5], [0.98, -1.85], [1.02, -2.1]], w: 0.07, a: 1, both: true },                        // nose to mouth
  { p: [[0.42, -0.42], [0.75, -0.62], [1.15, -0.62], [1.45, -0.48]], w: 0.06, a: 0.75, both: true },                   // under the eye
  { p: [[1.72, 0.02], [1.95, 0.1], [2.15, 0.24]], w: 0.045, a: 0.75, both: true }, { p: [[1.74, -0.12], [2.02, -0.16], [2.24, -0.14]], w: 0.045, a: 0.8, both: true }, { p: [[1.68, -0.28], [1.92, -0.42], [2.1, -0.56]], w: 0.045, a: 0.65, both: true },
  { p: [[-1.35, 1.42], [-0.7, 1.52], [0, 1.44], [0.7, 1.53], [1.35, 1.4]], w: 0.05, a: 0.75 }, { p: [[-1.25, 1.86], [-0.6, 1.95], [0.1, 1.87], [0.75, 1.95], [1.25, 1.84]], w: 0.05, a: 0.65 }, { p: [[-0.9, 2.26], [-0.3, 2.31], [0.35, 2.25], [0.9, 2.3]], w: 0.045, a: 0.45 },
  { p: [[0.2, 0.3], [0.24, 0.62], [0.2, 0.86]], w: 0.045, a: 0.6, both: true },                                        // between the brows
  { p: [[1.02, -2.25], [1.1, -2.55], [1.06, -2.8]], w: 0.055, a: 0.5, both: true },
];
const SCARS: Record<SkinScar, Line> = {
  brow: { p: [[-1.32, 1.0], [-1.18, 0.66], [-1.1, 0.32]], w: 0.055, a: 1 }, cheek: { p: [[1.95, -0.75], [1.6, -1.15], [1.28, -1.62]], w: 0.06, a: 1 },
  forehead: { p: [[0.35, 2.1], [0.62, 1.78], [0.74, 1.42]], w: 0.055, a: 1 }, chin: { p: [[-0.42, -2.72], [-0.22, -2.95], [-0.16, -3.2]], w: 0.055, a: 1 }, lip: { p: [[0.42, -1.55], [0.36, -1.78], [0.4, -2.0]], w: 0.045, a: 1 },
};
/** Distance to a line and how far along it (0..1). */
function toLine(L: Line, u: number, v: number): [number, number] {
  let d = 9, at = 0; const n = L.p.length - 1;
  for (let i = 0; i < n; i++) { const [ax, ay] = L.p[i], ex = L.p[i + 1][0] - ax, ey = L.p[i + 1][1] - ay, t = clamp01(((u - ax) * ex + (v - ay) * ey) / (ex * ex + ey * ey)), q = Math.hypot(u - ax - ex * t, v - ay - ey * t); if (q < d) { d = q; at = (i + t) / n; } }
  return [d, at];
}

const A = (a: Atom): number => atomIndex(a) + 1;
const FACE = A('face'), NECK = A('neck'), SCALP = A('scalp'), EARS = A('ears'), HANDS = [A('handL'), A('handR')], FORE = [A('forearmL'), A('forearmR')], UPPER = [A('upperArmL'), A('upperArmR')], CHEST = [A('torsoFront'), A('torsoBack')];
/** The marks at one place: [brown, pale, red, dark] (0..1) into `o`. `soft`: half a texel (m), so nothing is finer than the picture can hold. */
export function marksAt(K: CreatorSkin, F: FaceFrame | null, x: number, y: number, z: number, label: number, soft: number, o: Float32Array): void {
  o[0] = o[1] = o[2] = o[3] = 0;
  const seed = K.seed ?? 0, head = label === FACE || label === EARS || label === SCALP || label === NECK, face = F && (label === FACE || label === NECK) && z > F.z - F.half * 2.6;
  const u = F ? (x - F.x) / F.half : 9, v = F ? ((y - F.y) / F.half) * F.k : 9, m = Math.abs(u), hand = HANDS.includes(label), fore = FORE.includes(label);
  if (K.freckles) {
    const zone = face && label === FACE ? 0.32 + 0.68 * Math.max(bell(m - 1.05, 0.95) * bell(v + 0.95, 0.7), bell(m, 0.5) * bell(v + 0.9, 0.65)) : UPPER.includes(label) ? 0.34 : fore ? 0.4 : CHEST.includes(label) ? 0.24 : label === NECK || label === EARS ? 0.25 : hand ? 0.25 : 0.08;
    const lips = face ? bell(m, 0.8) * bell(v + 2.1, 0.22) : 0, p = K.freckles * zone * (1 - lips);
    // many small faint ones, a few larger, and the skin between them a touch darker where they crowd
    o[0] = Math.max(spots(x, y, z, 0.0024, Math.min(0.85, p * 0.95), 0.0003, 0.001, soft * 1.15, 11 + seed) * (0.32 + 0.36 * hash(Math.floor(x / 0.0024), Math.floor(y / 0.0024), Math.floor(z / 0.0024), 13 + seed)), spots(x, y, z, 0.0062, p * 0.4, 0.0005, 0.0014, soft * 1.2, 31 + seed) * 0.5, p * p * 0.08);
  }
  if (K.moles) o[0] = Math.max(o[0], spots(x, y, z, 0.03, (head ? 0.3 : 0.16) * K.moles, 0.0008, 0.0021, soft * 0.8, 71 + seed) * 0.95);
  if (K.patches) {
    // it likes the eyes, the mouth and the hands, and comes about the same on both sides
    const a = Math.abs(x) * 0.8 + x * 0.2, big = noise(a * 15, y * 15, z * 15, 101 + seed) * 0.62 + noise(a * 34, y * 34, z * 34, 103 + seed) * 0.28 + noise(x * 90, y * 90, z * 90, 107 + seed) * 0.1;
    const like = Math.max(face ? Math.max(bell(m - 1.05, 0.75) * bell(v + 0.05, 0.65), bell(m, 1.15) * bell(v + 2.15, 0.7)) : 0, hand ? 0.55 : 0, fore ? 0.12 : 0) * 0.16, th = 0.75 - K.patches * 0.3;
    // the edge is never a line: a band where the colour thins, small islands of it left inside and pale specks outside
    const in_ = (big + like - th) / 0.055 + (noise(x * 230, y * 230, z * 230, 109 + seed) - 0.5) * 1.5 + (noise(x * 620, y * 620, z * 620, 113 + seed) - 0.5) * 0.9;
    o[1] = 0.94 * (0.32 * smooth(-0.9, 0.7, in_) + 0.68 * smooth(-0.1, 1.5, in_));
    if (o[1] > 0.3) o[1] *= 1 - 0.8 * spots(x, y, z, 0.0058, 0.34 * smooth(3.4, 0.4, in_), 0.0005, 0.0019, soft * 1.3 + 0.0003, 127 + seed);
    o[0] *= 1 - o[1] * 0.85;
  }
  if (K.flush) {
    const f = face && label === FACE ? 0.12 + 0.5 * Math.max(bell(m - 1.4, 1.05) * bell(v + 1.1, 1.0), 0.9 * bell(m, 0.5) * bell(v + 1.35, 0.5), 0.45 * bell(m, 1) * bell(v + 2.9, 0.5), 0.35 * bell(m, 1.2) * bell(v - 1.2, 0.6)) : label === EARS ? 0.4 : hand ? 0.3 : 0.08;
    o[2] = f * K.flush * (0.35 + 1.3 * noise(x * 110, y * 110, z * 110, 151)) * (1 - o[1] * 0.4);
  }
  if (!face) return;
  if (K.lines) {
    let d = 0; const wob = (noise(x * 60, y * 60, z * 60, 171 + seed) - 0.5) * 0.14;
    AGE.forEach((L, i) => {
      if (!L.both && m > 1.6) return; const come = clamp01(K.lines! * 1.6 - i * 0.06) * L.a; if (come <= 0) return; const [q, at] = toLine(L, L.both ? m : u, v + wob); if (q > L.w * 8) return;
      // a crease is mostly the soft shade beside it, with a thin darker middle
      d = Math.max(d, come * smooth(0, 0.3, at) * smooth(1, 0.55, at) * (0.24 * bell(q, L.w * 1.15) + 0.3 * bell(q, L.w * 3.4)));
    });
    o[3] = d; o[2] = Math.max(o[2], K.lines * 0.25 * bell(m - 1.05, 0.5) * bell(v + 0.5, 0.25));
    if (K.lines > 0.45) o[0] = Math.max(o[0], spots(x, y, z, 0.017, (K.lines - 0.45) * 0.5, 0.0013, 0.0032, soft + 0.0006, 191 + seed) * 0.3);
  }
  if (K.stubble) {
    // the line of a beard: down from the ear, under the cheekbone, round the mouth and under the jaw
    const top = m < 0.62 ? -1.5 : -1.62 - (m - 0.62) * 0.35 + Math.max(0, m - 1.55) * 1.5, lip = 1 - smooth(0.16, 0.26, Math.hypot(m * 0.27, v + 2.13)), zone = smooth(top + 0.16, top - 0.22, v) * smooth(-4.7, -3.7, v) * smooth(F.half * -2.5, F.half * -1.2, z - F.z) * (1 - lip) * smooth(3.4, 2.5, m) * (m < 0.62 ? 0.85 : m < 1.0 ? 0.75 : 1);
    if (zone > 0.01) o[3] = Math.max(o[3], K.stubble * zone * (0.42 + 0.42 * hash(Math.floor(x / 0.0011), Math.floor(y / 0.0011), Math.floor(z / 0.0011), 211)));
  }
  for (const id of K.scars ?? []) {
    const L = SCARS[id], [q, at] = toLine(L, u, v + (noise(x * 300, y * 300, z * 300, 231) - 0.5) * 0.05); if (q > L.w * 3) continue; const e = smooth(0, 0.12, at) * smooth(1, 0.85, at);
    o[1] = Math.max(o[1], 0.42 * e * bell(q, L.w)); o[2] = Math.max(o[2], 0.45 * e * bell(q, L.w * 1.7)); o[3] = Math.max(o[3] * (1 - 0.8 * e * bell(q, L.w)), 0.22 * e * bell(q - L.w * 1.5, L.w * 0.5));
  }
}


/** The skin's place under every texel of a tile, worked out once a tile and kept with the map. */
class Places {
  private bins = new Map<number, number[]>(); private made = new Map<number, Float32Array | null>();
  constructor(private S: SkinSurface, private map: SurfaceMap) {
    const F = S.draw ?? S.F, { uv } = S, size = map.size, n = map.tiles.n, pad = 3;
    for (let i = 0; i + 2 < F.length; i += 3) {
      const x = [0, 1, 2].map((k) => uv[F[i + k] * 2] * size), y = [0, 1, 2].map((k) => uv[F[i + k] * 2 + 1] * size), T = (q: number): number => Math.min(n - 1, Math.max(0, Math.floor(q / TILE)));
      for (let b = T(Math.min(...y) - pad); b <= T(Math.max(...y) + pad); b++) for (let a = T(Math.min(...x) - pad); a <= T(Math.max(...x) + pad); a++) { const k = b * n + a, l = this.bins.get(k); if (l) l.push(i); else this.bins.set(k, [i]); }
    }
  }
  at(k: number): Float32Array | null {
    const had = this.made.get(k); if (had !== undefined) return had;
    const list = this.bins.get(k); if (!list) { this.made.set(k, null); return null; }
    const { uv, P } = this.S, F = this.S.draw ?? this.S.F, { size, label } = this.map, n = this.map.tiles.n, X0 = (k % n) * TILE, Y0 = Math.floor(k / n) * TILE, out = new Float32Array(TILE * TILE * 3).fill(NaN), gap = new Float32Array(TILE * TILE).fill(Infinity);
    for (const i of list) {
      const a = F[i], b = F[i + 1], c = F[i + 2], ax = uv[a * 2] * size, ay = uv[a * 2 + 1] * size, bx = uv[b * 2] * size, by = uv[b * 2 + 1] * size, cx = uv[c * 2] * size, cy = uv[c * 2 + 1] * size, area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(X0, Math.floor(Math.min(ax, bx, cx)) - 3), x1 = Math.min(X0 + TILE - 1, Math.ceil(Math.max(ax, bx, cx)) + 3), y0 = Math.max(Y0, Math.floor(Math.min(ay, by, cy)) - 3), y1 = Math.min(Y0 + TILE - 1, Math.ceil(Math.max(ay, by, cy)) + 3);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (!label[y * size + x]) continue;
        const px = x + 0.5, py = y + 0.5, m1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area, m2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area, m0 = 1 - m1 - m2;
        const off = -(Math.min(0, m0) + Math.min(0, m1) + Math.min(0, m2)), l0 = clamp01(m0), l1 = clamp01(m1), l2 = clamp01(m2), s = l0 + l1 + l2, out3 = off < 1e-6 ? 0 : off * Math.sqrt(Math.abs(area)), o = (y - Y0) * TILE + (x - X0); if (out3 >= gap[o]) continue;
        gap[o] = out3; for (let j = 0; j < 3; j++) out[o * 3 + j] = (P[a * 3 + j] * l0 + P[b * 3 + j] * l1 + P[c * 3 + j] * l2) / s;
      }
    }
    this.made.set(k, out); return out;
  }
}
const places = new WeakMap<SkinSurface, WeakMap<SurfaceMap, Places>>();
const placesOf = (S: SkinSurface, map: SurfaceMap): Places => { let m = places.get(S); if (!m) { m = new WeakMap(); places.set(S, m); } let p = m.get(map); if (!p) { p = new Places(S, map); m.set(map, p); } return p; };

/** One person's marks on one body's skin: four bytes a texel, tile by tile, null where there are none. */
export class SkinField {
  private made = new Map<number, Uint8Array | null>(); private where: Places;
  constructor(readonly K: CreatorSkin, private S: SkinSurface, private map: SurfaceMap, private F: FaceFrame | null) { this.where = placesOf(S, map); }
  tile(k: number): Uint8Array | null {
    const had = this.made.get(k); if (had !== undefined) return had;
    const p = this.where.at(k); let out: Uint8Array | null = null;
    if (p) {
      const { map } = this, n = map.tiles.n, X0 = (k % n) * TILE, Y0 = Math.floor(k / n) * TILE, soft = map.metresPerTexel * 0.55, q = new Float32Array(4);
      for (let i = 0; i < TILE * TILE; i++) {
        const x = p[i * 3]; if (x !== x) continue;
        marksAt(this.K, this.F, x, p[i * 3 + 1], p[i * 3 + 2], map.label[(Y0 + ((i / TILE) | 0)) * map.size + X0 + (i % TILE)], soft, q);
        if (q[0] + q[1] + q[2] + q[3] > 0.004) { out ??= new Uint8Array(TILE * TILE * 4); for (let j = 0; j < 4; j++) out[i * 4 + j] = clamp01(q[j]) * 255; }
      }
    }
    this.made.set(k, out); return out;
  }
}
