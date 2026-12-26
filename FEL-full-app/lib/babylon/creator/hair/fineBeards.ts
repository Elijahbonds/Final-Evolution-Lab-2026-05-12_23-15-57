// BEARDS OF THE HAIR LIBRARY (lane/builder-bar, 2026-12-25). Pure. The finished man's own short beard is the cut through coils at a few heights with skin between the hairs
// (scripts/avatar/hero-one/locks.py); these are that, on the face the player made, in the shapes beards.ts already draws: fewer and shorter hairs at the cheek line, the lip
// and under the jaw, thickest on the chin, loose hairs over the outline.

import type { BeardStyle } from '../../../creator/look/doc';
import { BEARD_DEFS } from './beards';
import { FB, cover, lock, net } from './fineKit';
import { angOf, dirOf } from './headField';
import { DEG, HeadKit } from './headKit';
import { K, add, clamp, hash, len, mix, noise3, norm, scale, smooth, type V3 } from './geo';
import type { Ctx } from './prims';

/** Length (metres), how many cuts through it, how full it is, how far it comes forward and down under the chin, loose hairs, how high up the neck it stops. assumption: by eye. */
const CUT: Record<BeardStyle, { t: number; n: number; full: number; chin?: number; hairs: number; neck?: number }> = {
  stubble: { t: 0.0006, n: 1, full: 0.62, hairs: 0, neck: 0.006 },
  short: { t: 0.0032, n: 2, full: 0.78, hairs: 1150, neck: 0.012 },
  full: { t: 0.0095, n: 2, full: 1, chin: 0.012, hairs: 1420, neck: 0.012 },
  long: { t: 0.012, n: 2, full: 1, chin: 0.042, hairs: 1420, neck: 0.012 },
  goatee: { t: 0.0055, n: 4, full: 0.95, chin: 0.006, hairs: 420 },
  chinstrap: { t: 0.0032, n: 3, full: 0.85, hairs: 200 },
  mustache: { t: 0.0048, n: 4, full: 0.95, hairs: 110 },
};

export function fineBeard(c: Ctx, style: BeardStyle): void {
  // `k`: the head he has; `kp`: the same head before the player shaped its face. The lines are drawn on that one (its mouth is where the masks think it is) and worn on this one
  const k = c.k, plain = c.k.H.plain, kp = plain ? new HeadKit(plain.H) : k, D = CUT[style], mask = BEARD_DEFS[style].mask, desk = c.tier === 'desktop', small = style === 'mustache' || style === 'goatee', was = (p: V3): V3 => plain?.at(p) ?? p;
  const aMax = (small ? 40 : 90) * DEG, per = 3, tile = style === 'stubble' ? 0.0125 : 0.017, cols = per * Math.round((2 * aMax * 0.085) / tile / (desk ? 1 : D.t < 0.008 ? 1.5 : 1.6)), rows = desk ? (small ? 24 : style === 'stubble' ? 26 : 24) : small ? 16 : D.t < 0.008 ? 20 : 19;
  const lo = -66 * DEG, hi = small ? k.betaAt(0, k.L.subnasal + 0.006, true) + 0.05 : 14 * DEG;
  const Q: { d: V3; s: number; g: number; p: V3; u: V3; a: number }[][] = [];
  for (let r = 0; r <= rows; r++) { Q.push([]); for (let i = 0; i <= cols; i++) {
    const a = mix(-aMax, aMax, i / cols), b = mix(lo, hi, r / rows), d = dirOf(a, b), s = k.r(a, b, true), p = scale(d, s), u = was(p), up = u[1] - (D.neck ?? 0) * smooth(kp.L.chin.y + 0.02, kp.L.chin.y - 0.01, u[1]);
    // where it grows, and thinner toward every edge: over the last centimetre and a half at the cheek and the neck, a few millimetres at the lip
    const thin = small || style === 'chinstrap' || (Math.abs(u[0]) < 0.03 && u[1] > kp.L.mouth.y);   // (a moustache, a strap: narrower than the thinning would be)
    let g = 0; const n = [[0, 0], [0.007, 0], [-0.007, 0], [0, 0.007], [0, -0.007], [0, 0.013], ...(thin ? [] : [[0, 0.019], [0.005, 0.015], [0, 0.025]])]; for (const [x, y] of n) g += clamp(mask(u[0] + x, up + y, u[2], Math.atan2(u[0] + x, u[2]), kp), 0, 1) / n.length;
    if (mask(u[0], up, u[2], Math.atan2(u[0], u[2]), kp) < 0.05) g = 0;
    if (style === 'mustache') g *= mix(1, smooth(kp.L.mouth.y + 0.0048, kp.L.mouth.y + 0.0078, u[1]), smooth(0.024, 0.017, Math.abs(u[0])));   // it stops at the lip; only its ends come lower
    else g *= mix(1, smooth(0.0055, 0.0095, Math.abs(u[1] - kp.L.mouth.y + 0.001)), smooth(0.026, 0.02, Math.abs(u[0])));   // the lips stay bare
    Q[r].push({ d, s, p, u, a, g: smooth(0, 0.12, g) * smooth(thin ? 0.06 : 0.16, thin ? 0.55 : 1, g + 0.32 * (noise3(u[0] * 190, u[1] * 190, u[2] * 190) - 0.5) + 0.2 * (noise3(u[0] * 520, u[1] * 520, u[2] * 520) - 0.5)) });
  } }
  const put = (q: { d: V3; s: number; g: number; p: V3; u: V3; a: number }, t: number): V3 => {
    const side = 1 - 0.6 * smooth(50 * DEG, 84 * DEG, Math.abs(q.a)), chin = (D.chin ?? 0) * smooth(kp.L.mouth.y - 0.006, kp.L.chin.y - 0.012, q.u[1]) * smooth(64 * DEG, 8 * DEG, Math.abs(q.a)), L = D.t * side * (0.35 + 0.65 * q.g) * (0.85 + 0.3 * noise3(q.p[0] * 80, q.p[1] * 80, q.p[2] * 80));
    const x = scale(q.d, q.s + (desk ? 0.0004 : D.t < 0.008 ? 0.0018 : 0.0034 * q.g) + (L + chin * 0.6 * q.g) * t); x[1] -= chin * 0.8 * q.g * t; return x;
  };
  for (let l = 0; l < (desk ? D.n : Math.min(2, D.n)); l++) {
    const n = desk ? D.n : Math.min(2, D.n), t = n === 1 ? 1 : (l + 0.35) / (n - 0.4), band = style === 'stubble' ? 5 : Math.round(mix(D.t > 0.008 ? 0 : 1.4, D.t > 0.011 ? 3.2 : 5.4, t));
    net(c, rows, cols, 1, band, (r, i) => { const q = Q[r][i]; return { p: put(q, t), kind: K.beard, alpha: cover(Math.min(1, D.full * (desk ? 1 : 1.25)) * (D.t > 0.003 && !small ? smooth(0.12, 0.8, q.g) : q.g) * (1 - 0.25 * t)), shade: mix(0.72, 1.05, t), along: q.g, dens: 1 }; }, (r) => (r / rows) * ((hi - lo) * 0.09) / ((tile / per) * 4), (p) => p);   // (one repeat a cell: a beard's hairs are a third the size of a head's coils)
  }
  // the hairs themselves, over the coils: short strands from the cheek down and forward, clear of the lips. Where the jaw turns under they hang on, free of it
  const want = desk ? D.hairs : Math.round(D.hairs * (D.t < 0.008 ? 0.12 : 0.1)), most = 0.0045 + 0.9 * D.t + 0.32 * (D.chin ?? 0);
  c.g.with({ kind: K.beard }, () => { for (let i = 0; i < want; i++) {
    const r = Math.floor(hash(i, 51) * rows), j = Math.floor(hash(i, 52) * cols), q = Q[r][j], ax = Math.abs(q.u[0]), y = q.u[1] - kp.L.mouth.y; if (q.g < 0.05 + 0.35 * hash(i, 53)) continue;
    const lipUp = y > 0 && ax < 0.034, long = (lipUp ? Math.min(most, 0.0075) : most * mix(0.55, 1, smooth(0.02, -0.03, y))) * mix(0.5, 1, q.g) * (0.7 + 0.6 * hash(i, 54));
    // over the lip they part to both sides and end above it; beside it they go round it
    const side = Math.sign(q.p[0]) || 1, way = norm(lipUp ? [side * (0.35 + 26 * ax), -1, 0] : [-0.25 * side * smooth(0.02, 0.05, ax) + 0.3 * (hash(i, 56) - 0.5), -1, 0.35]), out = q.d, from = put(q, 0.25), over = len(from) - q.s, P: V3[] = [], N: V3[] = [];
    for (let s = 0; s <= 2; s++) { const t = s / 2; let p = add(add(from, way, long * t), out, D.t * 0.55 * t * (2 - t)); const [a, b] = angOf(p[0], p[1], p[2]), low = k.r(a, b, true) + over * (1 - 0.6 * t) + 0.0006, l = len(p); if (l < low) p = scale(p, low / l); P.push(p); N.push(norm(add(norm(p), out))); }
    if (lipUp ? was(P[2])[1] < kp.L.mouth.y + 0.0062 : ax < 0.031 && y > -0.0125 && y < 0.004) continue;
    lock(c, P, N, { band: FB.lock + (i % 3), wide: (desk ? 0.0055 : 0.0085) * (0.75 + 0.5 * hash(i, 57)), shade: 0.42 + 0.22 * hash(i, 55), flat: true, tol: 0, blunt: true, from: 0.45, alpha: (t) => mix(0.55, 1, smooth(0, 0.3, t)) * mix(1, 0.6, smooth(0.7, 1, t)) });
  } });
}
