import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

import { createHash } from 'node:crypto';
import { MeshBuilder, NullEngine, PBRMaterial, Scene, ShaderLanguage, Skeleton } from '@babylonjs/core';
import type { Material } from '@babylonjs/core';
import { mountLightRig } from './LightRig';
import { CYAN_RIM_PARAMS, CYAN_RIM_PLUGIN_NAME, FEL_CYAN_RIM, FEL_CYAN_RIM_HEX, FelCyanRimPlugin, cyanRimStrengthForMood, cyanRimWeight, felCyanRimOn, finishedHair, finishedSkin } from './felCyanRim';
import { CHAR_RAMP_PLUGIN_NAME } from './felCharRamp';
import { felLookFirstWave } from './lookPolicy';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as feelMod from '@/lib/feel-panel/feel';

const knobs = (cyan: number, ramp = 0) => vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felCyanRim' ? cyan : id === 'look.felCharRamp' ? ramp : def));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const plugin = (m: Material | null, name = CYAN_RIM_PLUGIN_NAME) =>
  ((m as unknown as { pluginManager?: { getPlugin(n: string): unknown } } | null)?.pluginManager?.getPlugin(name) as FelCyanRimPlugin | null | undefined) ?? null;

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

describe('look.felCyanRim knob', () => {
  it('exists with default 1, appended after look.felCharRamp', () => {
    const k = FEEL_KNOBS.find((x) => x.id === 'look.felCyanRim');
    expect(k).toBeTruthy();
    expect(k!.def).toBe(1);
    expect(FEL_CYAN_RIM).toBe(1);
    expect(FEEL_KNOBS.findIndex((x) => x.id === 'look.felCyanRim')).toBeGreaterThan(FEEL_KNOBS.findIndex((x) => x.id === 'look.felCharRamp'));
  });
});

describe('gating', () => {
  it('first wave only; null/undefined off', () => {
    knobs(1);
    for (const id of ['skateboard', 'karate-vs', 'dunk', 'dunkduel']) { expect(felLookFirstWave(id)).toBe(true); expect(felCyanRimOn(id), id).toBe(true); }
    for (const id of ['volleyball', 'onevone', '', null, undefined]) expect(felCyanRimOn(id), String(id)).toBe(false);
  });
  it('on by default; knob 0 turns off; ?look=legacy wins over the knob', () => {
    expect(felCyanRimOn('dunk')).toBe(true);
    knobs(0);
    expect(felCyanRimOn('dunk')).toBe(false);
    knobs(1);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    expect(felCyanRimOn('dunk')).toBe(false);
  });
});

describe('on the rig', () => {
  it('knob 0 attaches no plugin', () => {
    knobs(0);
    const { scene, body, prop } = stage('dunk');
    mountLightRig(scene, 'indoorArena', 'desktop');
    expect(plugin(body.material)).toBeNull();
    expect(plugin(prop.material)).toBeNull();
  });
  it('?look=legacy attaches none even with the knob at 1', () => {
    knobs(1);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    const { scene, body } = stage('dunk');
    mountLightRig(scene, 'indoorArena', 'desktop');
    expect(plugin(body.material)).toBeNull();
  });
  it('a non-first-wave mode attaches none with the knob at 1', () => {
    knobs(1);
    const { scene, body } = stage('volleyball');
    mountLightRig(scene, 'indoorArena', 'desktop');
    expect(plugin(body.material)).toBeNull();
  });
  it.each([0, 1])('first wave, knob 1, felCharRamp %i: skinned PBR only, +0 lights/materials/meshes', (ramp) => {
    knobs(1, ramp);
    const { scene, body, prop } = stage('dunk');
    const base = { materials: scene.materials.length, meshes: scene.meshes.length };
    const rig = mountLightRig(scene, 'indoorArena', 'desktop');
    const lightsAfterRig = scene.lights.length;
    expect(plugin(body.material)?.isEnabled).toBe(true);
    expect(plugin(prop.material)).toBeNull();
    expect(!!plugin(body.material, CHAR_RAMP_PLUGIN_NAME)).toBe(ramp === 1);
    expect(scene.materials.length).toBe(base.materials);
    expect(scene.meshes.length).toBe(base.meshes);
    expect(scene.lights.length).toBe(lightsAfterRig);
    expect((body.material as PBRMaterial).albedoColor.toHexString()).toBe(new PBRMaterial('x', scene).albedoColor.toHexString());
    rig.dispose();
    expect(plugin(body.material)?.isEnabled).toBe(false);
  });
  it('adds no lights versus the same rig with the knob off', () => {
    const off = stage('dunk');
    mountLightRig(off.scene, 'indoorArena', 'desktop');
    knobs(1);
    const on = stage('dunk');
    mountLightRig(on.scene, 'indoorArena', 'desktop');
    expect(on.scene.lights.length).toBe(off.scene.lights.length);
  });
});

describe('palette and mood', () => {
  it('is locked to #00E5FF with no purple; night is stronger than golden/day', () => {
    expect(FEL_CYAN_RIM_HEX).toBe('#00E5FF');
    expect(CYAN_RIM_PARAMS.color).toBe('#00E5FF');
    const { scene } = stage(null);
    const m = new PBRMaterial('m', scene);
    const p = new FelCyanRimPlugin(m);
    expect(p.rimColor.toHexString().toUpperCase()).toBe('#00E5FF');
    const night = cyanRimStrengthForMood('nightGame');
    for (const d of ['goldenHour', 'daylight', 'dojoWarm']) expect(night, d).toBeGreaterThan(cyanRimStrengthForMood(d));
    expect(cyanRimStrengthForMood('goldenHour')).toBeGreaterThan(0);
    expect(night).toBeLessThan(0.5);
  });
  it('rim is on the shadow side, thin, and fades with distance', () => {
    expect(cyanRimWeight(0.1, -0.8, 3)).toBeGreaterThan(0);
    expect(cyanRimWeight(0.1, 0.8, 3)).toBe(0);
    expect(cyanRimWeight(0.1, -0.8, 40)).toBe(0);
    expect(cyanRimWeight(0.9, -0.8, 3)).toBeLessThan(cyanRimWeight(0.1, -0.8, 3));
  });
});

describe.each([['GLSL', false, ShaderLanguage.GLSL], ['WGSL', true, ShaderLanguage.WGSL]])('%s plugin code', (_n, gpu, lang) => {
  it('attaches and its code follows the rules', () => {
    const { scene } = stage(null, gpu);
    const m = new PBRMaterial('m', scene);
    let p!: FelCyanRimPlugin;
    expect(() => { p = new FelCyanRimPlugin(m); }).not.toThrow();
    const code = p.getCustomCode('fragment', lang)!;
    expect(Object.keys(code)).toEqual(['CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION']);
    const src = code.CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION;
    expect(p.getCustomCode('vertex', lang)).toBeNull();
    expect(src).toContain('smoothstep');
    expect(src).not.toMatch(/\bstep\(/);
    expect(src).toMatch(/finalDiffuse/);
    expect(src).not.toMatch(/finalSpecular|surfaceAlbedo|_SKIN_MASK|_TINT_MASK|_PROP_MASK|finalColor/);
    expect(src).toMatch(/viewDirectionW/);
    expect(src).toMatch(/vEyePosition/);
    expect(src).toContain('felCyanKey');
    expect(src).not.toMatch(/felRamp|felN\b|felW\b|felRim\b/);
    if (lang === ShaderLanguage.WGSL) {
      expect(src).toContain('uniforms.felCyanKey');
      expect(src).toContain('var felCyN: vec3f');
      expect(p.getUniforms(lang).fragment).toBe('');
    } else {
      expect(src).toContain('vec3 felCyN');
      expect(p.getUniforms(lang).fragment).toContain('uniform vec3 felCyanKey');
    }
    expect(p.getUniforms(lang).ubo.map((u) => u.name)).toEqual(['felCyanKey', 'felCyanRim']);
  });
});

// cast-one (2026-12-27): a finished body's skin and hair (metadata of heroOne.ts); nothing else may change
describe.each([['GLSL', false, ShaderLanguage.GLSL, '7ffff06a'], ['WGSL', true, ShaderLanguage.WGSL, 'fe1d5e64']])('%s on a finished body', (_n, gpu, lang, sum) => {
  const code = (name: string, done: boolean): string => {
    const { scene } = stage(null, gpu); const m = new PBRMaterial(name, scene); if (done) m.metadata = { felFinished: true };
    return new FelCyanRimPlugin(m).getCustomCode('fragment', lang)!.CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION;
  };
  it('every other body, and its clothes, get the text of before to the letter', () => {
    for (const [n, d] of [['skin', false], ['skin.face', false], ['hair.cap', false], ['jersey', true], ['shoes', true], ['hair.cap', true]] as const) {
      expect(createHash('sha256').update(code(n, d)).digest('hex').slice(0, 8), n).toBe(sum);
    }
  });
  it('its skin fades the accent by its shade map and where it faces away', () => {
    for (const n of ['skin', 'skin.face']) { const c = code(n, true); expect(c).toContain('aoOut.ambientOcclusionColor.r'); expect(c).toContain('smoothstep(-0.2000, 0.0, dot(felCyN, viewDirectionW))'); expect(c).not.toMatch(/\bstep\(|surfaceAlbedo/); }
  });
});

describe('who counts as finished', () => {
  it('skin by its tag, with its own define; hair by its tag or by the body it hangs on', () => {
    const { scene, body } = stage(null); const skin = new PBRMaterial('skin.face', scene); const hair = new PBRMaterial('hair.cap', scene);
    expect(finishedSkin(skin)).toBe(false); expect(finishedHair(hair, body)).toBe(false);
    const p = new FelCyanRimPlugin(skin); p.isEnabled = true; const d: Record<string, unknown> = {};
    p.prepareDefines(d); expect(d).toEqual({ FEL_CYAN_RIM: true, FEL_CYAN_RIM_SKIN: false });
    skin.metadata = { felFinished: true }; p.prepareDefines(d); expect(d.FEL_CYAN_RIM_SKIN).toBe(true); expect(finishedSkin(skin)).toBe(true);
    const root = MeshBuilder.CreateBox('root', {}, scene); body.parent = root; root.metadata = { felFinishedBody: true };
    expect(finishedHair(hair, body)).toBe(true);
    const seen: Record<string, number[]> = {}; const ubo = { updateFloat3: () => {}, updateColor3: (n: string, c: { asArray(): number[] }) => { seen[n] = c.asArray(); } };
    const ph = new FelCyanRimPlugin(hair); ph.isEnabled = true;
    ph.bindForSubMesh(ubo as never, scene, scene.getEngine(), { getMesh: () => body } as never); expect(seen.felCyanRim).toEqual([0, 0, 0]);
    root.metadata = null; ph.bindForSubMesh(ubo as never, scene, scene.getEngine(), { getMesh: () => body } as never); expect(seen.felCyanRim[1]).toBeGreaterThan(0.5);
  });
});
