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
