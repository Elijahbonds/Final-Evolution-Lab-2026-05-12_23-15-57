import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { wantsAreaReflection } from './artBake';

describe('art bake: the runtime (lane/env-bake)', () => {
  it('only glossy, metal or clear-coated PBR without its own reflection takes the area\'s picture', () => {
    const pbr = (o: Record<string, unknown>) => ({ getClassName: () => 'PBRMaterial', roughness: 0.9, metallic: 0, reflectionTexture: null, ...o });
    expect(wantsAreaReflection(pbr({ roughness: 0.3 }))).toBe(true);
    expect(wantsAreaReflection(pbr({ metallic: 0.7 }))).toBe(true);
    expect(wantsAreaReflection(pbr({ clearCoat: { isEnabled: true } }))).toBe(true);
    expect(wantsAreaReflection(pbr({}))).toBe(false);
    expect(wantsAreaReflection(pbr({ roughness: 0.1, reflectionTexture: {} }))).toBe(false);   // the sea's own mirror stays
    expect(wantsAreaReflection({ getClassName: () => 'StandardMaterial', roughness: 0.1 } as never)).toBe(false);
    expect(wantsAreaReflection(null)).toBe(false);
  });

  it('a material whose gloss comes from a map is not read as shiny by its multipliers (World 1 grass: metallic 1, roughness 1 over a rough map)', () => {
    const pbr = (o: Record<string, unknown>) => ({ getClassName: () => 'PBRMaterial', roughness: 1, metallic: 1, reflectionTexture: null, metallicTexture: {}, ...o });
    expect(wantsAreaReflection(pbr({}))).toBe(false);                                   // w1art_grass, w1art_cliff, w1art_paving as found on the rig
    expect(wantsAreaReflection(pbr({ roughness: 0.55, metallic: 0.55 }))).toBe(false);  // w1art_iron_m
    expect(wantsAreaReflection(pbr({ clearCoat: { isEnabled: true } }))).toBe(true);    // a varnish on top still reflects
    expect(wantsAreaReflection(pbr({ metallicTexture: null, roughness: 0.3, metallic: 0 }))).toBe(true);
  });

  it('bodies keep their own light: no reflection swap and no baked light on a skeleton, a baked crowd body or an effect', () => {
    const src = readFileSync('lib/babylon/scene/artBake.ts', 'utf8');
    expect(src).toMatch(/m\.skeleton \|\| \(m as AbstractMesh & \{ bakedVertexAnimationManager\?: unknown \}\)\.bakedVertexAnimationManager \|\| NOT_SCENERY_RE\.test\(m\.name\)/);
    expect(src).toMatch(/only the meshes the map was traced from|baked\.has\(m\.name\)/);
  });

  it('0 = today: with both knobs off for the tier nothing is fetched or attached (mountArtBake returns before any load)', () => {
    const src = readFileSync('lib/babylon/scene/artBake.ts', 'utf8');
    const i = src.indexOf('if (!spec || (!aoWanted && !reflWanted))'), j = src.indexOf('fetch(');
    expect(i).toBeGreaterThan(0); expect(j).toBeGreaterThan(i);
  });
});
