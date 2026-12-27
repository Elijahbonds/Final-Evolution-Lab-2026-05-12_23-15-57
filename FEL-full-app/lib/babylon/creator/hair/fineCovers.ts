// THE DURAG AND THE HEADWRAP ON THE FINISHED HEADS (lane/builder-bar, 2026-12-26). Pure. Today's cloth was made for the older head: on these it stood off in facets, and the durag's
// tail went into the back of the jersey. Same names, same colours (the wrap colour and the trim), made on the head they are worn on. The hijab is finishedAcc.ts's.

import { DEG, FB, net } from './fineKit';
import { K, add, hash, mix, norm, scale, smooth, sub, type V3 } from './geo';
import type { Ctx } from './prims';

type Recipe = (c: Ctx) => void;
const at = (c: Ctx, d: number, m: number, crowd: number): number => (c.tier === 'desktop' ? d : c.tier === 'mobile' ? m : crowd);
const deg = (a: number): number => Math.abs(a) / DEG;
/** The cloth's surface at a bearing and a height angle, so far off the scalp. */
const on = (c: Ctx, a: number, b: number, off: number): V3 => c.k.surf(a, b, off, true);
/** Where the cloth begins, as an angle: across the forehead at the hairline, over the ears, round the back above the neck; one easy curve, no corners. */
function hem(c: Ctx): (a: number) => number {
  const n = 180, L = c.k.L; let e = Array.from({ length: n }, (_, i) => { const a = -Math.PI + (i / n) * Math.PI * 2; return c.k.betaAt(a, c.k.hairline(a, 'wrap') - 0.002 + (L.neckBase < L.nape ? 0.016 : 0.01) * smooth(118, 150, deg(a)), true); });
  for (let p = 0; p < 14; p++) { const w = e; e = w.map((x, i) => (w[(i + n - 2) % n] + w[(i + n - 1) % n] + x + w[(i + 1) % n] + w[(i + 2) % n]) / 5); }
  return (a) => { const x = ((((a + Math.PI) / (Math.PI * 2)) % 1 + 1) % 1) * n, i = Math.floor(x); return mix(e[i % n], e[(i + 1) % n], x - i); };
}

const Durag: Recipe = (c) => {
  const cols = at(c, 60, 36, 20), rows = at(c, 22, 13, 8), ang = (i: number): number => -Math.PI + (i / cols) * Math.PI * 2;
  const lowAt = hem(c), low = Array.from({ length: cols + 1 }, (_, i) => lowAt(ang(i))), lie = at(c, 0.0034, 0.0046, 0.006);
  // drawn tight over the head; soft folds gather toward the tie at the back
  const folds = (a: number, t: number): number => 0.0012 * (1 + Math.sin(a * 13)) * smooth(105, 165, deg(a)) * smooth(0.75, 0.1, t);
  c.g.with({ kind: K.fabric }, () => {
    net(c, rows, cols, at(c, 3, 2, 2), FB.plain, (r, i) => { const t = r / rows, a = ang(i); return { p: on(c, a, mix(low[i], 90 * DEG, t), mix(0.002, lie, smooth(0, 0.06, t)) + folds(a, t)), alpha: 1, along: 0.5, shade: 0.9 + 40 * folds(a, t), kind: K.fabric }; }, (r) => (r / rows) * 1.6, (p) => p);
    // the band sewn round the edge, wound on to the knot
    const edge: V3[] = []; for (let i = 0; i <= cols; i++) edge.push(on(c, ang(i), low[i] + 0.045, 0.0028));
    c.g.tube(edge, () => 0.0062, at(c, 6, 5, 4), { profile: (_t, phi) => 0.4 + 0.6 * Math.abs(Math.cos(phi)), attrs: () => ({ along: 0.5, shade: 0.88 }) });
    // the seam down the middle
    const seam: V3[] = [], m = at(c, 26, 16, 8), f = lowAt(0) + 0.06, z = lowAt(Math.PI) + 0.06; for (let j = 0; j <= m; j++) { const th = mix(f, Math.PI - z, j / m); seam.push(th < Math.PI / 2 ? on(c, 0, th, lie + 0.0002) : on(c, Math.PI, Math.PI - th, lie + 0.0002 + folds(Math.PI, (Math.PI - th - lowAt(Math.PI)) / (90 * DEG - lowAt(Math.PI))))); }
    c.g.with({ kind: K.trim }, () => c.g.tube(seam, () => 0.0013, 4, { attrs: () => ({ along: 0.5 }) }));
  });
  const knot = on(c, Math.PI, lowAt(Math.PI) + 0.05, 0.009); let chain = -1;
  c.g.with({ kind: K.fabric }, () => c.g.blob(knot, (d) => 0.0085 * (1 + 0.35 * Math.abs(d[0])), at(c, 8, 6, 4), at(c, 12, 8, 6)));
  // the tail: one soft cloth from the knot, outside the back of the jersey, and the two ends of the band beside it
  const L = 0.15, nr = at(c, 12, 8, 5), nc = at(c, 10, 6, 4); if (c.sway > 0) chain = c.g.addChain({ attach: 'Neck', root: knot, dir: [0, -1, 0], length: L, swing: c.sway });
  const drop = (x: number, y: number, t: number, off: number): V3 => { const a = Math.PI - x / 0.1, R = Math.max(c.k.horiz(a, y) + mix(0.008, 0.029, smooth(0, 0.45, t)) + off, Math.hypot(knot[0], knot[2]) * mix(1, 0.98, t)); return [Math.sin(a) * R, y, Math.cos(a) * R]; };
  c.g.with({ kind: K.fabric, chain }, () => {
    net(c, nr, nc, 2, FB.plain, (r, i) => { const t = r / nr, u = (i / nc) * 2 - 1, w = mix(0.01, 0.031, smooth(0, 0.6, t)), wave = 0.0034 * Math.sin(u * 5.5 + 0.6) * smooth(0, 0.3, t); return { p: drop(u * w, knot[1] - 0.002 - (L - 0.012 * u * u) * t, t, wave), alpha: 1, along: t, shade: 0.9 + 28 * wave, kind: K.fabric }; }, (r) => (r / nr) * 2, (p) => [p[0], 0, p[2]]);
    for (const s of [1, -1]) { const P: V3[] = []; for (let j = 0; j <= 7; j++) { const t = j / 7; P.push(drop(s * mix(0.006, 0.036, smooth(0, 0.8, t)), knot[1] - 0.115 * t * (1 + 0.12 * s), t, 0.005)); } c.g.tube(P, () => 0.0044, 4, { profile: (_t, phi) => 0.3 + 0.7 * Math.abs(Math.cos(phi)), attrs: (t) => ({ along: t, shade: 0.9 }) }); }
  });
};

const Headwrap: Recipe = (c) => {
  // long cloth wound round and round: pleated turns that cross over the forehead, fuller toward the top and the back, the end tucked in at the front
  const cols = at(c, 56, 34, 20), ang = (i: number): number => -Math.PI + (i / cols) * Math.PI * 2, N = at(c, 5, 5, 3), lowAt = hem(c);
  /** how full the wrap is, by how far up it is */
  const full = (a: number, u: number): number => 0.004 + (0.014 + 0.016 * smooth(40, 150, deg(a))) * smooth(0, 0.55, u) * (1 - 0.25 * smooth(0.7, 1, u));
  const put = (a: number, u: number, off: number): V3 => on(c, a, mix(lowAt(a), 90 * DEG, u), full(a, u) + off);
  const rows = at(c, 14, 9, 6);
  net(c, rows, cols, 2, FB.plain, (r, i) => { const u = r / rows, a = ang(i); return { p: put(a, u, -0.003 * smooth(0, 0.1, u) - 0.0025 * smooth(0.1, 0, u)), alpha: 1, along: 0.5, shade: 0.8 + 0.12 * Math.sin(a * 7 + u * 9), kind: K.fabric }; }, (r) => (r / rows) * 1.8, (p) => p);
  const across = at(c, 10, 6, 3);
  for (let n = 0; n < N; n++) {
    const s = n % 2 ? 1 : -1, mid = (n + 0.62) / (N + 0.55), half = 0.72 / N, tilt = n === N - 1 ? 0.05 : 0.075;
    net(c, across, cols, 2, FB.plain, (r, i) => {
      const a = ang(i), w = (r / across) * 2 - 1, u = Math.max(0, Math.min(1, mid + s * tilt * Math.sin(a) * smooth(0, 0.3, mid + 0.12) + w * half)), pleat = Math.sin((w * 2.4 + 0.5 * Math.sin(a * 2 + n)) * Math.PI), rise = (1 - w * w) ** 0.6;
      return { p: put(a, u, -0.0045 + rise * (0.0075 + 0.0008 * n) + 0.0012 * pleat * rise), alpha: 1, along: 0.5, shade: mix(0.7, 1, rise) * (0.93 + 0.1 * pleat) * (0.94 + 0.1 * hash(n, 3)), kind: n === 0 ? K.trim : K.fabric };
    }, (r) => (r / across) * 0.6, (p) => p);
  }
  // the tucked end: a soft knot over the forehead, one turn passing over it
  const f = put(6 * DEG, 0.56, 0.004), n = norm(f), side = norm([n[2], 0, -n[0]]), up = norm(sub([0, 1, 0], scale(n, n[1])));
  c.g.with({ kind: K.fabric }, () => {
    c.g.blob(f, (d) => 0.014 * (1 + 0.4 * Math.abs(d[0] * side[0] + d[1] * side[1] + d[2] * side[2])) * (1 - 0.35 * Math.abs(d[0] * n[0] + d[1] * n[1] + d[2] * n[2])), at(c, 10, 7, 5), at(c, 14, 9, 6));
    const P: V3[] = []; for (let j = 0; j <= 8; j++) { const t = (j / 8) * 2 - 1; P.push(add(add(add(f, side, 0.005 * t), up, 0.0225 * t), n, 0.0115 * Math.sqrt(Math.max(0, 1 - t * t)) - 0.004)); }
    c.g.tube(P, (t) => 0.0088 * mix(0.75, 1, Math.sin(t * Math.PI)), at(c, 8, 6, 4), { profile: (_t, phi) => 0.55 + 0.45 * Math.abs(Math.cos(phi)), attrs: () => ({ along: 0.5, shade: 0.98 }) });
  });
};

/** The coverings made for the finished heads, by catalogue name. */
export const FINE_COVERS: Readonly<Record<string, Recipe>> = { Durag, Headwrap };
