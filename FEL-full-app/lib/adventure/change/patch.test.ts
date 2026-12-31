// lane/world-change, slice 2: what is drawn is what is stood on, and the drawn land has no crack.
import { describe, expect, it } from 'vitest';
import { MeshBuilder, NullEngine, Scene } from '@babylonjs/core';
import { FINE_DIV, drawnY } from '@/lib/adventure/coast/zoneView';
import { PIECE_M, mainlandShoreX, pieceAt, pieceRect, terrainY } from '@/lib/adventure/coast/zoneLayout';
import { ChangeField, amountOf } from './state';
import { DIV, GroundPatch, MAX_QUADS, QUAD_M, cutIndices, quadsFor } from './patch';
import { iceGeo, stoneGeo } from './shapes';

const cornerY = (x: number, z: number): number => { const [i, j] = pieceAt(x, z); return drawnY(x, z, pieceRect(i, j)); };
const ground = { cornerY, trueY: terrainY, color: (_y: number, _x: number, _z: number, o: { r: number; g: number; b: number }) => { o.r = o.g = o.b = 1; }, open: () => true };
const cx = mainlandShoreX(50) + 14, cz = 50;

describe('the ground patch', () => {
  it('draws a crater within 5 cm of where the feet are, for every size and place of it', () => {
    let worst = 0;
    for (const [r, h] of [[1.9, 0.4], [2.2, 0.4], [3.1, 0.66]]) for (const off of [0, 0.5, 1.1]) {
      const f = new ChangeField(); f.add({ k: 'crater', x: cx + off, z: cz + off * 0.7, y: 1, r, len: 0, yaw: 0, h, src: 'slam' }); f.step(1);
      const p = new GroundPatch(ground, PIECE_M); p.set(quadsFor(f.list, ground.open)); p.fill(f);
      for (let x = cx - 5; x < cx + 6; x += 0.13) for (let z = cz - 5; z < cz + 6; z += 0.13) {
        const y = p.drawnAt(x, z);
        if (y !== null) worst = Math.max(worst, Math.abs(y - f.land(x, z, terrainY(x, z))));
        else expect(f.land(x, z, terrainY(x, z)), 'the patch covers the whole change').toBe(terrainY(x, z));
      }
    }

    expect(worst).toBeLessThan(0.05);
  });

  it('a mark is colour only: under scorch or flowers the land keeps the old mesh\'s surface to the millimetre, on the steepest hill too', () => {
    for (const [x, z] of [[cx, cz], [-122, 72], [-125, 66]]) {
      const f = new ChangeField(); f.add({ k: 'bloom', x, z, y: 0, r: 2.6, len: 0, yaw: 0, h: 0, src: 'light' }); f.step(1);
      const p = new GroundPatch(ground, PIECE_M); p.set(quadsFor(f.list, ground.open)); p.fill(f);
      for (let a = x - 2; a < x + 2; a += 0.17) for (let b = z - 2; b < z + 2; b += 0.17) {
        const i = Math.floor(a / 2) * 2, j = Math.floor(b / 2) * 2, u = (a - i) / 2, w = (b - j) / 2, A = cornerY(i, j), B = cornerY(i + 2, j), D = cornerY(i, j + 2), E = cornerY(i + 2, j + 2);
        expect(p.drawnAt(a, b)!).toBeCloseTo(u + w <= 1 ? A + (B - A) * u + (D - A) * w : E + (D - E) * (1 - u) + (B - E) * (1 - w), 3);
      }
    }
  });

  it('its outer edge lies on the old mesh, and the old mesh loses exactly the squares drawn here', () => {
    const f = new ChangeField(); f.add({ k: 'crater', x: cx, z: cz, y: 1, r: 2.8, len: 0, yaw: 0, h: 0.6, src: 'slam' }); f.step(1);
    const p = new GroundPatch(ground, PIECE_M), quads = quadsFor(f.list, ground.open); p.set(quads); p.fill(f);
    const has = new Set(quads.map((q) => q.join()));
    for (const [i, j] of quads) if (!has.has(`${i - 1},${j}`)) for (let k = 0; k <= 10; k++) {
      const z = (j + k / 10) * QUAD_M, a = cornerY(i * QUAD_M, j * QUAD_M), b = cornerY(i * QUAD_M, (j + 1) * QUAD_M);
      expect(p.drawnAt(i * QUAD_M + 1e-9, Math.min(z, (j + 1) * QUAD_M - 1e-9))!).toBeCloseTo(a + ((b - a) * k) / 10, 4);
    }
    const scene = new Scene(new NullEngine()), g = MeshBuilder.CreateGround('g', { width: PIECE_M, height: PIECE_M, subdivisions: FINE_DIV }, scene);
    const [pi, pj] = pieceAt(cx, cz), rect = pieceRect(pi, pj), [qi, qj] = quads.find(([i, j]) => i * QUAD_M >= rect.minX && (i + 1) * QUAD_M <= rect.maxX && j * QUAD_M >= rect.minZ && (j + 1) * QUAD_M <= rect.maxZ)!;
    const col = qi - rect.minX / QUAD_M, row = FINE_DIV - 1 - (qj - rect.minZ / QUAD_M), q = row * FINE_DIV + col, idx = g.getIndices()!, pos = g.getVerticesData('position')!;
    const xs: number[] = [], zs: number[] = [];
    for (let k = 0; k < 6; k++) { xs.push(pos[idx[q * 6 + k] * 3] + (rect.minX + rect.maxX) / 2); zs.push(pos[idx[q * 6 + k] * 3 + 2] + (rect.minZ + rect.maxZ) / 2); }
    expect([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]).toEqual([qi * QUAD_M, (qi + 1) * QUAD_M, qj * QUAD_M, (qj + 1) * QUAD_M]);
    expect(cutIndices(idx, FINE_DIV, new Set([q])).length).toBe(idx.length - 6);
    // wound the same way: both look up
    const up = (P: ArrayLike<number>, I: ArrayLike<number>, o: number) => { const [a, b, c] = [I[o], I[o + 1], I[o + 2]].map((v) => [P[v * 3], P[v * 3 + 2]]); return Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); };
    const pi2 = p.index; expect(up(p.positions, pi2, 0)).toBe(up(pos, idx, 0)); expect(up(p.positions, pi2, 3)).toBe(up(pos, idx, 0));
    const ice = iceGeo({ id: 'a', k: 'floe', x: 0, z: 0, y: 0, r: 2.2, len: 9, yaw: 0.4, h: 0, src: 'ice', t0: 0, until: 9 }, 1); expect(up(ice.pos, ice.idx, 6 * 40)).toBe(up(pos, idx, 0));
    const st = stoneGeo({ k: 'ramp', r: 1.6, len: 5, h: 1.7, x: 0, z: 0 }, { r: 1, g: 1, b: 1 }); expect(up(st.pos, st.idx, 0)).toBe(up(pos, idx, 0));
    scene.dispose();
  });

  it('never draws more squares than its cap, and craters go first', () => {
    const f = new ChangeField();
    for (let i = 0; i < 24; i++) f.add({ k: 'scorch', x: i * 9, z: 0, y: 1, r: 2.1, len: 0, yaw: 0, h: 0, src: 'fire' }, false, 1);
    for (let i = 0; i < 4; i++) f.add({ k: 'crater', x: i * 9, z: 30, y: 1, r: 3, len: 0, yaw: 0, h: 0.6, src: 'slam' }, false, 0);
    const q = quadsFor(f.list, () => true); expect(q.length).toBeLessThanOrEqual(MAX_QUADS);
    expect(q.length * DIV * DIV * 2).toBeLessThanOrEqual(3840);
    for (let i = 0; i < 4; i++) expect(q.some(([a, b]) => a === Math.floor((i * 9) / 2) && b === 15)).toBe(true);
  });

  it('stone and ice are drawn on the footprint and at the height the body meets', () => {
    for (const k of ['wall', 'pillar', 'ramp'] as const) {
      const f = new ChangeField(), d = { wall: { r: 0.35, len: 5, h: 1.9 }, pillar: { r: 1.3, len: 0, h: 1.6 }, ramp: { r: 1.6, len: 5, h: 1.7 } }[k];
      f.add({ k, x: 0, z: 0, y: 0, yaw: 0, src: 'earth', ...d }); f.step(5); expect(amountOf(f.list[0], 5)).toBe(1);
      const g = stoneGeo({ k, x: 0, z: 0, ...d }, { r: 1, g: 1, b: 1 });
      let top = 0;
      for (let v = 0; v < g.pos.length; v += 3) { top = Math.max(top, g.pos[v + 1]); expect(Math.abs(g.pos[v])).toBeLessThan((k === 'wall' ? d.len / 2 : d.r) + 0.15); }
      expect(top).toBeCloseTo(d.h, 0);
      expect(g.idx.length / 3).toBeLessThan(300);
    }
  });
});
