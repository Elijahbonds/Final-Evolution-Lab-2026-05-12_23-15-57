/**
 * THE FAINT ONES, SECOND LOOK (lane/magic-fx, `fx.clearOne`, ships 1): wind in flight, wind's ring at the feet and the shape a dodge leaves were the three the films
 * could hardly show on pale stone. Same shapes, same places, same life; what is new is a dark edge behind each and a little more width. The reach of nothing changes.
 */
import { BODY, type RGB } from './batch';
import { h01, outCubic, type Fx, type FxKit } from './kit';
import { LOOK } from './palette';

const TAU = Math.PI * 2, { sin, cos } = Math;

/** Three sickles turning about the way, each on a dark one a little larger, round a small dark heart. */
export function windHead(k: FxKit, x: number, y: number, z: number, dx: number, dy: number, dz: number, s: number, age: number, seed: number): void {
  const L = LOOK.wind, P = k.pen, t = k.reduced ? 0 : age; let px = Math.abs(dy) < 0.9 ? -dz : 1, pz = Math.abs(dy) < 0.9 ? dx : 0; const m = Math.hypot(px, pz) || 1; px /= m; pz /= m; const ux = dy * pz, uy = dz * px - dx * pz, uz = -dy * px;
  P.sprite(BODY, 'orb', x, y, z, s * 0.46, s * 0.46, 0, L.deep, 0.95); P.sprite(BODY, 'orb', x, y, z, s * 0.28, s * 0.28, 0, L.core, 1);
  for (let i = 0; i < 3; i++) {
    const g = t * 14 + i * TAU / 3 + seed, c = cos(g), n = sin(g), h = s * 0.8, rx = (px * c + ux * n) * h, ry = uy * n * h, rz = (pz * c + uz * n) * h, b = -i * s * 0.18, X = x + dx * b, Y = y + dy * b, Z = z + dz * b;
    for (const [w, col, a] of [[1.18, L.deep, 0.95], [0.94, L.main, 1], [0.6, L.core, 0.9]] as const) P.plane(BODY, 'crescent', X, Y, Z, rx * w, ry * w, rz * w, dx * h * 0.8 * w, dy * h * 0.8 * w, dz * h * 0.8 * w, col, a);
  }
}
/** Two threads winding round the way it came, light over dark. `n` points in k.pts, newest first; they are used up. */
export function windTail(k: FxKit, n: number, s: number): void {
  const L = LOOK.wind, p = k.pts; for (let c = 0; c < 2; c++) { for (let i = 0; i < n; i++) { const g = i * 1.1 + k.now * 10, r = s * 0.28 * (c ? -2 : 1); p[i * 3 + 1] += sin(g) * r; p[i * 3] += cos(g) * r * 0.7; } k.pen.ribbon(BODY, 'line', p, n, s * 0.36, 0.05, L.deep, 0.9, L.deep, 0.1); k.pen.ribbon(BODY, 'line', p, n, s * 0.2, 0.02, c ? L.main : L.core, 1, L.main, 0.2); }
}
/** Its ring: three long arcs chasing one another, each thin at the tail, light over dark. X.. and U.. are the ring's two axes. */
export function windRing(k: FxKit, x: number, y: number, z: number, X: number, Y: number, Z: number, U: number, V: number, W: number, r: number, a: number, seed: number): void {
  const L = LOOK.wind, p = k.pts, n = 9, t = k.reduced ? 0 : k.now; for (let i = 0; i < 3; i++) { for (let j = 0; j < n; j++) { const v = j / (n - 1), g = i / 3 * TAU + t * 5 + seed - v * 1.7, q = r * (1 + 0.16 * v), c = cos(g) * q, s = sin(g) * q; p[j * 3] = x + X * c + U * s; p[j * 3 + 1] = y + Y * c + V * s; p[j * 3 + 2] = z + Z * c + W * s; } k.pen.ribbon(BODY, 'line', p, n, r * 0.34, 0.02, L.deep, a, L.deep, a * 0.3); k.pen.ribbon(BODY, 'line', p, n, r * 0.18, 0.01, i ? L.main : L.core, a, L.main, a * 0.3); }
}
/** A standing body in five soft strokes (head, shoulders, waist, two legs), `fat` metres larger all round. */
function shade(k: FxKit, x: number, gy: number, z: number, fat: number, c: RGB, a: number): void {
  const P = k.pen, R = P.R; P.sprite(BODY, 'orb', x, gy + 1.62, z, 0.27 + fat, 0.32 + fat, 0, c, a); P.sprite(BODY, 'orb', x, gy + 1.22, z, 0.56 + fat, 0.62 + fat, 0, c, a);
  for (const s of [-1, 1]) P.stroke(BODY, 'line', x + R[0] * 0.07 * s, gy + 1.05, z + R[2] * 0.07 * s, x + R[0] * 0.17 * s, gy + 0.02, z + R[2] * 0.17 * s, 0.36 + fat, 0.2 + fat, c, a, a * 0.5);
}
/** The dodge: the body's shape left standing along the way it went, with a dark edge, and three clean lines on the floor that point where it is now. */
export function slip(k: FxKit, f: Fx, u: number): void {
  const P = k.pen, S = f.look, a = 1 - u * u, px = -f.dz, pz = f.dx, n = k.reduced ? 1 : 3;
  for (let i = n - 1; i >= 0; i--) { const d = -0.3 - i * 0.44 - u * 0.25, X = f.x + px * d, Z = f.z + pz * d, q = a * (0.72 - i * 0.24); shade(k, X, f.gy, Z, 0.09, S.deep, q * 0.75); shade(k, X, f.gy, Z, 0, S.main, q); }
  for (let i = 0; i < (k.reduced ? 1 : 3); i++) { const side = (i - 1) * 0.34, o = (h01(f.seed, i) - 0.5) * 0.3, d1 = 0.25 + 0.6 * outCubic(u) + o, d0 = d1 - 1.5 * a, y = f.gy + 0.035, A = f.x + f.dx * side, B = f.z + f.dz * side; P.stroke(BODY, 'chip', A + px * d0, y, B + pz * d0, A + px * d1, y, B + pz * d1, 0.24, 0.24, S.deep, a * 0.9); P.stroke(BODY, 'chip', A + px * d0, y, B + pz * d0, A + px * d1, y, B + pz * d1, 0.13, 0.13, S.main, a); }
}
