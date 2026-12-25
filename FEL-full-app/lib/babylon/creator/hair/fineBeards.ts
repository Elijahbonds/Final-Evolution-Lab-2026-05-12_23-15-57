// BEARDS OF THE HAIR LIBRARY (lane/builder-bar, 2026-12-25). Pure. The finished man's own short beard is the cut through coils at a few heights with skin between the hairs
// (scripts/avatar/hero-one/locks.py); these are that, on the face the player made, in the shapes beards.ts already draws: fewer and shorter hairs at the cheek line, the lip
// and under the jaw, thickest on the chin, loose hairs over the outline.

import type { BeardStyle } from '../../../creator/look/doc';
import { BEARD_DEFS } from './beards';
import { FB, cover, curls, net } from './fineKit';
import { angOf, dirOf } from './headField';
import { DEG } from './headKit';
import { K, add, clamp, hash, mix, noise3, norm, scale, smooth, type V3 } from './geo';
import type { Ctx } from './prims';

/** Length (metres), how many cuts through it, how full it is, how far it comes forward and down under the chin, loose hairs, how high up the neck it stops. assumption: by eye. */
const CUT: Record<BeardStyle, { t: number; n: number; full: number; chin?: number; hairs: number; neck?: number }> = {
  stubble: { t: 0.0006, n: 1, full: 0.62, hairs: 0, neck: 0.006 },
  short: { t: 0.0032, n: 3, full: 0.78, hairs: 200, neck: 0.012 },
  full: { t: 0.0095, n: 3, full: 1, chin: 0.012, hairs: 200, neck: 0.012 },
  long: { t: 0.012, n: 3, full: 1, chin: 0.042, hairs: 220, neck: 0.012 },
  goatee: { t: 0.0055, n: 4, full: 0.95, chin: 0.006, hairs: 160 },
  chinstrap: { t: 0.0032, n: 3, full: 0.85, hairs: 90 },
  mustache: { t: 0.0048, n: 4, full: 0.95, hairs: 80 },
};

export function fineBeard(c: Ctx, style: BeardStyle): void {
  const k = c.k, D = CUT[style], mask = BEARD_DEFS[style].mask, desk = c.tier === 'desktop', small = style === 'mustache' || style === 'goatee';
  const aMax = (small ? 40 : 90) * DEG, per = 3, tile = style === 'stubble' ? 0.0125 : 0.017, cols = per * Math.round((2 * aMax * 0.085) / tile / (desk ? 1 : 1.6)), rows = desk ? (small ? 24 : 26) : small ? 14 : 20;
  const lo = -66 * DEG, hi = small ? k.betaAt(0, k.L.subnasal + 0.006, true) + 0.05 : 14 * DEG;
  const Q: { d: V3; s: number; g: number; p: V3; a: number }[][] = [];
  for (let r = 0; r <= rows; r++) { Q.push([]); for (let i = 0; i <= cols; i++) {
    const a = mix(-aMax, aMax, i / cols), b = mix(lo, hi, r / rows), d = dirOf(a, b), s = k.r(a, b, true), p = scale(d, s), up = p[1] - (D.neck ?? 0) * smooth(k.L.chin.y + 0.02, k.L.chin.y - 0.01, p[1]);
    // where it grows, and thinner toward every edge: over the last centimetre at the cheek and the neck, a few millimetres at the lip
    const thin = small || style === 'chinstrap' || (Math.abs(p[0]) < 0.03 && p[1] > k.L.mouth.y);   // (a moustache, a strap: narrower than the thinning would be)
    let g = 0; const n = [[0, 0], [0.007, 0], [-0.007, 0], [0, 0.007], [0, -0.007], [0, 0.013], ...(thin ? [] : [[0, 0.019], [0.005, 0.015]])]; for (const [x, y] of n) g += clamp(mask(p[0] + x, up + y, p[2], Math.atan2(p[0] + x, p[2]), k), 0, 1) / n.length;
    if (mask(p[0], up, p[2], a, k) < 0.05) g = 0;
    if (style === 'mustache') g *= mix(1, smooth(k.L.mouth.y + 0.0048, k.L.mouth.y + 0.0078, p[1]), smooth(0.024, 0.017, Math.abs(p[0])));   // it stops at the lip; only its ends come lower
    else g *= mix(1, smooth(0.0035, 0.0075, Math.abs(p[1] - k.L.mouth.y)), smooth(0.022, 0.016, Math.abs(p[0])));   // the lips stay bare
    Q[r].push({ d, s, p, a, g: smooth(0, 0.12, g) * smooth(thin ? 0.06 : 0.12, thin ? 0.55 : 1, g + 0.32 * (noise3(p[0] * 190, p[1] * 190, p[2] * 190) - 0.5) + 0.2 * (noise3(p[0] * 520, p[1] * 520, p[2] * 520) - 0.5)) });
  } }
  const put = (q: { d: V3; s: number; g: number; p: V3; a: number }, t: number): V3 => {
    const side = 1 - 0.6 * smooth(50 * DEG, 84 * DEG, Math.abs(q.a)), chin = (D.chin ?? 0) * smooth(k.L.mouth.y - 0.006, k.L.chin.y - 0.012, q.p[1]) * smooth(64 * DEG, 8 * DEG, Math.abs(q.a)), L = D.t * side * (0.35 + 0.65 * q.g) * (0.85 + 0.3 * noise3(q.p[0] * 80, q.p[1] * 80, q.p[2] * 80));
    const x = scale(q.d, q.s + 0.0004 + (L + chin * 0.6 * q.g) * t); x[1] -= chin * 0.8 * q.g * t; return x;
  };
  for (let l = 0; l < (desk ? D.n : Math.min(2, D.n)); l++) {
    const n = desk ? D.n : Math.min(2, D.n), t = n === 1 ? 1 : (l + 0.35) / (n - 0.4), band = style === 'stubble' ? 5 : Math.round(mix(D.t > 0.008 ? 0 : 1.4, D.t > 0.011 ? 3.2 : 5.4, t));
    net(c, rows, cols, 1, band, (r, i) => { const q = Q[r][i]; return { p: put(q, t), kind: K.beard, alpha: cover(D.full * q.g * (1 - 0.25 * t)), shade: mix(0.72, 1.05, t), along: q.g, dens: 1 }; }, (r) => (r / rows) * ((hi - lo) * 0.09) / ((tile / per) * 4), (p) => p);   // (one repeat a cell: a beard's hairs are a third the size of a head's coils)
  }
  const want = desk ? D.hairs : Math.round(D.hairs * 0.12);
  curls(c, want, (i) => { const r = Math.floor(hash(i, 51) * rows), j = Math.floor(hash(i, 52) * cols), q = Q[r][j]; if (style !== 'mustache' && Math.abs(q.p[0]) < 0.032 && q.p[1] > k.L.mouth.y - 0.004) return null;   // (none falls over the lips)
    if (style === 'mustache' && Math.abs(q.p[0]) < 0.02 && q.p[1] < k.L.mouth.y + 0.0105) return null;
    if (q.g < 0.35 || q.g < hash(i, 53) * 0.8) return null; const [a, b] = angOf(q.p[0], q.p[1], q.p[2]); return { p: put(q, 0.8), n: norm(add(dirOf(a, b), [0, -0.25, 0])), long: (0.003 + D.t * 0.55) * (0.6 + 0.8 * hash(i, 54)), wide: 0.0042, lean: [0, -0.9, 0.1], shade: 0.9 + 0.3 * hash(i, 55) }; }, desk ? FB.curl : FB.wisp, K.beard);
}
