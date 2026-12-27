// lane/builder-bar: a garment cut to today's body, let out to a finished one. The geometry alone (the pictures are in docs/BUILDER-BAR.md).
import { describe, expect, it } from 'vitest';
import { letOut, PACK_EASE, under } from './finishedPack';

/** a tube of radius r round the y axis */
function tube(r: number, lo: number, hi: number, rings: number, sides = 40): { P: Float32Array; N: Float32Array; F: number[] } {
  const P: number[] = [], N: number[] = [], F: number[] = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2; P.push(Math.cos(a) * r, lo + ((hi - lo) * i) / rings, Math.sin(a) * r); N.push(Math.cos(a), 0, Math.sin(a)); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + ((j + 1) % sides); F.push(a, b, a + sides, b, b + sides, a + sides); }
  return { P: Float32Array.from(P), N: Float32Array.from(N), F };
}
const radius = (P: Float32Array, v: number): number => Math.hypot(P[v * 3], P[v * 3 + 2]);

describe('letOut', () => {
  const body = tube(0.15, 0, 0.6, 60);
  it('cloth inside a bigger body comes out to its ease, cloth that has room stays', () => {
    const tight = tube(0.14, 0.1, 0.5, 20), out = letOut(tight.P, tight.F, body.P, body.N); for (let v = 0; v < out.length / 3; v++) expect(radius(out, v)).toBeGreaterThan(0.15 + PACK_EASE - 0.0015);
    const loose = tube(0.17, 0.1, 0.5, 20); expect(Array.from(letOut(loose.P, loose.F, body.P, body.N))).toEqual(Array.from(loose.P));
  });
  it('a bump under the cloth lifts it smoothly, and a seam the file splits stays shut', () => {
    const P = Float32Array.from(body.P); for (let v = 0; v < P.length / 3; v++) if (Math.abs(P[v * 3 + 1] - 0.3) < 0.05 && P[v * 3] > 0.1) { P[v * 3] *= 1.12; P[v * 3 + 2] *= 1.12; }
    const c = tube(0.157, 0.1, 0.5, 40), n = c.P.length / 3, G = new Float32Array([...c.P, ...c.P]), F = [...c.F.slice(0, c.F.length / 2), ...c.F.slice(c.F.length / 2).map((v) => v + n)], out = letOut(G, F, P, body.N);
    for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) expect(out[v * 3 + k]).toBeCloseTo(out[(v + n) * 3 + k], 6);
    let step = 0; for (let v = 0; v + 40 < n; v++) step = Math.max(step, Math.abs(radius(out, v + 40) - radius(out, v))); expect(step).toBeLessThan(0.011);
  });
});
it('under: the skin a sleeve covers goes, the skin past its edge stays', () => {
  const body = tube(0.05, 0, 0.6, 60), cloth = tube(0.058, 0.2, 0.4, 20), h = under(cloth.P, body.P, body.N); let wrong = 0;
  for (let v = 0; v < h.length; v++) { const y = body.P[v * 3 + 1]; if (y > 0.205 && y < 0.395 && !h[v]) wrong++; if ((y < 0.18 || y > 0.42) && h[v]) wrong++; } expect(wrong).toBe(0);
});
