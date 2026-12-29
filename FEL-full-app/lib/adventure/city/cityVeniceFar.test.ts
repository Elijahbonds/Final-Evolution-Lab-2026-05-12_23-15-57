import { describe, expect, it } from 'vitest';
import { Color3, Matrix, MeshBuilder, NullEngine, PBRMaterial, Scene, StandardMaterial, TransformNode, type Mesh } from '@babylonjs/core';
import { THIN_HIDE_MASK } from '@/lib/babylon/scene/thinLodBatch';
import { mountVeniceCull } from './cityVeniceCull';
import { CITY_VENICE_FAR, VENICE_CROWD_M, VENICE_FAR_HYST_M, VENICE_FAR_M, farBakeable, farGeometryOf, farTraits, type FarTraits } from './cityVeniceFar';

const world = () => {
  const s = new Scene(new NullEngine()), root = new TransformNode('hub', s), pbr = (n: string, hex: string) => { const m = new PBRMaterial(n, s); m.albedoColor = Color3.FromHexString(hex); m.metallic = 0; m.roughness = 0.9; m.emissiveColor = Color3.Black(); return m; };
  const box = (n: string, x: number, hex: string): Mesh => { const m = MeshBuilder.CreateBox(n, { size: 2 }, s); m.parent = root; m.position.set(x, 1, 0); m.material = pbr(`${n}_m`, hex); m.computeWorldMatrix(true); m.freezeWorldMatrix(); return m; };
  const posts = box('venice_posts', 0, '#FF0000'), bench = box('venice_bench', 10, '#00FF00'), data = new Float32Array(32); Matrix.Translation(0, 0, 0).copyToArray(data, 0); Matrix.Translation(0, 0, 20).copyToArray(data, 16); bench.thinInstanceSetBuffer('matrix', data, 16, false);
  const sign = box('venice_boards', 5, '#FFFFFF'); sign.material = new StandardMaterial('tex', s);
  const crowd = MeshBuilder.CreateBox('__crowd_venice_run_phone_2', { size: 2 }, s); crowd.material = new StandardMaterial('c', s); crowd.computeWorldMatrix(true);
  return { s, root, posts, bench, sign, crowd, far: () => s.getMeshByName('venice_far_still') };
};
const off = (m: Mesh) => m.layerMask === THIN_HIDE_MASK;

describe('city.veniceFar', () => {
  it('ships on; only still, solid, plainly painted things are members', () => {
    expect(CITY_VENICE_FAR).toBe(1);
    const T: FarTraits = { pbr: true, textured: false, alpha: 1, roughness: 0.9, glow: 0, skinned: false, still: true, observed: false, visibility: 1, tris: 100 }; expect(farBakeable(T)).toBe(true);
    for (const bad of [{ pbr: false }, { textured: true }, { alpha: 0.5 }, { roughness: 0.1 }, { glow: 0.5 }, { skinned: true }, { still: false }, { observed: true }, { visibility: 0.5 }, { tris: 90_000 }]) expect(farBakeable({ ...T, ...bad })).toBe(false);
    const w = world(); expect(farBakeable(farTraits(w.posts))).toBe(true); expect(farBakeable(farTraits(w.bench))).toBe(true); expect(farBakeable(farTraits(w.sign))).toBe(false);
  });
  it('the one mesh has every triangle of every copy where it stood, in its own colour', () => {
    const w = world(), g = farGeometryOf([w.posts, w.bench]), pos = [...g.positions!], z = pos.filter((_, i) => i % 3 === 2);
    expect(g.indices!.length / 3).toBe(12 * 3); expect(Math.max(...z)).toBeCloseTo(21); expect(Math.min(...z)).toBeCloseTo(-1);
    for (let i = 0; i < pos.length / 3; i++) expect([...g.colors!].slice(i * 4, i * 4 + 3)).toEqual(pos[i * 3] < 5 ? [1, 0, 0] : [0, 1, 0]);
  });
  it('one mesh from the city, each its own when you are near or in the park, and everything given back at the end', () => {
    const w = world(), cull = mountVeniceCull(w.s, w.root, 360, true, true);
    cull.frame(200, 0, true); expect(w.far()!.isVisible).toBe(true); expect([off(w.posts), off(w.bench), off(w.sign), off(w.crowd)]).toEqual([true, true, false, false]);
    cull.frame(VENICE_FAR_M - VENICE_FAR_HYST_M, 0, true); expect(w.far()!.isVisible).toBe(false); expect([off(w.posts), off(w.bench)]).toEqual([false, false]);
    cull.frame(VENICE_CROWD_M + 20, 0, true); expect(off(w.crowd)).toBe(true); expect(w.far()!.isVisible).toBe(true);
    cull.frame(200, 0, false); expect(w.far()!.isVisible).toBe(false); expect([w.posts, w.bench, w.sign, w.crowd].some(off)).toBe(false);
    cull.frame(900, 0, true); expect(w.far()!.isVisible).toBe(false); expect(off(w.posts)).toBe(true);   // past the hide distance: nothing
    cull.dispose(); expect(w.far()).toBeNull(); expect([w.posts, w.bench, w.sign, w.crowd].some(off)).toBe(false);
  });
  it('without it, the cull is as it was', () => { const w = world(), cull = mountVeniceCull(w.s, w.root, 360, true); cull.frame(VENICE_CROWD_M + 20, 0, true); expect(w.far()).toBeNull(); expect([w.posts, w.crowd].some(off)).toBe(false); cull.dispose(); });
});
