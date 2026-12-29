import { describe, expect, it, vi } from 'vitest';
import { floorDetailFor, TILE_M } from './groundTextures';

describe('floor grain — which builder floors take a tiled detail map', () => {
  it('fields take grass, the beach court sand, the street asphalt, hardcourt a faint concrete', () => {
    for (const k of ['pitch', 'diamond', 'green']) expect(floorDetailFor(k)?.kind).toBe('grass');
    expect(floorDetailFor('sand')?.kind).toBe('sand');
    expect(floorDetailFor('street')?.kind).toBe('asphalt');
    expect(floorDetailFor('hardcourt')).toEqual({ kind: 'concrete', blend: 0.22 });
  });
  it('painted floors keep their paint: court, mat, stage, snow, water and unknown kinds get no grain', () => {
    for (const k of ['court', 'mat', 'stage', 'snow', 'water', 'nope']) expect(floorDetailFor(k)).toBeNull();
  });
  it('every grain kind has a tile size and blends stay subtle', () => {
    for (const k of ['pitch', 'sand', 'street', 'hardcourt']) {
      const d = floorDetailFor(k)!;
      expect(TILE_M[d.kind]).toBeGreaterThan(0);
      expect(d.blend).toBeGreaterThan(0); expect(d.blend).toBeLessThanOrEqual(0.6);
    }
  });
});

describe('floors and their grain, in textures (lane/join-16)', () => {
  it('two floors of a kind have one grain each and nothing beside them; the second is a copy of the first', async () => {
    const { MeshBuilder, NullEngine, PBRMaterial, Scene } = await import('@babylonjs/core'), { applyFloorDetailToMesh } = await import('./groundTextures');
    const drawn: unknown[] = [];
    const canvas = (): object => { const c: Record<string, unknown> = { width: 512, height: 512, remove: () => undefined };
      const ctx = new Proxy({ canvas: c, drawImage: (from: unknown) => drawn.push(from) } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? (k === 'getImageData' ? undefined : () => ({ addColorStop: () => undefined })), set: () => true });
      c.getContext = () => ctx; return c; };
    vi.stubGlobal('document', { createElement: canvas }); vi.stubGlobal('OffscreenCanvas', function make() { return canvas(); });
    try {
      const scene = new Scene(new NullEngine());
      const floors = [0, 1].map((i) => { const m = MeshBuilder.CreateGround(`f${i}`, { width: 24, height: 12 }, scene); m.material = new PBRMaterial(`m${i}`, scene); expect(applyFloorDetailToMesh(scene, m, { kind: 'asphalt', blend: 0.6 }, [24, 12])).toBe(true); return m; });
      const grains = scene.textures.filter((t) => t.name.startsWith('fel_ground_detail_'));
      expect(grains.map((t) => t.name)).toEqual(['fel_ground_detail_asphalt_i', 'fel_ground_detail_asphalt_i']);
      const worn = floors.map((m) => (m.material as InstanceType<typeof PBRMaterial>).detailMap.texture); expect(new Set(worn)).toEqual(new Set(grains));
      expect(drawn.at(-1)).toBe((worn[0] as unknown as { getContext(): { canvas: unknown } }).getContext().canvas);
      floors[0].dispose(); const late = MeshBuilder.CreateGround('late', { width: 6, height: 6 }, scene); late.material = new PBRMaterial('late', scene);   // the first floor gone: its picture still serves the next
      expect(applyFloorDetailToMesh(scene, late, { kind: 'asphalt', blend: 0.6 }, [6, 6])).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });
});
