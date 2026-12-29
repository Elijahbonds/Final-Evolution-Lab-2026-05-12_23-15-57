/** MIND MAGIC (lane/magic-fx): always thin rings, lines and plates in one calm lavender, so it is never taken for an element. */
import { BODY, GLOW, type RGB } from './batch';
import { gather, hoop } from './elements';
import { clamp01, h01, outCubic, type FxDef, type FxKit } from './kit';
import { MIND } from './palette';

const TAU = Math.PI * 2, { sin, cos } = Math, M = MIND;

/** In the hand while a mind power is being called: three small rings turning about each other. */
export function mindCharge(k: FxKit, x: number, y: number, z: number, t: number): void {
  const g = k.reduced ? 0 : k.now * 5; for (let i = 0; i < 3; i++) { const a = g + i * 2.1; hoop(k, BODY, x, y, z, sin(a), cos(a * 0.7), sin(a * 1.3 + 1), 0.1 + 0.13 * t + i * 0.04, i ? M.main : M.deep, 0.95); }
  k.pen.sprite(GLOW, 'dot', x, y, z, 0.5 * t, 0.5 * t, 0, M.main, 0.9); gather(k, x, y, z, M, t, 0.75);
}

/** The lift: a ribbon from the hand to the body, two hoops round it, and dust drawn up under it. `age` since it was caught. */
export function lift(k: FxKit, hx: number, hy: number, hz: number, x: number, y: number, z: number, gy: number, r: number, age: number): void {
  const P = k.pen, p = k.pts, n = 14, on = outCubic(age * 5), t = k.reduced ? 0 : k.now;
  for (let c = 0; c < 3; c++) { for (let i = 0; i < n; i++) { const u = i / (n - 1), w = sin(u * Math.PI) * (c ? 0.2 : 0.05), g = u * 7 - t * 9 + c * Math.PI; p[i * 3] = hx + (x - hx) * u + cos(g) * w; p[i * 3 + 1] = hy + (y - hy) * u + sin(u * Math.PI) * 0.22 + sin(g) * w; p[i * 3 + 2] = hz + (z - hz) * u + cos(g + 1) * w; } P.ribbon(BODY, 'line', p, n, c ? 0.07 : 0.2, c ? 0.07 : 0.3, c ? M.main : M.deep, on * (c ? 0.95 : 0.6), M.main, on * 0.9); if (!c) P.ribbon(GLOW, 'line', p, n, 0.09, 0.14, M.core, on * 0.8, M.main, on * 0.8); }
  for (let i = 0; i < 2; i++) { const a = t * (i ? -2.2 : 2.8), q = r * (1.15 + i * 0.16); hoop(k, BODY, x, y, z, 0.35 * cos(a), 1, 0.35 * sin(a), q, i ? M.main : M.deep, on); hoop(k, GLOW, x, y, z, 0.35 * cos(a), 1, 0.35 * sin(a), q * 0.98, M.main, on * 0.6); }
  hoop(k, BODY, x, gy + 0.03, z, 0, 1, 0, r * 0.9, M.deep, on * 0.7); for (let i = 0; i < k.n(7); i++) { const u = (t * 0.7 + i / 7) % 1, a = i * 2.4; P.sprite(BODY, 'chip', x + cos(a) * r * 0.8, gy + u * Math.max(0.4, y - gy), z + sin(a) * r * 0.8, 0.13, 0.13, Math.PI / 2, i % 2 ? M.main : M.deep, sin(u * Math.PI) * on); }
}
export const LIFT_THROW: FxDef = { life: 0.45, air(k, f, u) { const a = 1 - u; for (let i = 0; i < 3; i++) { const d = i * 0.55 + u * 1.4; hoop(k, BODY, f.x + f.dx * d, f.y, f.z + f.dz * d, f.dx, 0, f.dz, f.r * (0.6 + i * 0.22) * (0.7 + 0.5 * u), i % 2 ? M.main : M.deep, a); hoop(k, GLOW, f.x + f.dx * d, f.y, f.z + f.dz * d, f.dx, 0, f.dz, f.r * (0.56 + i * 0.22) * (0.7 + 0.5 * u), M.core, a * 0.6); } } };

/** Stillness: a clock laid on the ground whose hand creeps, and motes that hang in the air and do not fall. `on` 0..1. */
export function still(k: FxKit, x: number, gy: number, z: number, on: number, age: number): void {
  const P = k.pen, r = 3.1 * outCubic(on), a = k.reduced ? 0.2 : age * 0.35; P.flat(BODY, 'dial', x, gy + 0.024, z, r * 2, 0, M.deep, 0.85 * on); P.flat(GLOW, 'dial', x, gy + 0.025, z, r * 2, 0, M.main, 0.6 * on);
  P.stroke(BODY, 'chip', x, gy + 0.03, z, x + sin(a) * r * 0.8, gy + 0.03, z + cos(a) * r * 0.8, 0.3, 0.3, M.core, 0.95 * on); P.stroke(BODY, 'chip', x, gy + 0.03, z, x + sin(a / 12) * r * 0.5, gy + 0.03, z + cos(a / 12) * r * 0.5, 0.34, 0.34, M.main, 0.95 * on);
  for (let i = 0; i < k.n(16); i++) { const th = h01(4, i) * TAU, d = 1.2 + h01(4, i + 20) * 3, y = gy + 0.4 + h01(4, i + 40) * 2.2; P.sprite(BODY, 'mote', x + cos(th) * d, y, z + sin(th) * d, 0.08, 0.08, 0, i % 2 ? M.core : M.main, on); hoop(k, BODY, x + cos(th) * d, y, z + sin(th) * d, 0, 1, 0, 0.1, M.main, on * 0.5); }
}
export const STILL_IN: FxDef = { life: 0.5, air(k, f, u) { const q = f.r * outCubic(u); hoop(k, BODY, f.x, f.gy + 0.9, f.z, 0, 1, 0, q, M.main, 1 - u); hoop(k, GLOW, f.x, f.gy + 0.9, f.z, 0, 1, 0, q * 0.97, M.main, 0.45 * (1 - u)); } };
export const STILL_OUT: FxDef = { life: 0.4, air(k, f, u) { const q = f.r * (1 - outCubic(u)); hoop(k, BODY, f.x, f.gy + 0.9, f.z, 0, 1, 0, q, M.main, 1 - u); hoop(k, GLOW, f.x, f.gy + 0.9, f.z, 0, 1, 0, q, M.main, (1 - u) * 0.45); } };

/** The plates of the ward: rows round a dome, each facing out. */
const PLATES: readonly (readonly [number, number, number])[] = (() => { const o: [number, number, number][] = []; for (const [n, e, s] of [[8, 0.1, 0], [7, 0.62, 0.4], [4, 1.12, 0.2]] as const) for (let i = 0; i < n; i++) { const th = (i + s) / n * TAU; o.push([cos(th) * cos(e), sin(e), sin(th) * cos(e)]); } return o; })();
/** `share`: how much of it is left; a worn ward has holes. `up` 0..1 as it closes. (sx, sz, sa): where it was struck, and how lately (1 = now). */
export function ward(k: FxKit, x: number, gy: number, z: number, r: number, h: number, share: number, up: number, sx: number, sz: number, sa: number): void {
  const P = k.pen, F = P.F, left = Math.ceil(PLATES.length * (0.35 + 0.65 * share)); hoop(k, BODY, x, gy + 0.03, z, 0, 1, 0, r * 1.02, M.deep, 0.8 * up); hoop(k, GLOW, x, gy + 0.031, z, 0, 1, 0, r * 1.02, M.main, 0.6 * up);
  for (let i = 0; i < PLATES.length; i++) {
    const [nx, ny, nz] = PLATES[i]; if ((i * 7) % PLATES.length >= left) continue; const edge = 1 - Math.abs(nx * F[0] + ny * F[1] + nz * F[2]), hit = sa * Math.max(0, nx * sx + nz * sz), w = clamp01(up * 2.4 - (ny * 0.9 + 0.1)), s = r * 0.42 * (0.4 + 0.6 * w);
    const px = x + nx * r, py = gy + h * 0.42 + ny * h * 0.62, pz = z + nz * r, m = Math.hypot(nx, nz) || 1, tx = -nz / m, tz = nx / m, ux = -nx * ny / m, uy = m, uz = -nz * ny / m, a = (0.24 + 0.62 * edge * edge + hit) * w;
    P.plane(BODY, 'hex', px, py, pz, tx * s, 0, tz * s, ux * s, uy * s, uz * s, hit > 0.3 ? M.core : M.main, a); P.plane(GLOW, 'hex', px, py, pz, tx * s, 0, tz * s, ux * s, uy * s, uz * s, M.main, a * 0.5 + hit * 0.7);
  }
}
/** The ward gives way: its plates fly apart, turning. */
export const WARD_POP: FxDef = { life: 0.6, air(k, f, u) { for (let i = 0; i < PLATES.length; i += k.phone ? 2 : 1) { const [nx, ny, nz] = PLATES[i], q = f.r * (1 + 1.3 * outCubic(u)), s = f.r * 0.36 * (1 - u * 0.5), g = u * 5 + i, x = f.x + nx * q, y = f.y + ny * q - u * u * 1.2, z = f.z + nz * q; k.pen.plane(BODY, 'hex', x, y, z, cos(g) * s, sin(g) * s * 0.4, sin(g) * s, -sin(g) * s * 0.4, s * 0.9, cos(g) * s * 0.3, i % 2 ? M.main : M.core, 1 - u); } } };

/** Insight: an open eye of two arcs over the brow, and a thin ring on the ground that says how long is left (`left` 0..1). */
export function insight(k: FxKit, x: number, y: number, z: number, gy: number, left: number, on: number): void {
  const P = k.pen, R = P.R, U = P.U, s = 0.34 * on, arc = (sg: number, c: RGB, w: number, l: 0 | 1, a: number): void => { const p = k.pts, n = 9; for (let i = 0; i < n; i++) { const u = i / (n - 1) * 2 - 1, v = (1 - u * u) * 0.42 * sg; p[i * 3] = x + (R[0] * u + U[0] * v) * s; p[i * 3 + 1] = y + (R[1] * u + U[1] * v) * s; p[i * 3 + 2] = z + (R[2] * u + U[2] * v) * s; } P.ribbon(l, 'line', p, n, w * 0.3, w * 0.3, c, a, c, a, w); };
  for (const sg of [1, -1]) { arc(sg, M.deep, 0.09, BODY, on); arc(sg, M.core, 0.045, BODY, on); arc(sg, M.main, 0.09, GLOW, on * 0.6); } P.sprite(BODY, 'orb', x, y, z, s * 0.5, s * 0.5, 0, M.deep, on); P.sprite(BODY, 'orb', x, y, z, s * 0.26, s * 0.26, 0, M.core, on);
  const n = k.phone ? 16 : 24; for (let i = 0; i < n; i++) { const a = i / n * TAU, lit = i / n < left; P.stroke(BODY, 'chip', x + sin(a) * 0.72, gy + 0.03, z + cos(a) * 0.72, x + sin(a) * 0.9, gy + 0.03, z + cos(a) * 0.9, 0.11, 0.11, lit ? M.main : M.deep, (lit ? 0.95 : 0.3) * on); }
}
export const INSIGHT_IN: FxDef = { life: 0.55, air(k, f, u) { for (let i = 0; i < 2; i++) { const v = clamp01(u * 1.25 - i * 0.2); if (v > 0) { hoop(k, BODY, f.x, f.y, f.z, 0, 1, 0, 0.3 + v * 1.8, i ? M.deep : M.main, 1 - v); hoop(k, GLOW, f.x, f.y, f.z, 0, 1, 0, 0.3 + v * 1.8, M.core, (1 - v) * 0.7); } } } };
