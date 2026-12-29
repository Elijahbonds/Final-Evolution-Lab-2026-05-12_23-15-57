import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

import { MeshBuilder, NullEngine, PBRMaterial, Scene, ShaderLanguage, Skeleton } from '@babylonjs/core';
import type { Material } from '@babylonjs/core';
import { mountLightRig } from './LightRig';
import {
  CHAR_RAMP_PARAMS, CHAR_RAMP_PLUGIN_NAME, FEL_CHAR_RAMP, FelCharRampPlugin, charRampTone, charRimWeight, felCharRampOn,
} from './felCharRamp';
import { felLookFirstWave } from './lookPolicy';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as feelMod from '@/lib/feel-panel/feel';

const knob = (v: number) => vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felCharRamp' ? v : def));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const pluginOn = (m: Material | null) =>
  ((m as unknown as { pluginManager?: { getPlugin(n: string): unknown } } | null)?.pluginManager?.getPlugin(CHAR_RAMP_PLUGIN_NAME) as FelCharRampPlugin | null | undefined) ?? null;

/** A scene with one skinned character (PBR) and one static prop (PBR). */
function stage(modeId: string | null, webgpu = false) {
  const engine = new NullEngine();
  if (webgpu) (engine as unknown as { _isWebGPU: boolean })._isWebGPU = true;
  const scene = new Scene(engine);
  if (modeId) scene.metadata = { felModeId: modeId };
  const body = MeshBuilder.CreateBox('body', {}, scene);
  body.skeleton = new Skeleton('sk', 'sk', scene);
  body.material = new PBRMaterial('skin', scene);
  const prop = MeshBuilder.CreateBox('prop', {}, scene);
  prop.material = new PBRMaterial('prop', scene);
  return { scene, body, prop };
}

describe('look.felCharRamp knob', () => {
  it('exists with default 1 matching the constant, appended after look.felSkyGolden', () => {
    const k = FEEL_KNOBS.find((x) => x.id === 'look.felCharRamp');
    expect(k).toBeTruthy();
    expect(k!.def).toBe(1);
    expect(FEL_CHAR_RAMP).toBe(1);
    expect(FEEL_KNOBS.findIndex((x) => x.id === 'look.felCharRamp')).toBeGreaterThan(FEEL_KNOBS.findIndex((x) => x.id === 'look.felSkyGolden'));
  });
});

describe('gating', () => {
  it('first wave only; null/undefined off', () => {
    knob(1);
    for (const id of ['skateboard', 'karate-vs', 'dunk', 'dunkduel']) { expect(felLookFirstWave(id)).toBe(true); expect(felCharRampOn(id), id).toBe(true); }
    for (const id of ['volleyball', 'onevone', '', null, undefined]) expect(felCharRampOn(id), String(id)).toBe(false);
  });
  it('on by default; knob 0 turns off; ?look=legacy wins over the knob', () => {
    expect(felCharRampOn('dunk')).toBe(true);
    knob(0);
    expect(felCharRampOn('dunk')).toBe(false);
    knob(1);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    expect(felCharRampOn('dunk')).toBe(false);
  });
});

describe('on the rig', () => {
  it('knob 0 attaches no plugin', () => {
    knob(0);
    const { scene, body, prop } = stage('dunk');
    mountLightRig(scene, 'indoorArena', 'desktop');
    expect(pluginOn(body.material)).toBeNull();
    expect(pluginOn(prop.material)).toBeNull();
  });
  it('?look=legacy attaches none even with the knob at 1', () => {
    knob(1);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    const { scene, body } = stage('dunk');
    mountLightRig(scene, 'indoorArena', 'desktop');
    expect(pluginOn(body.material)).toBeNull();
  });
  it('a non-first-wave mode attaches none with the knob at 1', () => {
    knob(1);
    const { scene, body } = stage('volleyball');
    mountLightRig(scene, 'indoorArena', 'desktop');
    expect(pluginOn(body.material)).toBeNull();
  });
  it.each(['skateboard', 'karate-vs', 'dunk', 'dunkduel'])('%s: knob 1 enables it on skinned PBR only, +0 materials, +0 meshes', (id) => {
    knob(1);
    const { scene, body, prop } = stage(id);
    const materials = scene.materials.length, meshes = scene.meshes.length;
    const rig = mountLightRig(scene, 'indoorArena', 'desktop');
    expect(pluginOn(body.material)?.isEnabled).toBe(true);
    expect(pluginOn(prop.material)).toBeNull();
    expect(scene.materials.length).toBe(materials);
    expect(scene.meshes.length).toBe(meshes);
    const albedo = (body.material as PBRMaterial).albedoColor.toHexString();
    expect(albedo).toBe(new PBRMaterial('x', scene).albedoColor.toHexString());
    rig.dispose();
    expect(pluginOn(body.material)?.isEnabled).toBe(false);
  });
});

describe.each([['GLSL', false, ShaderLanguage.GLSL], ['WGSL', true, ShaderLanguage.WGSL]])('%s plugin code', (_n, gpu, lang) => {
  it('attaches on a material of that language and its code follows the rules', () => {
    const { scene } = stage(null, gpu);
    const m = new PBRMaterial('m', scene);
    let p!: FelCharRampPlugin;
    expect(() => { p = new FelCharRampPlugin(m); }).not.toThrow();
    const code = p.getCustomCode('fragment', lang)!;
    expect(Object.keys(code)).toEqual(['CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION']);
    const src = code.CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION;
    expect(p.getCustomCode('vertex', lang)).toBeNull();
    expect(src).toContain('smoothstep');
    expect(src).not.toMatch(/\bstep\(/);
    // diffuse only: the lit diffuse is reshaped, specular / albedo / masks are never named
    expect(src).toMatch(/finalDiffuse/);
    expect(src).not.toMatch(/finalSpecular|surfaceAlbedo|_SKIN_MASK|_TINT_MASK|_PROP_MASK|finalColor/);
    // view-dependent rim, away from the key, distance faded
    expect(src).toMatch(/viewDirectionW/);
    expect(src).toMatch(/vEyePosition/);
    expect(src).toContain('felRampKey');
    if (lang === ShaderLanguage.WGSL) {
      expect(src).toContain('uniforms.felRampKey');
      expect(src).toContain('var felN: vec3f');
      expect(p.getUniforms(lang).fragment).toBe('');
    } else {
      expect(src).toContain('vec3 felN');
      expect(p.getUniforms(lang).fragment).toContain('uniform vec3 felRampKey');
    }
    expect(p.getUniforms(lang).ubo.map((u) => u.name)).toEqual(['felRampKey', 'felRampRim']);
  });
});

describe('Option B parameters', () => {
  it('the diffuse ramp is monotonic, soft (no band jumps) and spans the three tones', () => {
    const P = CHAR_RAMP_PARAMS;
    let prev = charRampTone(0);
    let maxJump = 0;
    for (let i = 1; i <= 200; i++) { const t = charRampTone(i / 200); expect(t).toBeGreaterThanOrEqual(prev - 1e-9); maxJump = Math.max(maxJump, t - prev); prev = t; }
    expect(charRampTone(0)).toBeCloseTo(P.tones[0], 4);
    expect(charRampTone(1)).toBeCloseTo(P.tones[2], 4);
    expect(charRampTone(0.5)).toBeGreaterThan(P.tones[1] - 0.1);
    expect(maxJump).toBeLessThan(0.03);
  });
  it('the rim is subtle, hides toward the key, and fades with distance', () => {
    const P = CHAR_RAMP_PARAMS;
    const away = charRimWeight(0.1, -0.8, 3), toward = charRimWeight(0.1, 0.8, 3);
    expect(away).toBeGreaterThan(0);
    expect(away).toBeLessThanOrEqual(P.rimStrength);
    expect(toward).toBe(0);
    expect(charRimWeight(0.1, -0.8, P.rimFadeFar)).toBe(0);
    expect(charRimWeight(0.1, -0.8, 12)).toBeLessThan(away);
    expect(charRimWeight(1, -0.8, 3)).toBe(0);
  });
});
