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
  short: { t: 0.0032, n: 2, full: 0.78, hairs: 900, neck: 0.012 },
  full: { t: 0.0095, n: 2, full: 1, chin: 0.012, hairs: 1420, neck: 0.012 },
  long: { t: 0.012, n: 2, full: 1, chin: 0.042, hairs: 1420, neck: 0.012 },
  goatee: { t: 0.0055, n: 4, full: 0.95, chin: 0.006, hairs: 420 },
  chinstrap: { t: 0.0032, n: 3, full: 0.85, hairs: 200 },
  mustache: { t: 0.0048, n: 4, full: 0.95, hairs: 110 },
};

/** The most triangles a phone's hair may have with a beard's extra hairs on (its limit is 12,000: renderHair.ts). */
const PHONE_ROOM = 11_000;

export function fineBeard(c: Ctx, style: BeardStyle): void {
  // `k`: the head he has; `kp`: the same head before the player shaped its face. The lines are drawn on that one (its mouth is where the masks think it is) and worn on this one
  const k = c.k, plain = c.k.H.plain, kp = plain ? new HeadKit(plain.H) : k, D = CUT[style], mask = BEARD_DEFS[style].mask, desk = c.tier === 'desktop', small = style === 'mustache' || style === 'goatee', was = (p: V3): V3 => plain?.at(p) ?? p;
  const aMax = (small ? 40 : 90) * DEG, per = 3, tile = style === 'stubble' ? 0.0125 : 0.017, cols = per * Math.round((2 * aMax * 0.085) / tile / (desk ? 1 : D.t < 0.008 ? 1.5 : 1.6)), rows = desk ? (small ? 24 : style === 'stubble' ? 26 : 24) : small ? 16 : D.t < 0.008 ? 20 : 19;
  const lo = -66 * DEG, hi = small ? k.betaAt(0, k.L.subnasal + 0.006, true) + 0.05 : 14 * DEG;
  // where it grows (0..1) at a place on the plain face, and thinner toward every edge: over the last centimetre and a half at the cheek and the neck, a few millimetres at the lip
  // (where the sideburn turns into the jaw the line has a corner: on a phone, with few hairs there, the beard fell into two pieces. It runs across it. assumption: by eye)
  const corner = (u: V3): number => { if (desk || (style !== 'full' && style !== 'long')) return 0; const a = Math.abs(Math.atan2(u[0], u[2])) / DEG; return 0.013 * smooth(34, 52, a) * smooth(72, 60, a) * smooth(kp.L.mouth.y - 0.004, kp.L.mouth.y + 0.008, u[1]); };
  const grows = (u: V3): number => {
    const up = u[1] - (D.neck ?? 0) * smooth(kp.L.chin.y + 0.02, kp.L.chin.y - 0.01, u[1]) - corner(u); if (mask(u[0], up, u[2], Math.atan2(u[0], u[2]), kp) < 0.05) return 0;
    const thin = small || style === 'chinstrap' ? 1 : smooth(0.036, 0.02, Math.abs(u[0])) * smooth(-0.004, 0.004, u[1] - kp.L.mouth.y);   // (a moustache, a strap: narrower than the thinning would be)
    let g = 0, all = 0; for (const [x, y, w] of [[0, 0, 1], [0.007, 0, 1], [-0.007, 0, 1], [0, 0.007, 1], [0, -0.007, 1], [0, 0.013, 1], [0, 0.019, 1 - thin], [0.005, 0.015, 1 - thin], [0, 0.025, 1 - thin]]) if (w > 0) { g += w * clamp(mask(u[0] + x, up + y, u[2], Math.atan2(u[0] + x, u[2]), kp), 0, 1); all += w; } g /= all;
    if (style === 'mustache') g *= smooth(0.036, 0.031, Math.abs(u[0])) * mix(1, smooth(kp.L.mouth.y + 0.0048, kp.L.mouth.y + 0.0078, u[1]), smooth(0.024, 0.017, Math.abs(u[0])));   // it stops at the lip; only its ends come lower
    else g *= smooth(0.95, 1.35, Math.hypot(u[0] / 0.0245, (u[1] - kp.L.mouth.y + 0.001) / 0.0075));   // the lips stay bare
    return smooth(0, 0.12, g) * smooth(mix(0.16, 0.06, thin), mix(1, 0.55, thin), g + 0.32 * (noise3(u[0] * 190, u[1] * 190, u[2] * 190) - 0.5) + 0.2 * (noise3(u[0] * 520, u[1] * 520, u[2] * 520) - 0.5));
  };
  // the beard painted on the face under it (scalpPaint.ts, heroOnePaint.ts): the edge where it thins to skin is this, hair by hair; a card's edge can only be a saw's
  c.g.beard = (p) => { if (p[2] < -0.02 || Math.abs(p[0]) > 0.11) return 0; const g = grows(was(p)); return g <= 0 ? 0 : (style === 'stubble' ? 0.62 : 0.97) * (1 - (1 - g) ** 1.6); };
  interface Root { d: V3; s: number; g: number; p: V3; u: V3; a: number }
  const spot = (r: number, i: number): Root => { const a = mix(-aMax, aMax, i / cols), b = mix(lo, hi, r / rows), d = dirOf(a, b), s = k.r(a, b, true), p = scale(d, s), u = was(p); return { d, s, p, u, a, g: grows(u) }; };
  const Q: Root[][] = [];
  for (let r = 0; r <= rows; r++) { Q.push([]); for (let i = 0; i <= cols; i++) Q[r].push(spot(r, i)); }
  /** between the net's corners (cheaply: the masks are the slow part) */
  const near = (r: number, i: number): Root => {
    const r0 = Math.min(rows - 1, Math.floor(r)), i0 = Math.min(cols - 1, Math.floor(i)), y = r - r0, x = i - i0, W = [[Q[r0][i0], (1 - y) * (1 - x)], [Q[r0][i0 + 1], (1 - y) * x], [Q[r0 + 1][i0], y * (1 - x)], [Q[r0 + 1][i0 + 1], y * x]] as const;
    const v3 = (f: (q: Root) => V3): V3 => W.reduce<V3>((o, [q, w]) => add(o, f(q), w), [0, 0, 0]), n1 = (f: (q: Root) => number): number => W.reduce((o, [q, w]) => o + f(q) * w, 0);
    return { d: norm(v3((q) => q.d)), p: v3((q) => q.p), u: v3((q) => q.u), s: n1((q) => q.s), a: n1((q) => q.a), g: n1((q) => q.g) };
  };
  const put = (q: Root, t: number, /** the same for how far it comes forward and down at the chin */ tc = t): V3 => {
    const side = 1 - 0.6 * smooth(50 * DEG, 84 * DEG, Math.abs(q.a)), chin = (D.chin ?? 0) * smooth(kp.L.mouth.y - 0.006, kp.L.chin.y - 0.012, q.u[1]) * smooth(64 * DEG, 8 * DEG, Math.abs(q.a)), L = D.t * side * (0.35 + 0.65 * q.g) * (0.85 + 0.3 * noise3(q.p[0] * 80, q.p[1] * 80, q.p[2] * 80));
    const x = scale(q.d, q.s + (desk ? 0.0004 : D.t < 0.008 ? 0.0018 : 0.0034 * q.g) + L * t + chin * 0.6 * q.g * tc); x[1] -= chin * 0.8 * q.g * tc; return x;
  };
  // (on a phone: as many as the hair on the head leaves room for, four triangles each, and the more there are the finer. A few wide ones read as slats of wood in a pale beard)
  const least = Math.round(D.hairs * (D.t < 0.008 ? 0.16 : 0.17)), want = desk ? D.hairs : Math.round(clamp((PHONE_ROOM - c.g.I.length / 3 - 2200) / 4, least, D.hairs * 0.8)), fine = desk ? 1 : smooth(least, D.hairs * 0.8, want), loose = !desk && D.t > 0.004 && fine > 0.5;
  // (hairs enough to be the beard: one soft bed under them, or its combed sheet is what one sees)
  const layers = desk ? D.n : D.t < 0.004 || loose ? 1 : 2; for (let l = 0; l < layers; l++) {
    const n = layers, t = n === 1 ? (D.t < 0.004 ? 1 : 0.35) : (l + 0.35) / (n - 0.4), band = style === 'stubble' ? 5 : D.t > 0.005 && l === 0 ? FB.comb : Math.round(mix(D.t > 0.008 ? 0 : 1.4, D.t > 0.011 ? 3.2 : 5.4, t));
    net(c, rows, cols, 1, band, (r, i) => { const q = Q[r][i]; return { p: put(q, t, loose ? 0.95 : t), kind: K.beard, alpha: cover((loose ? (1 - smooth(-0.002, 0.004, q.u[1] - kp.L.mouth.y) * smooth(0.036, 0.03, Math.abs(q.u[0]))) * smooth(-0.012, -0.004, q.u[1] - kp.L.chin.y) : 1) * Math.min(1, D.full * (desk ? 1 : 1.4)) * (style === 'stubble' ? 0 : smooth(desk ? 0.45 : 0.6, desk ? mix(0.95, 0.62, smooth(kp.L.chin.y + 0.004, kp.L.chin.y - 0.008, q.u[1])) : 0.72, q.g)) * (1 - 0.25 * t)), shade: mix(loose ? 0.58 : 0.72, 1.05, t), along: q.g, dens: 1 }; }, (r) => (r / rows) * ((hi - lo) * 0.09) / ((tile / per) * 4), (p) => p);   // (one repeat a cell: a beard's hairs are a third the size of a head's coils)
  }
  // the hairs themselves, over the coils: short strands from the cheek down and forward, clear of the lips. Where the jaw turns under they hang on, free of it
  const most = (D.t < 0.004 ? 0.0028 : 0.0045) + 0.9 * D.t + 0.32 * (D.chin ?? 0);
  c.g.with({ kind: K.beard }, () => { // (the lip is a small place among all the rest: its own go in first)
    const lip = loose && style !== 'chinstrap' ? 420 : 0, row = (y: number): number => ((k.betaAt(0, y, true) - lo) / (hi - lo)) * rows, r0 = lip ? row(k.L.mouth.y + 0.0075) : 0, r1 = lip ? row(k.L.subnasal + 0.001) : 0;
    let grown = 0; for (let i = 0; i < lip + want * (loose ? 5 : 1) && grown < want + lip * 0.6; i++) {
    // (never two from one place: a phone's net has few corners to stand on)
    const q = i < lip ? spot(mix(r0, r1, hash(i, 51)), cols * (0.5 + (0.34 / aMax) * (hash(i, 52) - 0.5))) : near(hash(i, 51) * rows, hash(i, 52) * cols), under = loose ? smooth(kp.L.chin.y + 0.014, kp.L.chin.y - 0.004, q.u[1]) : 0, ax = Math.abs(q.u[0]), y = q.u[1] - kp.L.mouth.y; if (q.g < 0.05 + 0.35 * hash(i, 53) || hash(i, 59) < (loose ? 0.45 * smooth(0.02, 0.045, ax) : 0.45 * under)) continue;   // (more of a phone's hairs in front, over the chin, where one looks)
    const lipUp = y > 0 && ax < 0.034, long = (lipUp ? Math.min(most, 0.0075) : most * mix(0.55, 1, smooth(0.02, -0.03, y))) * mix(0.5, 1, q.g) * mix(1, 0.6, under) * (loose ? 1.25 : 1) * (0.7 + 0.6 * hash(i, 54));
    // over the lip they part to both sides and end above it; beside it they go round it
    if (lipUp && loose && (y < 0.0065 || q.g < 0.45)) continue;   // (where it is thin the paint is enough: a lone hair under the nose read as a crumb)
    // (lit as the face looks, level: by the way out from the middle of the head the ones on the jaw look at the ground and draw black)
    const side = Math.sign(q.p[0]) || 1, way = norm(lipUp ? [side * (0.35 + 26 * ax), -1, 0] : [-0.25 * side * smooth(0.02, 0.05, ax) + (desk ? 0.3 : 0.6) * (hash(i, 56) - 0.5), -1, 0.35]), out = q.d, from = put(q, loose && !lipUp ? 0.5 + 0.35 * hash(i, 58) : loose ? 0.1 + 0.25 * hash(i, 58) : 0.25), over = len(from) - q.s, P: V3[] = [], N: V3[] = [];
    const lie = (long: number): void => { P.length = N.length = 0; for (let s = 0; s <= 2; s++) { const t = s / 2; let p = add(add(from, way, long * t), out, D.t * (loose && lipUp ? 0.25 : 0.55) * t * (2 - t)); const [a, b] = angOf(p[0], p[1], p[2]), low = k.r(a, b, true) + over * (1 - (loose ? 0 : 0.6) * t) + 0.0006, l = len(p); if (l < low) p = scale(p, low / l); P.push(p); N.push(norm([p[0] + 0.1 * out[0], 0.012, p[2] + 0.1 * out[2]])); } }; lie(long);
    // (on a phone's lip a hair too long is cut to end above the mouth, not left out: there are few enough)
    if (loose && lipUp) { const top = was(P[0])[1], drop = top - was(P[2])[1], room = top - kp.L.mouth.y - 0.0055 - 0.002 * hash(i, 60); if (room < 0.0008) continue; if (drop > room) lie(long * room / drop); }
    if (lipUp ? was(P[2])[1] < kp.L.mouth.y + (loose ? 0.0025 : 0.0062) : ax < 0.031 && y > -0.0125 && y < 0.004) continue;
    grown++; lock(c, P, N, { band: loose && hash(i, 61) < 0.2 + 0.4 * smooth(0.012, 0.04, ax) ? FB.wisp : FB.lock + (i % 3), /* (more than half are a few single hairs with air between: all of them full locks, a grey beard read as strips of paper) */ wide: (desk ? (D.t < 0.004 ? 0.004 : 0.0055) : mix(0.0085, 0.0062, fine)) * (0.75 + 0.5 * hash(i, 57)), shade: (loose ? 0.42 + 0.5 * hash(i, 55) ** 0.7 : 0.3 + 0.16 * hash(i, 55)) * (D.t < 0.004 ? 0.6 : 1) * mix(1, 0.6, smooth(kp.L.chin.y + 0.02, kp.L.chin.y + 0.004, q.u[1])), flat: true, short: true, tol: 0, blunt: !loose, from: loose ? 0.9 : 0.45, alpha: (t) => mix(loose ? 0.25 : 0.55, 1, smooth(0, 0.3, t)) * mix(1, 0.6, smooth(0.7, 1, t)) });
  } });
}
