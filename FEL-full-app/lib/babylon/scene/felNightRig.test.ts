import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

import { Color3, MeshBuilder, NullEngine, Scene, StandardMaterial, Texture } from '@babylonjs/core';
import { mountLightRig } from './LightRig';
import { mountSkyDome } from './SkyDome';
import { MOODS } from './moods';
import { FEL_NIGHT_RIG, NIGHT_RIG, SKY_NIGHT, SKY_NIGHT_PARAMS, SKY_NIGHT_STOPS, felNightRigOn, felNightSkyClouds, nightMood } from './felNightRig';
import { felLookFirstWave } from './lookPolicy';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as feelMod from '@/lib/feel-panel/feel';

const knobs = (night: number, extra: Record<string, number> = {}) =>
  vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felNightRig' ? night : id in extra ? extra[id] : def));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const hex = (c: Color3) => c.toHexString().toLowerCase();
const hue = (h: string): number => {
  const { r, g, b } = Color3.FromHexString(h); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const v = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (v * 60 + 360) % 360;
};
const lum = (h: string): number => { const c = Color3.FromHexString(h); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
const notPurple = (h: string) => { const v = hue(h); expect(v < 260 || v > 320, `${h} hue ${v}`).toBe(true); };

const sceneFor = (modeId: string | null): Scene => {
  const s = new Scene(new NullEngine());
  if (modeId) s.metadata = { felModeId: modeId };
  return s;
};
interface P {
  golden: boolean; clouds: boolean; cover: number; glow: number; disc: number; glitterPath: number; goldTop: Color3;
  getUniforms(lang?: unknown): { ubo: { name: string }[] };
  getCustomCode(t: string, lang?: unknown): Record<string, string> | null;
}
const sky = (modeId: string | null, tier: 'desktop' | 'mobile' | 'high', mood: 'nightGame' | 'goldenHour' = 'nightGame') => {
  const s = sceneFor(modeId);
  const d = MeshBuilder.CreateSphere('bk_dome', { diameter: 40 }, s);
  const m = new StandardMaterial('bk_dome_m', s); m.emissiveTexture = new Texture('/backdrops/baked/beach.jpg', s); m.disableLighting = true;
  d.material = m; d.applyFog = true;
  const h = mountSkyDome(s, mood, tier);
  return { d, h, p: m.pluginManager?.getPlugin('FELSky') as unknown as P | undefined };
};
const FIRST_WAVE = ['skateboard', 'karate-vs', 'dunk', 'dunkduel'];

describe('look.felNightRig knob and gating', () => {
  it('exists with default 1 matching the constant, appended after look.felCyanRim', () => {
    const k = FEEL_KNOBS.find((x) => x.id === 'look.felNightRig');
    expect(k).toBeTruthy();
    expect(k!.def).toBe(1);
    expect(FEL_NIGHT_RIG).toBe(1);
    expect(FEEL_KNOBS.findIndex((x) => x.id === 'look.felNightRig')).toBeGreaterThan(FEEL_KNOBS.findIndex((x) => x.id === 'look.felCyanRim'));
  });
  it('first wave only; on by default; off with knob 0; null/undefined off', () => {
    expect(felNightRigOn('dunk')).toBe(true);
    knobs(0);
    expect(felNightRigOn('dunk')).toBe(false);
    knobs(1);
    for (const id of FIRST_WAVE) { expect(felLookFirstWave(id)).toBe(true); expect(felNightRigOn(id), id).toBe(true); }
    for (const id of ['volleyball', 'onevone', null, undefined]) expect(felNightRigOn(id), String(id)).toBe(false);
  });
  it('?look=legacy wins; the URL override works', () => {
    knobs(1);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    expect(felNightRigOn('dunk')).toBe(false);
    vi.stubGlobal('window', { location: { search: '?look.felNightRig=1' } });
    vi.restoreAllMocks();
    expect(felNightRigOn('skateboard')).toBe(true);
    vi.stubGlobal('window', { location: { search: '?look.felNightRig=1&look=legacy' } });
    expect(felNightRigOn('skateboard')).toBe(false);
  });
});

describe('the night palette', () => {
  it('key, fill, exposure and shadow are in the brief; nightMood is a copy', () => {
    const N = NIGHT_RIG;
    const sun = Color3.FromHexString(N.sun);
    expect(sun.r * 255).toBeGreaterThanOrEqual(0xe8 - 1); expect(sun.b).toBeGreaterThan(sun.r - 0.001);
    expect(N.sunIntensity).toBeGreaterThanOrEqual(2.0); expect(N.sunIntensity).toBeLessThanOrEqual(2.4);
    expect(N.hemiIntensity).toBeGreaterThanOrEqual(0.4); expect(N.hemiIntensity).toBeLessThanOrEqual(0.5);
    expect(N.sky).toBe('#9fb7ff');
    expect(lum(N.ground)).toBeLessThan(0.1);
    expect(N.exposure).toBeGreaterThanOrEqual(0.95); expect(N.exposure).toBeLessThanOrEqual(1.05);
    expect(N.shadowDarkness).toBeCloseTo(0.4, 5);
    const before = JSON.stringify(MOODS.nightGame);
    const M = nightMood(MOODS.nightGame);
    expect(JSON.stringify(MOODS.nightGame)).toBe(before);
    expect(M.sunDir).toEqual(MOODS.nightGame.sunDir);
    expect(M.bloomWeight).toBe(MOODS.nightGame.bloomWeight);
  });
  it('no purple or magenta in the clear colour, fill, kicker or sky', () => {
    for (const h of [NIGHT_RIG.clearColor, NIGHT_RIG.sky, NIGHT_RIG.ground, NIGHT_RIG.sun, NIGHT_RIG.kicker.color, ...Object.values(SKY_NIGHT), ...SKY_NIGHT_STOPS.map((s) => s[1])]) notPurple(h);
    for (const h of [NIGHT_RIG.clearColor, SKY_NIGHT.top, SKY_NIGHT.mid, SKY_NIGHT.horizon]) { expect(hue(h)).toBeGreaterThanOrEqual(210); expect(hue(h)).toBeLessThanOrEqual(240); }
  });
  it('the sky is dark, lightest at the horizon, and darker than the lit court', () => {
    expect(lum(SKY_NIGHT.top)).toBeLessThan(lum(SKY_NIGHT.mid));
    expect(lum(SKY_NIGHT.mid)).toBeLessThan(lum(SKY_NIGHT.horizon));
    for (const [, c] of SKY_NIGHT_STOPS) expect(lum(c)).toBeLessThan(0.3);
    expect(lum(SKY_NIGHT.horizon)).toBeLessThan(lum(NIGHT_RIG.sun) * 0.5);
  });
  it('clouds off on phones only', () => {
    expect(felNightSkyClouds('mobile')).toBe(false);
    expect(felNightSkyClouds('desktop')).toBe(true);
    expect(felNightSkyClouds('high')).toBe(true);
  });
});

// mobile tier throughout: the desktop path builds a CascadedShadowGenerator, which NullEngine cannot construct
describe('on the rig (nightGame)', () => {
  const M = MOODS.nightGame;
  it('knob 0 leaves nightGame as it was', () => {
    knobs(0, { 'look.felGoldenRig': 0 });
    const rig = mountLightRig(sceneFor('dunk'), 'nightGame', 'mobile');
    expect(hex(rig.sun.diffuse)).toBe(hex(Color3.FromHexString(M.sun)));
    expect(rig.sun.intensity).toBe(M.sunIntensity);
    expect(rig.hemi.intensity).toBe(M.hemiIntensity);
    expect(rig.pipeline.imageProcessing.exposure).toBe(M.exposure);
    expect(hex(rig.hemi.diffuse)).toBe(hex(Color3.FromHexString(M.sky)));
  });
  it('?look=legacy, a non-first-wave mode, and other moods stay untouched with the knob at 1', () => {
    knobs(1, { 'look.felGoldenRig': 0 });
    const nonWave = mountLightRig(sceneFor('volleyball'), 'nightGame', 'mobile');
    expect(nonWave.sun.intensity).toBe(M.sunIntensity);
    const noMode = mountLightRig(sceneFor(null), 'nightGame', 'mobile');
    expect(noMode.hemi.intensity).toBe(M.hemiIntensity);
    const golden = mountLightRig(sceneFor('dunk'), 'goldenHour', 'mobile');
    expect(golden.sun.intensity).toBe(MOODS.goldenHour.sunIntensity);
    expect(golden.pipeline.imageProcessing.exposure).toBe(MOODS.goldenHour.exposure);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    const legacy = mountLightRig(sceneFor('dunk'), 'nightGame', 'mobile');
    expect(legacy.sun.intensity).toBe(M.sunIntensity);
    expect(legacy.pipeline.imageProcessing.exposure).toBe(M.exposure);
  });
  it.each(FIRST_WAVE)('%s gets the Venice Night rig (knob 1)', (id) => {
    knobs(1);
    {
      const tier = 'mobile';   // NullEngine cannot construct the desktop's CSM; its darkness is M.shadowDarkness, checked via nightMood above
      const scene = sceneFor(id);
      const rig = mountLightRig(scene, 'nightGame', tier);
      expect(hex(rig.sun.diffuse)).toBe(NIGHT_RIG.sun);
      expect(rig.sun.intensity).toBeGreaterThanOrEqual(2.0); expect(rig.sun.intensity).toBeLessThanOrEqual(2.4);
      expect(rig.hemi.intensity).toBeGreaterThanOrEqual(0.4); expect(rig.hemi.intensity).toBeLessThanOrEqual(0.5);
      expect(rig.hemi.diffuse.b).toBeGreaterThan(rig.hemi.diffuse.r);
      expect(hex(rig.hemi.diffuse)).toBe('#9fb7ff');
      expect(rig.pipeline.imageProcessing.exposure).toBeGreaterThanOrEqual(0.95); expect(rig.pipeline.imageProcessing.exposure).toBeLessThanOrEqual(1.05);
      expect(hex(new Color3(scene.clearColor.r, scene.clearColor.g, scene.clearColor.b))).toBe(NIGHT_RIG.clearColor);
      expect(rig.shadows.darkness, `${id} ${tier}`).toBeCloseTo(0.4, 5);
      expect(rig.sun.direction.y).toBeLessThan(0);
    }
  });
  it('coexists with the cyan rim and the character ramp', () => {
    knobs(1, { 'look.felCyanRim': 1, 'look.felCharRamp': 1 });
    const rig = mountLightRig(sceneFor('dunk'), 'nightGame', 'mobile');
    expect(rig.sun.intensity).toBe(NIGHT_RIG.sunIntensity);
    expect(rig.shadows.darkness).toBeCloseTo(0.4, 5);
  });
});

describe('SkyDome with the night sky', () => {
  const defs = (p: P) => { const d: Record<string, unknown> = {}; (p as unknown as { isEnabled: boolean; prepareDefines(x: unknown): void }).prepareDefines(d); return d; };
  it('knob 0: today\'s sky (no gradient path), fog untouched', () => {
    knobs(0, { 'look.felSkyGolden': 0, 'look.felHaze': 0 });
    const { p, d } = sky('dunk', 'desktop');
    expect(p!.golden).toBe(false);
    expect(p!.getUniforms().ubo.some((u) => u.name.startsWith('felGold'))).toBe(false);
    expect(d.applyFog).toBe(true);
  });
  it('?look=legacy, a non-first-wave mode and other moods are untouched with the knob at 1', () => {
    knobs(1, { 'look.felSkyGolden': 0 });
    expect(sky('volleyball', 'desktop').p!.golden).toBe(false);
    expect(sky(null, 'desktop').p!.golden).toBe(false);
    expect(sky('dunk', 'desktop', 'goldenHour').p!.golden).toBe(false);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    expect(sky('dunk', 'desktop').p!.golden).toBe(false);
  });
  it.each(FIRST_WAVE)('%s: gradient, moon, glitter path and no fog on desktop (knob 1)', (id) => {
    knobs(1);
    const { p, d } = sky(id, 'desktop');
    expect(p!.golden).toBe(true);
    expect(hex(p!.goldTop)).toBe(SKY_NIGHT.top);
    expect(d.applyFog).toBe(false);
    expect(p!.disc).toBe(1);
    expect(p!.glow).toBeGreaterThan(0);
    expect(p!.glitterPath).toBeGreaterThan(0);
    expect(p!.cover).toBe(SKY_NIGHT_PARAMS.cloudCover);
    expect(p!.clouds).toBe(true);
  });
  it('phones: gradient and horizon band only, no clouds, moon or glitter', () => {
    knobs(1);
    const { p } = sky('dunk', 'mobile');
    expect(p!.golden).toBe(true);
    expect(p!.clouds).toBe(false);
    expect(p!.cover).toBe(0);
    expect(p!.disc).toBe(0);
    expect(p!.glow).toBe(0);
    expect(p!.glitterPath).toBe(0);
    expect(defs(p!).FEL_SKY_CLOUDS).toBe(false);
  });
  it('the golden sky still works on golden moods when the night knob is also on', () => {
    knobs(1, { 'look.felSkyGolden': 1 });
    const { p } = sky('dunk', 'desktop', 'goldenHour');
    expect(p!.golden).toBe(true);
    expect(p!.glitterPath).toBe(0);
    expect(hex(p!.goldTop)).not.toBe(SKY_NIGHT.top);
  });
  it('GLSL carries the moon path; WGSL adds no code and the uniforms are declared', () => {
    knobs(1);
    const { p } = sky('dunk', 'desktop');
    const glsl = p!.getCustomCode('fragment')!.CUSTOM_FRAGMENT_BEFORE_FOG;
    expect(glsl).toContain('felGoldParams.z');
    expect(p!.getCustomCode('fragment', 1)).toBeNull();   // ShaderLanguage.WGSL
    expect(p!.getUniforms(1).ubo.some((u) => u.name === 'felGoldParams')).toBe(true);
  });
});
