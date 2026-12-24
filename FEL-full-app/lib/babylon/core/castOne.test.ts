// lane/cast-one: the finished woman's switch, and the soft edge of a finished body's skin. Her files are held to the same rules as his in heroOne.test.ts.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CAST_ONE, CAST_ONE_MOBILE_URL, CAST_ONE_URL, castOneUrl, isCastOneUrl } from './castOne';
import { isHeroOneUrl } from './heroOne';
import { lampPattern, SKIN_WRAP, wrapped } from './skinEdge';

describe('art.castOne', () => {
  it('ships 0, and at 0 names no file for any mode', () => {
    expect(CAST_ONE).toBe(0);
    for (const m of ['onevone', 'dunk', 'threevthree', null]) for (const t of ['mobile', 'desktop', 'high']) expect(castOneUrl(m, t, CAST_ONE)).toBeNull();
  });
  it('on, it reaches 1v1 only, with the phone file on a phone', () => {
    expect([castOneUrl('onevone', 'desktop', 1), castOneUrl('onevone', 'mobile', 1)]).toEqual([CAST_ONE_URL, CAST_ONE_MOBILE_URL]);
    for (const m of ['dunk', 'dunkduel', 'threevthree', 'threepoint', 'library', '', undefined]) expect(castOneUrl(m, 'desktop', 1), String(m)).toBeNull();
    expect([isCastOneUrl(CAST_ONE_URL), isCastOneUrl(CAST_ONE_MOBILE_URL), isCastOneUrl('/models/players/hero-one/hero-one.glb'), isCastOneUrl(null), isHeroOneUrl(CAST_ONE_URL)]).toEqual([true, true, false, false, false]);
  });
  it('the library asks for her only for the player, after him, with the body she replaced to fall back on, and treats her as finished', () => {
    const lib = readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8');
    expect(lib).toContain("const cast = !one && role === 'player' && !mirror ? castOneUrl(");
    expect(lib).toContain('if (cast) { playerFallback = plan.url; url = cast; }');
    expect(lib).toContain('isHeroOneUrl(effectiveUrl) || isCastOneUrl(effectiveUrl)');
    expect(lib).toContain('if (finished) softenSkinEdge(meshes);');
  });
});

describe('the soft edge of skin', () => {
  it('spreads a lamp wider without adding light: the same total over a ball, red past the edge, less than before in full light', () => {
    for (const w of [SKIN_WRAP.r, SKIN_WRAP.g, SKIN_WRAP.b]) {
      let a = 0, b = 0; const N = 20000; for (let i = 0; i < N; i++) { const n = -1 + (2 * (i + 0.5)) / N; a += Math.max(0, n); b += wrapped(n, w); }   // even steps of n are even areas of a ball
      expect(b / a).toBeCloseTo(1, 3);
    }
    expect(wrapped(-0.05, SKIN_WRAP.r)).toBeGreaterThan(wrapped(-0.05, SKIN_WRAP.g)); expect(wrapped(-0.05, SKIN_WRAP.b)).toBeLessThan(0.01); expect(wrapped(1, SKIN_WRAP.r)).toBeLessThan(1); expect(wrapped(0.5, 0)).toBe(0.5);
  });
  it('still finds the line of the engine it follows, in all three forms (an engine update that renames it fails here, not silently)', () => {
    const src = readFileSync('node_modules/@babylonjs/core/Shaders/ShadersInclude/lightFragment.js', 'utf8').replace(/\{X\}/g, '0');
    const hit = [...src.matchAll(lampPattern())].map((m) => m[0]);
    expect(hit).toEqual(['info.diffuse=computeDiffuseLighting(preInfo,diffuse0.rgb)*(1.0-subSurfaceOut.translucencyIntensity);', 'info.diffuse=computeDiffuseTransmittedLighting(preInfo,diffuse0.rgb,subSurfaceOut.transmittance);', 'info.diffuse=computeDiffuseLighting(preInfo,diffuse0.rgb);']);
  });
});
