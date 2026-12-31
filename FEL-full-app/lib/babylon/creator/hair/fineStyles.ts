// THE HAIR LIBRARY (lane/builder-bar, 2026-12-25). Pure. Every style on the finished bodies: the player's, the opponents' and the pair's own heads wear this one set. A style
// is one of a few families (coily, brushed waves, loose locks, tied, two puffs, plaits) with its own numbers, made on the head it is worn on (fineKit.ts). The ids are the
// catalog's, so whatever a player saved or bought keeps its name and gets this hair; the durag and the headwrap are fineCovers.ts's, the hijab finishedAcc.ts's.

import { bandLine, curls, DEG, FB, Scalp, combed, crown, earTop, packed, tufts, fall, fineLine, lock, net, rootsOf, sparse, spotAt, toTie, type Layer, type Spot } from './fineKit';
import { add, clamp, cross, dot, hash, keyed, len, mix, noise3, norm, scale, smooth, sub, type V3 } from './geo';
import { angOf, dirOf } from './headField';
import { rayEllipsoid, tail, type Ctx } from './prims';

type Recipe = (c: Ctx) => void;
/** How much of a fade the cards draw. A thin card is drawn or it is not (the alpha test), so a fade cut into them ends in a step: they stop while the hair is still thick and the paint goes on to the skin. */
const thick = (f: number): number => smooth(0.84, 1, f);
/** Where the cards begin, inside the hairline (metres). A card is cut off hard, so its edge can only be a saw's: it lies on hair already painted, and the paint carries the line. */
const BACK = 0.008;
/** How far down the head carries a hanging strand before the swing comes in: to the neck, and never below the chin (a long neck's skin already goes over to the chest there). */
const swingFrom = (L: Ctx['k']['L']): number => Math.max(L.neckTop - 0.006, L.chin.y + 0.025);
/** At the nape the paint runs further out from under them, as a barber leaves it: how much further in the cards begin there. */
const nape = (q: { a: number }): number => 0.012 * smooth(116, 142, deg(q.a));
/** A fade that looks even: ink is mixed in light, where half of it still looks like skin, so a fade that fell evenly there ended in a step under the hair. */
const seen = (f: number): number => 1 - Math.max(0, 1 - f) ** 2.2;
/** Hair painted on the scalp itself (scalpPaint.ts), the way the finished pair's was: solid under the hair, a few millimetres of soft edge at the line, thinning down a fade. */
function painted(c: Ctx, S: Scalp, o: { fade?: (q: Spot) => number; most?: number; seam?: (p: V3) => number; reach?: number } = {}): void {
  // (not on the ear: it stands off the skull this is measured on, and a dyed bob painted its rim)
  c.g.skin = (a, b, p) => { if (p[1] < S.low(a) - 0.02) return 0; const e = S.edge(a, b, p); if (e < -0.006) return 0; const r = len(p), ear = Math.abs(a) > 60 * DEG && Math.abs(a) < 125 * DEG && p[1] < c.k.L.ear.top + 0.01 ? smooth(0.006, 0.003, r - c.k.r(a, b)) : 1; if (ear <= 0) return 0; const q: Spot = { a, b, d: norm(p), p, r, e, y: p[1] };
    return ear * (o.most ?? 0.96) * smooth(-0.005, (o.reach ?? 0.009) + nape(q), e + 0.6 * Scalp.ragged(p)) * seen(o.fade?.(q) ?? 1) * (o.seam?.(p) ?? 1); };
}
/** Short fine hairs across the hairline, from one temple to the other: no head of hair starts on a drawn line. They grow just outside it and lie back into the hair. */
function shorts(c: Ctx, S: Scalp, skip?: (q: Spot) => boolean): void {
  const n = at(c, 96, 40, 0);
  for (let i = 0; i < n; i++) {
    const a = mix(-80, 80, (i + 0.8 * hash(i, 64)) / n) * DEG, b = c.k.betaAt(a, S.low(a) - 0.0015 + 0.003 * hash(i, 65)), q = spotAt(c, S, a, b); if (skip?.(q)) continue;
    const up = spotAt(c, S, a * 0.97, b + 9 * DEG), F = fall(c, q, { length: 0.012 + 0.01 * hash(i, 66), off: 0.0006, comb: norm(sub(up.p, q.p)), seed: 640 + i, messy: 0.45, fall: 0.6, rise: 0.06, face: 0 }); if (F.P.length < 2) continue;
    // (few and wide on a phone: standing up they read as a torn edge, so they lie)
    if (c.tier === 'mobile') F.P.forEach((p, j) => { const [x, y] = angOf(p[0], p[1], p[2]), l = len(p), most = c.k.r(x, y) + 0.001 + 0.0009 * j; if (l > most) F.P[j] = scale(p, most / l); });
    lock(c, F.P, F.N, { band: FB.wisp, wide: at(c, 0.007, 0.011, 0), shade: 0.8 + 0.2 * hash(i, 67), flat: true, short: true, inner: true });
  }
}
const at = (c: Ctx, d: number, m: number, crowd: number): number => (c.tier === 'desktop' ? d : c.tier === 'mobile' ? m : crowd);
const deg = (a: number): number => Math.abs(a) / DEG;
const ragged = (q: Spot, amp = 1): number => q.e + Scalp.ragged(q.p, amp);
/** Evenly scattered directions over the head's top and sides. */
const dirs = (n: number, seed: number, low = -0.45): V3[] => Array.from({ length: n }, (_, i) => { const y = 1 - (1 - low) * ((i + hash(i, seed)) / n), t = i * 2.399963 + hash(i, seed + 1), r = Math.sqrt(1 - y * y); return [Math.sin(t) * r, y, Math.cos(t) * r] as V3; });

// ── coily: a tight cut, a fade, coils, an afro ────────────────────────────────────────────────────────────────────────

/** The sheet's cuts the outline's small points are made of: on a phone the closed ones, many small whole points standing in the hair; the open ones came apart into crumbs beside it. */
const POINTS = (c: Ctx): readonly [number, number] => (c.tier === 'desktop' ? [5, 6] : [0, 1]);
interface Coily { /** where a ridge's own wall stands (1): it runs down to the skin instead of thinning out over it */ wall?: (q: Spot) => number; line?: (a: number) => number; h: (q: Spot) => number; fade?: (q: Spot) => number; layers?: number; curls?: number; curl?: number; full?: boolean; solid?: number; soft?: number; n?: number; per?: number; streak?: (q: Spot) => number }
function coily(c: Ctx, o: Coily): Scalp {
  const S = new Scalp(c.k, o.line), n = o.layers ?? at(c, 5, 3, 2), soft = o.soft ?? 0.012, solid = o.solid ?? 0.3, H = new Map<Spot, number>();
  painted(c, S, { fade: o.fade });
  const h = (q: Spot): number => { let v = H.get(q); if (v === undefined) { v = o.h(q) * (0.86 + 0.28 * noise3(q.p[0] * 90, q.p[1] * 90, q.p[2] * 90)) * smooth(0.005, 0.026, q.e); H.set(q, v); } return v; };
  const grow = (q: Spot, t: number): number => Math.min(smooth(BACK, BACK + soft + 0.012 * t, ragged(q) - nape(q)), thick(o.fade?.(q) ?? 1));
  // nothing shows through where the hair is long; where it is cut to a few millimetres the scalp does
  const ls: Layer[] = [{ band: FB.coils, off: (q) => h(q) * solid, grow: (q) => grow(q, 0) * Math.max(smooth(0.0035, 0.007, h(q)), o.wall?.(q) ?? 0), shade: () => 0.6, streak: o.streak }];
  // the scalp's own crop: fine hairs where the cut is short and all the way out to the hairline and down the fade
  ls.push({ band: FB.cut + 2, crop: true, off: () => 0.0003, grow: (q) => grow(q, 0), shade: () => 0.8, streak: o.streak });
  // (a phone's outermost net keeps more of its coils: at the sheet's thinnest they came apart into crumbs round the outline)
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; ls.push({ band: Math.min(at(c, 6, 3, 4), Math.round(i ? mix(1, 6, t) : 1)), off: (q) => h(q) * mix(solid * 0.6, 1, t), grow: (q) => Math.min(grow(q, t), smooth(0.0022, 0.0065, h(q))), shade: () => mix(0.6, 1.08, t), streak: o.streak }); }
  crown(c, S, ls, { full: o.full, n: o.n, per: o.per });
  const m = o.curls ?? 420, D = dirs(at(c, m, Math.round(m * 1.3), 0), 41), len_ = o.curl ?? 0.007, long_ = at(c, len_, Math.min(len_, 0.0085), len_);
  // (beside a ridge a phone's wide net stands lower than the height asked at one point: the small points sat in the air there, so they sit at the lowest height round them)
  const seat = (q: Spot, v: number): number => { if (c.tier !== 'mobile') return v; const w = 0.1, own = v; for (const [x, y] of [[w, 0], [-w, 0], [0, w], [0, -w]]) v = Math.min(v, h(spotAt(c, S, q.a + x / Math.max(0.3, Math.cos(Math.asin(clamp(q.d[1], -1, 1)))), clamp(Math.asin(clamp(q.d[1], -1, 1)) + y, -1.5, 1.5)))); return v < 0.72 * own ? v : own; };
  // (pressed under a band as the nets are, fineKit.ts crown: they stood where the bare head has them, in the air over it)
  const flat = (v: number): number => (c.compress ? Math.min(0.02, v * 0.45) : v);
  tufts(c, D.length, (i) => { const [a, b] = angOf(D[i][0], D[i][1], D[i][2]), q = spotAt(c, S, a, b), hh = flat(seat(q, h(q))); if (hh < 0.006 || (b > 1.42 && c.tier === 'mobile') || grow(q, 0.6) < 0.7) return null; const long = Math.min(long_, hh * 0.8) * (0.8 + 0.4 * hash(i, 42)) * mix(0.6, 1, smooth(55, 110, deg(a))); return { p: scale(q.d, (o.full ? c.k.r(a, b, true) : q.r) + hh * at(c, 0.97, 0.95, 0.95)), n: q.d, long: long * at(c, 1, 0.85, 1), wide: long * at(c, 1.25, 1.5, 1.7), shade: at(c, 0.8, 1, 1) + 0.16 * hash(i, 43), streak: o.streak?.(q) }; }, POINTS(c));
  // and along the line, where the cards end: small points of coil, so what stands over the forehead ends in hair
  if (m) { const E = dirs(at(c, 5200, 1500, 0), 45); tufts(c, E.length, (i) => { const [a, b] = angOf(E[i][0], E[i][1], E[i][2]), q = spotAt(c, S, a, b); if (q.e < BACK * 0.7 || q.e > 0.024 || thick(o.fade?.(q) ?? 1) < 0.5) return null; const hh = Math.max(0.0015, flat(h(q))); return { p: scale(q.d, (o.full ? c.k.r(a, b, true) : q.r) + hh * (0.35 + 0.65 * hash(i, 46))), n: q.d, long: at(c, 0.0045, 0.007, 0), wide: at(c, 0.0055, 0.0095, 0), shade: 0.7, streak: o.streak?.(q) }; }, POINTS(c)); }
  return S;
}
/** The sides: full hair above `y0`, thinning over `band` below it down to `floor` (a shadow of cut hair; 0 = skin); the forehead keeps its own line. */
const fadeAt = (c: Ctx, y0: (a: number) => number, band: number, floor = 0) => (q: Spot): number => mix(1, floor + (1 - floor) * smooth(y0(q.a) - band, y0(q.a), q.y + 0.004 * (noise3(q.p[0] * 160, q.p[1] * 160, q.p[2] * 160) - 0.5)), smooth(38, 56, deg(q.a)));

// ── loose: straight, wavy and curly hair ──────────────────────────────────────────────────────────────────────────────

interface Loose {
  part?: number; to: [number, number][]; gap?: number; wide?: number; wave?: { amp: number; period: number }; body?: number; messy?: number; ragged?: number; lift?: number; rise?: number; fall?: number;
  /** the longest a lock is, and that at the sides as a share of it */
  length?: number; sides?: number; /** no lock is longer than this at its place (metres): a cut edge that ends at the line instead of hanging over it in teeth */ trim?: (q: Spot) => number; band?: number; /** it lies on the skull: nothing heaped beside the parting */ flat?: boolean; /** cut to one line */ even?: boolean; comb?: (q: Spot) => V3; keep?: (q: Spot) => boolean; line?: (a: number) => number; face?: number; streak?: (i: number, q: Spot) => boolean; swing?: boolean; base?: number; curlEnds?: boolean; /** see FallSpec */ hug?: boolean;
  /** a phone's curls: fields of coils on the same locks, for bent ribbons of its few triangles drew as zigzags */ coils?: boolean
}
function loose(c: Ctx, o: Loose): Scalp {
  // (long hair takes its sides with it: under it a barber's sideburn hung alone before the ear, a dark tab. A few short hairs' worth of it stay)
  const S = new Scalp(c.k, o.line ?? (o.flat ? fineLine(c.k, { burn: 0.4 }) : undefined)); painted(c, S, o.flat && !o.line ? { fade: (q) => mix(1, smooth(mix(-0.013, -0.004, smooth(66, 74, deg(q.a))), 0.011, q.y - earTop(c.k)), smooth(56, 61, deg(q.a)) * smooth(84, 78, deg(q.a))) } : {}); if (!o.keep || c.tier === 'desktop') shorts(c, S); const g = c.g, L = c.k.L, px = o.part ?? 0, press = c.compress ? 0.45 : 1;
  // (what stands off the head has hair under it, not air)
  const from0 = (q: Spot): number => Math.hypot(q.p[0] - px, 0.5 * Math.max(0, -0.03 - q.p[2])), puffed = !!o.flat && (o.body ?? 0) > 0.0055;
  const bulk = (q: Spot): number => { const d = from0(q);
    // (hair with body stands up from its parting as its locks do, a little under them: with a low cap one saw in under the far side's locks from the other side)
    if (puffed) return 0.9 * (at(c, 0.007, 0.009, 0.005) + (o.body ?? 0) * smooth(0, 0.07, d)) * mix(0.1, 1, smooth(0.004, 0.05, d)) * press * smooth(0.008, 0.035, q.e);
    return ((o.length ?? 1) < 0.07 ? 0 : (o.flat ? 0.0006 : 0.004) + (o.flat ? 0.7 : 0.8) * (o.body ?? 0)) * (o.keep ? 0.3 : 1) * press * smooth(-0.004, 0.04, d) * smooth(0.008, 0.035, q.e); };
  // (a phone's hair that lies flat is one sheet: one light and nearly one shade over the crown and every lock, or each place two of them cross showed as a tear, and each root as a cut strip)
  const sheet = c.tier === 'mobile' && !o.keep && !o.curlEnds && o.band === undefined && (o.length ?? 1) > 0.07 && !!o.flat && !puffed;
  crown(c, S, [{ band: o.coils ? FB.coils : FB.comb, off: (q) => at(c, 0.0006, o.flat ? 0.0008 : 0.0016, 0.003) + bulk(q), grow: (q) => smooth(...((o.keep && c.tier === 'mobile' ? [0.018, 0.032] : [0.01, 0.024]) as [number, number]), ragged(q, 0.8)) * (o.keep && !o.keep(q) ? 0 : 1), crop: !!o.keep && c.tier === 'mobile', shade: (q) => (sheet ? 0.93 : c.tier === 'mobile' && (o.length ?? 1) < 0.07 ? 0.8 : o.keep && c.tier === 'mobile' ? 0.7 : c.tier === 'mobile' && o.flat ? mix(0.95, 0.6, smooth(0.018, 0.05, q.e)) : 0.55) }], { turn: true, n: at(c, 42, 24, 12) });
  // (a phone's long hair in more and narrower locks: in a few wide ones the parting stood in steps, like slabs)
  const many = c.tier === 'mobile' && !o.keep && !o.curlEnds && o.band === undefined && (o.length ?? 1) > 0.07;
  const depths = c.tier === 'desktop' ? [[0.001, 1], [0.0032, 1.15], [0.0056, (o.length ?? 1) < 0.07 ? 1.45 : 1.1]] : c.tier === 'mobile' ? (o.flat ? [[0.0022, 1.25], [0.004, 1.45]] : (o.length ?? 1) < 0.07 ? [[0.0018, 1.05], [0.0042, 1.2]] : [[0.0024, 1.25], [0.0062, 1.6]]) : [[0.004, 2.2]];
  // the hair on top comes from beside the parting (and, behind it, from the crown) and runs its whole length: a lock that starts half way down lies under it, its root unseen
  const fromPart = (q: Spot, li: number): boolean => { const back = q.p[2] < -0.045 ? 0.6 * (-0.045 - q.p[2]) : 0; return q.d[1] > 0.45 && Math.abs(q.p[0] - px) < (li === 1 ? 0.05 : mix(0.034, 0.044, smooth(-0.01, 0.03, q.p[2]))) + 0.006 * hash(Math.round(q.a * 50), 8) + back; };
  const over = (q: Spot): number => ((o.length ?? 1) < 0.07 ? 0 : (o.flat ? 0.0012 : 0.0036) * smooth(0.075, 0.004, Math.hypot(q.p[0] - px, 0.7 * Math.max(0, -0.045 - q.p[2]))));   // nearer the parting, further out
  const all: { P: V3[]; N: V3[]; wide: number; band: number; shade: number; streak: number; flat: boolean; inner: boolean; soft: boolean; even: boolean; close: boolean; short: boolean; long: boolean }[] = [];
  depths.forEach(([off, wide], li) => rootsOf(c, S, (o.gap ?? 0.0155) * wide * at(c, 1, 1.02, 1.5) * (many ? 0.76 : 1), 100 + li, { inside: o.keep && c.tier === 'mobile' ? 0.002 + 0.004 * li : 0.006 + 0.004 * li, dense: o.keep && c.tier === 'mobile' ? (q) => mix(0.62, 1, smooth(0.012, 0.03, q.e)) : undefined, keep: (q) => (!o.keep || o.keep(q)) && (!o.flat || Math.abs(deg(q.a)) > 112 || q.p[1] > L.ear.y + 0.035) && ((li === 0 && !(o.flat && q.d[1] > 0.42)) || (o.length ?? 1) < 0.07 || fromPart(q, li) || (!!o.flat && li === 1 && q.d[1] > 0.4 && q.p[2] < -0.015)) }).forEach((q, i) => {
    const id = li * 1000 + i, side = Math.sign(q.p[0] - px) || 1, back = smooth(...((o.length ?? 1) < 0.07 ? [0.03, -0.05] : [0.0, -0.075]) as [number, number], q.p[2]), wall = smooth(0.85, 0.35, q.d[1]) * ((o.length ?? 1) > 0.07 ? smooth(42, 74, deg(q.a)) : 1);
    const own = o.comb?.(q), ahead = o.flat ? smooth(0.0, 0.05, q.p[2]) : 0, comb: V3 = own ?? (ahead ? [side, 0, -0.75 * ahead] : null) ?? [mix(side * (1 - back), 0, wall), -wall, mix(-0.12 - 0.88 * back, -0.15 * back, wall)];
    const to = keyed(o.to, deg(q.a)) + (o.ragged ?? 0.012) * 2 * (hash(id, 3) - 0.5), long = (o.length ?? 1) * (0.8 + 0.35 * hash(id, 4)) * mix(o.sides ?? 1, 1, smooth(L.ear.top, L.ear.top + 0.06, q.y)), cutTo = o.trim ? Math.min(long, o.trim(q)) : long;
    const F = fall(c, q, { to, length: cutTo, off: (off * (o.lift ?? 1) + over(q)) * press, comb, seed: id, messy: o.messy, wave: o.wave, rise: (o.rise ?? 0.05) * (1 - 0.5 * wall) * (li === 2 && (o.length ?? 1) > 0.07 ? 0.5 : 1), fall: o.fall, lies: (!!o.keep || many) && c.tier === 'mobile', cap: many && o.flat && !puffed ? 0.0036 + 0.0008 * li : undefined, face: o.face ?? (o.flat ? 76 : undefined), body: (o.body ?? 0) * press, swept: o.flat ? 0.22 * ahead : undefined, straight: o.flat, part: o.flat ? px : undefined, hug: o.hug, snug: o.flat ? 0.75 : undefined });
    if (F.P.length < 4) return;
    all.push({ ...F, wide: (o.wide ?? 0.02) * at(c, 1, 1.5, 2.4) * (many ? 0.62 : 1) * (0.8 + 0.4 * hash(id, 5)) * (q.e < 0.01 ? 0.8 : 1), band: o.coils ? FB.cut + (li ? 4 : 2) : li === 0 ? FB.lock + (i % 3) : o.band ?? FB.lock + Math.floor(3 * hash(id, 6)), shade: (li === 0 && depths.length > 1 ? (sheet ? 0.88 : 0.66) : li === 1 && depths.length > 2 ? 0.86 : 1) * (sheet ? 0.94 + 0.12 * hash(id, 7) : 0.88 + 0.24 * hash(id, 7)), long: sheet, streak: o.streak?.(id, q) ? 1 : 0, flat: li === 0, soft: (!!o.flat || !!o.keep || (o.length ?? 1) < 0.07) && q.e > (o.keep ? 0 : 0.02), even: !!o.even, close: !!o.flat || !!o.keep, short: !!o.keep, inner: (q.e > 0.012 && Math.abs(q.p[0] - px) > 0.02) || (!!o.keep && c.tier === 'mobile') });
  }));
  hang(c, all, o.swing !== false && c.sway > 0 ? swingFrom(L) : null);
  return S;
}
interface Hair { P: V3[]; N: V3[]; wide: number; band: number; shade: number; streak: number; flat: boolean; inner?: boolean; short?: boolean; /** its root thins out over the hair it starts on */ soft?: boolean; /** … over twice as far */ long?: boolean; /** it lies close: drawn finer on a phone, so it does not cut in under what it lies on */ close?: boolean; /** cut straight across: it keeps its hair to the end and thins only over the last of it */ even?: boolean }
/** A fringe swept from the parting across the brow to the far temple, and down before that ear: `px` is where the parting is; it goes to the other side. */
function fringe(c: Ctx, px: number): void {
  const k = c.k, L = k.L, to = px < 0 ? 1 : -1, n = at(c, 26, 12, 8), all: Hair[] = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, h = (j: number): number => hash(i, 300 + j) - 0.5, P: V3[] = [], N: V3[] = [];   // u: 0 the lock that lies lowest on the brow, 1 the one nearest the crown
    const a0 = Math.atan2(px, mix(0.085, 0.045, u)), y0 = mix(L.hairFront + 0.012, L.hairFront + 0.05, u), a1 = to * mix(64, 80, u) * DEG, y1 = mix(L.brow + 0.004, L.ear.top + 0.03, u) + 0.004 * h(1), end = L.chin.y + 0.012 + 0.012 * h(2);
    for (let s = 0; s <= 28; s++) {
      const t = s / 28, q = Math.min(1, t / 0.58), a = mix(a0, a1, 1 - (1 - q) ** 1.35) + 0.02 * h(3), y = t < 0.58 ? mix(y0, y1, q ** 1.7) : mix(y1, end, (t - 0.58) / 0.42), b = k.betaAt(a, y), d = dirOf(a, b);
      P.push(scale(d, Math.max(k.r(a, b) + (0.0035 + 0.005 * smooth(0, 0.3, t) + 0.0012 * (i % 3)) * (c.compress ? 0.6 : 1), k.r(a, b, true) + 0.002))); N.push(d);
    }
    for (let s = 0; s < 6; s++) for (let j = 1; j < P.length - 1; j++) P[j] = add(scale(P[j], 0.5), add(P[j - 1], P[j + 1]), 0.25);
    all.push({ P, N, wide: at(c, 0.017, 0.022, 0.034) * (0.85 + 0.3 * hash(i, 310)), band: FB.lock + (i % 3), shade: 0.86 + 0.2 * hash(i, 311), streak: 0, flat: c.tier !== 'desktop', soft: true, even: true, long: c.tier === 'mobile' });
  }
  hang(c, all, null);
}
/** Draw locks, each one piece from root to tip; one that hangs under `y` rides one of a few swing chains by where it hangs: on the head it is the head's, below `y` the swing's. */
function hang(c: Ctx, all: readonly Hair[], y: number | null): void {
  const g = c.g, cut = all.map((h) => (y == null ? -1 : h.P.findIndex((p, i) => p[1] < y && i > 1 && i < h.P.length - 3))), quarter = (p: V3): number => { const a = angOf(p[0], 0, p[2])[0]; return Math.floor((((a < 0 ? a + 2 * Math.PI : a) / (2 * Math.PI)) * 4 + 4) % 4); };
  // (a lock or two alone in a front quarter ride with the back's: on a swing of their own they flew out beside the head as one loose strand)
  const alone = [0, 1, 2, 3].map((q) => all.filter((h, i) => cut[i] >= 0 && quarter(h.P[cut[i]]) === q).length), most = Math.max(...alone), sector = (p: V3): number => { const q = quarter(p); return alone[q] < 0.2 * most ? (q === 0 ? 1 : q === 3 ? 2 : q) : q; };
  const sum = [0, 1, 2, 3].map(() => ({ n: 0, root: [0, 0, 0] as V3, end: [0, 0, 0] as V3 }));
  all.forEach((h, i) => { if (cut[i] < 0) return; const s = sum[sector(h.P[cut[i]])]; s.n++; s.root = add(s.root, h.P[cut[i]]); s.end = add(s.end, h.P[h.P.length - 1]); });
  const chain = sum.map((s) => { if (!s.n) return -1; const root = scale(s.root, 1 / s.n), end = scale(s.end, 1 / s.n), d = sub(end, root); return g.addChain({ attach: 'Neck', root, dir: norm(d), length: Math.max(0.02, len(d)), swing: c.sway, from: y! }); });
  all.forEach((h, i) => {
    const look = { big: h.band < FB.cuts, band: h.band, wide: h.wide, shade: h.shade, streak: h.streak, flat: h.flat, inner: h.inner, short: h.short, from: h.long ? 0.93 : c.tier === 'mobile' && h.soft && !h.close ? 0.72 : undefined, level: h.long, alpha: h.soft || h.even ? (t: number) => (h.soft ? mix(h.long ? 0.25 : 0.4, 1, smooth(0, h.long ? 0.26 : 0.12, t)) : mix(0.45, 1, smooth(0, 0.06, t))) * (h.even ? mix(1, 0.5, smooth(0.955, 1, t)) : h.band < FB.cuts ? mix(1, 0.5, smooth(0.85, 1, t)) : 1) : undefined, v1: h.even ? 0.8 : h.band === FB.coils || h.band < FB.cuts ? 0.01 + (h.P.length * 0.006) / (8 * h.wide) : undefined, tol: h.band === FB.curl ? at(c, 0.0022, 0.0028, 0.008) : (h.even || h.close) && c.tier === 'mobile' ? 0.0013 : undefined }, m = cut[i];
    lock(c, h.P, h.N, m < 0 ? look : { ...look, chain: chain[sector(h.P[m])] });
    // (and curls standing out of them all the way down: flat fields alone hung like a towel)
    if (look.big && !h.flat) curls(c, Math.floor(h.P.length / 4), (j) => { const a = Math.min(h.P.length - 1, 3 + Math.floor(4 * hash(i, 64)) + j * 4 + Math.floor(3 * hash(i * 97 + j, 61))); return a < 6 ? null : { p: h.P[a], n: h.N[a], long: 0.017 * (0.8 + 0.4 * hash(i * 97 + j, 62)), wide: 0.022, shade: h.shade * (0.8 + 0.3 * hash(i * 97 + j, 63)), lean: [0, -1.3, 0], chain: m >= 0 ? chain[sector(h.P[m])] : -1, streak: h.streak }; }, FB.cut + 4, 0, 0.12);
  });
}

// ── tied: a tail, a bun, puffs ────────────────────────────────────────────────────────────────────────────────────────

/** The hairline of hair drawn back off the face. */
const drawn = (c: Ctx): Scalp => { const S = new Scalp(c.k, fineLine(c.k, { back: true })); painted(c, S); shorts(c, S); return S; };
/** Hair combed to one tie: a net, then locks over it. `keep` leaves a side to another tie. */
function slick(c: Ctx, S: Scalp, a: number, b: number, o: { keep?: (q: Spot) => boolean; coily?: boolean; off?: number; knot?: number; /** the nets go on over the parting where another tie's begin: no bare line between them */ net?: (q: Spot) => boolean } = {}): { knot: V3; n: V3 } {
  const n = dirOf(a, b), base = c.k.surf(a, b), knot = add(base, n, o.knot ?? 0.01), k = o.keep, kn = o.net ?? k;
  crown(c, S, [{ band: FB.cut + 2, crop: true, off: () => 0.0003, grow: (q) => smooth(BACK, BACK + 0.013, ragged(q) - nape(q)) * (k && !k(q) ? 0 : 1), shade: () => at(c, 0.7, 0.84, 0.7) }]);
  combed(c, S, n, [
    { band: FB.comb, off: () => 0.0008, grow: (q) => smooth(0.012, 0.027, ragged(q) - nape(q)) * (kn && !kn(q) ? 0 : 1), shade: () => at(c, 0.62, 0.86, 0.62) },   // (a phone's locks are few: where none lies, the hair under them showed as a dark patch)
    { band: o.coily && c.tier === 'desktop' ? FB.cut + 2 : FB.comb, off: () => 0.0026, grow: (q) => 0.85 * smooth(0.016, 0.032, ragged(q) - nape(q)) * (kn && !kn(q) ? 0 : 1), shade: () => 0.95 },
  ]);
  // (coily hair drawn to two sides on a phone is the combed layers alone: the few wide locks a phone can pay for lay on them as patches)
  if (c.tier === 'desktop' || (c.tier === 'mobile' && !o.coily)) [[0.0022, 1], [0.0046, 1.35]].slice(0, at(c, 2, 1, 0)).forEach(([off, wide], li) => rootsOf(c, S, 0.0145 * wide * at(c, 1, 1.9, 2), 300 + li, { inside: BACK + 0.005 * li, keep: (q) => q.e > BACK + nape(q) && (!k || k(q)), close: 0.5 }).forEach((q, i) => {
    const id = li * 1000 + i, F = toTie(c, q, knot, (o.off ?? 1) * off); if (F.P.some((p, j) => j && len(sub(p, F.P[j - 1])) > 0.022)) return;
    lock(c, F.P, F.N, { band: o.coily ? FB.comb : FB.lock + Math.floor(3 * hash(id, 6)), wide: 0.017 * at(c, 1, 1.7, 2) * (0.8 + 0.4 * hash(id, 5)) * mix(0.5, 1, smooth(0.004, 0.016, q.e)), shade: 0.82 + 0.3 * hash(id, 7), v1: 0.62, flat: li === 0, blunt: true, alpha: (t) => mix(0.42, 1, smooth(0, 0.16, t)) });
  }));
  return { knot, n };
}
/** Short hairs that never reach the tie, along the hairline. */
function strays(c: Ctx, S: Scalp, toward: V3, n: number, long = 0.03): void {
  const D = dirs(at(c, n * 7, n, 0), 71, -0.5); let k = 0;
  for (const d of D) { if (k >= n) return; const [a, b] = angOf(d[0], d[1], d[2]), q = spotAt(c, S, a, b); if (q.e < 0 || q.e > 0.012) continue; k++; const F = fall(c, q, { length: long * (0.6 + 0.7 * hash(k, 72)), off: 0.003, comb: add(norm(sub(toward, q.p)), [0, 0.15, 0]), seed: 700 + k, messy: 0.5, fall: 0.2, rise: 0.25 }); lock(c, F.P, F.N, { band: FB.wisp, wide: 0.012, shade: 1, flat: true }); }
}
/** The band round a tie. */
function band(c: Ctx, p: V3, n: V3, r: number): void {
  const u = norm(cross(n, [0.3, 1, 0.2])), v = cross(n, u), ring: V3[] = []; for (let i = 0; i <= 14; i++) { const t = (i / 14) * Math.PI * 2; ring.push(add(add(p, u, Math.cos(t) * r), v, Math.sin(t) * r)); }
  c.g.with({ shade: 0.45 }, () => c.g.tube(ring, () => 0.0035, 6)); c.anchors.bases.push({ p, t: n, r: r * 1.35, chain: -1 });
}
function tailOf(c: Ctx, knot: V3, n: V3, o: { long: number; wave?: number; band?: number; attach?: 'Head' | 'Neck'; bush?: number; count?: number; wide?: number; out?: number; /** the bearing it hangs at, on the shoulder (degrees) */ front?: number; /** its locks end close together: a cut tail, not a few loose strings */ even?: boolean; /** and each keeps its hair to the end: the sheet's own thin tips hung from it as strings */ blunt?: boolean }): void {
  const u = norm(cross(n, [1, 0, 0.01])), w = cross(n, u), m = at(c, o.count ?? 40, 24, 6), all: Hair[] = [], k = c.k;
  for (let i = 0; i < m; i++) {
    const a = i * 2.39996, rr = Math.sqrt((i + 0.5) / m), d = add(scale(u, Math.cos(a) * rr), w, Math.sin(a) * rr), long = o.long * (o.even ? 0.95 + 0.08 * hash(i, 81) : 0.82 + 0.26 * hash(i, 81)), st = 0.008, P: V3[] = [add(knot, d, 0.007)], N: V3[] = [norm(add(d, n, 0.25))]; let v = norm(add(scale(n, o.out ?? 1), d, at(c, 0.34, 0.14, 0.5)));
    for (let s = st; s < long; s += st) { v = norm(add(v, [0, -1, 0], st / 0.03)); let x = add(P[P.length - 1], v, st); const [ax, bx] = angOf(x[0], x[1], x[2]); if (x[1] > k.L.chin.y - 0.015) { const R = len(x), need = k.r(ax, bx, true) + 0.014 + at(c, 0.012, 0.007, 0.012) * rr; if (R < need) x = scale(x, need / R); } else { if (o.front) { const A = mix(Math.abs(ax), o.front * DEG, 0.14) * Math.sign(ax), R0 = Math.hypot(x[0], x[2]); x = [Math.sin(A) * R0, x[1], Math.cos(A) * R0]; } const R = Math.hypot(x[0], x[2]) || 1e-6, need = k.horiz(ax, x[1]) + 0.012 + at(c, 0.014, 0.008, 0.014) * rr; if (R < need) x = [x[0] * need / R, x[1], x[2] * need / R]; } P.push(x); N.push(norm(add(d, [0, 0, -0.2]))); }
    const nP = P.length - 1; for (let j = 1; j <= nP; j++) { const t = j / nP, b = (o.bush ?? 0.018) * at(c, 1, 0.3, 1) * Math.sin(Math.PI * 0.8 * t) + (o.wave ?? 0) * Math.sin(j * 0.9 + 6.28 * hash(i, 82)) * smooth(0, 0.3, t); P[j] = add(P[j], d, b); }
    all.push({ P, N, wide: (o.wide ?? 0.021) * at(c, 1, 1.25, 2.2), band: o.band ?? FB.lock + (i % 3), shade: mix(0.62, 1.08, rr) * (0.9 + 0.2 * hash(i, 83)), streak: hash(i, 84) < 0.18 ? 1 : 0, flat: rr < 0.6 });
  }
  let chain = -1; if (c.sway > 0) { const end = all.reduce((s, h) => add(s, h.P[h.P.length - 1], 1 / all.length), [0, 0, 0] as V3), d = sub(end, knot); chain = c.g.addChain({ attach: o.attach ?? 'Head', root: knot, dir: norm(d), length: Math.max(0.02, len(d)), swing: c.sway }); }
  // the hair inside the tail: between the locks one saw the sky between them, and into the tie from above; and each lock faces out from that middle, so none stands edgeways where the tail turns down
  {
    const len0 = Math.min(...all.map((h) => h.P.length)), core = Array.from({ length: len0 }, (_, j) => all.reduce((s, h) => add(s, h.P[j], 1 / all.length), [0, 0, 0] as V3)), Q = core.slice(0, Math.floor(0.8 * len0)).filter((_, j, a) => j < 9 || j % 3 === 0 || j === a.length - 1), wide = 0.0085 + (o.bush ?? 0.018) * 0.4;
    for (const h of all) h.N = h.P.map((p, j) => { const m0 = Math.min(j, len0 - 1), T = norm(sub(core[Math.min(len0 - 1, m0 + 1)], core[Math.max(0, m0 - 1)])), x = sub(p, core[m0]), y = add(x, T, -dot(x, T)); return len(y) > 1e-4 ? norm(add(norm(y), h.N[j], 0.15)) : h.N[j]; });
    if (len0 > 6) c.g.with({ chain, shade: 0.6 }, () => c.g.tube([add(knot, n, -0.004), ...Q], (t) => mix(0.006, wide, smooth(0, 0.1, t)) * mix(1, 0.25, smooth(0.35, 1, t)), 7));
  }
  for (const h of all) lock(c, h.P, h.N, { band: h.band, wide: h.wide, shade: h.shade, streak: h.streak, flat: h.flat, chain, tol: c.tier === 'mobile' ? 0.0015 : undefined, ...(o.blunt ? { v1: 0.72, alpha: (t: number) => mix(0.45, 1, smooth(0, 0.06, t)) * mix(1, 0.6, smooth(0.965, 1, t)) } : {}) });
  const e = all[0].P; c.anchors.ends.push({ p: e[e.length - 2], t: norm(sub(e[e.length - 1], e[e.length - 2])), r: 0.012, chain });
}
/** A bun: a rope of hair, itself wound from locks, coiled round on the tie. */
function bunOf(c: Ctx, knot: V3, n: V3, R: number, turns = 2.1, small = false): void {
  const u = norm(cross(n, [1, 0.1, 0])), w = cross(n, u), rope = R * 0.4, steps = small ? at(c, 26, 16, 10) : at(c, 46, 26, 14), core: V3[] = [];
  for (let i = 0; i <= steps; i++) { const t = i / steps, a = t * turns * Math.PI * 2 + 0.6, r = mix(R - rope * 0.55, R * 0.16, smooth(0.25, 1, t)); core.push(add(add(add(knot, n, rope * 0.75 + R * 0.75 * smooth(0.3, 1, t)), u, Math.cos(a) * r), w, Math.sin(a) * r)); }
  c.g.with({ shade: 0.5 }, () => c.g.tube(core, (t) => rope * (t > 0.94 ? 0.6 : 0.9), small ? 5 : at(c, 8, 6, 4)));
  const m = small ? at(c, 5, 0, 0) : at(c, 11, 6, 0);
  for (let s = 0; s < m; s++) {
    const P: V3[] = [], N: V3[] = []; for (let i = 0; i <= steps; i++) { const T = norm(sub(core[Math.min(steps, i + 1)], core[Math.max(0, i - 1)])), out = norm(cross(cross(T, n), T)), sd = cross(T, out), ph = (s / m) * Math.PI * 2 + (i / steps) * turns * 4.4, d = add(scale(out, Math.cos(ph)), sd, Math.sin(ph)); P.push(add(core[i], d, rope * (1 + 0.1 * hash(s, 91)))); N.push(d); }
    lock(c, P, N, { band: FB.lock + (s % 3), wide: (rope * 2 * Math.PI) / m * 1.7, shade: 0.8 + 0.35 * hash(s, 92), v0: 0.06, v1: 0.66, flat: true, streak: s % 5 === 0 ? 1 : 0, tol: 0.0009 });
  }
  for (let i = 0; i < (small ? 0 : at(c, 10, 0, 0)); i++) { const a = hash(i, 93) * 6.28, d = norm(add(add(scale(u, Math.cos(a)), w, Math.sin(a)), n, 0.8 * hash(i, 94))), p = add(add(knot, n, R * 0.5), d, R * 0.9); lock(c, [p, add(add(p, d, 0.012), n, 0.004), add(add(p, d, 0.02), [0, -0.008, 0])], [n, n, n], { band: FB.wisp, wide: 0.01, flat: true }); }
}
/** A ball of coily hair at a tie. */
function puff(c: Ctx, base: V3, n: V3, R: number): void {
  const ctr = add(base, n, R * 0.6); let chain = -1; if (c.sway > 0) chain = c.g.addChain({ attach: 'Head', root: base, dir: n, length: R * 1.8, swing: c.sway });
  const X = norm(cross(n, [0, 0, 1])), Y = cross(n, X), cols = at(c, 24, 18, 12), rows = at(c, 12, 10, 7), L: [number, number, number][] = c.tier === 'desktop' ? [[FB.coils, 0.86, 0.66], [3, 0.94, 0.9], [5, 1.02, 1.08]] : [[FB.coils, 0.9, 0.7], [3, 1, 1]];
  const lump = (d: V3): number => 1 + 0.06 * (noise3(d[0] * 3.1 + base[0] * 40, d[1] * 3.1, d[2] * 3.1) - 0.5) + 0.04 * (noise3(d[0] * 8, d[1] * 8, d[2] * 8) - 0.5);
  const pullAt = (d: V3): number => 1 - 0.16 * smooth(0.2, -0.9, d[0] * n[0] + d[1] * n[1] + d[2] * n[2]);
  const dir = (r: number, i: number): V3 => { const th = mix(0.02, 2.62, r / rows), ph = (i / cols) * Math.PI * 2; return norm(add(add(scale(n, Math.cos(th)), X, Math.sin(th) * Math.cos(ph)), Y, Math.sin(th) * Math.sin(ph))); };
  // (what of the ball would lie in the head lies on it)
  const out = (p: V3): V3 => { const [a, b] = angOf(p[0], p[1], p[2]), R = len(p), on = c.k.r(a, b) + 0.0008; return R < on ? scale(p, on / R) : p; }, inside = (p: V3): boolean => { const [a, b] = angOf(p[0], p[1], p[2]); return len(p) < c.k.r(a, b) + 0.001; };
  c.g.with({ chain }, () => { for (const [b, f, sh] of L) net(c, rows, cols, 2, b, (r, i) => { const d = dir(r, i), pull = pullAt(d); return { p: out(add(ctr, d, R * f * lump(d) * pull)), alpha: 1, shade: sh * (0.75 + 0.5 * noise3(d[0] * 9 + 3, d[1] * 9, d[2] * 9)), along: 0.5 }; }, (r) => (r / rows) * (R * 2.62) / 0.1, (p) => sub(p, ctr)); });
  const D = dirs(at(c, 1400, 420, 0), 61, -1).filter((d) => !inside(add(ctr, d, R * 1.02 * lump(d) * pullAt(d)))); tufts(c, D.length, (i) => ({ p: add(ctr, D[i], R * at(c, 1.02, 0.985, 0.98) * lump(D[i]) * pullAt(D[i])), n: D[i], long: at(c, 0.0065, 0.0052, 0.005) + 0.003 * hash(i, 62), wide: at(c, 0.0075, 0.01, 0.012), shade: at(c, 0.84, 1, 1) + 0.16 * hash(i, 63), chain }), POINTS(c));
  c.anchors.bases.push({ p: add(base, n, 0.004), t: n, r: 0.024, chain: -1 });
}

// ── the styles ────────────────────────────────────────────────────────────────────────────────────────────────────────

const R: Record<string, Recipe> = {};
const top = (q: Spot, side: number, up: number, from: number, to: number): number => mix(side, up, smooth(from, to, q.y + 0.1 * Math.max(0, q.p[2] - 0.05)));

R.Buzz = (c) => { coily(c, { h: () => 0.0032, layers: at(c, 3, 2, 1), curls: 0, soft: 0.009 }); };
R.Fade = (c) => { const e = earTop(c.k) + 0.012; coily(c, { h: (q) => top(q, 0.0015, 0.018, e + 0.012, e + 0.07), fade: fadeAt(c, (a) => mix(e + 0.028, e + 0.014, smooth(100, 150, deg(a))), 0.05), curls: 1100, curl: 0.005 }); };
R.Taper = (c) => { const e = earTop(c.k) + 0.012; coily(c, { h: (q) => top(q, 0.005, 0.027, e + 0.004, e + 0.062), fade: fadeAt(c, (a) => Math.max(c.k.L.nape, fineLine(c.k)(a)) + 0.03, 0.028), curls: 1500, curl: 0.006 }); };
R['Drop Fade'] = (c) => { const e = earTop(c.k) + 0.012; coily(c, { h: (q) => top(q, 0.0018, 0.015, e, e + 0.06), fade: fadeAt(c, (a) => mix(e + 0.034, c.k.L.nape + 0.034, smooth(84, 150, deg(a))), 0.05, 0.1), curls: 1000, curl: 0.005 }); };
R['High-Top Fade'] = (c) => {
  const k = c.k, e = earTop(k) + 0.012, up = k.L.top + 0.031, w = k.L.halfWidth - 0.008, z1 = k.L.foreheadZ + 0.004, z0 = k.L.back - 0.002;
  coily(c, { h: (q) => { const p = 5, zc = (z0 + z1) / 2, zr = (z1 - z0) / 2; let lo = q.r, hi = q.r + 0.12; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, x = scale(q.d, m), v = (Math.abs(x[0]) / w) ** p + (Math.max(0, x[1]) / up) ** p + (Math.abs(x[2] - zc) / zr) ** p; if (v < 1) lo = m; else hi = m; } return mix(0.0018, Math.max(0.004, lo - q.r), smooth(e + 0.026, e + 0.05, q.y)); }, fade: fadeAt(c, () => e + 0.036, 0.055, 0.2), solid: 0.86, curls: 1500, curl: 0.005, n: at(c, 48, 24, 16) });
};
R.Afro = (c) => afro(c, 0.058);
/** An afro standing `out` off the head. */
function afro(c: Ctx, out: number, phone = 24, banded = false): void {
  // (`banded`: drawn in where a headband goes, two thirds of the way at the band's middle, back to its own shape 3 cm above and below. assumption: by eye)
  const line_ = banded ? bandLine(c.k) : null, tied = (q: Spot): number => (line_ ? 1 - 0.66 * Math.exp(-(((q.p[1] - line_.at(q.p[2])) / 0.019) ** 2)) : 1);
  const k = c.k, ctr: V3 = [0, 0.03, -0.016], rad: V3 = [k.L.halfWidth + out, k.L.top - 0.03 + out, (k.L.foreheadZ - k.L.back) / 2 + out - 0.006];
  const L = k.L, line = (a: number): number => keyed([[0, L.hairFront], [28, L.hairFront - 0.003], [44, L.hairFront - 0.014], [56, earTop(k) + 0.018], [63, earTop(k) - 0.008], [70, L.ear.bottom + 0.026], [80, L.ear.bottom + 0.016], [108, L.ear.bottom + 0.008], [126, L.nape + 0.014], [180, L.nape]], deg(a));
  coily(c, { line, full: true, solid: 0.8, soft: 0.01, h: (q) => Math.max(0.004, tied(q) * (rayEllipsoid(q.d, ctr, rad) - k.r(q.a, q.b, true)) * Math.pow(smooth(-0.002, mix(0.034, 0.012, smooth(45, 75, deg(q.a))), q.e), 0.6) * (0.93 + 0.08 * noise3(q.d[0] * 4, q.d[1] * 4, q.d[2] * 4) + 0.06 * noise3(q.d[0] * 13, q.d[1] * 13, q.d[2] * 13))), curls: 5600, curl: 0.0068, n: at(c, 40, phone, 16), per: 2, layers: at(c, 4, 3, 2) });
}
R.Mohawk = (c) => { coily(c, { h: (q) => mix(0.0016, 0.052 * (1 - 0.35 * smooth(0, -0.09, q.p[2])), smooth(0.030, 0.016, Math.abs(q.p[0]))), fade: (q) => mix(0.45, 1, smooth(0.042, 0.034, Math.abs(q.p[0]))), wall: (q) => smooth(0.038, 0.034, Math.abs(q.p[0])), solid: 0.72, curls: 700, curl: 0.012, n: at(c, 60, 40, 20) }); };
R.Frohawk = (c) => { const e = earTop(c.k) + 0.012; coily(c, { h: (q) => mix(top(q, 0.002, 0.007, e, e + 0.05), 0.046 * (1 - 0.3 * smooth(-0.02, -0.1, q.p[2])), smooth(0.052, 0.022, Math.abs(q.p[0]))), fade: (q) => Math.max(fadeAt(c, () => e + 0.03, 0.05, 0.3)(q), smooth(0.05, 0.03, Math.abs(q.p[0]))), wall: (q) => smooth(0.06, 0.056, Math.abs(q.p[0])), solid: 0.6, curls: 480, curl: 0.013, n: at(c, 46, 36, 18) }); };
R.Waves = (c) => {
  // brushed waves: rings round the crown's whorl, a little swirl, no two rings alike
  const S = new Scalp(c.k), pole = dirOf(Math.PI, 60 * DEG), ring = (d: number, t: number): number => 0.5 + 0.5 * Math.sin((d / 0.0145) * Math.PI * 2 + 0.55 * Math.sin(t * 3 + d * 40) + 0.3 * Math.sin(t * 7 + 1)), e = earTop(c.k) + 0.012, f = fadeAt(c, (a) => mix(e, c.k.L.nape + 0.028, smooth(84, 140, deg(a))), 0.026);
  painted(c, S, { fade: f }); shorts(c, S, (q) => f(q) < 0.8);
  crown(c, S, [{ band: FB.cut + 2, crop: true, off: () => 0.0004, grow: (q) => Math.min(smooth(BACK, BACK + 0.012, ragged(q) - nape(q)), thick(f(q))), shade: () => 0.8 }]);
  combed(c, S, pole, [{ band: FB.comb, off: () => 0.0018, wave: ring, grow: (q) => Math.min(smooth(BACK, 0.026, ragged(q) - nape(q)), thick(f(q))), shade: () => 0.95 }], { rows: at(c, 84, 60, 20), cols: at(c, 48, 36, 20), deep: 1, even: true });
};
R.Straight = (c) => { const L = c.k.L; loose(c, { part: 0, flat: true, even: true, ragged: 0.0035, to: [[0, L.neckBase - 0.05], [90, L.neckBase - 0.07], [180, L.neckBase - 0.12]], wave: { amp: 0.0006, period: 0.09 }, body: 0.0015, messy: 0.02, rise: 0 }); for (const s of [1, -1]) c.anchors.clips.push(clipAt(c, s, 80, 0.03)); };
R.Streaks = (c) => { const L = c.k.L; loose(c, { part: -0.016, flat: true, rise: 0, to: [[0, L.neckBase], [90, L.neckBase - 0.01], [180, L.neckBase - 0.05]], wave: { amp: 0.002, period: 0.11 }, body: 0.004 }); for (const s of [1, -1]) c.anchors.clips.push(clipAt(c, s, 80, 0.03)); };
R.Wavy = (c) => { const L = c.k.L; loose(c, { gap: 0.0162, wide: 0.0195, part: 0.022, flat: true, rise: 0.02, to: [[0, L.neckBase - 0.02], [90, L.neckBase - 0.04], [180, L.neckBase - 0.09]], wave: { amp: 0.0045, period: 0.085 }, body: 0.006, ragged: 0.018, messy: 0.07 }); for (const s of [1, -1]) c.anchors.clips.push(clipAt(c, s, 80, 0.034)); };
R['Long Layered'] = (c) => { const L = c.k.L; loose(c, { part: -0.02, flat: true, rise: 0.02, to: [[0, L.neckBase - 0.03], [90, L.neckBase - 0.08], [180, L.neckBase - 0.14]], wave: { amp: 0.003, period: 0.12 }, body: 0.005, ragged: 0.075, messy: 0.1 }); for (const s of [1, -1]) c.anchors.clips.push(clipAt(c, s, 80, 0.034)); };
R.Curly = (c) => {
  const L = c.k.L, S = loose(c, { part: 0.018, to: [[0, L.neckBase + 0.03], [90, L.neckBase + 0.02], [180, L.neckBase - 0.02]], band: at(c, FB.curl, FB.cut + 4, FB.curl), wide: at(c, 0.026, 0.022, 0.028), gap: at(c, 0.0205, 0.0145, 0.0168), wave: { amp: at(c, 0.007, 0.003, 0.007), period: at(c, 0.04, 0.06, 0.04) }, flat: true, body: 0.01, ragged: at(c, 0.035, 0.02, 0.035), messy: at(c, 0.14, 0.05, 0.14), rise: 0, coils: c.tier === 'mobile' });
  // over the top and the front it is curls too: small ones standing in the hair, leaning the way it falls, from the hairline to where the locks hang
  const D = dirs(at(c, 3000, 1150, 420), 47); curls(c, D.length, (i) => { const [a, b] = angOf(D[i][0], D[i][1], D[i][2]), q = spotAt(c, S, a, b); if (q.e < 0.004 || q.p[1] < L.ear.top - 0.01 * hash(i, 48) || ((c.tier !== 'mobile' || q.d[1] < 0.45) && smooth(0.0, -0.09, q.p[2]) > 0.35 + 0.65 * hash(i, 49))) return null; const d = q.p[0] - 0.018, far = Math.hypot(d, 0.5 * Math.max(0, -0.03 - q.p[2])), side = Math.sign(d) || 1, up = smooth(0.004, 0.04, q.e), long = at(c, 0.013, 0.014, 0.026) * (0.8 + 0.4 * hash(i, 50)) * mix(0.55, 1, up);
    return { p: scale(q.d, q.r + 0.001 + (at(c, 0.007, 0.009, 0.005) + 0.01 * smooth(0, 0.07, far)) * mix(0.25, 0.95, smooth(0.004, 0.05, far)) * smooth(0.006, 0.035, q.e)), n: q.d, long, wide: long * 1.35, shade: 0.72 + 0.36 * hash(i, 51), lean: c.tier === 'mobile' ? [side * 1.6, -1, -0.7] : [side * 0.9, -0.5, -0.35] }; }, at(c, FB.curl, FB.cut + 4, FB.curl), 0, at(c, 0, 0.12, 0) || undefined);
  for (const s of [1, -1]) c.anchors.clips.push(clipAt(c, s, 80, 0.045)); };
R.Bob = (c) => { const L = c.k.L; loose(c, { part: -0.014, to: [[0, L.chin.y + 0.004], [90, L.chin.y - 0.004], [180, L.chin.y - 0.004]], ragged: 0.0035, even: true, flat: true, rise: 0, body: 0.005, wave: { amp: 0.0006, period: 0.09 } }); for (const s of [1, -1]) c.anchors.clips.push(clipAt(c, s, 75, 0.03)); };
R.Mullet = (c) => { const L = c.k.L; loose(c, { part: 0.01, gap: 0.0132, wide: 0.0155, length: 0.24, sides: 1, to: [[0, L.hairFront - 0.02], [40, L.hairFront - 0.025], [70, L.ear.top - 0.005], [96, L.ear.top - 0.002], [114, L.ear.bottom], [132, L.neckBase - 0.01], [180, L.neckBase - 0.03]], body: 0.006, messy: at(c, 0.2, 0.12, 0.2), ragged: 0.03, face: 0, wave: { amp: 0.003, period: 0.08 } }); };
R.Cropped = (c) => {
  // it lies out from the whorl at the crown, turning a little: forward over the top, down the sides, nothing standing where the ways part
  const L = c.k.L, W = c.k.surf(Math.PI, 62 * DEG); coilyUnder(c, at(c, 0.003, 0.0012, 0.003), 28);
  loose(c, { gap: 0.0115, wide: 0.0135, length: 0.044, to: [[0, L.hairFront - 0.014], [180, L.nape - 0.01]], comb: (q) => { const v = sub(q.p, W), u = norm(add(v, q.d, -(v[0] * q.d[0] + v[1] * q.d[1] + v[2] * q.d[2]))), t = cross(q.d, u); return add(add(u, t, 0.3), [hash(q.p[0] * 90, 5) - 0.5, hash(q.p[1] * 90, 6) - 0.5, 0], 0.3); },
    trim: (q) => { const fr = smooth(40, 22, deg(q.a)) * smooth(0, 0.05, q.p[2]); return Math.min(mix(0.017, 0.044, smooth(L.ear.top + 0.01, L.ear.top + 0.05, q.y)) * mix(0.55, 1, smooth(0.008, 0.035, len(sub(q.p, W)))), Math.max(0.008, q.e + mix(0.003, 0.013, fr))); }, messy: 0.16, rise: 0.16, fall: 0.055, face: 0, ragged: 0.008, swing: false });
};
R.Swept = (c) => { const L = c.k.L, e = earTop(c.k); coilyUnder(c, 0.0035); loose(c, { keep: (q) => q.y > e + 0.016 + 0.01 * noise3(q.p[0] * 90, q.p[1] * 90, q.p[2] * 90), gap: at(c, 0.0098, 0.0082, 0.013), wide: at(c, 0.0115, 0.0072, 0.017), length: 0.1, sides: 0.35, to: [[0, L.nape - 0.01], [180, L.nape - 0.01]], comb: (q) => [q.p[0] * 3 + 0.25, -0.75 * smooth(L.ear.top + 0.05, L.ear.top, q.y), -1], messy: 0.1, rise: 0.4, fall: 0.075, face: 0, ragged: 0.01, body: 0.01, swing: false }); };
R.Spiky = (c) => {
  // hair drawn up into points, each thick at the foot and lying a little back, short at the sides; combed hair under and between them
  coilyUnder(c, 0.004); const S = drawn(c), e = c.k.L.ear.top; combed(c, S, dirOf(Math.PI, 62 * DEG), [{ band: FB.comb, off: () => at(c, 0.003, 0.004, 0.005), grow: (q) => smooth(BACK, 0.024, ragged(q) - nape(q)), shade: () => 0.72 }]);
  for (const [id, q] of rootsOf(c, S, at(c, 0.0155, 0.0185, 0.026), 540, { inside: 0.007, close: 0.9, keep: (q) => q.y > e + 0.012 }).entries()) {
    const tall = mix(0.014, 0.036, smooth(e, e + 0.055, q.y)) * (0.8 + 0.4 * hash(id, 4)), d = norm(add(add(q.d, [0, 0.55, -0.32], smooth(e - 0.02, e + 0.05, q.y)), [hash(id, 1) - 0.5, hash(id, 2) - 0.5, hash(id, 3) - 0.5], 0.45)), lean = [0, -0.1, -0.35] as V3, P: V3[] = [];
    for (let j = 0; j <= 4; j++) { const t = j / 4; P.push(add(add(q.p, d, tall * t - 0.003), lean, tall * 0.35 * t * t)); }
const thick0 = at(c, 0.0088, 0.0104, 0.014) * mix(0.55, 1, smooth(0.03, 0.055, q.y - e + 0.05)), far = c.tier === 'crowd';
    c.g.with({ tex: 0, vLen: 0.05, shade: far ? 0.85 + 0.3 * hash(id, 7) : 0.6 }, () => c.g.tube(P.slice(0, far ? 5 : 4), (t) => (far ? 1 : 0.62) * thick0 * (1 - t) ** 0.75 + 0.0003, at(c, 6, 5, 4), { profile: (_, phi) => 0.8 + 0.2 * Math.cos(phi * 2 + id), attrs: (t) => ({ along: t, root: 0 }) }));
    // the hair itself: locks drawn together from round its foot to the point, ragged at the ends. A cone alone was a thorn
    const u = norm(cross(q.d, [0.3, 0.2, 0.9])), v = cross(q.d, u), n = at(c, 6, 4, 0); for (let s = 0; s < n; s++) {
      const a = (6.283 * (s + 0.7 * hash(id * 8 + s, 9))) / n, out = add(scale(u, Math.cos(a)), v, Math.sin(a)), up = 0.86 + 0.34 * hash(id * 8 + s, 10), L2: V3[] = P.map((x, j) => add(add(x, sub(x, P[0]), up - 1), out, thick0 * (1.15 - 0.95 * (j / 4) ** 0.8)));
      lock(c, L2, L2.map(() => norm(add(out, q.d, 0.35))), { band: FB.lock + ((id + s) % 3), wide: thick0 * 1.7, shade: 0.78 + 0.34 * hash(id * 8 + s, 11), flat: true, short: true, inner: true, tol: 0.0012 });
    }
  }
};
function coilyUnder(c: Ctx, h: number, net = 18): void { const S = new Scalp(c.k); crown(c, S, [{ band: FB.comb, off: () => h, grow: (q) => 0.8 * smooth(0.012, 0.026, ragged(q)), shade: () => (net > 18 && c.tier === 'mobile' ? 0.8 : 0.6) }], { n: at(c, 30, net, 12) }); }
const clipAt = (c: Ctx, s: number, d: number, up: number): { p: V3; n: V3 } => ({ p: c.k.surf(s * d * DEG, c.k.betaAt(s * d * DEG, c.k.L.ear.top + up), 0.012), n: [s, 0.25, 0.15] });

R.Ponytail = (c) => { const S = drawn(c), { knot, n } = slick(c, S, Math.PI, 44 * DEG); strays(c, S, knot, at(c, 16, 0, 0)); band(c, knot, n, 0.0105); tailOf(c, knot, norm(add(n, [0, 0.02, 0])), { long: 0.27 }); };
R.Bun = (c) => { const S = drawn(c), { knot, n } = slick(c, S, Math.PI, 20 * DEG, { knot: 0.004 }); strays(c, S, knot, at(c, 16, 0, 0)); c.anchors.bases.push({ p: knot, t: n, r: 0.03, chain: -1 }); bunOf(c, knot, n, 0.036); for (const s of [1, -1]) c.anchors.clips.push(clipAt(c, s, 100, 0.03)); };
R['Top Knot'] = (c) => { const S = drawn(c), { knot, n } = slick(c, S, Math.PI, 68 * DEG, { knot: 0.004 }); strays(c, S, knot, at(c, 14, 0, 0)); c.anchors.bases.push({ p: knot, t: n, r: 0.028, chain: -1 }); bunOf(c, knot, norm(add(n, [0, 0.3, 0])), 0.034, 2.3); };
R['Space Buns'] = (c) => { const S = drawn(c); for (const s of [1, -1]) { const { knot, n } = slick(c, S, s * 74 * DEG, 50 * DEG, { knot: 0.003, keep: (q) => q.p[0] * s > -0.001, net: (q) => q.p[0] * s > -0.014 }); c.anchors.bases.push({ p: knot, t: n, r: 0.024, chain: -1 }); bunOf(c, knot, norm(add(n, [0, 0.25, 0])), 0.028); } strays(c, S, [0, 0.1, -0.05], at(c, 10, 0, 0)); };
R.Pigtails = (c) => { const S = drawn(c); for (const s of [1, -1]) { const a = s * 116 * DEG, { knot, n } = slick(c, S, a, c.k.betaAt(a, c.k.L.ear.bottom + 0.014), { keep: (q) => q.p[0] * s > -0.001, net: (q) => q.p[0] * s > -0.014 }); band(c, knot, n, 0.009); tailOf(c, knot, norm(add(n, [0, 0.1, 0])), { long: 0.22, count: 24, wide: 0.018, bush: 0.012, front: 44 }); } strays(c, S, [0, 0.02, -0.05], at(c, 10, 0, 0)); for (const s of [1, -1]) c.anchors.clips.push(clipAt(c, s, 75, 0.035)); };
R['Afro Puffs'] = (c) => { const S = drawn(c); for (const s of [1, -1]) { const { n } = slick(c, S, s * 96 * DEG, 44 * DEG, { coily: true, off: 0.6, keep: (q) => q.p[0] * s > -0.001, net: (q) => q.p[0] * s > -0.012 }); puff(c, c.k.surf(s * 96 * DEG, 44 * DEG, 0.002), norm(add(n, [0, 0.12, -0.05])), 0.053); } strays(c, S, [0, 0.1, 0], at(c, 12, 0, 0), 0.018); };

// ── plaits, twists and locs ───────────────────────────────────────────────────────────────────────────────────────────

interface Ropes { /** how far a phone's rope may lie off its true line (metres; .0035 unless said) */ phoneTol?: number; /** how far a strand may leave its own path to save triangles (metres) */ tol?: number; gap: number; r: number; to: [number, number][]; part?: number; length?: number; uneven: number; tex: 0 | 1 | 2; vLen: number; uSpan?: number; lobes?: number; twist?: number; lump?: number; sides?: number; end?: number; messy?: number; back?: boolean }
/** Ropes of hair, each from its own root, falling the way loose hair does. */
function ropes(c: Ctx, o: Ropes): Scalp {
  const S = new Scalp(c.k), g = c.g, L = c.k.L, all: { P: V3[]; N: V3[]; r: number; cut: number; id: number }[] = [], y = c.sway > 0 ? swingFrom(L) : -9, px = o.part ?? 0;
  // (a larger head has its braids a little further apart, not more of them: the count is what a frame can carry)
  const from = rootsOf(c, S, o.gap * Math.max(1, L.halfWidth / 0.0775) * at(c, 1, o.r < 0.0045 ? mix(1.32, 1.42, smooth(0.0738, 0.0755, L.halfWidth)) : mix(1.17, 1.26, smooth(0.0738, 0.0755, L.halfWidth)), 1.9), 500, { inside: 0.003, close: o.back ? 0.66 : 1, row: !o.back, dense: (q) => (o.back ? 1 : mix(1, (o.r * 1.2 + 0.0035) / o.gap, Math.max(smooth(0.024, 0.012, q.e) * smooth(100, 60, deg(q.a)), smooth(0.06, 0.045, q.e) * smooth(62, 45, deg(q.a)), smooth(0.75, 0.9, q.d[1]) * smooth(0.02, -0.02, q.p[2]), 0.9 * smooth(0.02, 0.009, Math.abs(q.p[0] - px)) * smooth(-0.03, 0, q.p[2])))) });
  // the scalp between the roots is painted: hair, and a thin paler parting where two roots' shares meet (as the owner's own locs have it)
  painted(c, S, { most: 0.98, seam: (p) => { let a = 9, b = 9; for (const q of from) { const d = Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return 1 - 0.18 * smooth(0.0034, 0.0008, b - a); } });
  shorts(c, S);
  from.forEach((q, id) => {
    // at the forehead they go up and back over the head; from the temple on, straight down the side, so the temple is under them; on top they leave the parting to both sides
    const side = Math.sign(q.p[0] - px) || 1, D = deg(q.a), back = o.back ? 1 : smooth(0, -0.075, q.p[2]), wall = smooth(0.85, 0.35, q.d[1]) * (o.back ? smooth(70, 110, D) : smooth(42, 74, D)), up = o.back ? 0 : smooth(0.03, 0.062, q.p[2]) * smooth(56, 47, D);
    // (beside the parting itself they run back along it: all of them leaning away left a bare strip from the parting's end over the crown)
    const along = o.back ? 0 : 0.85 * smooth(0.034, 0.004, Math.abs(q.p[0] - px)) * smooth(0.075, 0.05, q.p[2]), plain: V3 = [mix(side * (1 - back) * (1 - along), 0, wall), -wall, mix(mix(-0.12 - 0.88 * back, -1, along), -0.15 * back, wall)], comb: V3 = [mix(plain[0], side * (0.12 + 0.012 * D), up), mix(plain[1], 0, up), mix(plain[2], -1, up)];
    const F = fall(c, q, { to: keyed(o.to, mix(D, 150, up * 0.5)) + o.uneven * 2 * (hash(id, 3) - 0.5), length: (o.length ?? 1) * (0.85 + 0.3 * hash(id, 4)) * (1 + 0.5 * up), off: o.r * (0.8 + 0.7 * smooth(0.2, 0.95, q.d[1])) * (1 - 0.35 * up), snug: up, comb, seed: 900 + id, messy: o.messy ?? 0.08, rise: 0.02 + 0.03 * up, fall: 0.03, swept: 0.3 * up });
    if (F.P.length > 4) all.push({ P: F.P, N: F.N, r: o.r * at(c, 1, 1.25, 1.6) * (0.86 + 0.28 * hash(id, 5)), cut: -1, id });
  });
  if (c.tier !== 'crowd') packed(c, all, o.r * at(c, 1, 1.25, 1.6) * 1.6);
  // each comes out of the scalp: its first hand's breadth of points lies down to the skin (held off it, the row at the forehead stood a centimetre behind its own hairline)
  for (const h of all) for (let i = 0, far = mix(0.032, 0.078, smooth(0.02, 0.05, h.P[0][2])); i < Math.min(far / 0.006 + 1, h.P.length); i++) { const p = h.P[i], l = len(p), [a, b] = angOf(p[0], p[1], p[2]), R0 = c.k.r(a, b); if (l > R0) h.P[i] = scale(p, (R0 + (l - R0) * smooth(-0.004, far, i * 0.006) - 0.3 * h.r * (1 - smooth(0, 2, i))) / l); }   // (its cut end just under the skin)
  for (const h of all) h.cut = h.P.findIndex((p, i) => p[1] < y && i > 1 && i < h.P.length - 3);
  const sec = (p: V3): number => { const a = Math.atan2(p[0], p[2]); return Math.floor((((a < 0 ? a + 2 * Math.PI : a) / (2 * Math.PI)) * 5 + 5) % 5); }, sum = [0, 1, 2, 3, 4].map(() => ({ n: 0, root: [0, 0, 0] as V3, end: [0, 0, 0] as V3 }));
  for (const h of all) if (h.cut > 0) { const m = sum[sec(h.P[h.cut])]; m.n++; m.root = add(m.root, h.P[h.cut]); m.end = add(m.end, h.P[h.P.length - 1]); }
  const chain = sum.map((m) => { if (!m.n) return -1; const root = scale(m.root, 1 / m.n), d = sub(scale(m.end, 1 / m.n), root); return g.addChain({ attach: 'Neck', root, dir: norm(d), length: Math.max(0.02, len(d)), swing: c.sway, from: y }); });
  for (const h of all) {
    const total = h.P.length - 1, piece = (a: number, b: number, ch: number): void => {
      const P = h.P.slice(a, b + 1), keep = [...new Set([0, 2, ...(c.tier === 'mobile' && a === 0 && h.P[0][2] > 0.045 ? [7] : []), ...sparse(P, at(c, o.tol ?? 0.0026, o.phoneTol ?? 0.0035, 0.006))])].filter((i) => i < P.length).sort((x, y) => x - y), Q = keep.map((i) => P[i]), T = keep.map((i) => (a + i) / total), real = (t: number): number => { const x = t * (T.length - 1), i = Math.min(T.length - 2, Math.floor(x)); return mix(T[i], T[i + 1], x - i); };
      void real; const f0 = a / total, f1 = b / total;
      g.with({ chain: ch, tex: o.tex, vLen: o.vLen, uSpan: o.uSpan ?? 1, shade: 0.8 + 0.3 * hash(h.id, 9) }, () => g.tube(Q, (t) => { const u = mix(f0, f1, t); return h.r * mix(0.22, 1, smooth(-0.002, h.P[0][2] > 0.03 ? 0.036 : 0.024, u * total * 0.006)) * (1 - (1 - (o.end ?? 0.55)) * smooth(0.86, 1, u)); }, at(c, o.sides ?? 6, 5, 4), {
        profile: (t, phi) => (o.lobes ? 1 - o.lobes + 2 * o.lobes * Math.abs(Math.cos(phi)) : 1) * (1 + (o.lump ?? 0) * (noise3(t * 14 + h.id, Math.cos(phi) * 1.3, Math.sin(phi) * 1.3) - 0.5)), twist: o.twist ? (t) => t * o.twist! + h.id : undefined, attrs: (t) => ({ along: mix(f0, f1, t), root: 0 }) }));
    };
    piece(0, total, h.cut > 0 ? chain[sec(h.P[h.cut])] : -1);
    const e = h.P[total], m = Math.floor(total * 0.62), ch = h.cut > 0 ? chain[sec(h.P[h.cut])] : -1; if (h.id % 2 === 0) { c.anchors.ends.push({ p: h.P[total - 1], t: norm(sub(e, h.P[total - 1])), r: h.r, chain: ch }); c.anchors.mids.push({ p: h.P[m], t: norm(sub(h.P[m + 1], h.P[m])), r: h.r, chain: ch }); }
  }
  strays(c, S, [0, 0.05, -0.12], at(c, 18, 0, 0), 0.016);
  return S;
}
const boxBraids = (c: Ctx, phoneTol?: number): void => { const L = c.k.L; ropes(c, { part: 0.012, gap: 0.0188, r: 0.0038, to: [[0, L.neckBase - 0.03], [90, L.neckBase - 0.06], [180, L.neckBase - 0.14]], uneven: 0.02, tex: 1, vLen: 0.03, sides: 5, end: 0.5, tol: 0.0036, phoneTol }); };
R['Box Braids'] = (c) => boxBraids(c);
R.Twists = (c) => { const L = c.k.L; ropes(c, { part: -0.01, gap: 0.0185, r: 0.0052, to: [[0, L.mouth.y], [90, L.chin.y - 0.01], [180, L.neckTop - 0.01]], length: 0.2, uneven: 0.018, tex: 1, uSpan: 0.5, vLen: 0.036, lobes: 0.14, twist: 26, sides: 6, end: 0.6, messy: 0.3 }); };
R.Locs = (c) => { const L = c.k.L; ropes(c, { part: 0.008, gap: 0.02, r: 0.0058, to: [[0, L.neckBase], [90, L.neckBase - 0.02], [180, L.neckBase - 0.07]], uneven: 0.03, tex: 2, vLen: 0.05, lump: 0.3, sides: 5, end: 0.45, messy: 0.16 }); };
/** Rows plaited flat to the scalp from the hairline to the nape, the skin clean between them, and a short plait hanging from each. */
R.Cornrows = (c) => {
  const S = drawn(c), k = c.k, n = at(c, 15, 13, 7), r = at(c, 0.0045, 0.0049, 0.0065), wide = k.L.halfWidth - 0.006, rows: { P: V3[]; T: V3[]; i: number }[] = [];
  // the hair between the rows is drawn into them: dark by each row, and one clean parting half way to the next
  painted(c, S, { most: 0.92, seam: (p) => { const t = clamp((Math.atan2(-p[2], p[1]) / DEG + 78) / 286, 0, 1), u = Math.asin(clamp(p[0] / (wide * mix(1, 0.7, smooth(0.45, 1, t))), -0.96, 0.96)) / (1.25 * 0.97), f = ((u + 1) / 2) * (n - 1), d = Math.abs(f - Math.round(f)); return mix(0.22, 1, smooth(0.47, 0.36, d)); } });
  crown(c, S, [{ band: FB.cut + 2, crop: true, off: () => 0.0002, grow: (q) => 0.34 * smooth(0, 0.014, ragged(q)), shade: () => 0.8 }]);
  for (let i = 0; i < n; i++) {
    // each row runs back from its own place on the hairline, drawing in toward the nape
    const x0 = mix(-1, 1, i / (n - 1)) * 0.97, P: V3[] = [];
    for (let j = 0; j <= 72; j++) { const t = j / 72, phi = mix(-78, 208, t) * DEG, x = Math.sin(x0 * 1.25) * wide * mix(1, 0.7, smooth(0.45, 1, t)), p = k.rayToScalp([x, 0, 0], [0, Math.cos(phi), Math.sin(-phi)], false, r * 0.6); if (!p) continue; const [a, b] = angOf(p[0], p[1], p[2]), e = spotAt(c, S, a, b).e; if (e < 0.002) { if (P.length > 6) break; P.length = 0; continue; } P.push(p); }
    if (P.length < 14) continue;
    const e = P[P.length - 1], T: V3[] = []; for (let j = 0; j <= 7; j++) { const y = e[1] - 0.0105 * j, a = Math.atan2(e[0], e[2]), R0 = Math.max(Math.hypot(e[0], e[2]) - 0.002 * j, k.horiz(a, y) + 0.005); T.push(j ? [Math.sin(a) * R0, y, Math.cos(a) * R0] : e); } rows.push({ P, T, i });
  }
  // (row and end are one strand: the head carries it down to the jaw's height, the swing comes in below. As two pieces, the ends stood off their rows when the head tipped)
  if (rows.length) { const y = swingFrom(k.L), low = rows.map((q) => q.T.find((p) => p[1] < y) ?? q.T[7]), m = low.reduce((q, t) => add(q, t, 1 / rows.length), [0, 0, 0] as V3), e = rows.reduce((q, t) => add(q, t.T[7], 1 / rows.length), [0, 0, 0] as V3), d = sub(e, m), chain = c.sway > 0 && len(d) > 0.004 ? c.g.addChain({ attach: 'Neck', root: m, dir: norm(d), length: Math.max(0.03, len(d)), swing: c.sway, from: y }) : -1;
    for (const { P, T, i } of rows) { const Q = [...sparse(P, at(c, 0.0007, 0.0013, 0.004)).map((q) => P[q]), ...T.slice(1)]; Q[0] = scale(Q[0], 1 - (0.6 * r) / len(Q[0]));   // (it starts in the skin and as thin as the first hairs in it: blunt, the rows stood over the brow like pencils)
      c.g.with({ chain, tex: 1, vLen: 0.026, shade: 0.9 + 0.15 * hash(i, 5) }, () => c.g.tube(Q, (t) => r * (0.12 + 0.88 * smooth(0, 0.07, t)) * (1 - 0.45 * smooth(0.92, 1, t)), at(c, 6, 5, 4), { attrs: () => ({ root: 0 }) })); c.anchors.ends.push({ p: T[6], t: norm(sub(T[7], T[6])), r, chain }); } }
  strays(c, S, [0, 0.05, -0.12], at(c, 14, 0, 0), 0.014);
};
R['Bantu Knots'] = (c) => {
  // every part drawn up into its own small knot, the partings showing between them
  const S = drawn(c), knots = rootsOf(c, S, 0.043, 520, { inside: 0.013, close: 1 });
  painted(c, S, { most: 0.95, seam: (p) => { let a = 9, b = 9; for (const q of knots) { const d = Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return mix(0.2, 1, smooth(0.0012, 0.0042, b - a)); } });
  for (const q of knots) { const w = 0.0185; crownPatch(c, q, w); bunOf(c, add(q.p, q.d, 0.0015), q.d, 0.0158, 2.2, true); }
  strays(c, S, [0, 0.05, -0.12], at(c, 20, 0, 0), 0.014);
};
/** Hair drawn from a small round part up to its middle. */
function crownPatch(c: Ctx, q: Spot, w: number): void {
  const u = norm(cross(q.d, [0.2, 1, 0.1])), v = cross(q.d, u), n = at(c, 9, 6, 4);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + hash(q.a, 3), d = add(scale(u, Math.cos(a)), v, Math.sin(a)), P: V3[] = []; for (let j = 0; j <= 3; j++) { const t = j / 3, p = add(q.p, d, w * (1 - 0.8 * t)), [pa, pb] = angOf(p[0], p[1], p[2]); P.push(c.k.surf(pa, pb, 0.0012 + 0.004 * t * t)); } lock(c, P, P.map(() => q.d), { band: FB.lock + (i % 3), wide: (w * 6.28 / n) * 1.25, blunt: true, v1: 0.6, flat: true, shade: 0.75 + 0.3 * hash(i, 4), alpha: (t) => mix(0.5, 1, smooth(0, 0.3, t)) }); }
}
R['Braided Ponytail'] = (c) => { const S = drawn(c), { knot, n } = slick(c, S, Math.PI, 30 * DEG); strays(c, S, knot, at(c, 16, 0, 0)); band(c, knot, n, 0.0115); braidDown(c, knot, n); };
/** One plait of three down the back. */
function braidDown(c: Ctx, knot: V3, n: V3): void {
  const P: V3[] = [], m = at(c, 34, 22, 14); for (let i = 0; i <= m; i++) { const t = i / m; let p = add(add(knot, norm(add(n, [0, 0.05, 0])), 0.026 * Math.sin(Math.min(1, t * 5) * Math.PI / 2)), [0, -1, 0], 0.38 * t ** 1.15); const r = Math.hypot(p[0], p[2]), need = c.k.horiz(Math.PI, p[1]) + 0.02; if (r < need) p = [p[0] * need / r, p[1], p[2] * need / r]; P.push(p); }
  c.g.with({ tex: 0, vLen: 0.05 }, () => tail(c, P, (t) => 0.0175 * (0.55 + 0.45 * smooth(0, 0.08, t)) * (1 - 0.5 * smooth(0.6, 1, t)), { attach: 'Neck', braid: true })); c.anchors.bases.pop();
  const chain = c.g.chains.length - 1; for (let i = 0; i < at(c, 9, 4, 0); i++) { const e = P[m], s = (i - 4) * 0.0028, Q: V3[] = [P[m - 1], add(e, [s, -0.02, 0]), add(e, [s * 2.2, -0.05 - 0.015 * hash(i, 3), 0])]; lock(c, Q, [[0, 0, -1], [0, 0, -1], [0, 0, -1]], { band: FB.lock + (i % 3), wide: 0.012, chain: c.sway > 0 ? chain : -1, flat: true }); }
}

export const FINE_STYLES: Readonly<Record<string, Recipe>> = R;
/** Cuts only an opponent wears (rivalsOne.ts `cut`): nobody can pick them, so they are in no list. Kite is known by a big bun, Halo by a full tail hung low, Colt by locks to the ear, cut blunt,
 *  Umber by an afro cut short, Nyx by a bob swept across her brow and Bolt by hair combed flat back; the library's own differ.
 *  `like` is the library's style they stand in for. assumption: the sizes, by eye against today's bodies. */
export const OPPONENT_STYLES: Readonly<Record<string, { like: string; make: Recipe }>> = {
  'Full Bun': { like: 'Bun', make: (c) => { const S = drawn(c), { knot, n } = slick(c, S, Math.PI, 32 * DEG, { knot: 0.006 }); strays(c, S, knot, at(c, 10, 0, 0)); c.anchors.bases.push({ p: knot, t: n, r: 0.04, chain: -1 }); bunOf(c, knot, norm(add(n, [0, 0.15, 0])), 0.05, 2.4); } },
  'Full Ponytail': { like: 'Ponytail', make: (c) => { const S = drawn(c), { knot, n } = slick(c, S, Math.PI, 30 * DEG); strays(c, S, knot, at(c, 10, 0, 0)); band(c, knot, n, 0.012); tailOf(c, knot, n, { long: 0.24, bush: 0.024, wide: 0.027, count: 48, even: true, blunt: true }); } },
  /** the same afro on a coarser net on a phone: with his headband and his chain it was 600 triangles over what a phone body may be */
  'Light Afro': { like: 'Afro', make: (c) => afro(c, 0.058, 20, true) },
  'Short Afro': { like: 'Afro', make: (c) => afro(c, 0.033, 24, true) },
  /** the same braids with fewer bends on a phone, so that she and her wristbands stay under what a phone body may weigh */
  'Light Box Braids': { like: 'Box Braids', make: (c) => boxBraids(c, 0.0045) },
  'Swept Bob': { like: 'Bob', make: (c) => { const L = c.k.L; loose(c, { part: -0.034, to: [[0, L.chin.y + 0.012], [90, L.chin.y + 0.002], [180, L.chin.y - 0.004]], ragged: 0.0035, even: true, hug: true, flat: true, rise: 0.02, body: 0.005, face: 58, wave: { amp: 0.0006, period: 0.09 }, swing: c.tier !== 'mobile' }); fringe(c, -0.034); } },
  'Combed Back': { like: 'Swept', make: (c) => { const L = c.k.L, e = earTop(c.k); coilyUnder(c, 0.0025); loose(c, { keep: (q) => q.y > e + 0.008, gap: at(c, 0.0098, 0.0082, 0.013), wide: at(c, 0.0125, 0.0085, 0.017), length: 0.1, sides: 0.34, to: [[0, L.nape - 0.01], [180, L.nape - 0.01]], comb: (q) => [q.p[0] * 0.8, -0.12 * smooth(L.ear.top + 0.05, L.ear.top, q.y), -1], messy: 0.03, rise: 0.08, fall: 0.06, face: 0, ragged: 0.004, body: 0.003, swing: false }); } },
  'Short Twists': { like: 'Twists', make: (c) => { const L = c.k.L; ropes(c, { part: -0.01, gap: 0.0185, r: 0.0055, to: [[0, mix(L.mouth.y, L.top, 0.36)], [90, mix(L.mouth.y, L.top, 0.1)], [180, L.neckTop + 0.012]], length: 0.15, uneven: 0.007, tex: 1, uSpan: 0.5, vLen: 0.036, lobes: 0.14, twist: 22, sides: 6, end: 0.85, messy: 0.12 }); } },
};
/** Held back (coordinator, 2026-12-26): a finished body wears these in today's hair, sheet, shading and beard until the library's own is as good as the rest. Take a name out to bring it in. */
export const HELD_BACK: ReadonlySet<string> = new Set(['Curly']);
