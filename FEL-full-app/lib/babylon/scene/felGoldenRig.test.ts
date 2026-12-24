import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

import { NullEngine, Scene, ImageProcessingConfiguration, Color3 } from '@babylonjs/core';
import { mountLightRig, CSM_BIAS, CSM_NORMAL_BIAS } from './LightRig';
import { MOODS } from './moods';
import { FEL_GOLDEN_RIG, felGoldenRigOn, GOLDEN_RIG } from './felGoldenRig';
import { felLookFirstWave } from './lookPolicy';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as feelMod from '@/lib/feel-panel/feel';

const sceneFor = (modeId: string | null): Scene => {
  const s = new Scene(new NullEngine());
  if (modeId) s.metadata = { felModeId: modeId };
  return s;
};
const knob = (v: number) => vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felGoldenRig' ? v : def));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const hex = (c: Color3) => c.toHexString().toLowerCase();
const hue = (c: Color3): number => {
  const { r, g, b } = c; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

describe('look.felGoldenRig knob', () => {
  it('exists with default 1 matching the exported constant', () => {
    const k = FEEL_KNOBS.find((x) => x.id === 'look.felGoldenRig');
    expect(k).toBeTruthy();
    expect(k!.def).toBe(1);
    expect(FEL_GOLDEN_RIG).toBe(1);
    expect(FEEL_KNOBS.findIndex((x) => x.id === 'look.felGoldenRig')).toBeGreaterThan(FEEL_KNOBS.findIndex((x) => x.id === 'city.presence'));
  });
});

describe('FEL Look gating', () => {
  it('first wave is skateboard, karate-vs, dunk, dunkduel only', () => {
    for (const id of ['skateboard', 'karate-vs', 'dunk', 'dunkduel']) expect(felLookFirstWave(id), id).toBe(true);
    for (const id of ['volleyball', 'karate', 'surf', 'onevone', '', null, undefined]) expect(felLookFirstWave(id), String(id)).toBe(false);
  });
  it('is on by default in the first wave, off with knob 0, off elsewhere, off under ?look=legacy', () => {
    expect(felGoldenRigOn('dunk')).toBe(true);
    knob(0);
    expect(felGoldenRigOn('dunk')).toBe(false);
    knob(1);
    expect(felGoldenRigOn('dunk')).toBe(true);
    expect(felGoldenRigOn('volleyball')).toBe(false);
    expect(felGoldenRigOn(null)).toBe(false);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    expect(felGoldenRigOn('dunk')).toBe(false);
  });
});

describe('golden rig on the rig', () => {
  it('knob 0 leaves the mood values as they are', () => {
    knob(0);
    const M = MOODS.indoorArena;
    const rig = mountLightRig(sceneFor('dunk'), 'indoorArena', 'desktop');
    expect(hex(rig.sun.diffuse)).toBe(hex(Color3.FromHexString(M.sun)));
    expect(rig.sun.intensity).toBe(M.sunIntensity);
    expect(rig.hemi.intensity).toBe(M.hemiIntensity);
    expect(rig.pipeline.imageProcessing.exposure).toBe(M.exposure);
  });
  it('?look=legacy forces it off even with the knob at 1', () => {
    knob(1);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    const rig = mountLightRig(sceneFor('dunk'), 'indoorArena', 'desktop');
    expect(rig.sun.intensity).toBe(MOODS.indoorArena.sunIntensity);
    expect(rig.hemi.intensity).toBe(MOODS.indoorArena.hemiIntensity);
  });
  it('a non-first-wave mode is untouched with the knob at 1', () => {
    knob(1);
    const rig = mountLightRig(sceneFor('volleyball'), 'indoorArena', 'desktop');
    expect(rig.sun.intensity).toBe(MOODS.indoorArena.sunIntensity);
  });
  it.each(['skateboard', 'karate-vs', 'dunk', 'dunkduel'])('%s gets the golden values (knob 1)', (id) => {
    knob(1);
    for (const mood of ['indoorArena', 'dojoWarm'] as const) {
      const scene = sceneFor(id);
      const rig = mountLightRig(scene, mood, 'desktop');
      const sun = Color3.FromHexString(hex(rig.sun.diffuse));
      expect(sun.r * 255).toBeGreaterThanOrEqual(0xff - 1);
      expect(sun.g * 255).toBeGreaterThanOrEqual(0xb3 - 1);
      expect(sun.g * 255).toBeLessThanOrEqual(0xc2 + 1);
      expect(sun.b * 255).toBeGreaterThanOrEqual(0x6b - 1);
      expect(sun.b * 255).toBeLessThanOrEqual(0x7a + 1);
      expect(rig.sun.intensity).toBeGreaterThanOrEqual(2.6);
      expect(rig.sun.intensity).toBeLessThanOrEqual(3.0);
      expect(rig.hemi.intensity).toBeGreaterThanOrEqual(0.55);
      expect(rig.hemi.intensity).toBeLessThanOrEqual(0.65);
      expect(rig.hemi.diffuse.b).toBeGreaterThan(rig.hemi.diffuse.r);
      expect(rig.sun.direction.y).toBeLessThan(0);
      const ip = rig.pipeline.imageProcessing;
      expect(ip.toneMappingType).toBe(ImageProcessingConfiguration.TONEMAPPING_ACES);
      expect(ip.exposure).toBeGreaterThanOrEqual(1.05);
      expect(ip.exposure).toBeLessThanOrEqual(1.12);
      expect(hex(new Color3(scene.clearColor.r, scene.clearColor.g, scene.clearColor.b))).not.toBe('#2a1e33');
      expect(hex(rig.kicker!.light.diffuse)).not.toBe('#c4a6ff');
      const h = hue(rig.kicker!.light.diffuse), c = hue(new Color3(scene.clearColor.r, scene.clearColor.g, scene.clearColor.b));
      for (const x of [h, c]) expect(x < 250 || x > 300).toBe(true);
      rig.dispose();
    }
    expect(CSM_BIAS).toBe(0.002);
    expect(CSM_NORMAL_BIAS).toBe(0.022);
    expect(GOLDEN_RIG.kicker.color).not.toBe('#c4a6ff');
  });
});
