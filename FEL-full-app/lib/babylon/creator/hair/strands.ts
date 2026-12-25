// LOOSE STRANDS (lane/builder-bar, 2026-12-25). Pure. The built hair and beards are smooth shells: from a metre away they read as a moulded cap. On the
// finished bodies the same shells also grow loose hairs: thin blades scattered over the surface by its area, lying the way the hair runs or hanging off the jaw
// (beards). They break the silhouette and the hairline, and carry their own light and dark, so a style reads as hair. Every blade copies the coverage, colour
// inputs and swing chain of the place it grows from. Never on coils (single straight blades there read as thorns: tried 2026-12-25), plaits, locs, cloth or shaved skin.

import { K, TEX, TEX_BANDS, add, clamp, cross, dot, hash, len, norm, scale, sub, type GeoBuilder, type Kind, type V3 } from './geo';
import type { HairTier } from './headKit';

/** The most blades a character grows (three triangles each), and how many a square metre of hair carries. assumption: set by eye on the finished bodies. */
export const STRANDS: Record<HairTier, { max: number; per: number }> = { desktop: { max: 3600, per: 60_000 }, mobile: { max: 420, per: 7_000 }, crowd: { max: 0, per: 0 } };

export function addStrands(g: GeoBuilder, tier: HairTier, room: number): number {
  const S = STRANDS[tier], at = (v: number): V3 => [g.P[v * 3], g.P[v * 3 + 1], g.P[v * 3 + 2]], nt = g.I.length / 3;
  const pick: number[] = [], sum: number[] = [];
  let area = 0;
  for (let t = 0; t < nt; t++) {
    const a = g.I[t * 3], b = g.I[t * 3 + 1], c = g.I[t * 3 + 2], kind = g.kind[a];
    if ((kind !== K.hair && kind !== K.beard) || g.kind[b] !== kind || g.kind[c] !== kind) continue;
    const band = Math.floor(g.UV[a * 2] * TEX_BANDS);
    if ((kind === K.hair && band !== TEX.streak) || Math.min(g.dens[a], g.dens[b], g.dens[c]) < 0.6 || Math.max(g.alpha[a], g.alpha[b], g.alpha[c]) < 0.6) continue;
    const s = len(cross(sub(at(b), at(a)), sub(at(c), at(a)))) / 2;
    if (!(s > 1e-9)) continue;
    area += s * (kind === K.beard ? 2.2 : 1); pick.push(t); sum.push(area);   // a beard is seen closest: twice as thick
  }
  const n = Math.min(S.max, Math.round(area * S.per), Math.floor(room / 3));
  if (!(n > 0)) return 0;
  const u0 = (TEX.plain + 0.5) / TEX_BANDS;
  let j = 0;
  for (let i = 0; i < n; i++) {
    const want = ((i + hash(i, 1)) / n) * area;
    while (j < sum.length - 1 && sum[j] < want) j++;
    const t = pick[j], ia = g.I[t * 3], ib = g.I[t * 3 + 1], ic = g.I[t * 3 + 2];
    let r1 = hash(i, 2), r2 = hash(i, 3); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const w = [1 - r1 - r2, r1, r2], mixv = (f: number[]) => f[ia] * w[0] + f[ib] * w[1] + f[ic] * w[2];
    const A = at(ia), e1 = sub(at(ib), A), e2 = sub(at(ic), A), p = add(add(A, e1, r1), e2, r2);
    const N = norm([0, 1, 2].map((k) => g.N[ia * 3 + k] * w[0] + g.N[ib * 3 + k] * w[1] + g.N[ic * 3 + k] * w[2]) as V3);
    const kind = g.kind[ia] as Kind;
    // the way the hair runs: along v, away from the root (downward where the root is not told)
    const du1 = g.UV[ib * 2] - g.UV[ia * 2], dv1 = g.UV[ib * 2 + 1] - g.UV[ia * 2 + 1], du2 = g.UV[ic * 2] - g.UV[ia * 2], dv2 = g.UV[ic * 2 + 1] - g.UV[ia * 2 + 1], D = du1 * dv2 - du2 * dv1;
    let T: V3 = kind === K.beard ? [p[0] * 1.5, -1, 0.35] : Math.abs(D) > 1e-9 ? scale(add(scale(e2, du1), e1, -du2), Math.sign(D)) : [0, -1, 0];
    T = add(T, N, -dot(T, N)); if (len(T) < 1e-7) T = e1; T = norm(T);
    const S1 = norm(cross(N, T));
    if (kind === K.hair) { const ga = (g.along[ib] - g.along[ia]) * dot(e1, T) + (g.along[ic] - g.along[ia]) * dot(e2, T); if (Math.abs(ga) > 1e-9 ? ga < 0 : T[1] > 0.02) T = scale(T, -1); }
    const turn = (hash(i, 4) - 0.5) * (kind === K.beard ? 1.3 : 0.35), dir = norm(add(scale(T, Math.cos(turn)), S1, Math.sin(turn)));
    const cover = clamp(mixv(g.alpha), 0, 1), q = hash(i, 5);
    const L = (kind === K.beard ? 0.005 + 0.009 * q : 0.02 + 0.022 * q) * (0.45 + 0.55 * cover);
    const lift = kind === K.beard ? L * (0.22 + 0.25 * hash(i, 6)) : 0.0004 + 0.0012 * hash(i, 6);
    const side = norm(cross(dir, N)), wide = (tier === 'desktop' ? 0.0004 : 0.0008) * (0.8 + 0.6 * hash(i, 7)), base = add(p, N, -0.0006);
    const mid = add(add(p, dir, L * 0.5), N, lift), tip = add(add(p, dir, L), N, lift * (kind === K.beard ? 1.5 : 0.7));
    const lit = 0.55 + 0.6 * hash(i, 8), shade = clamp(mixv(g.shade) * lit, 0.2, 1.4), n1 = norm(add(N, side, (hash(i, 9) - 0.5) * 0.9));
    const common = { along: mixv(g.along), dens: mixv(g.dens), streak: g.streak[ia], kind, alpha: 1 } as const, chain = g.chain[ia];
    g.with({ kind, chain, tex: TEX.plain }, () => {
      const v = [add(base, side, wide), add(base, side, -wide), add(mid, side, wide * 0.8), add(mid, side, -wide * 0.8), tip].map((x, o) => g.vert({ p: x, ...common, shade: shade * (o < 2 ? 0.7 : 1), root: o < 2 ? 1 : 0 }, n1, u0, 0.5));
      for (const x of v) g.like.set(x, ia);
      g.I.push(v[0], v[1], v[2], v[2], v[1], v[3], v[2], v[3], v[4]);
    });
  }
  return n;
}
