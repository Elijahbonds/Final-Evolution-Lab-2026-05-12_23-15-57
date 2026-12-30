import { readFileSync, readdirSync } from 'node:fs';
import { Mesh, NullEngine, Scene } from '@babylonjs/core';
import { describe, expect, it } from 'vitest';
import { ARM_REACH, CLOTH_ARMS, armAngle, armFiles, armShare, armTargets, mountClothArms, parseArms, shapesFor } from './clothArms';
import { unitsPerMetre } from './clothSway';
import { parseGarmentSet } from './kitGarmentSet';

const read = (p: string): ArrayBuffer => { const b = readFileSync(`public${p}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const SETS = '/models/kits/sets/';

describe('a raised arm draws its sleeve in (clothArms, art.clothArms)', () => {
  it('ships on (the owner, 2026-12-29), and in a mode it is not for it touches nothing', () => {
    expect(CLOTH_ARMS).toBe(1);
    const scene = new Scene(new NullEngine()), m = new Mesh('Kit_tops_top_lab', scene); m.metadata = { felTailored: { cloth: 'tee' } };
    expect(mountClothArms(scene, null as never, [m])).toBeNull(); expect(m.morphTargetManager).toBeNull();
  });
  it('an arm that hangs or runs changes nothing, an arm straight up shows all of it', () => {
    for (const c of ['jersey', 'tee'] as const) { expect(armShare(c, 0)).toBe(0); expect(armShare(c, ARM_REACH[c][0])).toBe(0); expect(armShare(c, 175)).toBe(1); expect(armShare(c, 80)).toBeLessThan(armShare(c, 110)); }
    const o = { x: 0, y: 1.4, z: 0 }, chest = { x: 0, y: 1.3, z: 0 }, hips = { x: 0, y: 1, z: 0 };
    expect(armAngle(o, { x: 0, y: 1.1, z: 0 }, chest, hips)).toBeCloseTo(0); expect(armAngle(o, { x: 0.3, y: 1.4, z: 0 }, chest, hips)).toBeCloseTo(90); expect(armAngle(o, { x: 0, y: 1.7, z: 0 }, chest, hips)).toBeCloseTo(180);
  });
  // every shirt that can be worn finds its own shape, by the number of its points, and the shape is that shirt's
  const KIT = ['fel-kit-male.tailored', 'fel-kit-female.tailored', 'fel-kit-male.uniforms.tailored', 'fel-kit-female.uniforms.tailored'];
  const rivals = readdirSync(`public${SETS}rivals`).filter((f) => f.endsWith('.tailored.glb') && !f.includes('.gi.')).map((f) => `rivals/${f.slice(0, -4)}`);
  for (const tier of ['', '.mobile']) it(`every shirt finds its shape${tier}`, () => {
    let shirts = 0;
    for (const s of [...KIT, ...rivals]) for (const g of parseGarmentSet(read(`${SETS}${s}${tier}.glb`))) {
      const cloth = g.tailored!.cloth; if (cloth !== 'jersey' && cloth !== 'tee') continue;
      const points = g.positions.length / 3, all = armFiles(points).flatMap((u) => parseArms(read(u))), shape = shapesFor(all, cloth, points)[0]; shirts++;
      expect(shape?.n, `${s}${tier} ${g.name}`).toBe(points);
      const unit = unitsPerMetre(g.positions, g.uv!, g.indices, g.tailored!.side), t = armTargets(shape!, g.positions, g.normals, unit)!; let most = 0, hem = 0; const low = g.positions.reduce((a, v, i) => (i % 3 === 1 ? Math.min(a, v) : a), 9);
      for (let i = 0; i < points; i++) {
        const d = Math.hypot(...[0, 1, 2].map((c) => t.left.p[i * 3 + c] + t.right.p[i * 3 + c] - 2 * g.positions[i * 3 + c])) / unit; most = Math.max(most, d);
        if (g.positions[i * 3 + 1] < low + 0.007 * unit) hem = Math.max(hem, d);
      }
      expect(most).toBeGreaterThan(cloth === 'tee' ? 0.02 : 0.005); expect(most).toBeLessThan(0.18);   // metres: more than that and the bones no longer carry it well
      expect(hem).toBeLessThan(0.01);   // the hem stays where it is
    }
    expect(shirts).toBe(8 + rivals.length);
  });
  it('left moves the left half alone, and points the game adds at the end go with the one they lie on', () => {
    const s = { cloth: 'tee' as const, n: 2, offset: Float32Array.from([0, 1, 0, 0, 1, 0]), normal: new Float32Array(6), side: Float32Array.from([1, 0]) }, N = [0, 0, 1, 0, 0, 1, 0, 0, 1];
    const t = armTargets(s, [1, 0, 0, -1, 0, 0, 1, 0, 0], N)!;
    expect([...t.left.p]).toEqual([1, 1, 0, -1, 0, 0, 1, 1, 0]); expect([...t.right.p]).toEqual([1, 0, 0, -1, 1, 0, 1, 0, 0]);
    expect(armTargets(s, [1, 0, 0, -1, 0, 0, 5, 0, 0], N)).toBeNull();
  });
  it('another shirt gets none, and a broken file says so', () => {
    const s = { cloth: 'tee' as const, n: 100, offset: new Float32Array(300), normal: new Float32Array(300), side: new Float32Array(100) };
    expect(shapesFor([s], 'tee', 99)).toEqual([]); expect(shapesFor([s], 'tee', 151)).toEqual([]); expect(shapesFor([s], 'jersey', 100)).toEqual([]); expect(shapesFor([s, { ...s, n: 90 }], 'tee', 117).map((q) => q.n)).toEqual([100, 90]);
    expect(() => parseArms(new ArrayBuffer(16))).toThrow();
  });
});
