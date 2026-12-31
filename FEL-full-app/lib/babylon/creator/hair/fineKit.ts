// THE HAIR LIBRARY'S PARTS (lane/builder-bar, 2026-12-25). Pure: no Babylon. The finished bodies' hair is made the way the finished pair's was (scripts/avatar/hero-one/
// locks.py and cast-one's strands.py), but here, on the head the player made, so one style fits every face and both bodies:
//   Scalp    how far inside the hairline a place on the head is, in metres, with the line broken up the way a real one is
//   sheet    a net over the crown and sides in one of the sheet's bands (fine.ts); several, a little apart, are coily hair
//   combed   a net combed toward one point (a tie, a whorl)
//   lock     a flat lock of many fine hairs along a path        fall / toTie   the paths: falling from a root, or over the scalp to a tie
//   curls    loose curls that break the outline up
// Coverage (`alpha`) is what thins hair out: a hairline, a fade and a beard's edge are places where fewer hairs grow, never a colour blended to the skin.

import { angOf, dirOf } from './headField';
import { DEG, HeadKit, type HairlineKind } from './headKit';
import { K, add, clamp, cross, dot, hash, keyed, len, lerp3, mix, noise3, norm, scale, smooth, sub, type GP, type V3 } from './geo';
import { FB, fineU } from './fine';
import type { Ctx } from './prims';

/** Coverage at which the sheet's thinnest dots are all that is left (renderHair.HAIR_ALPHA_CUT); under it nothing grows. */
const BARE = 0.4;
export const cover = (x: number): number => (x <= 0 ? 0 : BARE + (1 - BARE) * Math.min(1, x));

/** The hairline: the forehead, a temple that steps back, a sideburn, over the ear, down to the nape. (Heights off the head's own landmarks, as the finished pair's were.) */
export function fineLine(k: HeadKit, o: { low?: number; temple?: number; /** no sideburn: hair drawn back off the face */ back?: boolean; /** how far down the sideburn comes: 1 a barber's */ burn?: number } = {}): (a: number) => number {
  const L = k.L, hf = L.hairFront - (o.low ?? 0), et = earTop(k), eb = L.ear.bottom, t = o.temple ?? 1, bn = o.burn ?? 1;
  const keys: [number, number][] = [[0, hf], [18, hf + 0.001], [30, hf - 0.002], [38, hf - 0.011 * t], [47, mix(hf - 0.014, hf - 0.022, t)], [57, et + 0.012], ...(o.back ? [[66, et + 0.004], [76, et + 0.004], [84, et + 0.008]] as [number, number][] : [[62, mix(et + 0.008, et - 0.004, bn)], [66, mix(et + 0.002, et - 0.02, bn)], [72, mix(et + 0.002, et - 0.022, bn)], [76, mix(et + 0.004, et - 0.004, bn)], [82, et + 0.007]] as [number, number][]), [96, et + 0.010], [107, et + 0.002], [117, eb + 0.014], [142, L.nape + 0.008], [180, L.nape]];
  // (the corner at the temple is round, as a barber leaves it: a mean over a few degrees either way, none of it at the ear)
  return (a) => { const d = Math.abs(a) / DEG, w = 11 * smooth(12, 34, d) * smooth(63, 52, d); if (w < 0.5) return keyed(keys, d); let y = 0; for (let i = -4; i <= 4; i++) y += keyed(keys, Math.abs(d + (w * i) / 4)); return y / 9; };
}

const ears = new WeakMap<HeadKit, number>();
/** The top of the ear you see: the chart's ear patch reaches a finger higher on the finished heads, and the hair would stop that far above it. */
export function earTop(k: HeadKit): number {
  let y = ears.get(k); if (y !== undefined) return y;
  // (on a face the player shaped: his plain head's, moved with the ear. The ear stands out more or less than the line as a head widens, and its top jumped by 2 to 5 mm from one step of a slider to the next)
  const plain = k.H.plain?.H; if (plain) { y = earTop(new HeadKit(plain, k.room)) + k.L.ear.top - plain.L.ear.top; ears.set(k, y); return y; }
  y = -Infinity;
  for (let d = 78; d <= 108; d += 3) for (let b = 50; b > -40; b--) { const r = k.r(d * DEG, b * DEG, true); if (r - k.r(d * DEG, b * DEG) > 0.0025) { y = Math.max(y, r * Math.sin(b * DEG)); break; } }
  y = Math.min(k.L.ear.top, y > k.L.ear.bottom ? y + 0.003 : k.L.ear.top); ears.set(k, y); return y;
}

/** Where a headband goes round the head: its half height, and the height of its middle so far forward (head frame). Level over the brow, then down to just above the ears, a touch lower behind. */
export function bandLine(k: HeadKit, wide = false): { half: number; at: (z: number) => number } {
  const L = k.L, half = wide ? 0.0205 : 0.0125, y0 = Math.max(mix(L.brow, L.hairFront, 0.6), L.brow + half + 0.004), y1 = Math.max(earTop(k) + half + 0.002, y0 - 0.025), g = (y0 - y1) / Math.max(0.04, L.foreheadZ - 0.032);
  return { half, at: (z) => y1 + Math.min(y0 - y1, g * Math.max(z, -0.05)) };
}

export class Scalp {
  private line: V3[] = [];
  readonly low: (a: number) => number;
  constructor(readonly k: HeadKit, low?: (a: number) => number, readonly kind: HairlineKind = 'standard') {
    this.low = low ?? fineLine(k);
    for (let i = 0; i < 240; i++) { const a = -Math.PI + (i / 240) * Math.PI * 2; this.line.push(k.surf(a, k.betaAt(a, this.low(a)))); }
  }
  /** Metres inside the hairline (under 0 outside it), broken up by a few millimetres. */
  edge(a: number, b: number, p: V3): number {
    const i0 = Math.round(((a + Math.PI) / (Math.PI * 2)) * 240); let best = 9;
    for (let i = i0 - 34; i <= i0 + 34; i++) { const q = this.line[((i % 240) + 240) % 240], d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d < best) best = d; }
    void b;
    return Math.sqrt(best) * (p[1] >= this.low(a) ? 1 : -1);
  }
  static ragged(p: V3, amp = 1): number { return amp * (0.007 * (noise3(p[0] * 110, p[1] * 110, p[2] * 110) - 0.5) + 0.004 * (noise3(p[0] * 300, p[1] * 300, p[2] * 300) - 0.5)); }
}

/** A place on the scalp. */
export interface Spot { a: number; b: number; d: V3; p: V3; r: number; e: number; y: number }
export interface Layer {
  band: number;
  /** metres off the scalp */
  off: (q: Spot) => number;
  /** 0..1: how much of the hair is there */
  grow: (q: Spot) => number;
  shade?: (q: Spot) => number;
  dens?: (q: Spot) => number;
  streak?: (q: Spot) => number;
  /** drawn small: single cropped hairs, a third the size of the coils */
  crop?: boolean;
}

const TILT = 22 * DEG, REACH = 112 * DEG;
/** The net's directions: a disc laid over the crown, tilted back so the forehead and the nape are about as far round. `turn` lays the comb lines ear to ear. */
function spots(c: Ctx, S: Scalp, n: number, full: boolean, turn: boolean): Spot[][] {
  const out: Spot[][] = [], U: V3 = [0, Math.cos(TILT), -Math.sin(TILT)], F: V3 = [0, Math.sin(TILT), Math.cos(TILT)];
  for (let r = 0; r <= n; r++) {
    const row: Spot[] = [];
    for (let cc = 0; cc <= n; cc++) {
      let x = (cc / n) * 2 - 1, z = 1 - (r / n) * 2; if (turn) [x, z] = [z, x];
      const q = Math.hypot(x, z) || 1e-6, th = Math.min(q, 1.25) * REACH, s = Math.sin(th), d: V3 = [(x / q) * s, 0, 0];
      for (let i = 0; i < 3; i++) d[i] = U[i] * Math.cos(th) + ((i === 0 ? x : 0) + F[i] * z) / q * s;
      const [a, b] = angOf(d[0], d[1], d[2]), R = c.k.r(a, b), p = scale(d, R);
      row.push({ a, b, d, p, r: full ? c.k.r(a, b, true) : R, e: S.edge(a, b, p), y: p[1] });
    }
    out.push(row);
  }
  return out;
}

/** Points in a net → vertices and triangles; the band repeats every `per` columns, v runs `v(r)`. Cells where nothing grows are left out. */
export function net(c: Ctx, rows: number, cols: number, per: number, band: number, pt: (r: number, cc: number) => GP, v: (r: number, cc: number) => number, out: (p: V3, r: number, cc: number) => V3, /** how far its light is the head's own and not the net's */ round = 0): void {
  const g = c.g, P: GP[][] = []; for (let r = 0; r <= rows; r++) { P.push([]); for (let cc = 0; cc <= cols; cc++) P[r].push(pt(r, cc)); }
  const at = (r: number, cc: number): V3 => P[clamp(r, 0, rows)][clamp(cc, 0, cols)].p, ids = new Map<number, number>();
  const id = (r: number, cc: number, end: boolean): number => {
    const key = (r * (cols + 1) + cc) * 2 + (end ? 1 : 0), have = ids.get(key); if (have !== undefined) return have;
    let n = cross(sub(at(r, cc + 1), at(r, cc - 1)), sub(at(r + 1, cc), at(r - 1, cc))); const hint = out(P[r][cc].p, r, cc); n = len(n) < 1e-14 ? norm(hint) : norm(n); if (dot(n, hint) < 0) n = scale(n, -1); if (round) n = norm(mixV(n, norm(hint), round));
    const f = (cc % per) / per, i = g.vert(P[r][cc], n, fineU(band, end && f === 0 ? 1 : f), v(r, cc)); ids.set(key, i); return i;
  };
  for (let r = 0; r < rows; r++) for (let cc = 0; cc < cols; cc++) {
    const q = [P[r][cc], P[r][cc + 1], P[r + 1][cc], P[r + 1][cc + 1]]; if (Math.max(...q.map((x) => x.alpha ?? 1)) <= BARE) continue;
    const a = id(r, cc, false), b = id(r, cc + 1, true), d = id(r + 1, cc, false), e = id(r + 1, cc + 1, true); g.I.push(a, b, e, a, e, d);
  }
}

/** How many cells across the crown net, and how many columns to one repeat (about 2.5 cm: a coil is 3.6 mm). */
const NET = { desktop: { n: 42, per: 3 }, mobile: { n: 24, per: 2 }, crowd: { n: 16, per: 2 } } as const;

/** A ball of coils is lit as a ball: by its own steep edge over the forehead alone, that edge drew as a dark band with a saw's teeth where the next net begins (plain to see in grey or blond). assumption: by eye. */
const BALL = 0.6;
/** Nets over the crown, one for each layer. */
export function crown(c: Ctx, S: Scalp, layers: readonly Layer[], o: { full?: boolean; turn?: boolean; n?: number; /** columns to one repeat of the sheet: fewer on a wide ball of hair, or its coils grow with it */ per?: number; kind?: 0 | 5; press?: number } = {}): void {
  const { n: n0 } = NET[c.tier], per = c.tier === 'desktop' ? o.per ?? NET.desktop.per : NET[c.tier].per, n = o.n ? Math.round(o.n / per) * per : n0, Q = spots(c, S, n, !!o.full, !!o.turn), tileV = (2 * REACH * 0.097) / (n / per) * 4;
  for (const l of layers) net(c, n, n, l.crop ? 1 : per, l.band, (r, cc) => {
    const q = Q[r][cc], w = l.grow(q), h = c.compress ? Math.min(0.02, l.off(q) * 0.45) : l.off(q);
    return { p: scale(q.d, q.r + 0.0014 + h), alpha: cover(w), shade: l.shade?.(q) ?? 1, dens: l.dens?.(q) ?? 1, streak: l.streak?.(q) ?? 0, kind: o.kind ?? K.hair };
  }, (r) => (r / n) * (2 * REACH * 0.097) / tileV * (l.crop ? per : 1), (p) => p, o.full ? BALL : 0);
}

/** The place on the scalp in a direction. */
export function spotAt(c: Ctx, S: Scalp, a: number, b: number): Spot { const d = dirOf(a, b), R = c.k.r(a, b), p = scale(d, R); return { a, b, d, p, r: R, e: S.edge(a, b, p), y: p[1] }; }

/** Roots over the scalp about `gap` apart, never on a grid, closer along the hairline. */
export function rootsOf(c: Ctx, S: Scalp, gap: number, seed: number, o: { inside?: number; keep?: (q: Spot) => boolean; close?: number; /** closer here: a share of the gap */ dense?: (q: Spot) => number; /** the hairline's own roots go in one after another along it: an even row, no holes */ row?: boolean } = {}): Spot[] {
  const out: Spot[] = [], g2 = o.close ?? 0.7, n = Math.round(1.3 / (gap * gap) * 0.09 * (o.dense ? 3 : 1));   // (many more to choose from where some are to stand closer than the rest)
  // candidates evenly over the sphere (a golden spiral), shuffled a little, kept when far enough from the ones already there; the hairline's first
  const cand: Spot[] = []; for (let i = 0; i < n * 3; i++) { const y = 1 - 1.55 * ((i + 0.5) / (n * 3)), t = i * 2.399963 + 0.9 * hash(i, seed), r = Math.sqrt(1 - y * y), [a, b] = angOf(Math.sin(t) * r, y, Math.cos(t) * r), q = spotAt(c, S, a, b); if (q.e > (o.inside ?? 0.002) && (!o.keep || o.keep(q))) cand.push(q); }
  cand.sort((x, y) => (x.e < 0.01 ? 0 : 1) - (y.e < 0.01 ? 0 : 1));
  if (o.row) { const first = cand.filter((q) => q.e < 0.0065).sort((x, y) => x.a - y.a), rest = cand.filter((q) => q.e >= 0.0065); cand.splice(0, cand.length, ...first, ...rest); }
  for (const q of cand) { const d = gap * (q.e < 0.01 ? g2 : 1) * (o.dense?.(q) ?? 1); if (out.every((x) => (x.p[0] - q.p[0]) ** 2 + (x.p[1] - q.p[1]) ** 2 + (x.p[2] - q.p[2]) ** 2 > d * d)) out.push(q); }
  return out;
}

/** The points a curve needs to stay within `tol` of itself: many where it bends, few where it hangs straight. */
export function sparse(P: readonly V3[], tol: number): number[] {
  const keep = new Set([0, P.length - 1]), todo: [number, number][] = [[0, P.length - 1]];
  while (todo.length) {
    const [a, z] = todo.pop()!; if (z - a < 2) continue;
    const d = sub(P[z], P[a]), dd = dot(d, d) + 1e-12; let worst = tol, at = -1;
    for (let i = a + 1; i < z; i++) { const q = sub(P[i], P[a]), t = clamp(dot(q, d) / dd, 0, 1), e = len(add(q, d, -t)); if (e > worst) { worst = e; at = i; } }
    if (at > 0) { keep.add(at); todo.push([a, at], [at, z]); }
  }
  return [...keep].sort((a, b) => a - b);
}

export interface LockLook { /** lit as the head it lies on, not as a strip of its own */ level?: boolean; /** a field of coils: half the band across it, so its coils are twice as big */ big?: boolean; /** a short hair standing on skin or a bed: lit as the place it grows on. By its own face the few that stand up looked away from the eye and drew black (fineShade.ts) */ short?: boolean; band: number; wide: number; shade?: number; streak?: number; chain?: number; /** the last share of the sheet it shows */ v1?: number; v0?: number; flat?: boolean; tol?: number; alpha?: (t: number) => number; /** soon as wide as it gets */ blunt?: boolean; /** it starts among other hair: no thinning and no shadow at its root */ inner?: boolean; /** the shade it leaves the hair under it with (a share of its own) */ from?: number; along0?: number }
const mixV = (a: V3, b: V3, t: number): V3 => (t <= 0 ? a : [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]);
/** One flat lock along a path, its face turned the way N looks, a little bowed. `at`: where along the whole hair this piece starts (0..1) and ends. */
export function lock(c: Ctx, P: readonly V3[], N: readonly V3[], o: LockLook, at: [number, number] = [0, 1]): void {
  const g = c.g, keep = sparse(P, o.tol ?? (c.tier === 'desktop' ? 0.0011 : 0.0028)), S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + len(sub(P[i], P[i - 1])));
  const total = S[P.length - 1] || 1, three = !o.flat && c.tier === 'desktop'; let last: number[] = [];
  g.with({ chain: o.chain ?? -1, streak: o.streak ?? 0 }, () => keep.forEach((i, j) => {
    const t = mix(at[0], at[1], S[i] / total), T = norm(sub(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)])), side = norm(cross(T, N[i])), n = norm(mixV(norm(cross(side, T)), N[i], o.level ? 1 : o.short ? 0.85 : smooth(0.4, 0.75, Math.abs(dot(T, N[i])))));
    const far = at[0] > 0 ? 1 : S[i], w = o.wide * (o.blunt ? smooth(-0.01, 0.014, far) : smooth(-0.012, 0.03, far)) * keyed([[0, 1], [0.75, 1], [1, 0.72]], t) / 2, v = mix(o.v0 ?? 0.01, o.v1 ?? 0.99, t), gp = (p: V3): GP => ({ p, along: mix(o.along0 ?? 0, 1, t), root: 0, ...(o.streak ? { streak: o.streak * smooth(0.02, 0.09, far) } : {}), shade: mix(o.from ?? Math.min(o.inner ? 0.9 : 0.74, o.shade ?? 1), o.shade ?? 1, smooth(0, 0.04, far)), alpha: o.alpha?.(t) ?? mix(o.inner ? 0.42 : 0.45, 1, smooth(0, o.inner ? 0.05 : 0.028, far)) });
    // (a phone's wide flat strand bends with the head across its width too: over the corner of the forehead its edge stood out like a folded card)
    const hug = (e: V3): V3 => { if (c.tier !== 'mobile' || P[i][1] < c.k.L.ear.y) return e; const [a, b] = angOf(P[i][0], P[i][1], P[i][2]), [ea, eb] = angOf(e[0], e[1], e[2]), most = c.k.r(ea, eb) + Math.max(0, len(P[i]) - c.k.r(a, b)) + 0.0008, l = len(e); return l > most ? scale(e, most / l) : e; };
    const row = three ? [g.vert(gp(add(add(P[i], side, -w), n, -w * 0.22)), norm(add(n, side, -0.45)), fineU(o.band, 0), v), g.vert(gp(add(P[i], n, w * 0.1)), n, fineU(o.band, 0.5), v), g.vert(gp(add(add(P[i], side, w), n, -w * 0.22)), norm(add(n, side, 0.45)), fineU(o.band, 1), v)]
      : [g.vert(gp(hug(add(P[i], side, -w))), norm(add(n, side, o.level ? -0.08 : -0.35)), fineU(o.band, o.big ? 0.25 : 0), v), g.vert(gp(hug(add(P[i], side, w))), norm(add(n, side, o.level ? 0.08 : 0.35)), fineU(o.band, o.big ? 0.75 : 1), v)];
    if (j) for (let q = 0; q + 1 < row.length; q++) g.I.push(last[q], last[q + 1], row[q + 1], last[q], row[q + 1], row[q]);
    last = row;
  }));
}

export interface FallSpec {
  /** below the ears no lock stands further out than the head is wide there: one that came round it fast ran on straight and stuck out behind (a bob on a phone) */
  hug?: boolean;
  /** where it ends: a height, or a length */
  to?: number; length: number;
  /** metres off the head at the root (the hair under it), and how fast it turns down */
  off: number; fall?: number; rise?: number;
  /** the way it is combed at the root */
  comb: V3; messy?: number; wave?: { amp: number; period: number }; seed: number;
  /** keep clear of the face: the bearing it stays behind once it is under the hairline (degrees) */
  face?: number;
  /** extra room round the head half way down */
  body?: number;
  /** kept going back over the head for its first hand's breadth (what grows at the forehead and is not left to fall before the face) */
  swept?: number;
  /** 1: it lies on the head all the way instead of gathering room under it */
  snug?: number;
  /** past the widest part of the head it hangs from there: never back in toward the neck */
  straight?: boolean;
  /** over the top of the head, never further off it than this (metres; the hair's body comes on top): one lock alone up there stood off like a handle */
  cap?: number;
  /** it lies down from its very root: a wide strand that rose first stood at the hairline like a slat */
  lies?: boolean;
  /** where the parting runs (x): beside it hair lies low, or its edge stood up over the parting and one saw in under it */
  part?: number;
}
/** A lock from its root: over the hair below it, then down, on the head and the shoulders. */
export function fall(c: Ctx, q: Spot, o: FallSpec): { P: V3[]; N: V3[] } {
  const k = c.k, L = k.L, st = 0.006, rnd = (i: number): number => hash(o.seed, i) * 2 - 1, P: V3[] = [add(q.p, q.d, 0.0005)], N: V3[] = [q.d], face = (o.face ?? 66) * DEG, chinY = L.chin.y - 0.015;
  // (how far round a lock goes to pass behind the ear: a phone's is half as wide again, and its edge came through the ear)
  const behind = (c.tier === 'desktop' ? 106 : 114) * DEG;
  const low = (x: V3): number => (o.part == null ? 1 : mix(0.2, 1, smooth(0.004, 0.05, Math.hypot(x[0] - o.part, 0.6 * Math.max(0, -0.03 - x[2])))));
  let v = norm(add([o.comb[0] + (o.messy ?? 0.06) * rnd(1), o.comb[1] + (o.messy ?? 0.06) * rnd(2), o.comb[2] + (o.messy ?? 0.06) * rnd(3)], q.d, o.rise ?? 0.3)), l = 0;
  for (let i = 0; i < 160 && l < o.length; i++) {
    v = norm(add(v, [0, -1, 0], st / (o.fall ?? 0.035))); if (o.swept) v = norm(add(v, [0, 0, -1], o.swept * smooth(0.18, 0.12, l) * smooth(-0.045, 0.0, P[P.length - 1][2])));
    let x = add(P[P.length - 1], v, st), n: V3; const [a, b] = angOf(x[0], x[1], x[2]); let want = (o.off + Math.min(0.009 * (1 - 0.8 * (o.snug ?? 0)), 0.08 * l) + (o.body ?? 0) * smooth(0, 0.09, l)) * Math.min(1, (i + 1) / (o.length > 0.12 ? 9 : 5)) * low(x);
    if (o.cap != null) want = mix(want, Math.min(want, o.cap + 0.7 * (o.body ?? 0) * smooth(-0.004, 0.04, Math.hypot(x[0] - (o.part ?? 0), 0.5 * Math.max(0, -0.03 - x[2])))), smooth(L.ear.y + 0.012, L.ear.top + 0.02, x[1]));
    if (x[1] < L.ear.y) v = norm(add(scale(v, 0.6), [0, -1, 0]));   // (past the widest part of the head it hangs: straight down, never on inward)
    // (swept back it goes behind the ear, never over it in a loop)
    if (o.straight && x[1] < L.ear.top + 0.024 && x[1] > L.ear.bottom && Math.abs(a) < behind) { const R = Math.hypot(x[0], x[2]), A = Math.sign(a || 1) * Math.min(behind, Math.abs(a) + (3.2 * st) / Math.max(R, 0.03) * smooth(L.ear.top + 0.024, L.ear.top + 0.01, x[1])); x = [Math.sin(A) * R, x[1], Math.cos(A) * R]; }
    if (x[1] > chinY) {
      // the skull without the ears: hair passes over them (they are flat under it), it never catches on them
      const R = len(x), need = Math.max(k.r(a, b) + want, k.r(a, b, true) + 0.002 * smooth(0.02, 0.06, l) - 0.012 * (1 - smooth(0.02, 0.05, l)));
      n = dirOf(a, b); if (R < need) x = scale(n, need); else if (R > need + (o.straight ? 0.001 : o.lies ? 0.0014 : 0.003) && l > (o.straight || o.lies ? 0 : 0.03) && x[1] > (o.straight ? L.ear.y + 0.012 : L.ear.bottom)) x = scale(n, mix(R, need + (o.straight ? 0.001 : o.lies ? 0.0014 : 0.003), o.straight || o.lies ? 0.6 : 0.35));
    } else {
      // over the shoulder: in front of it or behind it, never out along the arm. In front it hangs straight down and only comes forward to clear the chest
      if (Math.abs(a) < 84 * DEG) {
        x = [x[0] * 0.998, x[1], Math.max(x[2], P[P.length - 1][2] - 0.001)]; const room = 0.006 + want * 0.6, z0 = x[2];
        for (let s = 0; s < 12; s++) { const A = Math.atan2(x[0], x[2]); if (Math.hypot(x[0], x[2]) >= k.horiz(A, x[1]) + room) break; x[2] += 0.004; }
        x[2] = Math.min(x[2], z0 + 0.012); n = norm([x[0] * 0.6, 0.25 * smooth(0, 0.01, x[2] - z0), Math.max(0.03, x[2])]); P.push(x); N.push(n); v = [0, -1, 0]; l += st; if (o.to != null && x[1] < o.to) break; continue;
      }
      const m = Math.abs(a), R0 = Math.hypot(x[0], x[2]), A = (Math.sign(a) || 1) * mix(m, Math.max(m, 128 * DEG), 0.09 * smooth(0.05, 0.015, R0 - k.horiz(a, x[1])));   // (straight down until the shoulder is near, then behind it)
      x = [Math.sin(A) * R0, x[1], Math.cos(A) * R0];
      if (k.horiz(A, x[1]) + 0.006 - R0 > 0.075 || (R0 > 0.15 && Math.abs(A) < 122 * DEG)) break;   // (on the shoulder it ends)
      const need = Math.min(k.horiz(A, x[1]) + 0.006 + want * 0.6, R0 + 0.011), R = Math.hypot(x[0], x[2]) || 1e-6; n = [x[0] / R, 0, x[2] / R];
      if (R < need) { x = [n[0] * need, x[1], n[2] * need]; n = norm(add(n, [0, 1, 0], clamp((need - R) / st, 0, 1.2))); }
    }
    if (x[2] > 0 && x[1] < L.hairFront - 0.012) { const m = Math.abs(a), f = face * smooth(L.hairFront - 0.01, L.brow, x[1]) * smooth(chinY - 0.03, chinY, x[1]) || 0, lim = Math.max(f, 0); if (x[1] < L.brow + 0.02 && m < lim) { const R = Math.hypot(x[0], x[2]), s = Math.sign(a || o.comb[0] || 1), A = mix(m, lim, 0.5) * s; x = [Math.sin(A) * R, x[1], Math.cos(A) * R]; } }
    const go = sub(x, P[P.length - 1]); v = len(go) > 1e-6 ? norm(go) : v; P.push(x); N.push(n!); l += st;
    if (o.to != null && x[1] < o.to) break;
  }
  for (let s = 0; s < (o.straight ? 7 : 2); s++) for (let i = 1; i < P.length - 1; i++) P[i] = add(scale(P[i], 0.5), add(P[i - 1], P[i + 1]), 0.25);
  // over the shoulder it bends, it never kinks
  for (let s = 0; s < 14; s++) for (let i = 1; i < P.length - 1; i++) if (P[i][1] < chinY + 0.035) P[i] = add(scale(P[i], 0.5), add(P[i - 1], P[i + 1]), 0.25);
  if (o.to != null && o.to < chinY) for (let s = 0; s < 10; s++) { const was = N.slice(); for (let i = 1; i < N.length - 1; i++) if (P[i][1] < chinY + 0.05) N[i] = norm(add(scale(was[i], 0.5), add(was[i - 1], was[i + 1]), 0.25)); }   // (its face turns as slowly)
  if (o.hug) for (let i = 1; i < P.length; i++) { const x = P[i]; const a = Math.atan2(x[0], x[2]), w = smooth(L.ear.y + 0.045, L.ear.y, x[1]) * smooth(108 * DEG, 126 * DEG, Math.abs(a)); if (!w) continue; const b = k.betaAt(a, Math.max(x[1], L.ear.y)), top = k.r(a, b) * Math.cos(b) + o.off + 0.005, R = Math.hypot(x[0], x[2]), to = mix(R, top, w); if (R > top) P[i] = [(x[0] * to) / R, x[1], (x[2] * to) / R]; }   // (coming in by degrees from a little over the ear, or it stepped in there; and not beside the ear, which it went into)
  if (o.wave) { let s = 0; const ph = 6.28 * hash(o.seed, 9); for (let i = 1; i < P.length; i++) { s += st; const T = norm(sub(P[i], P[i - 1])), side = norm(cross(T, N[i])), k1 = o.wave.amp * smooth(0.015, 0.08, s); P[i] = add(add(P[i], side, k1 * Math.sin((s / o.wave.period) * 6.28 + ph)), N[i], o.wave.amp * low(P[i]) * smooth(0.035, 0.12, s) * 0.5 * (1 + Math.cos((s / o.wave.period) * 6.28 + ph))); } }
  return { P, N };
}

/** Over the scalp from a root to a tie, closing on it. */
export function toTie(c: Ctx, q: Spot, tie: V3, off: number, n = 22): { P: V3[]; N: V3[] } {
  const u0 = q.d, u1 = norm(tie), w = Math.acos(clamp(dot(u0, u1), -1, 1)) + 1e-6, P: V3[] = [], N: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, d = norm(add(scale(u0, Math.sin((1 - t) * w)), u1, Math.sin(t * w))), [a, b] = angOf(d[0], d[1], d[2]), on = scale(d, c.k.r(a, b) + 0.0006 + off * Math.min(1, t * 6 + 0.1) + 0.0035 * t), e = smooth(0.8, 1, t);
    P.push(lerp3(on, lerp3(tie, on, 0.35), e)); N.push(d);
  }
  return { P, N };
}

/** A net combed from the hairline to a point on the head (`pole`), its hairs running that way; `wave` lifts rings round the point (brushed waves). */
export function combed(c: Ctx, S: Scalp, pole: V3, layers: readonly (Layer & { wave?: (dist: number, turn: number) => number })[], o: { rows?: number; cols?: number; from?: number; /** 0..1: how much further the waves are lifted and shaded */ deep?: number; /** every column reaches as far as the longest: rings about the crown cross the net's rows squarely and do not break where the hairline turns */ even?: boolean } = {}): void {
  const per = c.tier === 'desktop' ? 3 : 2, deep = o.deep ?? 0, cols = o.cols ?? (c.tier === 'desktop' ? 66 : c.tier === 'mobile' ? 40 : 24), rows = o.rows ?? (c.tier === 'desktop' ? 22 : c.tier === 'mobile' ? 13 : 8), P = norm(pole), X = norm(cross(P, Math.abs(P[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])), Y = cross(P, X);
  const dirAt = (phi: number, th: number): V3 => norm(add(add(scale(P, Math.cos(th)), X, Math.sin(th) * Math.cos(phi)), Y, Math.sin(th) * Math.sin(phi)));
  const spot = (phi: number, th: number): Spot => { const d = dirAt(phi, th), [a, b] = angOf(d[0], d[1], d[2]); return spotAt(c, S, a, b); };
  const reach: number[] = []; for (let i = 0; i <= cols; i++) { const phi = (i / cols) * Math.PI * 2; let th = 0.1, out = 0; for (let s = 1; s <= 60 && out < 9; s++) { const t = 0.1 + s * 0.045; if (spot(phi, t).e < -0.004) out++; else { th = t; out = 0; } } reach.push(th + 0.03); }
  // (neighbours reach about as far as each other: over the ear the hair starts high, beside it low, and the net must not tear between them)
  for (let q = 0; q < 2; q++) { const was = [...reach]; for (let i = 0; i < cols; i++) reach[i] = Math.max(was[(i + cols - 1) % cols] - 0.05, was[i], was[(i + 1) % cols] - 0.05); }
  if (o.even) reach.fill(Math.max(...reach));
  reach[cols] = reach[0];
  const Q: Spot[][] = [], D: number[][] = []; for (let r = 0; r <= rows; r++) { Q.push([]); D.push([]); for (let i = 0; i <= cols; i++) { const th = mix(reach[i], o.from ?? 0.02, r / rows); Q[r].push(spot((i / cols) * Math.PI * 2, th)); D[r].push(th * 0.095); } }
  for (const l of layers) net(c, rows, cols, per, l.band, (r, i) => { const q = Q[r][i], w = l.wave?.(D[r][i], (i / cols) * Math.PI * 2) ?? 0; return { p: scale(q.d, q.r + 0.0007 + l.off(q) + mix(0.0016, 0.002, deep) * w), alpha: cover(l.grow(q)), shade: (l.shade?.(q) ?? 1) * (l.wave ? mix(0.62, 0.34, deep) + mix(0.55, 0.95, deep) * w : 1), dens: l.dens?.(q) ?? 1, along: 0, streak: l.streak?.(q) ?? 0 }; }, (r, i) => D[r][i] / 0.09, (p) => p);
}

/** The outline of coily hair: many small points of open coil (the sheet's thinnest cuts) with sky between them, none big enough to have a shape of its own.
 *  Lit as the hair they stand in (the surface's own normal), so none of them catches the sun alone. */
export function tufts(c: Ctx, n: number, at: (i: number) => { p: V3; n: V3; long: number; wide: number; shade?: number; chain?: number; streak?: number } | null, bands: readonly [number, number] = [5, 6]): void {
  const g = c.g;
  for (let i = 0; i < n; i++) {
    const q = at(i); if (!q) continue;
    const a = 6.283 * hash(i, 51), u0 = norm(cross(q.n, [0.31, 0.2, 0.93])), side = norm(add(scale(u0, Math.cos(a)), cross(q.n, u0), Math.sin(a))), up = norm(add(add(q.n, side, 0.9 * (hash(i, 52) - 0.5)), cross(q.n, side), 0.9 * (hash(i, 53) - 0.5))), w = q.wide / 2, u1 = Math.min(1, q.wide / 0.025), x0 = (1 - u1) * hash(i, 54), v0 = hash(i, 55), band = bands[Math.floor(2 * hash(i, 56))];
    g.with({ chain: q.chain ?? -1, streak: q.streak ?? 0 }, () => {
      const v = ([[-1, 0], [1, 0], [hash(i, 57) - 0.5, 1]] as const).map(([s, r]) => g.vert({ p: add(add(q.p, up, (r - 0.3) * q.long), side, s * w), alpha: 1, shade: (q.shade ?? 1) * (r ? 1 : 0.85), along: 0.5 }, q.n, fineU(band, x0 + (u1 * (s + 1)) / 2), v0 + (r * q.long) / 0.1));
      g.I.push(v[0], v[1], v[2]);
    });
  }
}

/** Strands lie on the ones under them: from the lowest root up, each is moved off those already laid (the way scripts/avatar/hero-one/locs.py packs the owner's locs), so a head of
 *  them gets its volume from the strands and each one shows. `D`: how close two may come, middle to middle. */
export function packed(c: Ctx, all: readonly { P: V3[]; N: V3[] }[], D: number): void {
  const laid = new Map<number, V3[]>(), cell = (v: number): number => Math.floor(v / D) + 512, key = (x: number, y: number, z: number): number => (x * 1024 + y) * 1024 + z, order = all.map((_, i) => i).sort((i, j) => all[i].P[0][1] - all[j].P[0][1]);
  for (const i of order) {
    const { P, N } = all[i];
    for (let j = 2; j < P.length; j++) {
      let x = P[j];
      for (let s = 0; s < 3; s++) {
        const X = cell(x[0]), Y = cell(x[1]), Z = cell(x[2]); let best: V3 | null = null, d = D;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) for (const q of laid.get(key(X + a, Y + b, Z + e)) ?? []) { const l = len(sub(x, q)); if (l < d) { d = l; best = q; } }
        if (!best) break;
        x = add(x, norm(add(sub(x, best), N[j], (0.45 * d + 1e-5) * (j > 6 ? 1 : 0.1))), (D - d) * 0.6 * Math.min(1, (j - 1) / 5));   // (at its root it lies on the skin: it may move aside, not up)
      }
      P[j] = x;
    }
    for (let s = 0; s < 3; s++) for (let j = 2; j < P.length - 1; j++) P[j] = add(scale(P[j], 0.5), add(P[j - 1], P[j + 1]), 0.25);
    for (let j = 1; j < P.length; j++) { const p = P[j]; if (p[1] > c.k.L.ear.bottom) { const [a, b] = angOf(p[0], p[1], p[2]), R = len(p), need = c.k.r(a, b) + D * 0.45 * Math.min(1, 0.25 + j / 4); if (R < need) P[j] = scale(p, need / R); else if (R > need + D * 1.6 && p[1] > c.k.L.ear.top) P[j] = scale(p, (need + D * 1.6) / R); }   // (never more than three deep over the skull: where many cross at the parting they stood up in a peak)
      const q = P[j], k = key(cell(q[0]), cell(q[1]), cell(q[2])), at = laid.get(k); if (at) at.push(q); else laid.set(k, [q]); }
  }
}

/** Loose curls (or single hairs) standing off a surface: `at(i)` gives a root, the way out, a length. */
export function curls(c: Ctx, n: number, at: (i: number) => { p: V3; n: V3; long: number; wide: number; shade?: number; lean?: V3; chain?: number; streak?: number } | null, band: number = FB.curl, kind: 0 | 1 = 0, /** a field of coils: this share of the sheet's height on each, from anywhere on it */ span?: number): void {
  const g = c.g;
  for (let i = 0; i < n; i++) {
    const q = at(i); if (!q) continue;
    const t0 = norm(add(cross(q.n, [hash(i, 31) - 0.5, hash(i, 32) - 0.5, hash(i, 33) - 0.5]), q.n, 0)), dir = norm(add(add(q.n, t0, 0.9 * (hash(i, 34) - 0.2)), q.lean ?? [0, 0, 0])), side = norm(cross(dir, add(q.n, t0, 0.3))), face = norm(add(q.n, dir, 0.2)), bend = add(scale(dir, 0.55), t0, 0.25 * (hash(i, 35) - 0.5));
    const pts: V3[] = [add(q.p, q.n, -0.001), add(q.p, bend, q.long), add(q.p, dir, q.long)], w = q.wide / 2, flip = hash(i, 36) < 0.5; let last: number[] = [];
    g.with({ chain: q.chain ?? -1, kind, streak: q.streak ?? 0 }, () => pts.forEach((p, j) => {
      const row = [-1, 1].map((s) => g.vert({ p: add(p, side, s * w * [0.8, 1, 0.8][j]), alpha: 1, shade: (q.shade ?? 1) * [0.6, 0.9, 1][j], along: j / 2 }, norm(add(face, side, s * 0.4)), fineU(band, span ? hash(i, 38) * 0.5 + (1 + s) / 4 : flip ? (1 - s) / 2 : (1 + s) / 2), span ? hash(i, 37) + span * [0, 0.5, 1][j] : [0.02, 0.5, 0.98][j]));
      if (j) g.I.push(last[0], last[1], row[1], last[0], row[1], row[0]); last = row;
    }));
  }
}

export { DEG, FB };
