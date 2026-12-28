/**
 * EIGHT ELEMENTS, EIGHT SHAPES (lane/magic-fx). Each has four drawings, and every spell is made of them, so fire is always tongues and ice always blades,
 * whichever spell it is:
 *   head    the thing itself, in the hand while it is drawn in and then in flight (`up` = it stands in the hand, else it streams behind its way)
 *   tail    the line it leaves behind
 *   sprout  one eruption out of the ground (a cone is rows of them, a wave is rings of them)
 *   splash  where it lands, and the mark it leaves
 */
import type { Element } from '@/lib/babylon/adventure/contracts';
import { BODY, GLOW, type RGB } from './batch';
import type { Tile } from './atlas';
import { clamp01, h01, outCubic, swell, type Fx, type FxDef, type FxKit } from './kit';
import { FOE, LOOK, type Look } from './palette';

export interface ElementArt {
  head(k: FxKit, x: number, y: number, z: number, dx: number, dy: number, dz: number, s: number, age: number, seed: number, up: boolean): void;
  /** `n` points in k.pts, newest first. */
  tail(k: FxKit, n: number, s: number): void;
  /** What falls off it as it flies, once each step of the way. */
  shed(k: FxKit, x: number, y: number, z: number): void;
  sprout(k: FxKit, x: number, gy: number, z: number, dx: number, dz: number, u: number, s: number, seed: number): void;
  splash(k: FxKit, f: Fx, u: number): void;
  /** One piece of the wall a cone or a wave pushes in front of it, `w` metres wide and joined to its neighbours; `a` its strength, going the way (dx, dz). */
  front(k: FxKit, x: number, gy: number, z: number, dx: number, dz: number, w: number, h: number, a: number, i: number): void;
  readonly mark: Tile; readonly markSize: number; readonly markC: RGB; readonly markA: number; readonly markGlow: number;
}
const TAU = Math.PI * 2, { sin, cos } = Math;
/** Up, or streaming away from its way: the direction a flame leans. */
const lean = (up: boolean, d: number, u: number): number => (up ? u : -d);

/** A jagged line from A to B in `seg` steps, `kick` metres off the straight. */
export function bolt(k: FxKit, ax: number, ay: number, az: number, bx: number, by: number, bz: number, seg: number, kick: number, w: number, look: Look, a: number, seed: number): void {
  const j = k.jit(seed), p = k.pts, n = Math.min(12, (k.phone ? Math.min(seg, 4) : seg) + 1);
  for (let i = 0; i < n; i++) { const u = i / (n - 1), m = i === 0 || i === n - 1 ? 0 : kick; p[i * 3] = ax + (bx - ax) * u + (h01(j, i) - 0.5) * 2 * m; p[i * 3 + 1] = ay + (by - ay) * u + (h01(j, i + 31) - 0.5) * 2 * m; p[i * 3 + 2] = az + (bz - az) * u + (h01(j, i + 67) - 0.5) * 2 * m; }
  k.pen.ribbon(BODY, 'line', p, n, w * 2.6, w * 1.6, look.deep, a * 0.8, look.deep, a * 0.6); k.pen.ribbon(BODY, 'line', p, n, w * 1.5, w, look.main, a, look.main, a); k.pen.ribbon(GLOW, 'line', p, n, w * 0.9, w * 0.5, look.core, a, look.core, a);
}
/** A thin hoop round an axis (ax, ay, az), `r` metres. */
export function hoop(k: FxKit, l: 0 | 1, x: number, y: number, z: number, ax: number, ay: number, az: number, r: number, c: RGB, a: number, t: Tile = 'ring'): void {
  let px = Math.abs(ay) < 0.9 ? az : 1, py = 0, pz = Math.abs(ay) < 0.9 ? -ax : 0; const d = px * ax + py * ay + pz * az; px -= ax * d; py -= ay * d; pz -= az * d; const m = Math.hypot(px, py, pz) || 1, q = r * 1.25 / m; px *= q; py *= q; pz *= q;
  k.pen.plane(l, t, x, y, z, px, py, pz, ay * pz - az * py, az * px - ax * pz, ax * py - ay * px, c, a);
}
/** Slivers thrown out along a way (or all round), each on its own arc. */
function chips(k: FxKit, f: Fx, u: number, n: number, speed: number, g: number, w: number, len: number, body: RGB, hot: RGB | null, seed = 0): void {
  const t = u * f.life, a = 1 - u * u;
  for (let i = 0; i < n; i++) {
    const s = f.seed + seed, th = h01(s, i) * TAU, up = 0.25 + h01(s, i + 40) * 0.9, sp = speed * (0.5 + h01(s, i + 80) * 0.7), vx = cos(th) * sp + f.dx * speed * 0.5, vz = sin(th) * sp + f.dz * speed * 0.5, vy = up * sp + g * t;
    const x = f.x + vx * t, y = f.y + up * sp * t + g * t * t / 2, z = f.z + vz * t; if (y < f.gy) continue; const v = Math.hypot(vx, vy, vz) || 1, q = len / v;
    k.pen.stroke(BODY, 'chip', x - vx * q, y - vy * q, z - vz * q, x, y, z, w * 2, w * 2, body, a); if (hot) k.pen.stroke(GLOW, 'chip', x - vx * q * 0.7, y - vy * q * 0.7, z - vz * q * 0.7, x, y, z, w, w, hot, a);
  }
}

const FIRE: ElementArt = {
  head(k, x, y, z, dx, dy, dz, s, age, seed, up) {
    const L = LOOK.fire, P = k.pen, fx = lean(up, dx, 0), fy = lean(up, dy, 1), fz = lean(up, dz, 0), t = k.reduced ? 0 : age;
    for (const [q, c, w] of [[1.25, L.deep, 0.62], [1, L.main, 0.46]] as const) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + t * 3 + seed, l = s * q * (0.9 + 0.35 * sin(t * 17 + i * 2.1)), o = 0.5; P.stand(BODY, i % 2 ? 'flameA' : 'flameB', x + cos(a) * s * 0.12, y + sin(a) * s * 0.12, z + sin(a) * s * 0.12, (fx + cos(a) * o * 0.6) * l, (fy + sin(a) * o * 0.5) * l, (fz + sin(a + 1) * o * 0.6) * l, s * w * q, c, 0.92); }
    P.sprite(BODY, 'orb', x, y, z, s * 0.46, s * 0.46, 0, L.main, 1); P.stand(GLOW, 'flameA', x, y, z, fx * s * 0.8, fy * s * 0.8, fz * s * 0.8, s * 0.32, L.core, 0.9); P.sprite(GLOW, 'dot', x, y, z, s * 0.75, s * 0.75, 0, L.core, 0.9);
  },
  tail(k, n, s) { const L = LOOK.fire; k.pen.ribbon(BODY, 'energy', k.pts, n, s * 0.75, s * 0.15, L.main, 0.95, L.deep, 0.1); k.pen.ribbon(GLOW, 'energy', k.pts, n, s * 0.32, 0.02, L.core, 0.8, L.main, 0); },
  shed(k, x, y, z) { const r = Math.random; k.bit(BODY, r() < 0.5 ? 'flameA' : 'flameB', x, y, z, (r() - 0.5) * 0.6, 0.6 + r() * 0.6, (r() - 0.5) * 0.6, 0.6, 0.35, 0.4, 0.1, LOOK.fire.main, 0.8); k.bit(GLOW, 'mote', x, y, z, (r() - 0.5) * 1.4, r() * 1.4, (r() - 0.5) * 1.4, -1, 0.6, 0.07, 0.03, LOOK.fire.main); },
  sprout(k, x, gy, z, dx, dz, u, s, seed) {
    const L = LOOK.fire, P = k.pen, a = swell(u, 0.25), h = s * (0.5 + 1.1 * outCubic(u * 1.6)); if (a <= 0) return;
    for (let i = 0; i < 3; i++) { const o = (i - 1) * s * 0.24, b = h * (i === 1 ? 1 : 0.62) * (0.9 + 0.16 * sin(k.now * 16 + seed + i * 2)); P.stand(BODY, i % 2 ? 'flameA' : 'flameB', x - dz * o, gy, z + dx * o, dx * b * 0.3, b, dz * b * 0.3, s * (i === 1 ? 0.7 : 0.5), i === 1 ? L.main : L.deep, a * 0.95); }
    P.stand(GLOW, 'flameA', x, gy, z, dx * h * 0.2, h * 0.62, dz * h * 0.2, s * 0.32, L.core, a * 0.85);
  },
  splash(k, f, u) {
    const L = LOOK.fire, P = k.pen, r = f.r, a = clamp01(1.25 - u * 1.6), n = k.n(9);
    if (u > 0.12) for (let i = 0; i < k.n(6); i++) { const th = h01(f.seed, i + 9) * TAU, v = clamp01((u - 0.12) / 0.88), q = r * (0.3 + v * 0.75); P.sprite(BODY, i % 2 ? 'smokeA' : 'smokeB', f.x + cos(th) * q * 0.7, f.y + v * 1.3 * r + h01(f.seed, i) * 0.3, f.z + sin(th) * q * 0.7, r * (0.5 + v * 0.6), r * (0.5 + v * 0.6), th, SOOT, 0.42 * swell(v, 0.2)); }
    for (let i = 0; i < n; i++) { const th = i / n * TAU + f.seed, e = h01(f.seed, i) * 0.4 + 0.75, q = outCubic(u * 2.2) * r * e, l = q * 0.95 * (1 - u * 0.45); P.stand(BODY, i % 2 ? 'flameA' : 'flameB', f.x + cos(th) * q * 0.25, f.y - 0.1, f.z + sin(th) * q * 0.25, cos(th) * l * 0.85, l * (0.4 + e * 0.6), sin(th) * l * 0.85, r * 0.55, i % 3 ? L.main : L.deep, a); }
    P.stand(GLOW, 'flameB', f.x, f.y - 0.2 * r, f.z, 0, r * (0.8 + u), 0, r * 0.6, L.core, clamp01(1 - u * 2.4)); P.sprite(GLOW, 'dot', f.x, f.y, f.z, r * 1.7, r * 1.7, 0, L.main, clamp01(0.8 - u * 2.6));
    chips(k, f, u, k.n(12), 3.4, -5, 0.035, 0.14, L.main, L.core);
  },
  front(k, x, gy, z, dx, dz, w, h, a, i) { const L = LOOK.fire, P = k.pen, b = h * (1 + 0.22 * sin(k.now * 15 + i * 2.3)), t = i % 2 ? 'flameA' : 'flameB'; if (!k.phone) P.stand(BODY, t, x - dx * 0.2, gy, z - dz * 0.2, dx * b * 0.05, b * 1.3, dz * b * 0.05, w * 1.9, L.deep, a * 0.9); P.stand(BODY, i % 2 ? 'flameB' : 'flameA', x, gy, z, dx * b * 0.1, b, dz * b * 0.1, w * 1.6, L.main, a); P.stand(GLOW, t, x, gy, z, dx * b * 0.1, b * 0.5, dz * b * 0.1, w * 0.8, L.main, a * 0.5); },
  mark: 'scorch', markSize: 2.2, markC: [0.09, 0.05, 0.04], markA: 0.62, markGlow: 0.5,
};
const SOOT: RGB = [0.2, 0.15, 0.14], FOAM: RGB = [0.93, 0.99, 1], DUST: RGB = [0.74, 0.6, 0.42];

const WATER: ElementArt = {
  head(k, x, y, z, dx, dy, dz, s, age, seed) {
    const L = LOOK.water, P = k.pen, t = k.reduced ? 0 : age, w = 1 + 0.06 * sin(t * 13);
    P.sprite(BODY, 'orb', x, y, z, s * 0.78 * w, s * 0.78 / w, 0, L.deep, 0.95); P.sprite(BODY, 'orb', x + P.U[0] * s * 0.05, y + P.U[1] * s * 0.05, z + P.U[2] * s * 0.05, s * 0.62 * w, s * 0.6 / w, 0, L.main, 0.95);
    for (let c = 0; c < 2; c++) { const p = k.pts, n = 11; for (let i = 0; i < n; i++) { const g = i / (n - 1) * 4.2 + c * Math.PI + t * 9 + seed, r = s * 0.5; let px = Math.abs(dy) < 0.9 ? -dz : 1, pz = Math.abs(dy) < 0.9 ? dx : 0; const m = Math.hypot(px, pz) || 1; px /= m; pz /= m; const b = (i / (n - 1) - 0.35) * -s * 0.9; p[i * 3] = x + dx * b + px * cos(g) * r; p[i * 3 + 1] = y + dy * b + sin(g) * r; p[i * 3 + 2] = z + dz * b + pz * cos(g) * r; } P.ribbon(BODY, 'foam', p, n, s * 0.34, s * 0.1, FOAM, 0.95, L.main, 0.3); }
    P.sprite(GLOW, 'dot', x - P.R[0] * s * 0.14 + P.U[0] * s * 0.16, y + P.U[1] * s * 0.16, z - P.R[2] * s * 0.14 + P.U[2] * s * 0.16, s * 0.22, s * 0.16, 0.5, L.core, 0.9);
  },
  tail(k, n, s) { const L = LOOK.water; k.pen.ribbon(BODY, 'foam', k.pts, n, s * 0.7, s * 0.3, L.main, 0.9, L.deep, 0.05); k.pen.ribbon(BODY, 'line', k.pts, n, s * 0.16, 0.02, FOAM, 0.8, FOAM, 0); },
  shed(k, x, y, z) { const r = Math.random; for (let i = 0; i < 2; i++) k.bit(BODY, 'drop', x, y, z, (r() - 0.5) * 1.6, r() * 1.2, (r() - 0.5) * 1.6, -7, 0.45, 0.13, 0.08, i ? LOOK.water.main : FOAM); },
  sprout(k, x, gy, z, dx, dz, u, s, seed) {   // a wave's lip: a curling petal with foam on its edge
    const L = LOOK.water, P = k.pen, a = swell(u, 0.3), h = s * 1.15 * sin(clamp01(u * 1.15) * Math.PI); if (a <= 0) return;
    for (let i = -1; i <= 1; i++) { const o = i * s * 0.34, b = h * (i ? 0.72 : 1); P.stand(BODY, 'petal', x - dz * o, gy, z + dx * o, dx * b * 0.55, b, dz * b * 0.55, s * 0.55, i ? L.deep : L.main, a * 0.92); P.sprite(BODY, 'smokeB', x - dz * o + dx * b * 0.55, gy + b, z + dx * o + dz * b * 0.55, s * 0.36, s * 0.26, seed + i, FOAM, a * 0.9); }
  },
  splash(k, f, u) {
    const L = LOOK.water, P = k.pen, r = f.r, n = k.phone ? 7 : 10, h = r * 0.95 * sin(clamp01(u * 1.25) * Math.PI), q = r * (0.3 + 0.6 * outCubic(u * 1.5)), a = clamp01(1.3 - u * 1.4);
    for (let i = 0; i < n; i++) { const th = i / n * TAU + f.seed, c = cos(th), s = sin(th), b = h * (0.75 + 0.45 * h01(f.seed, i)); P.stand(BODY, 'petal', f.x + c * q * 0.55, f.y - 0.25 * r, f.z + s * q * 0.55, c * b * 0.55, b, s * b * 0.55, r * 0.42, i % 2 ? L.main : L.deep, a * 0.9); P.sprite(BODY, 'drop', f.x + c * (q * 0.55 + b * 0.6), f.y - 0.25 * r + b * 1.12, f.z + s * (q * 0.55 + b * 0.6), r * 0.13, r * 0.19, 0, FOAM, a); }
    for (let i = 0; i < k.n(12); i++) { const t = u * f.life, th = h01(f.seed, i + 5) * TAU, sp = 1.4 + h01(f.seed, i + 50) * 2, y = f.y + (2 + h01(f.seed, i + 70) * 2.4) * t - 5 * t * t; if (y > f.gy) P.sprite(BODY, 'drop', f.x + cos(th) * sp * t, y, f.z + sin(th) * sp * t, 0.1, 0.15, 0, i % 3 ? L.main : FOAM, 1 - u); }
    P.sprite(BODY, 'smokeA', f.x, f.y, f.z, r * (0.8 + u), r * (0.7 + u * 0.7), f.seed, FOAM, 0.75 * clamp01(1 - u * 2)); P.sprite(GLOW, 'dot', f.x, f.y, f.z, r * 1.2, r * 1.2, 0, L.main, clamp01(0.55 - u * 2));
  },
  front(k, x, gy, z, dx, dz, w, h, a, i) {   // a breaker: a leaning wall of water and the foam along its lip
    const L = LOOK.water, P = k.pen, b = h * (1.05 + 0.14 * sin(i * 1.7 + k.now * 6)), X = dx * b * 0.22, Z = dz * b * 0.22; if (!k.phone) P.stand(BODY, 'petal', x - dx * 0.25, gy, z - dz * 0.25, X * 0.6, b * 1.05, Z * 0.6, w * 2, L.deep, a * 0.9); P.stand(BODY, 'petal', x, gy, z, X, b * 0.85, Z, w * 1.9, L.main, a * 0.95);
    P.sprite(BODY, 'smokeB', x + X, gy + b * 0.84, z + Z, w * 1.5, h * 0.32, 0, FOAM, a); if (!k.phone) P.sprite(BODY, 'smokeA', x + dx * 0.2, gy + 0.1, z + dz * 0.2, w * 1.5, h * 0.26, 0, FOAM, a * 0.8);
  },
  mark: 'ripple', markSize: 2.6, markC: LOOK.water.main, markA: 0.7, markGlow: 0.25,
};

const EARTH: ElementArt = {
  head(k, x, y, z, dx, dy, dz, s, age, seed) {
    const L = LOOK.earth, P = k.pen, t = k.reduced ? 0 : age;
    P.sprite(BODY, 'smokeA', x - dx * s * 0.4, y - dy * s * 0.4, z - dz * s * 0.4, s * 1.1, s * 1.1, t, DUST, 0.4);
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + t * 5 + seed, r = s * 0.62; P.rock(x + cos(a) * r, y + sin(a * 2) * r * 0.35, z + sin(a) * r, s * 0.2, a * 2, t * 6 + i, i + 2, L.main, 1); }
    P.rock(x, y, z, s * 0.72, t * 5 + seed, t * 3.4, 1, L.main, 1); P.sprite(GLOW, 'dot', x, y, z, s * 0.9, s * 0.9, 0, L.main, 0.18);
  },
  tail(k, n, s) { k.pen.ribbon(BODY, 'energy', k.pts, n, s * 0.8, s * 0.4, DUST, 0.7, DUST, 0); },
  shed(k, x, y, z) { const r = Math.random; k.bit(BODY, 'smokeA', x, y, z, (r() - 0.5) * 0.5, 0.2, (r() - 0.5) * 0.5, 0, 0.5, 0.35, 0.7, DUST, 0.55, 1); k.bit(BODY, 'leaf', x, y, z, (r() - 0.5) * 2, r(), (r() - 0.5) * 2, -8, 0.5, 0.1, 0.08, LOOK.earth.deep, 1, 9); },
  sprout(k, x, gy, z, dx, dz, u, s, seed) {   // three splinters of rock shoved up out of the ground, and back
    const L = LOOK.earth, up = outCubic(u * 4) * (u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1); if (up <= 0) return;
    for (let i = 0; i < 3; i++) { const o = (i - 1) * s * 0.3, h = s * (i === 1 ? 1.25 : 0.75) * up * (0.8 + 0.4 * h01(seed, i)); k.pen.shard(x - dz * o, gy - s * 0.12, z + dx * o, dx * h * 0.35 + (h01(seed, i + 5) - 0.5) * h * 0.4, h, dz * h * 0.35 + (h01(seed, i + 8) - 0.5) * h * 0.4, s * (i === 1 ? 0.52 : 0.36), seed + i, i === 1 ? L.main : L.deep, 1, 0.22); }
    if (u < 0.6) k.pen.sprite(BODY, 'smokeB', x, gy + s * 0.15, z, s * (0.7 + u), s * (0.4 + u * 0.5), seed, DUST, 0.6 * (1 - u / 0.6));
  },
  splash(k, f, u) {
    const L = LOOK.earth, P = k.pen, r = f.r, t = u * f.life, n = k.n(5);
    for (let i = 0; i < n; i++) { const th = i / n * TAU + f.seed; EARTH.sprout(k, f.x + cos(th) * r * 0.55, f.gy, f.z + sin(th) * r * 0.55, cos(th), sin(th), u, r * 0.62, f.seed + i); }
    for (let i = 0; i < k.n(9); i++) { const th = h01(f.seed, i) * TAU, sp = 1.6 + h01(f.seed, i + 20) * 2.4, y = f.y + (2.2 + h01(f.seed, i + 60) * 2) * t - 6 * t * t; if (y > f.gy) P.rock(f.x + cos(th) * sp * t, y, f.z + sin(th) * sp * t, r * (0.1 + 0.14 * h01(f.seed, i + 9)), t * 8 + i, t * 6, i, i % 2 ? L.main : L.deep, 1); }
    for (let i = 0; i < k.n(6); i++) { const th = i * 1.1 + f.seed, q = r * (0.3 + 0.8 * outCubic(u * 1.6)); P.sprite(BODY, i % 2 ? 'smokeA' : 'smokeB', f.x + cos(th) * q, f.gy + 0.3 * r + u * 0.4, f.z + sin(th) * q, r * (0.6 + u * 0.6), r * (0.5 + u * 0.5), th, DUST, 0.55 * clamp01(1 - u * 1.2)); }
    P.sprite(BODY, 'burst', f.x, f.y, f.z, r * 1.4, r * 1.4, f.seed, L.core, clamp01(1 - u * 6)); P.sprite(GLOW, 'burst', f.x, f.y, f.z, r * 1.1, r * 1.1, f.seed, L.main, clamp01(0.9 - u * 5));
  },
  front(k, x, gy, z, dx, dz, w, h, a, i) { const P = k.pen; P.sprite(BODY, i % 2 ? 'smokeA' : 'smokeB', x, gy + h * 0.28, z, w * 2, h * 0.95, 0, DUST, a * 0.85); P.rock(x + dx * 0.15, gy + h * (0.25 + 0.3 * h01(i, 2)), z + dz * 0.15, 0.2 + 0.16 * h01(i, 1), k.now * 7 + i, k.now * 5, i % 7, i % 2 ? LOOK.earth.main : LOOK.earth.deep, a > 0.25 ? 1 : a * 4); },
  mark: 'crack', markSize: 2.8, markC: [0.16, 0.1, 0.06], markA: 0.9, markGlow: 0.3,
};

const WIND: ElementArt = {
  head(k, x, y, z, dx, dy, dz, s, age, seed) {
    const L = LOOK.wind, P = k.pen, t = k.reduced ? 0 : age;
    // three blades turning about its way
    let px = Math.abs(dy) < 0.9 ? -dz : 1, pz = Math.abs(dy) < 0.9 ? dx : 0; const m = Math.hypot(px, pz) || 1; px /= m; pz /= m; const ux = dy * pz, uy = dz * px - dx * pz, uz = -dy * px;
    for (let i = 0; i < 3; i++) { const g = t * 14 + i * TAU / 3 + seed, c = cos(g), n = sin(g), h = s * 0.62, rx = (px * c + ux * n) * h, ry = uy * n * h, rz = (pz * c + uz * n) * h, b = -i * s * 0.16; P.plane(BODY, 'crescent', x + dx * b, y + dy * b, z + dz * b, rx, ry, rz, dx * h * 0.8, dy * h * 0.8, dz * h * 0.8, i ? L.main : L.deep, 0.9); P.plane(GLOW, 'crescent', x + dx * b, y + dy * b, z + dz * b, rx * 0.8, ry * 0.8, rz * 0.8, dx * h * 0.66, dy * h * 0.66, dz * h * 0.66, L.core, 0.6); }
  },
  tail(k, n, s) { // two threads winding round the way it came
    const L = LOOK.wind, p = k.pts; for (let c = 0; c < 2; c++) { for (let i = 0; i < n; i++) { const g = i * 1.1 + k.now * 10, r = s * 0.24 * (c ? 1 : -1) * (c ? 2 : 1); p[i * 3 + 1] += sin(g) * r; p[i * 3] += cos(g) * r * 0.7; } k.pen.ribbon(BODY, 'line', p, n, s * 0.16, 0.02, c ? L.main : L.core, 0.95, L.main, 0); }
  },
  shed(k, x, y, z) { const r = Math.random; if (r() < 0.6) k.bit(BODY, 'leaf', x, y, z, (r() - 0.5) * 2.4, r() * 1.2, (r() - 0.5) * 2.4, -1.5, 0.6, 0.14, 0.1, LOOK.wind.main, 1, 8); },
  sprout(k, x, gy, z, _dx, _dz, u, s, seed) {   // a small whirl: rings of blades, wider as they climb
    const L = LOOK.wind, P = k.pen, a = swell(u, 0.2); if (a <= 0) return;
    for (let i = 0; i < 4; i++) { const v = i / 3, r = s * (0.22 + 0.4 * v), y = gy + s * (0.12 + v * 1.1) * outCubic(u * 3), g = k.now * 13 + i * 1.7 + seed; P.plane(BODY, 'crescent', x + cos(g) * r * 0.2, y, z + sin(g) * r * 0.2, cos(g) * r, 0.05 * s, sin(g) * r, -sin(g) * r, 0.02, cos(g) * r, i % 2 ? L.main : L.deep, a * 0.9); P.plane(GLOW, 'crescent', x, y, z, cos(g) * r, 0.05 * s, sin(g) * r, -sin(g) * r, 0, cos(g) * r, L.core, a * 0.45); }
  },
  splash(k, f, u) {
    const L = LOOK.wind, P = k.pen, r = f.r, a = clamp01(1.2 - u * 1.3), q = r * (0.4 + 0.95 * outCubic(u * 1.4));
    for (let i = 0; i < 3; i++) { const g = i * 1.75 + f.seed + u * (4.5 - i), s = r * (0.95 + i * 0.42 + 1.3 * outCubic(u)), o = r * (0.3 - i * 0.22); for (const [w, c, l, b] of [[1, L.deep, BODY, 1], [0.92, L.main, BODY, 1], [0.8, L.core, GLOW, 0.55]] as const) P.sprite(l, 'crescent', f.x - P.R[0] * sin(g) * o + P.U[0] * cos(g) * o, f.y - P.R[1] * sin(g) * o + P.U[1] * cos(g) * o, f.z - P.R[2] * sin(g) * o + P.U[2] * cos(g) * o, s * w, s * w, g, c, a * b); }
    for (let i = 0; i < 5; i++) { const th = i / 5 * TAU + f.seed + u * 2.4, c = cos(th), s = sin(th), tilt = (h01(f.seed, i) - 0.5) * 1.1; P.plane(BODY, 'crescent', f.x + c * q * 0.55, f.y + (h01(f.seed, i + 3) - 0.4) * r * 0.7, f.z + s * q * 0.55, -s * q * 0.5, tilt * q * 0.3, c * q * 0.5, c * q * 0.45, 0.1, s * q * 0.45, i % 2 ? L.main : L.deep, a); P.plane(GLOW, 'crescent', f.x + c * q * 0.55, f.y + (h01(f.seed, i + 3) - 0.4) * r * 0.7, f.z + s * q * 0.55, -s * q * 0.4, tilt * q * 0.24, c * q * 0.4, c * q * 0.36, 0.08, s * q * 0.36, L.core, a * 0.6); }
    for (let i = 0; i < k.n(10); i++) { const th = h01(f.seed, i) * TAU + u * 5, d = r * (0.3 + 1.1 * u) * (0.5 + h01(f.seed, i + 8)); P.sprite(BODY, 'leaf', f.x + cos(th) * d, f.y - 0.3 + u * (0.5 + h01(f.seed, i + 4) * 1.5), f.z + sin(th) * d, 0.16, 0.13, th * 3, i % 3 ? L.main : L.core, a); }
  },
  front(k, x, gy, z, dx, dz, w, h, a, i) {   // long blades of air running round the ring, one over another
    const L = LOOK.wind, P = k.pen, y = gy + h * (0.25 + 0.6 * h01(i, 3)), q = w * 1.5, X = -dz * q, Z = dx * q; P.plane(BODY, 'crescent', x, y, z, X, 0.12, Z, dx * 0.55, 0.3, dz * 0.55, L.deep, a * 0.95); P.plane(BODY, 'crescent', x + dx * 0.1, y + 0.02, z + dz * 0.1, X * 0.86, 0.1, Z * 0.86, dx * 0.45, 0.24, dz * 0.45, L.main, a); P.plane(GLOW, 'crescent', x + dx * 0.12, y + 0.02, z + dz * 0.12, X * 0.7, 0.08, Z * 0.7, dx * 0.34, 0.18, dz * 0.34, L.core, a * 0.5);
  },
  mark: 'swirl', markSize: 3, markC: LOOK.wind.core, markA: 0.75, markGlow: 0.2,
};

const LIGHTNING: ElementArt = {
  head(k, x, y, z, dx, dy, dz, s, age, seed, up) {
    const L = LOOK.lightning, P = k.pen, j = k.jit(seed);
    for (let i = 0; i < 4; i++) { const a = h01(j, i) * TAU, b = (h01(j, i + 9) - 0.5) * 2, r = s * (up ? 0.62 : 0.5), w = up ? 0 : 0.55; bolt(k, x, y, z, x + cos(a) * r - dx * r * w, y + b * r, z + sin(a) * r - dz * r * w, 3, s * 0.11, s * 0.07, L, 1, seed + i * 3); }
    P.sprite(BODY, 'orb', x, y, z, s * 0.34, s * 0.34, 0, L.main, 1); P.sprite(GLOW, 'star', x, y, z, s * 1.25, s * 1.25, j, L.core, 0.95); void age;
  },
  tail(k, n, s) {   // one jagged stroke from where it was let go to where it is: it kinks at every point it passed
    const L = LOOK.lightning, p = k.pts, j = k.jit(3); for (let i = 1; i < n; i++) { const m = s * 0.34 * (i === n - 1 ? 0.3 : 1); p[i * 3] += (h01(j, i) - 0.5) * m; p[i * 3 + 1] += (h01(j, i + 20) - 0.5) * m; p[i * 3 + 2] += (h01(j, i + 40) - 0.5) * m; }
    k.pen.ribbon(BODY, 'line', p, n, s * 0.42, s * 0.2, L.deep, 0.85, L.deep, 0.3); k.pen.ribbon(BODY, 'line', p, n, s * 0.24, s * 0.1, L.main, 1, L.main, 0.5); k.pen.ribbon(GLOW, 'line', p, n, s * 0.13, s * 0.03, L.core, 1, L.core, 0.4);
  },
  shed(k, x, y, z) { const r = Math.random; k.bit(GLOW, 'star', x, y, z, (r() - 0.5) * 2, (r() - 0.3) * 2, (r() - 0.5) * 2, -3, 0.3, 0.2, 0.05, LOOK.lightning.main); },
  sprout(k, x, gy, z, dx, dz, u, s, seed) {   // it comes down from above
    const L = LOOK.lightning, a = u < 0.75 ? 1 : (1 - u) / 0.25; if (u <= 0 || a <= 0) return; const top = s * 2.4;
    bolt(k, x + (h01(seed, 1) - 0.5) * s, gy + top, z + (h01(seed, 2) - 0.5) * s, x, gy, z, 6, s * 0.2, s * 0.085, L, a, seed); bolt(k, x, gy + s * 0.9, z, x + dx * s * 0.6 + (h01(seed, 4) - 0.5) * s, gy + 0.04, z + dz * s * 0.6 + (h01(seed, 5) - 0.5) * s, 4, s * 0.12, s * 0.045, L, a, seed + 5);
    k.pen.sprite(GLOW, 'star', x, gy + 0.1, z, s * 0.9, s * 0.9, seed, L.core, a * 0.9);
  },
  splash(k, f, u) {
    const L = LOOK.lightning, P = k.pen, r = f.r, a = clamp01(1.4 - u * 1.5), n = k.n(7);
    if (u < 0.55) bolt(k, f.x + (h01(f.seed, 90) - 0.5), f.y + r * 2.6, f.z + (h01(f.seed, 91) - 0.5), f.x, f.y, f.z, 7, 0.22 * r, 0.11 * r, L, a, f.seed);
    for (let i = 0; i < n; i++) { const th = i / n * TAU + f.seed, q = r * (0.6 + 0.7 * h01(f.seed, i)) * outCubic(0.4 + u * 2.4), m = i % 2; bolt(k, f.x, m ? f.y : f.gy + 0.05, f.z, f.x + cos(th) * q, m ? f.y + (h01(f.seed, i + 7) - 0.4) * r : f.gy + 0.05, f.z + sin(th) * q, 5, 0.13 * r, 0.06 * r, L, a, f.seed + i); }
    P.sprite(BODY, 'burst', f.x, f.y, f.z, r * 1.2, r * 1.2, f.seed, L.main, clamp01(1 - u * 4)); P.sprite(GLOW, 'star', f.x, f.y, f.z, r * 2, r * 2, f.seed, L.core, clamp01(1 - u * 3)); chips(k, f, u, k.n(10), 4, -9, 0.03, 0.18, L.main, L.core);
  },
  front(k, x, gy, z, dx, dz, w, h, a, i) { const y = (o: number): number => gy + 0.15 + h * 0.5 * h01(i + o, 5); bolt(k, x + dz * w * 0.55, y(0), z - dx * w * 0.55, x - dz * w * 0.55, y(1), z + dx * w * 0.55, 3, 0.16, 0.07, LOOK.lightning, a, i); },
  mark: 'crack', markSize: 2.2, markC: [0.17, 0.12, 0.03], markA: 0.7, markGlow: 0.8,
};

const ICE: ElementArt = {
  head(k, x, y, z, dx, dy, dz, s, age, seed) {
    const L = LOOK.ice, P = k.pen, l = s * 1.75, t = k.reduced ? 0 : age;
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + t * 3 + seed, q = s * 0.3, px = -dz, pz = dx; P.shard(x + px * cos(a) * q - dx * l * 0.35, y + sin(a) * q, z + pz * cos(a) * q - dz * l * 0.35, dx * l * 0.5 + px * cos(a) * s * 0.16, dy * l * 0.5 + sin(a) * s * 0.16, dz * l * 0.5 + pz * cos(a) * s * 0.16, s * 0.16, a, L.deep, 1); }
    P.shard(x - dx * l * 0.45, y - dy * l * 0.45, z - dz * l * 0.45, dx * l, dy * l, dz * l, s * 0.42, t * 4 + seed, L.main, 1, 0.42); P.stroke(GLOW, 'line', x - dx * l * 0.3, y - dy * l * 0.3, z - dz * l * 0.3, x + dx * l * 0.5, y + dy * l * 0.5, z + dz * l * 0.5, s * 0.12, s * 0.05, L.core, 0.8); P.sprite(GLOW, 'dot', x, y, z, s * 1.1, s * 1.1, 0, L.deep, 0.35);
  },
  tail(k, n, s) { const L = LOOK.ice; k.pen.ribbon(BODY, 'line', k.pts, n, s * 0.34, s * 0.05, L.main, 0.75, L.deep, 0); k.pen.ribbon(GLOW, 'line', k.pts, n, s * 0.1, 0.01, L.core, 0.8, L.main, 0); },
  shed(k, x, y, z) { const r = Math.random; k.bit(BODY, 'flake', x, y, z, (r() - 0.5) * 0.9, r() * 0.3, (r() - 0.5) * 0.9, -0.8, 0.8, 0.17, 0.12, r() < 0.5 ? LOOK.ice.core : LOOK.ice.deep, 1, 2); },
  sprout(k, x, gy, z, dx, dz, u, s, seed) {   // a cluster of blades grown out of the ground, clean and pointed
    const L = LOOK.ice, up = outCubic(u * 5) * (u > 0.78 ? 1 - (u - 0.78) / 0.22 : 1); if (up <= 0) return;
    for (let i = 0; i < 4; i++) { const th = i * 1.9 + seed, h = s * (i ? 0.75 : 1.5) * up * (0.8 + 0.4 * h01(seed, i)); k.pen.shard(x + cos(th) * s * 0.16, gy - 0.05, z + sin(th) * s * 0.16, (dx * 0.3 + cos(th) * (i ? 0.5 : 0.08)) * h, h, (dz * 0.3 + sin(th) * (i ? 0.5 : 0.08)) * h, s * (i ? 0.2 : 0.3), th, i % 2 ? L.deep : L.main, 1, 0.3); }
  },
  splash(k, f, u) {
    const L = LOOK.ice, P = k.pen, r = f.r, up = outCubic(u * 6) * (u > 0.72 ? 1 - (u - 0.72) / 0.28 : 1), n = k.phone ? 8 : 12;
    for (let i = 0; i < n; i++) { const th = i / n * TAU + f.seed, e = (h01(f.seed, i) - 0.35) * 1.1, l = r * (0.65 + 0.55 * h01(f.seed, i + 3)) * up, c = cos(e); P.shard(f.x, f.y, f.z, cos(th) * c * l, sin(e) * l, sin(th) * c * l, r * 0.2, i, i % 3 ? L.main : L.deep, 1, 0.38); }
    for (let i = 0; i < k.n(4); i++) { const th = i / 4 * TAU + f.seed; ICE.sprout(k, f.x + cos(th) * r * 0.6, f.gy, f.z + sin(th) * r * 0.6, cos(th), sin(th), clamp01(u * 1.05), r * 0.45, f.seed + i); }
    for (let i = 0; i < k.n(9); i++) { const th = h01(f.seed, i + 5) * TAU, d = r * (0.4 + 1.1 * outCubic(u)); P.sprite(BODY, 'flake', f.x + cos(th) * d, f.y + (h01(f.seed, i) - 0.3) * r * 1.4 - u * 0.4, f.z + sin(th) * d, 0.2, 0.2, th + u * 2, i % 2 ? L.core : L.deep, 1 - u); }
    P.sprite(GLOW, 'star', f.x, f.y, f.z, r * 1.9, r * 1.9, 0.2, L.core, clamp01(1 - u * 5)); P.sprite(GLOW, 'dot', f.x, f.y, f.z, r * 1.5, r * 1.5, 0, L.deep, clamp01(0.6 - u * 1.6));
  },
  front(k, x, gy, z, dx, dz, w, h, a, i) { const P = k.pen; P.sprite(BODY, i % 2 ? 'smokeA' : 'smokeB', x, gy + h * 0.2, z, w * 1.9, h * 0.6, 0, LOOK.ice.core, a * 0.7); P.sprite(BODY, 'flake', x + dx * 0.2, gy + h * (0.4 + 0.5 * h01(i, 4)), z + dz * 0.2, 0.24, 0.24, k.reduced ? i : k.now * 2 + i, i % 2 ? LOOK.ice.core : LOOK.ice.deep, a); },
  mark: 'frost', markSize: 2.8, markC: [0.88, 0.97, 1], markA: 0.92, markGlow: 0.2,
};

const LIGHT: ElementArt = {
  head(k, x, y, z, dx, dy, dz, s, age, seed, up) {
    const L = LOOK.light, P = k.pen, l = s * (up ? 0.6 : 2.6), t = k.reduced ? 0 : age;
    P.stroke(BODY, 'line', x - dx * l, y - dy * l, z - dz * l, x + dx * s * 0.6, y + dy * s * 0.6, z + dz * s * 0.6, s * 0.18, s * 0.5, L.deep, 0.15, 0.95); P.stroke(BODY, 'line', x - dx * l * 0.8, y - dy * l * 0.8, z - dz * l * 0.8, x + dx * s * 0.55, y + dy * s * 0.55, z + dz * s * 0.55, s * 0.1, s * 0.3, L.core, 0.2, 1);
    for (let i = 0; i < 2; i++) hoop(k, BODY, x - dx * s * 0.5 * i, y - dy * s * 0.5 * i, z - dz * s * 0.5 * i, dx, dy, dz, s * (0.52 - i * 0.16 + 0.04 * sin(t * 12 + i)), L.deep, 0.95);
    P.sprite(BODY, 'rays', x, y, z, s * 1.5, s * 1.5, seed + t * 0.8, L.deep, 0.9); P.sprite(GLOW, 'rays', x, y, z, s * 1.7, s * 1.7, seed - t * 0.8, L.core, 0.9); P.sprite(GLOW, 'dot', x, y, z, s * 0.9, s * 0.9, 0, L.core, 1);
  },
  tail(k, n, s) { const L = LOOK.light; k.pen.ribbon(BODY, 'line', k.pts, n, s * 0.4, s * 0.1, L.deep, 0.9, L.deep, 0); k.pen.ribbon(GLOW, 'line', k.pts, n, s * 0.22, s * 0.03, L.core, 0.95, L.main, 0); },
  shed(k, x, y, z) { const r = Math.random; k.bit(BODY, 'star', x, y, z, (r() - 0.5) * 0.5, 0.3, (r() - 0.5) * 0.5, 0, 0.7, 0.26, 0.05, LOOK.light.deep, 1); },
  sprout(k, x, gy, z, _dx, _dz, u, s, seed) {   // a straight shaft of light standing on the ground
    const L = LOOK.light, P = k.pen, a = swell(u, 0.18), h = s * 2.7 * outCubic(u * 4), w = s * 0.42 * (1 - u * 0.6); if (a <= 0) return;
    P.stroke(BODY, 'line', x, gy, z, x, gy + h, z, w * 1.5, w * 0.8, L.deep, a * 0.8, 0); P.stroke(BODY, 'line', x, gy, z, x, gy + h, z, w * 0.8, w * 0.4, L.core, a, 0); P.stroke(GLOW, 'line', x, gy, z, x, gy + h * 0.9, z, w * 1.2, w * 0.5, L.main, a * 0.8, 0); P.flat(BODY, 'sigil', x, gy + 0.03, z, s * 1.1, seed + u, L.deep, a * 0.9);
  },
  splash(k, f, u) {
    const L = LOOK.light, P = k.pen, r = f.r, a = clamp01(1.3 - u * 1.4); LIGHT.sprout(k, f.x, f.gy, f.z, 0, 0, u, r * 1.25, f.seed);
    for (let i = 0; i < 12; i++) { const th = i / 12 * TAU, q0 = r * (0.25 + 0.9 * outCubic(u * 1.6)), q1 = q0 + r * (i % 2 ? 0.35 : 0.6) * (1 - u), c = cos(th), s = sin(th), X = P.R, U = P.U; P.stroke(BODY, 'chip', f.x + (X[0] * c + U[0] * s) * q0, f.y + (X[1] * c + U[1] * s) * q0, f.z + (X[2] * c + U[2] * s) * q0, f.x + (X[0] * c + U[0] * s) * q1, f.y + (X[1] * c + U[1] * s) * q1, f.z + (X[2] * c + U[2] * s) * q1, r * 0.13, r * 0.13, L.deep, a); }
    P.sprite(BODY, 'ring', f.x, f.y, f.z, r * (0.8 + 1.6 * outCubic(u)), r * (0.8 + 1.6 * outCubic(u)), 0, L.deep, a * 0.8); P.sprite(GLOW, 'rays', f.x, f.y, f.z, r * 2.3, r * 2.3, f.seed, L.core, clamp01(1 - u * 2.6));
    for (let i = 0; i < k.n(8); i++) P.sprite(BODY, 'star', f.x + (h01(f.seed, i) - 0.5) * r * 1.6, f.gy + 0.2 + (u * 1.9 + h01(f.seed, i + 7) * 0.8) * r, f.z + (h01(f.seed, i + 3) - 0.5) * r * 1.6, 0.26, 0.26, 0, L.deep, 1 - u);
  },
  front(k, x, gy, z, dx, dz, w, h, a, i) { const L = LOOK.light, P = k.pen, X = -dz * w * 0.62, Z = dx * w * 0.62; P.stroke(BODY, 'solid', x - X, gy + 0.05, z - Z, x + X, gy + 0.05, z + Z, 0.1, 0.1, L.deep, a); P.stroke(BODY, 'chip', x, gy, z, x + dx * 0.1, gy + h * (i % 2 ? 1.2 : 0.75), z + dz * 0.1, w * 0.7, w * 0.35, L.deep, a, a * 0.3); P.stroke(BODY, 'chip', x, gy, z, x + dx * 0.1, gy + h * (i % 2 ? 1 : 0.6), z + dz * 0.1, w * 0.36, w * 0.2, L.core, a, a * 0.4); },
  mark: 'sigil', markSize: 2.8, markC: LOOK.light.deep, markA: 0.9, markGlow: 0.6,
};

const SHADOW: ElementArt = {
  head(k, x, y, z, dx, dy, dz, s, age, seed, up) {
    const L = LOOK.shadow, P = k.pen, t = k.reduced ? 0 : age, fx = lean(up, dx, 0), fy = lean(up, dy, 1), fz = lean(up, dz, 0);
    for (let c = 0; c < 4; c++) { const p = k.pts, n = 8, a = c / 4 * TAU + t * 4 + seed; for (let i = 0; i < n; i++) { const u = i / (n - 1), r = s * 0.42 * sin(u * 2.6 + 0.4), g = a + u * 2.4 + sin(t * 9 + c + u * 4) * 0.4; p[i * 3] = x + fx * u * s * 1.3 + cos(g) * r; p[i * 3 + 1] = y + fy * u * s * 1.3 + sin(g) * r; p[i * 3 + 2] = z + fz * u * s * 1.3 + sin(g) * r; } P.ribbon(BODY, 'line', p, n, s * 0.34, 0.02, L.main, 0.9, L.main, 0.1); P.ribbon(BODY, 'line', p, n, s * 0.2, 0.01, L.deep, 1, L.deep, 0.4); }
    P.sprite(GLOW, 'dot', x, y, z, s * 1.35, s * 1.35, 0, L.main, 0.75); P.sprite(BODY, 'orb', x, y, z, s * 0.66, s * 0.66, 0, L.main, 1); P.sprite(BODY, 'orb', x, y, z, s * 0.54, s * 0.54, 0, L.deep, 1);
  },
  tail(k, n, s) { const L = LOOK.shadow; k.pen.ribbon(BODY, 'energy', k.pts, n, s * 0.95, s * 0.2, L.main, 0.75, L.main, 0); k.pen.ribbon(BODY, 'energy', k.pts, n, s * 0.6, s * 0.1, L.deep, 1, L.deep, 0.1); },
  shed(k, x, y, z) { const r = Math.random; k.bit(BODY, 'tendril', x, y, z, (r() - 0.5) * 0.7, 0.4 * r(), (r() - 0.5) * 0.7, 0, 0.55, 0.4, 0.15, r() < 0.5 ? LOOK.shadow.deep : LOOK.shadow.main, 0.95, 3); },
  sprout(k, x, gy, z, dx, dz, u, s, seed) {   // three feelers reaching up out of a dark pool and curling over
    const L = LOOK.shadow, P = k.pen, a = swell(u, 0.2), h = s * 1.5 * outCubic(u * 2.4) * (u > 0.7 ? 1 - (u - 0.7) : 1); if (a <= 0) return; P.flat(BODY, 'pool', x, gy + 0.025, z, s * 1.5, 0, L.deep, a);
    const m = k.phone ? 2 : 3; for (let c = 0; c < m; c++) { const p = k.pts, n = k.phone ? 6 : 8, th = c / m * TAU + seed; for (let i = 0; i < n; i++) { const v = i / (n - 1), w = sin(v * 2.8 + k.now * 5 + c) * s * 0.14; p[i * 3] = x + cos(th) * s * (0.22 - v * 0.1) + dx * v * v * h * 0.55 + w; p[i * 3 + 1] = gy + h * sin(v * 2) * (c ? 0.75 : 1); p[i * 3 + 2] = z + sin(th) * s * (0.22 - v * 0.1) + dz * v * v * h * 0.55 + w; } P.ribbon(BODY, 'line', p, n, s * 0.44, 0.05, L.main, a, L.main, a * 0.8); P.ribbon(BODY, 'line', p, n, s * 0.3, 0.02, L.deep, a, L.deep, a); }
  },
  splash(k, f, u) {
    const L = LOOK.shadow, P = k.pen, r = f.r, inn = clamp01(u / 0.3), a = clamp01(1.35 - u * 1.4);
    for (let c = 0; c < (k.phone ? 6 : 9); c++) { const p = k.pts, n = k.phone ? 5 : 7, th = c / 9 * TAU * (k.phone ? 1.5 : 1) + f.seed, out = u < 0.3 ? r * 1.5 * (1 - inn * 0.75) : r * (0.35 + 1.1 * outCubic((u - 0.3) / 0.7)); for (let i = 0; i < n; i++) { const v = i / (n - 1), g = th + v * 1.7 + u * 3, q = out * (0.25 + 0.75 * v); p[i * 3] = f.x + (P.R[0] * cos(g) + P.U[0] * sin(g)) * q; p[i * 3 + 1] = f.y + (P.R[1] * cos(g) + P.U[1] * sin(g)) * q; p[i * 3 + 2] = f.z + (P.R[2] * cos(g) + P.U[2] * sin(g)) * q; } P.ribbon(BODY, 'line', p, n, r * 0.3, 0.02, L.main, a, L.main, a * 0.5); P.ribbon(BODY, 'line', p, n, r * 0.17, 0.01, L.deep, a, L.deep, a); }
    const orb = r * (u < 0.3 ? 0.5 + inn * 0.45 : 0.95 * (1 - (u - 0.3) / 0.7)); P.sprite(GLOW, 'dot', f.x, f.y, f.z, orb * 2.2, orb * 2.2, 0, L.main, a * 0.7); P.sprite(BODY, 'orb', f.x, f.y, f.z, orb * 1.18, orb * 1.18, 0, L.main, a); P.sprite(BODY, 'orb', f.x, f.y, f.z, orb, orb, 0, L.deep, a);
    for (let i = 0; i < k.n(3); i++) { const th = i / 3 * TAU + f.seed; SHADOW.sprout(k, f.x + cos(th) * r * 0.6, f.gy, f.z + sin(th) * r * 0.6, -cos(th), -sin(th), u, r * 0.5, f.seed + i); }
  },
  front(k, x, gy, z, dx, dz, w, h, a, i) { const L = LOOK.shadow, P = k.pen; P.sprite(BODY, i % 2 ? 'smokeA' : 'smokeB', x, gy + h * 0.3, z, w * 2, h * 1.05, 0, L.main, a * 0.7); P.sprite(BODY, i % 2 ? 'smokeB' : 'smokeA', x + dx * 0.1, gy + h * 0.2, z + dz * 0.1, w * 1.9, h * 0.75, 0, L.deep, a); },
  mark: 'pool', markSize: 3.2, markC: LOOK.shadow.deep, markA: 0.95, markGlow: 0.35,
};

export const ART: Readonly<Record<Element, ElementArt>> = { fire: FIRE, water: WATER, earth: EARTH, wind: WIND, lightning: LIGHTNING, ice: ICE, light: LIGHT, shadow: SHADOW };

/** A foe's shot: a black heart in a ring of thorns, a pale edge, a crimson tail. Nothing of the player's looks like it. */
export function foeHead(k: FxKit, x: number, y: number, z: number, dx: number, dy: number, dz: number, s: number, age: number, gy: number): void {
  const L = FOE, P = k.pen, t = k.reduced ? 0 : age, R = P.R, U = P.U;
  P.flat(BODY, 'pool', x, gy + 0.024, z, s * 2, 0, L.deep, 0.7);
  P.sprite(GLOW, 'dot', x, y, z, s * 1.9, s * 1.9, 0, L.main, 0.45);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + t * 2.2, c = cos(a), n = sin(a), l = s * (i % 2 ? 0.34 : 0.52), q = s * 0.3, ex = R[0] * c + U[0] * n, ey = R[1] * c + U[1] * n, ez = R[2] * c + U[2] * n; P.stand(BODY, 'fang', x + ex * q - ex * 0.04, y + ey * q - ey * 0.04, z + ez * q - ez * 0.04, ex * (l + 0.07), ey * (l + 0.07), ez * (l + 0.07), s * 0.36, L.core, 0.95); P.stand(BODY, 'fang', x + ex * q, y + ey * q, z + ez * q, ex * l, ey * l, ez * l, s * 0.25, L.main, 1); }
  P.sprite(BODY, 'orb', x, y, z, s * 0.86, s * 0.86, 0, L.core, 1); P.sprite(BODY, 'orb', x, y, z, s * 0.76, s * 0.76, 0, L.main, 1); P.sprite(BODY, 'orb', x, y, z, s * 0.58, s * 0.58, 0, L.deep, 1); void dx; void dy; void dz;
}
export function foeTail(k: FxKit, n: number, s: number): void { k.pen.ribbon(BODY, 'energy', k.pts, n, s * 0.8, s * 0.1, FOE.main, 0.95, FOE.deep, 0.1); k.pen.ribbon(BODY, 'line', k.pts, n, s * 0.24, 0.02, FOE.deep, 1, FOE.deep, 0); }

/** Drawn in from all round to one point: thin lines that close on it, `t` 0..1. */
export function gather(k: FxKit, x: number, y: number, z: number, look: Look, t: number, r: number): void {
  const n = k.n(8); if (k.reduced) return;
  for (let i = 0; i < n; i++) { const ph = (k.now * 2.6 + i / n) % 1, th = h01(5, i) * TAU, e = (h01(5, i + 9) - 0.5) * 2, c = Math.sqrt(1 - e * e * 0.8), ox = cos(th) * c, oy = e * 0.9, oz = sin(th) * c, q = r * (1 - ph), q2 = q + r * 0.28 * (1 - ph * 0.6); k.pen.stroke(BODY, 'chip', x + ox * q2, y + oy * q2, z + oz * q2, x + ox * q, y + oy * q, z + oz * q, 0.05, 0.05, i % 2 ? look.main : look.deep, sin(ph * Math.PI) * (0.4 + 0.6 * t)); }
}

/** Where a bolt lands: the element's own splash, its mark on the ground and its light there. */
const splashOf = (e: Element): FxDef => { const A = ART[e], L = LOOK[e]; return {
  life: e === 'ice' ? 0.85 : 0.7,
  ground(k, f, u) { k.lit(f.x, f.gy, f.z, f.r * 3.4, L.main, clamp01(0.95 - u * 1.6)); const q = 1 + 0.9 * outCubic(u); hoop(k, BODY, f.x, f.gy + 0.026, f.z, 0, 1, 0, f.r * q, L.main, clamp01(0.85 - u * 1.4)); },
  air(k, f, u) { A.splash(k, f, u); },
}; };
/** The mark stays after the rest has gone, then fades. */
const markOf = (e: Element): FxDef => { const A = ART[e], L = LOOK[e]; return { life: 2.6, ground(k, f, u) { const q = f.r * A.markSize * (0.55 + 0.45 * outCubic(u * 6)); k.pen.flat(BODY, A.mark, f.x, f.gy + 0.02, f.z, q, f.seed + (e === 'wind' && !k.reduced ? k.now * 5 : 0), A.markC, A.markA * clamp01((1 - u) * 1.9)); if (u < 0.45) k.pen.flat(GLOW, A.mark, f.x, f.gy + 0.021, f.z, q, f.seed, L.main, A.markGlow * (1 - u / 0.45)); } }; };
/** The front of a cone or a wave: an arc of `half` radians each side, rolling out to `reach`, tallest half way and gone at the end. */
function wall(k: FxKit, A: ElementArt, f: Fx, u: number, reach: number, half: number): void {
  if (u <= 0 || u >= 1) return; const slim = k.phone ? 0.8 : 1, d = reach * outCubic(u * 1.15), full = half > 3, n = full ? (k.phone ? 12 : 20) : (k.phone ? 5 : 8), step = half * 2 / n, w = Math.max(0.5, d * step), h = (0.35 + 0.95 * sin(Math.PI * Math.min(1, u * 1.1))) * (full ? 1.05 : 1.2), a = swell(u, 0.16);
  for (let i = 0; i < n; i++) { const g = (i + 0.5) * step - half, c = cos(g), s = sin(g), dx = f.dx * c + f.dz * s, dz = f.dz * c - f.dx * s; const x = f.x + dx * d, z = f.z + dz * d; k.pen.gain = k.room(x, f.gy, z); A.front(k, x, f.gy, z, dx, dz, w * slim, h, a, i + f.seed); }
  k.pen.gain = 1;
}
/** The ground a cone took: its two edges and its lip, so what it reached can be seen. */
function wedge(k: FxKit, f: Fx, d: number, L: Look, a: number): void {
  const p = k.pts, n = 11, y = f.gy + 0.03, H = CONE_DEG * Math.PI / 180, at = (g: number, q: number, i: number): void => { const c = cos(g), s = sin(g); p[i * 3] = f.x + (f.dx * c + f.dz * s) * q; p[i * 3 + 1] = y; p[i * 3 + 2] = f.z + (f.dz * c - f.dx * s) * q; };
  for (const s of [-1, 1]) { at(H * s, 0.6, 0); at(H * s, d, 1); k.pen.stroke(BODY, 'line', p[0], y, p[2], p[3], y, p[5], 0.05, 0.16, L.main, a * 0.3, a * 0.9); }
  for (let i = 0; i < n; i++) at((i / (n - 1) * 2 - 1) * H, d, i); k.pen.ribbon(BODY, 'line', p, n, 0.16, 0.16, L.main, a * 0.9, L.main, a * 0.9);
}
/** The cone: rows of sprouts marching out, each row wider than the last. r = its reach in metres. */
export const CONE_DEG = 35;
const coneOf = (e: Element): FxDef => { const A = ART[e], L = LOOK[e]; return {
  life: 0.95, reach: true,
  ground(k, f, u) { const d = outCubic(u * 1.7) * f.r * 0.62, a = clamp01(1 - u * 1.1); k.lit(f.x + f.dx * d, f.gy, f.z + f.dz * d, f.r * 0.5 + d * 1.5, L.main, a); wedge(k, f, outCubic(u * 1.7) * f.r, L, a); },
  air(k, f, u) {
    wall(k, A, f, u / 0.62, f.r, CONE_DEG * Math.PI / 180);
    const rows = k.phone ? 5 : 6; for (let row = 0; row < rows; row++) {
      const v = (row + 0.7) / rows, born = v * 0.42, w = clamp01((u - born) / 0.5); if (u <= born || w >= 1) continue; const d = f.r * v, n = Math.max(1, Math.round((k.phone ? 0.9 : 1.15) * d * 1.05));
      for (let i = 0; i < n; i++) { const g = ((i + 0.5) / n - 0.5) * 2 * CONE_DEG * Math.PI / 180 + (h01(f.seed, row * 9 + i) - 0.5) * 0.12, c = cos(g), s = sin(g), dx = f.dx * c + f.dz * s, dz = f.dz * c - f.dx * s; k.pen.gain = k.room(f.x + dx * d, f.gy, f.z + dz * d); A.sprout(k, f.x + dx * d, f.gy, f.z + dz * d, dx, dz, w, 0.6 + v * 0.5, f.seed + row * 7 + i); }
    }
  },
}; };
/** The wave: rings of sprouts rolling out to r metres, and a pillar of it in the middle. */
const waveOf = (e: Element): FxDef => { const A = ART[e], L = LOOK[e]; return {
  life: 1.1, reach: true,
  ground(k, f, u) { const q = f.r * outCubic(u * 1.5); hoop(k, BODY, f.x, f.gy + 0.03, f.z, 0, 1, 0, q, L.main, clamp01(1.1 - u * 1.3)); k.lit(f.x, f.gy, f.z, f.r * 2.1, L.main, clamp01(1 - u * 1.1)); },
  air(k, f, u) {
    wall(k, A, f, u / 0.66, f.r, Math.PI);
    const rings = 3; for (let q = 0; q < rings; q++) { const v = (q + 1) / rings, born = v * 0.36, w = clamp01((u - born) / 0.52); if (u <= born || w >= 1) continue; const n = Math.round((k.phone ? 5 : 6) * (1 + q * (k.phone ? 0.8 : 1))), d = f.r * v * 0.94; for (let i = 0; i < n; i++) { const th = (i + q * 0.5) / n * TAU + f.seed, c = cos(th), s = sin(th); k.pen.gain = k.room(f.x + c * d, f.gy, f.z + s * d); A.sprout(k, f.x + c * d, f.gy, f.z + s * d, c, s, w, 0.72 + v * 0.42, f.seed + q * 11 + i); } }
    if (u < 0.5) { const q = 2.4 * (1 - u), v = clamp01(1 - u * 2.4); k.pen.sprite(BODY, 'star', f.x, f.y, f.z, q, q, 0.3, L.main, v); k.pen.sprite(BODY, 'star', f.x, f.y, f.z, q * 0.55, q * 0.55, 0.3, L.core, v); }
  },
}; };
const each = (fn: (e: Element) => FxDef): Readonly<Record<Element, FxDef>> => Object.fromEntries((Object.keys(ART) as Element[]).map((e) => [e, fn(e)])) as Record<Element, FxDef>;
export const SPLASH = each(splashOf), MARK = each(markOf), CONE = each(coneOf), WAVE = each(waveOf);

/** A bolt that met nothing: a small sigh of its own colour, no mark. */
export const FIZZLE: FxDef = { life: 0.35, air(k, f, u) { for (let i = 0; i < k.n(6); i++) { const th = i / 6 * TAU + f.seed, q = 0.15 + 0.5 * outCubic(u); k.pen.sprite(BODY, 'mote', f.x + cos(th) * q, f.y + sin(th) * q, f.z + sin(th * 2) * q * 0.5, 0.12, 0.12, 0, f.look.main, 1 - u); } k.pen.sprite(BODY, 'ring', f.x, f.y, f.z, 0.3 + u, 0.3 + u, 0, f.look.deep, 0.7 * (1 - u)); } };
/** Let go: a flat ring across its way and slivers thrown forward, at the hand. */
export const RELEASE: FxDef = { life: 0.26, air(k, f, u) { const L = f.look, a = 1 - u, q = f.r * (0.2 + 0.75 * outCubic(u)); hoop(k, BODY, f.x, f.y, f.z, f.dx, f.dy, f.dz, q, L.main, a); hoop(k, GLOW, f.x, f.y, f.z, f.dx, f.dy, f.dz, q * 0.8, L.main, a * 0.5); for (let i = 0; i < k.n(7); i++) { const th = i / 7 * TAU + f.seed, px = -f.dz, pz = f.dx, w = 0.4, x = f.dx + px * cos(th) * w, y = f.dy + sin(th) * w, z = f.dz + pz * cos(th) * w, d0 = f.r * (0.2 + 1.1 * outCubic(u)), d1 = d0 + f.r * 0.5 * a; k.pen.stroke(BODY, 'chip', f.x + x * d0, f.y + y * d0, f.z + z * d0, f.x + x * d1, f.y + y * d1, f.z + z * d1, 0.08, 0.08, i % 2 ? L.main : L.deep, a); } k.pen.sprite(BODY, 'burst', f.x, f.y, f.z, f.r * 1.15, f.r * 1.15, f.seed, L.main, clamp01(1.1 - u * 1.8)); k.pen.sprite(BODY, 'burst', f.x, f.y, f.z, f.r * 0.6, f.r * 0.6, f.seed + 1, L.core, clamp01(1 - u * 2)); } };
