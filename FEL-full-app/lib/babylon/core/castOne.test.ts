// lane/cast-one: the finished woman's switch, and the soft edge of a finished body's skin. Her files are held to the same rules as his in heroOne.test.ts.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { MeshBuilder, NullEngine, Scene } from '@babylonjs/core';
import { CAST_ONE, CAST_ONE_MOBILE_URL, CAST_ONE_URL, castOneUrl, hideUnderBody, isCastOneUrl, UNDER_BODY } from './castOne';
import { FACE_MORPH_NAMES } from './faceMorphs';
import { isFaceMorphName } from '../../creator/look/faceMorphList';
import { HERO_ONE_MOBILE_URL, HERO_ONE_URL, isHeroOneUrl } from './heroOne';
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
    expect(lib).toContain("const cast = role === 'player' && !mirror && !opts.wears && !opts.todayBody && !body.finished ? castOneUrl(");
    expect(lib).toContain('if (cast) { playerFallback = body.url; url = cast; }');
    expect(lib).toContain('isHeroOneUrl(effectiveUrl) || isCastOneUrl(effectiveUrl)');
    expect(lib).toContain('if (finished) { softenSkinEdge(meshes); hideUnderBody(meshes); }');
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

/** What the creator needs of a finished file (docs/HERO-CLOSET.md section 5), read straight from the four files. */
interface Doc { meshes: { name: string; extras?: { targetNames?: string[] }; primitives: { attributes: Record<string, number>; targets?: unknown[]; material: number }[] }[]; materials: { name: string; extras?: { felDress?: { clean?: { base: string; normal: string; orm: string; rect: number[] | null } } } }[]; accessors: { count: number }[] }
const FILES = [HERO_ONE_URL, HERO_ONE_MOBILE_URL, CAST_ONE_URL, CAST_ONE_MOBILE_URL];
const docOf = (u: string): Doc => { const b = readFileSync('public' + u); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Doc; };
describe('a finished file is ready for the creator', () => {
  it.each(FILES)('%s: the kit body\'s seven face shapes and the menus\' own, on the skin, and on the hair where it must follow', (u) => {
    const g = docOf(u); const names = new Set(g.meshes.filter((m) => m.name.startsWith('Body')).flatMap((m) => m.extras?.targetNames ?? []));
    for (const n of [...FACE_MORPH_NAMES, 'noseWide', 'noseNarrow', 'noseRounded', 'noseButton', 'noseAquiline', 'lipsFull', 'mouthWide', 'lipsDefined', 'eyesRound', 'eyesHooded', 'eyesMonolid', 'eyesUpturned', 'eyesDownturned']) { expect(names, n).toContain(n); expect(isFaceMorphName(n), n).toBe(true); }
    const hair = g.meshes.filter((m) => m.name.startsWith('Hair_') && m.name !== 'Hair_lashes'); expect(hair).toHaveLength(1);   // its own part, so another cut or none can take its place
    for (const n of ['faceLong', 'faceRound', 'faceSquare', 'faceDiamond']) expect(hair[0].extras?.targetNames, n).toContain(n);
    for (const m of g.meshes) for (const p of m.primitives) expect(p.targets?.length ?? 0, m.name).toBe(m.extras?.targetNames?.length ?? 0);
  });
  it.each(FILES)('%s: a face without painted stubble lies beside it, and the skin under the clothes is inside it', (u) => {
    const g = docOf(u); const c = g.materials.filter((m) => m.name.startsWith('skin')).map((m) => m.extras?.felDress?.clean).find(Boolean); expect(c).toBeTruthy();
    for (const f of [c!.base, c!.normal, c!.orm]) expect(existsSync('public' + u.replace(/[^/]*$/, f)), f).toBe(true);
    expect(c!.rect === null).toBe(!u.includes('.mobile.')); if (c!.rect) { expect(c!.rect).toHaveLength(4); expect(Math.min(...c!.rect)).toBeGreaterThanOrEqual(0); expect(Math.max(...c!.rect)).toBeLessThanOrEqual(1); }
    expect(g.meshes.filter((m) => m.name === UNDER_BODY)).toHaveLength(1);
  });
  it('the skin under the clothes is never on in play', () => {
    const s = new Scene(new NullEngine()); const a = MeshBuilder.CreateBox(`${UNDER_BODY}_c58`, {}, s), b = MeshBuilder.CreateBox('Body_c58', {}, s);
    expect(hideUnderBody([a, b])).toBe(1); expect([a.isEnabled(), b.isEnabled()]).toEqual([false, true]);
  });
});
