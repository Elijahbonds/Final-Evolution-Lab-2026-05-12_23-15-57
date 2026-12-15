// faceRig — the CC0 face rig's pure parts and its plugin (lane/players-cc0, 2026-12-07). The pack itself (counts, names, licences, the
// body files' vertex count) is held by scripts/face-rig-tests.ts in ci-suite.
import { afterEach, describe, expect, it } from 'vitest';
import { MeshBuilder, NullEngine, PBRMaterial, Scene, ShaderLanguage, StandardMaterial } from '@babylonjs/core';
import { activeShapes, decodeFaceRig, eyeBoxOf, fitAxisScale, rigMaterial, rigSkinOf, toHalf, FACE_MAX_ACTIVE } from './faceRig';

let open: { engine: NullEngine; scene: Scene }[] = [];
afterEach(() => { for (const s of open) { s.scene.dispose(); s.engine.dispose(); } open = []; });
const stage = (webgpu = false) => {
  const engine = new NullEngine(); if (webgpu) (engine as unknown as { _isWebGPU: boolean })._isWebGPU = true;
  const s = { engine, scene: new Scene(engine) }; open.push(s); return s;
};

describe('the pure parts', () => {
  it('halves: exact for the values the deltas use, clamped to infinity past the range', () => {
    const back = (h: number) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 2 ** -24 : e === 31 ? s * Infinity : s * (1 + m / 1024) * 2 ** (e - 15); };
    for (const x of [0.001, -0.0123, 0.25, 0.3874, -0.05, 1e-5]) expect(Math.abs(back(toHalf(x)) - x)).toBeLessThan(Math.max(Math.abs(x) * 1e-3, 6e-8));
    expect(back(toHalf(1e6))).toBe(Infinity);
  });
  it('the strongest shapes first, never more than the plugin draws, never one the texture lacks', () => {
    const w = Array.from({ length: 20 }, (_, i) => i / 20);
    const slots = Array.from({ length: 20 }, (_, i) => (i === 19 ? -1 : i));
    const a = activeShapes(w, slots);
    expect(a).toHaveLength(FACE_MAX_ACTIVE);
    expect(a[0]).toEqual([18, 0.9]);
    expect(a.some(([s]) => s === -1)).toBe(false);
  });
  it('the axis fit recovers a body\'s scale and offset', () => {
    const base = [0, 7, 0, 1, 7.5, 0.5, -1, 8, 0.2, 0.3, 7.2, -0.4];
    const mesh = base.map((x, i) => x * [0.11, 0.105, 0.12][i % 3] + [0.01, -0.7, 0.02][i % 3]);
    const f = fitAxisScale(base, mesh, [0, 1, 2, 3]);
    expect(f.s[0]).toBeCloseTo(0.11, 9); expect(f.s[1]).toBeCloseTo(0.105, 9); expect(f.s[2]).toBeCloseTo(0.12, 9);
    expect(f.o[1]).toBeCloseTo(-0.7, 9);
  });
  it('an eye\'s box: the eye on each side, through a space map', () => {
    const p = [0.3, 1, 0, 0.5, 1.2, 0.1, -0.3, 1, 0, -0.5, 1.2, 0.1];
    expect(eyeBoxOf(p, 0)).toEqual({ c: [0.4, 1.1, 0.05], r: expect.closeTo(0.1, 9) });
    expect(eyeBoxOf(p, 1)?.c[0]).toBeCloseTo(-0.4, 9);
    expect(eyeBoxOf(p, 0, (q) => [q[0] * 2, q[1], q[2]])?.c[0]).toBeCloseTo(0.8, 9);
    expect(eyeBoxOf([], 0)).toBeNull();
  });
  it('decodes a pack: sections by type, shapes dequantised', () => {
    const buf = new ArrayBuffer(64); const dv = new DataView(buf);
    // t0.rows u16 [0, 1] @0, t0.pos i16 [100,0,0, 0,-200,0] @4, t0.nrm i16 [1,0,0] @16, basePos f32 [1,2,3] @24, bodyRow i32 [0] @36
    dv.setUint16(0, 0, true); dv.setUint16(2, 1, true);
    [100, 0, 0, 0, -200, 0].forEach((x, i) => dv.setInt16(4 + i * 2, x, true));
    [1, 0, 0].forEach((x, i) => dv.setInt16(16 + i * 2, x, true));
    [1, 2, 3].forEach((x, i) => dv.setFloat32(24 + i * 4, x, true));
    dv.setInt32(36, 0, true);
    const pack = decodeFaceRig({
      bodyVerts: 1, rows: 2, bodyRows: 1, idwK: 4,
      targets: [{ name: 'eyeBlinkLeft', n: 2, nb: 1, pq: 0.001, nq: 0.5 }], parts: [], eyes: { lowPolyBase: [] }, eyeLookDeg: { a: 1 },
      sections: { 't0.rows': [0, 4, 'u16'], 't0.pos': [4, 12, 'i16'], 't0.nrm': [16, 6, 'i16'], basePos: [24, 12, 'f32'], bodyRow: [36, 4, 'i32'] },
    }, buf);
    expect(pack.names).toEqual(['eyeBlinkLeft']);
    expect(Array.from(pack.shapes[0].rows)).toEqual([0, 1]);
    expect(pack.shapes[0].pos[0]).toBeCloseTo(0.1, 6); expect(pack.shapes[0].pos[4]).toBeCloseTo(-0.2, 6);
    expect(pack.shapes[0].nrm[0]).toBeCloseTo(0.5, 6);
    expect(Array.from(pack.basePos)).toEqual([1, 2, 3]);
    expect(pack.eyeLookDeg).toEqual({ a: 1 });
  });
});

describe('the plugin attaches on both backends (the WebGPU trial\'s rule: never throw on a WGSL material)', () => {
  for (const gpu of [false, true]) {
    it(gpu ? 'WebGPU (WGSL)' : 'WebGL (GLSL)', () => {
      const { scene } = stage(gpu);
      const m = new PBRMaterial('skin', scene);
      expect(m.shaderLanguage).toBe(gpu ? ShaderLanguage.WGSL : ShaderLanguage.GLSL);
      expect(rigMaterial(m)).toBe(true);
      expect(rigMaterial(m)).toBe(true);   // idempotent
      expect(!!m.pluginManager?.getPlugin('FELFaceRig')).toBe(true);
      expect(rigMaterial(new StandardMaterial('x', scene))).toBe(false);
    });
  }
  it('finds the MakeHuman skin by its material and vertex count, nothing else', () => {
    const { scene } = stage();
    const a = MeshBuilder.CreateBox('a', {}, scene); a.material = new PBRMaterial('skin', scene);
    expect(rigSkinOf([a], a.getTotalVertices())).toBeNull();   // no skeleton: not a body
  });
});
