// lane/monster-bar (art.monsterOne on a phone): one painted map, lit at the corners. The shipped phone files carry that one map and nothing else;
// each body keeps its own light and water; the water is the computer's water; a body is drawn before the court it stands on.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Mesh, MeshBuilder, NullEngine, PBRMaterial, RawTexture, Scene, ShaderLanguage, StandardMaterial } from '@babylonjs/core';
import { glbJson } from './creatureGate';
import { MONSTER_FILES } from './monsterOne';
import { phoneSkipsCaster } from '../scene/phoneCasters';
import { NOISE, StormLeanPlugin, drawFirst, leanNoise, stormLean } from './stormLean';
import { StormWaterPlugin, stormGlowOf, stormLights, stormWaterPack } from './stormWater';

const PUB = path.resolve(__dirname, '../../../public'), KB = 1024;
const white = (s: Scene) => RawTexture.CreateRGBATexture(new Uint8Array([255, 255, 255, 255]), 1, 1, s, false);

describe('stormLean', () => {
  it.each([...new Set(Object.values(MONSTER_FILES).map((f) => f.lods[1]))])('%s: one map, no normal, roughness or glow map, under 1 MB', (u) => {
    const b = new Uint8Array(readFileSync(path.join(PUB, u))), j = glbJson(b) as unknown as { images: unknown[]; textures: unknown[]; materials: Record<string, unknown>[]; meshes: { primitives: { attributes: Record<string, number> }[] }[] };
    expect([j.images.length, j.textures.length]).toEqual([1, 1]);
    const m = j.materials[0]; for (const k of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) expect(m[k], k).toBeUndefined();
    expect(Object.keys(j.meshes[0].primitives[0].attributes)).toEqual(expect.arrayContaining(['NORMAL', 'TEXCOORD_0', 'TEXCOORD_1', 'TEXCOORD_2', 'JOINTS_0', 'WEIGHTS_0']));
    expect(b.length).toBeLessThan(1024 * KB);
  });

  it('the noise is even: every level as often as the next, and joined at its edges', () => {
    const d = leanNoise(), v = Array.from({ length: NOISE * NOISE }, (_, i) => d[i * 4] / 255), mean = v.reduce((a, b) => a + b, 0) / v.length;
    expect(mean).toBeGreaterThan(0.47); expect(mean).toBeLessThan(0.53);
    for (let k = 0; k < 4; k++) { const n = v.filter((x) => x >= k / 4 && x < (k + 1) / 4 + (k === 3 ? 1 : 0)).length / v.length; expect(n).toBeGreaterThan(0.2); expect(n).toBeLessThan(0.3); }
    // running for as long as the clock goes before it starts again, the flow is back on the same spot of the map
    for (const speed of [5.5, 9.5]) expect((512 * speed) % NOISE).toBe(0);
  });

  it('the same water as the computer: how thick it must be, where it foams, its colours', () => {
    const s = new Scene(new NullEngine()), of = (p: { getCustomCode(t: string, l?: ShaderLanguage): Record<string, string> | null }) => Object.values(p.getCustomCode('fragment', ShaderLanguage.GLSL)!).join('\n');
    const phone = of(new StormLeanPlugin(new StandardMaterial('a', s))), computer = of(new StormWaterPlugin(new PBRMaterial('b', s)));
    for (const bit of ['* 0.86 - 0.06', '(felD - 0.5) / 0.22', 'felKeep / 0.13', 'vec3(0.055, 0.185, 0.270) + felFoam * vec3(0.62, 0.62, 0.57)', 'felP.y * 2.2 - felT * 5.5', 'felP.y * 5.0 - felT * 9.5']) { expect(phone, bit).toContain(bit); expect(computer, bit).toContain(bit); }
    expect(new StormLeanPlugin(new StandardMaterial('c', s)).getCustomCode('fragment', ShaderLanguage.WGSL)).toBeNull(); s.dispose();
  });

  it('a body alone has its own light, a pack one for each; the map outlives the material, its noise does not', () => {
    const s = new Scene(new NullEngine()), a = new Mesh('a', s), p = new Mesh('p', s), map = white(s);
    stormGlowOf(a).ball = 2; expect(stormLights(a)[0].ball).toBe(2); expect(stormGlowOf(a)).toBe(stormLights(a)[0]);
    const three = stormWaterPack(p, 3); three[2].eyes = 0.25; expect(stormLights(p)[2].eyes).toBe(0.25);
    const m = stormLean(s, 'x', map); expect(m.disableLighting).toBe(true); const noise = s.textures.find((t) => t.name === 'x_noise'); expect(noise).toBeTruthy();
    m.dispose(true, false); expect(s.textures).not.toContain(noise); expect(s.textures).toContain(map); s.dispose();
  });

  it('no sculpted body, alone or in a pack, is ever let into a phone shadow map; a computer keeps them', () => {
    for (const { id } of Object.values(MONSTER_FILES)) for (const n of [id, `pack_${id}`]) { expect(phoneSkipsCaster(n, 'mobile'), n).toBe(true); expect(phoneSkipsCaster(n, 'desktop'), n).toBe(false); }
    for (const n of ['Body_c25', 'gust_of_wind', 'my_downpour', 'story_w2_ch2']) expect(phoneSkipsCaster(n, 'mobile'), n).toBe(false);
  });

  it('it is put before the court, and nothing is lost from the scene', () => {
    const s = new Scene(new NullEngine()), all = ['court', 'wall', 'body'].map((n) => MeshBuilder.CreateBox(n, {}, s));
    drawFirst(s, all[2]); drawFirst(s, all[2]); expect(s.meshes[0]).toBe(all[2]); expect(new Set(s.meshes)).toEqual(new Set(all)); s.dispose();
  });
});
