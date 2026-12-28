import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLOTH_TAILORED, allTailored, isTailored, tailoredSetUrl } from './clothTailored';
import { kitBodyOf, parseGarmentSet, type SetGarment } from './kitGarmentSet';

const read = (f: string): SetGarment[] => { const b = readFileSync(`public${f}`); return parseGarmentSet(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
/** Points at one place are one point (a seam splits them for the chart). */
function welded(g: SetGarment): Uint32Array {
  const at = new Map<string, number>(), w = new Uint32Array(g.positions.length / 3);
  for (let v = 0; v < w.length; v++) { const k = [0, 1, 2].map((c) => Math.round(g.positions[v * 3 + c] * 2e3)).join(); if (!at.has(k)) at.set(k, at.size); w[v] = at.get(k)!; }
  return g.indices.map((i) => w[i]);
}

describe('the tailor\'s garments (art.clothTailored)', () => {
  it('ships off', () => { expect(CLOTH_TAILORED).toBe(0); });
  it('gives each kit body its set, the light one to phones and far copies, and leaves other bodies and quality-phase copies alone', () => {
    const of = (u: string) => tailoredSetUrl(u, kitBodyOf(u));
    expect(of('/models/candidates/fel-kit-male.glb')).toBe('/models/kits/sets/fel-kit-male.tailored.glb');
    expect(of('/models/candidates/fel-kit-female.mobile.glb')).toBe('/models/kits/sets/fel-kit-female.tailored.mobile.glb');
    expect(of('/models/candidates/fel-kit-female.mobile-ktx2.glb')).toBe('/models/kits/sets/fel-kit-female.tailored.mobile.glb');
    expect(of('/models/candidates/fel-kit-male.lod2.glb')).toBe('/models/kits/sets/fel-kit-male.tailored.mobile.glb');
    expect(of('/models/candidates/fel-kit-male.fabric.glb')).toBeNull();
    expect(of('/models/rivals/umber.glb')).toBeNull();
  });
  it('marks what it dressed', () => {
    expect(isTailored({ metadata: { felTailored: { side: 1 } } })).toBe(true);
    expect(isTailored({ metadata: null })).toBe(false);
    expect(allTailored([])).toBe(false);
  });
  for (const body of ['male', 'female'] as const) for (const tier of ['', '.mobile'] as const) describe(`${body}${tier || ' (computers)'}`, () => {
    const set = read(`/models/kits/sets/fel-kit-${body}.tailored${tier}.glb`);
    it('holds the court short, the hoops jersey and the two T-shirts, inside the limits of docs/CAST-ONE.md', () => {
      expect(set.map((g) => g.items.join())).toEqual(['shorts_court,shorts_glitch', 'top_basketball', 'top_lab,top_bonds']);
      const tris = (i: number) => set[i].indices.length / 3;
      if (tier) { expect(tris(0) + tris(1)).toBeLessThanOrEqual(3400); expect(tris(0) + tris(2)).toBeLessThanOrEqual(3400); }
      else { expect(tris(0)).toBeLessThanOrEqual(6000); expect(tris(1)).toBeLessThanOrEqual(8000); expect(tris(2)).toBeLessThanOrEqual(8000); }
      for (const g of set) { expect(g.mode).toBe('replace'); expect(g.tailored).toBeTruthy(); expect(g.fabric?.color).toBeTruthy(); expect(g.fabric?.normal).toBeTruthy(); }
    });
    it('is sewn: no edge has three faces, and the open edges are only the turned-in insides (neck, arms or cuffs, hem; waist, two legs)', () => {
      for (const [k, g] of set.entries()) {
        const I = welded(g), n = new Map<string, number>(), next = new Map<number, number[]>();
        for (let t = 0; t < I.length; t += 3) for (const [a, b] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]], [I[t + 2], I[t]]]) { if (a === b) continue; const key = a < b ? `${a}:${b}` : `${b}:${a}`; n.set(key, (n.get(key) ?? 0) + 1); }
        for (const [key, c] of n) { expect(c).toBeLessThanOrEqual(2); if (c === 1) { const [a, b] = key.split(':').map(Number); (next.get(a) ?? next.set(a, []).get(a)!).push(b); (next.get(b) ?? next.set(b, []).get(b)!).push(a); } }
        let loops = 0; const seen = new Set<number>();
        for (const s of next.keys()) { if (seen.has(s)) continue; loops++; const q = [s]; while (q.length) { const a = q.pop()!; if (seen.has(a)) continue; seen.add(a); q.push(...next.get(a)!); } }
        expect(loops, g.name).toBe(k === 0 ? 3 : 4);
      }
    });
    it('weighs each point fully, on bones of the rig', () => {
      for (const g of set) { expect(g.jointNames.length).toBe(22); for (let v = 0; v < g.weights.length; v += 4) expect(g.weights[v] + g.weights[v + 1] + g.weights[v + 2] + g.weights[v + 3]).toBeCloseTo(1, 3); }
    });
  });
});
