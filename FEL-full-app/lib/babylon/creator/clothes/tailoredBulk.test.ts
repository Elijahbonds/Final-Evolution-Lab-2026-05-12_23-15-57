// THE BULK MAP (docs/OUTFITS.md §9): a tailored outfit follows the Creator's bulk through the body under it. The pure half: which
// body vertex each anchor lands on, what the vertices then do, and when a body is refused.
import { describe, expect, it } from 'vitest';
import { BULK_EASE, BULK_FIT_MAX_M, bulkedPositions, nearestBodyVertices, tailoredSeams, tailoredSwings } from './tailored';

/** A body: a ring of 64 vertices of radius 0.1 m at each of 5 heights. */
function ringBody(): Float32Array {
  const P: number[] = [];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 64; i++) { const a = (i / 64) * 2 * Math.PI; P.push(0.1 * Math.cos(a), 1 + j * 0.02, 0.1 * Math.sin(a)); }
  return Float32Array.from(P);
}
/** The brute-force answer the grid must agree with. */
function brute(anchor: ArrayLike<number>, P: ArrayLike<number>): number[] {
  const out: number[] = [];
  for (let a = 0; a < anchor.length / 3; a++) {
    let best = 0, bd = Infinity;
    for (let v = 0; v < P.length / 3; v++) { const d = Math.hypot(P[v * 3] - anchor[a * 3], P[v * 3 + 1] - anchor[a * 3 + 1], P[v * 3 + 2] - anchor[a * 3 + 2]); if (d < bd) { bd = d; best = v; } }
    out.push(best);
  }
  return out;
}

describe('the bulk map', () => {
  it('finds the nearest body vertex for every anchor (the grid agrees with a plain search, far anchors included)', () => {
    const P = ringBody();
    const anchor: number[] = [];
    let seed = 7; const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 400; k++) anchor.push((rnd() - 0.5) * 0.5, 0.9 + rnd() * 0.3, (rnd() - 0.5) * 0.5);
    const fit = nearestBodyVertices(anchor, P);
    const want = brute(anchor, P);
    let same = 0;
    for (let a = 0; a < want.length; a++) {
      const g = fit.index[a], w = want[a];
      const dg = Math.hypot(P[g * 3] - anchor[a * 3], P[g * 3 + 1] - anchor[a * 3 + 1], P[g * 3 + 2] - anchor[a * 3 + 2]);
      const dw = Math.hypot(P[w * 3] - anchor[a * 3], P[w * 3 + 1] - anchor[a * 3 + 1], P[w * 3 + 2] - anchor[a * 3 + 2]);
      if (Math.abs(dg - dw) < 1e-6) same++;
    }
    expect(same).toBe(want.length);
  });
  it('anchors on the body read a mean distance near zero; the wrong body reads far over the limit', () => {
    const P = ringBody();
    expect(nearestBodyVertices(P, P).mean).toBeLessThan(1e-6);
    const moved = P.map((v, i) => (i % 3 === 1 ? v + 0.09 : v));   // the same body 9 cm lower than the file expects (the other kit's proportions)
    expect(nearestBodyVertices(moved, P).mean).toBeGreaterThan(BULK_FIT_MAX_M);
  });
  it('cloth takes the offset of the skin it is held on, and a hard piece moves whole', () => {
    const P = ringBody(), nb = P.length / 3;
    // the body swells: every vertex 3 cm outward
    const delta = new Float32Array(nb * 3);
    for (let v = 0; v < nb; v++) { delta[v * 3] = P[v * 3] * 0.3; delta[v * 3 + 2] = P[v * 3 + 2] * 0.3; }
    // cloth: two vertices 1 cm off the skin at +x and at +z, each held on the skin under it
    // a buckle: four vertices of a 2 cm square in front (+z), ALL held on the one skin point behind its middle
    const cloth = [0.11, 1.04, 0, 0, 1.04, 0.11], clothAnchor = [0.1, 1.04, 0, 0, 1.04, 0.1];
    const buckle = [-0.01, 1.03, 0.115, 0.01, 1.03, 0.115, 0.01, 1.05, 0.115, -0.01, 1.05, 0.115], buckleAnchor = [0, 1.04, 0.1, 0, 1.04, 0.1, 0, 1.04, 0.1, 0, 1.04, 0.1];
    const pos = Float32Array.from([...cloth, ...buckle]);
    const fit = nearestBodyVertices([...clothAnchor, ...buckleAnchor], P);
    const out = bulkedPositions(pos, fit.index, delta);
    expect(out[0]).toBeCloseTo(0.11 + 0.03 * BULK_EASE, 5); expect(out[2]).toBeCloseTo(0, 5);          // +3 cm along x
    expect(out[5]).toBeCloseTo(0.11 + 0.03 * BULK_EASE, 5); expect(out[3]).toBeCloseTo(0, 5);          // +3 cm along z
    // the buckle: every vertex moved by the SAME offset, so its shape is untouched
    const d0 = [out[6] - pos[6], out[7] - pos[7], out[8] - pos[8]];
    for (let v = 1; v < 4; v++) for (let c = 0; c < 3; c++) expect(out[6 + v * 3 + c] - pos[6 + v * 3 + c]).toBeCloseTo(d0[c], 6);
    expect(d0[2]).toBeCloseTo(0.03 * BULK_EASE, 5);
    expect(out[9] - out[6]).toBeCloseTo(0.02, 6);                                    // still 2 cm wide
  });
  it('offsets are evened out over the cloth (a seam is not a tear), and a hard piece still moves whole', () => {
    // a strip of 6 quads along x, its vertices doubled at x = 0.03 (a UV seam); left half held on skin that moved 4 cm, right half on skin that did not
    const pos: number[] = [], idx: number[] = [], index: number[] = [];
    const col = (x: number, body: number): number => { pos.push(x, 1, 0, x, 1.01, 0); index.push(body, body); return pos.length / 3 - 2; };
    const xs = [0, 0.01, 0.02, 0.03, 0.03, 0.04, 0.05, 0.06], cols = xs.map((x, i) => col(x, i < 4 ? 0 : 1));
    for (let i = 0; i + 1 < cols.length; i++) { if (i === 3) continue; const a = cols[i], b = cols[i + 1]; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    // a stud beside it: one triangle, all on the moved skin
    const s0 = pos.length / 3; pos.push(0.2, 1, 0, 0.21, 1, 0, 0.2, 1.01, 0); index.push(0, 0, 0); idx.push(s0, s0 + 1, s0 + 2);
    const P = Float32Array.from(pos), delta = Float32Array.from([0, 0, 0.04, 0, 0, 0]);
    const seams = tailoredSeams(P, idx);
    expect(seams.count).toBe(P.length / 3 - 2);                                       // the doubled column is one place
    const raw = bulkedPositions(P, Uint32Array.from(index), delta), out = bulkedPositions(P, Uint32Array.from(index), delta, seams);
    const z = (a: Float32Array, c: number): number => a[cols[c] * 3 + 2];
    expect(z(raw, 3) - z(raw, 4)).toBeCloseTo(0.04 * BULK_EASE, 6);                               // raw: the seam is torn 4 cm open
    expect(z(out, 3)).toBeCloseTo(z(out, 4), 6);                                      // evened: the two sides of the seam stay together
    for (let c = 0; c + 1 < cols.length; c++) expect(Math.abs(z(out, c) - z(out, c + 1))).toBeLessThan(0.014);   // no step bigger than 1.4 cm
    expect(z(out, 0)).toBeGreaterThan(z(out, 7));
    for (let v = 0; v < 3; v++) expect(out[(s0 + v) * 3 + 2]).toBeCloseTo(0.04 * BULK_EASE, 6);   // the stud: whole
  });
  it('a body that is not bulked leaves the file as it is (the same array, nothing copied)', () => {
    const pos = Float32Array.from([0, 1, 0]);
    expect(bulkedPositions(pos, new Uint32Array(1), null)).toBe(pos);
  });
  it('the file swings its own skirt only when it has chains AND closet.outfitSwing is on', () => {
    const chains = { joints: new Float32Array(4), weights: new Float32Array(4), def: { links: 1, chains: [], capsules: [] } };
    expect(tailoredSwings({ swing: chains }, true)).toBe(true);
    expect(tailoredSwings({ swing: chains }, false)).toBe(false);                     // the switch off (as it ships): as before
    expect(tailoredSwings({ swing: null }, true)).toBe(false);                        // an older file: the stand-in's strips stay
  });
});
