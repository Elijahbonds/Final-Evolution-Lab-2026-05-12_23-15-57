// lane/builder-bar: loose strands grow only on hair, stay inside the triangles they are given, keep the look of the place they grow from, and are the same every time.
import { describe, expect, it } from 'vitest';
import { GeoBuilder, K, TEX, TEX_BANDS } from './geo';
import { STRANDS, addStrands } from './strands';

const sheet = (kind: 0 | 1 | 3, tex: 0 | 1 | 2, over: object = {}) => {
  const g = new GeoBuilder();
  g.with({ kind, tex, chain: 2, streak: 1 }, () => g.grid(8, 8, (r, c) => ({ p: [c * 0.02 - 0.08, 0.1 - r * 0.02, 0.09], along: r / 8, dens: 0.9, alpha: 0.8, ...over }), { out: () => [0, 0, 1] }));
  return g;
};
describe('addStrands', () => {
  it('grows on hair and beards, never on coils, cloth, plaits or shaved skin', () => {
    expect(addStrands(sheet(K.hair, TEX.streak), 'desktop', 24_000)).toBeGreaterThan(200);
    expect(addStrands(sheet(K.beard, TEX.coil), 'desktop', 24_000)).toBeGreaterThan(200);
    expect(addStrands(sheet(K.fabric, TEX.streak), 'desktop', 24_000)).toBe(0);
    expect(addStrands(sheet(K.hair, TEX.plait), 'desktop', 24_000)).toBe(0); expect(addStrands(sheet(K.hair, TEX.coil), 'desktop', 24_000)).toBe(0);
    expect(addStrands(sheet(K.hair, TEX.streak, { dens: 0.3 }), 'desktop', 24_000)).toBe(0);
    expect(addStrands(sheet(K.hair, TEX.streak), 'crowd', 24_000)).toBe(0);
  });
  it('stays inside the triangles it is given and copies the place it grows from', () => {
    const g = sheet(K.hair, TEX.streak), v0 = g.count, t0 = g.I.length / 3, n = addStrands(g, 'desktop', 90);
    expect(n).toBe(30); expect(g.I.length / 3 - t0).toBe(90); expect(g.count - v0).toBe(150);
    for (let v = v0; v < g.count; v++) {
      expect([g.kind[v], g.chain[v], g.streak[v]]).toEqual([K.hair, 2, 1]); expect(Math.floor(g.UV[v * 2] * TEX_BANDS)).toBe(TEX.plain);
      expect(g.P.slice(v * 3, v * 3 + 3).every(Number.isFinite)).toBe(true); expect(Math.abs(g.P[v * 3 + 2] - 0.09)).toBeLessThan(0.004);
    }
    // straight hair lies the way it runs: away from its root, so every tip is lower than its root
    for (let v = v0; v < g.count; v += 5) expect(g.P[(v + 4) * 3 + 1]).toBeLessThan(g.P[v * 3 + 1]);
  });
  it('is the same every time, and a phone gets few', () => {
    const a = sheet(K.beard, TEX.coil), b = sheet(K.beard, TEX.coil), p = sheet(K.beard, TEX.coil); addStrands(a, 'desktop', 9000); addStrands(b, 'desktop', 9000);
    expect(b.P).toEqual(a.P); expect(addStrands(p, 'mobile', 12_000)).toBeLessThanOrEqual(STRANDS.mobile.max);
  });
});
