import { afterEach, describe, expect, it, vi } from 'vitest';
import { Color3, MeshBuilder, NullEngine, Scene, StandardMaterial } from '@babylonjs/core';
import { mountAtmosphere, hazeColor, HAZE_DENSITY } from './Atmosphere';
import { mountSkyDome } from './SkyDome';
import { FEL_HAZE, FEL_HAZE_PRESETS, felHazeForMood, felHazeOn } from './felHaze';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as feelMod from '@/lib/feel-panel/feel';

const knob = (v: number) => vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felHaze' ? v : def));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const hue = (h: string): number => {
  const { r, g, b } = Color3.FromHexString(h); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const v = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (v * 60 + 360) % 360;
};
const at50 = (d: number) => 1 - Math.exp(-(d * 50) * (d * 50));
const legacy = () => vi.stubGlobal('window', { location: { search: '?look=legacy' } });
const sceneFor = (modeId: string | null): Scene => {
  const s = new Scene(new NullEngine());
  if (modeId) s.metadata = { felModeId: modeId };
  return s;
};
const dome = (s: Scene) => {
  const d = MeshBuilder.CreateSphere('bk_dome', { diameter: 40 }, s);
  d.material = new StandardMaterial('m', s);
  return d;
};

describe('look.felHaze knob', () => {
  it('is appended after look.felNightRig with default 1', () => {
    const ids = FEEL_KNOBS.map((k) => k.id);
    expect(ids.indexOf('look.felHaze')).toBeGreaterThan(ids.indexOf('look.felNightRig'));
    expect(FEEL_KNOBS.find((k) => k.id === 'look.felHaze')?.def).toBe(FEL_HAZE);
    expect(FEL_HAZE).toBe(1);
  });
});

describe('felHazeOn gating', () => {
  it('is off by default in every mode', () => {
    knob(0);
    for (const m of ['skateboard', 'karate-vs', 'dunk', 'dunkduel']) expect(felHazeOn(m)).toBe(false);
  });
  it('is on in the first wave only', () => {
    knob(1);
    for (const m of ['skateboard', 'karate-vs', 'dunk', 'dunkduel']) expect(felHazeOn(m)).toBe(true);
    for (const m of ['kart', 'freerun', null, undefined]) expect(felHazeOn(m)).toBe(false);
  });
  it('?look=legacy wins over the knob', () => {
    knob(1); legacy();
    expect(felHazeOn('skateboard')).toBe(false);
  });
});

describe('presets', () => {
  it('golden is ~3-5% at 50 m, night is stronger, deeper and not purple', () => {
    const g = felHazeForMood('goldenHour')!, n = felHazeForMood('nightGame')!;
    expect(at50(g.density)).toBeGreaterThanOrEqual(0.03); expect(at50(g.density)).toBeLessThanOrEqual(0.05);
    expect(at50(n.density)).toBeGreaterThanOrEqual(0.06); expect(at50(n.density)).toBeLessThanOrEqual(0.1);
    expect(n.density).toBeGreaterThan(g.density);
    expect(hue(g.color)).toBeGreaterThan(25); expect(hue(g.color)).toBeLessThan(55);
    expect(hue(n.color)).toBeGreaterThan(200); expect(hue(n.color)).toBeLessThan(250);
    for (const h of Object.values(FEL_HAZE_PRESETS)) { const v = hue(h!.color); expect(v < 260 || v > 320).toBe(true); }
    expect(felHazeForMood('daylight')).toBeNull();
  });
});

describe('Atmosphere and SkyDome wiring', () => {
  it('knob 0 leaves the atmosphere and dome as today', () => {
    vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felHaze' || id === 'look.felSkyGolden' ? 0 : def));
    const s = sceneFor('skateboard');
    mountAtmosphere(s, 'goldenHour');
    expect(s.fogDensity).toBe(HAZE_DENSITY.goldenHour);
    expect(s.fogColor.toHexString().toLowerCase()).toBe(hazeColor('goldenHour').toLowerCase());
    const s2 = sceneFor('skateboard'); const d = dome(s2);
    const h = mountSkyDome(s2, 'goldenHour', 'desktop');
    expect(h).not.toBeNull();
    expect(d.applyFog).toBe(true);
  });
  it('?look=legacy keeps today\'s fog even with the knob on', () => {
    knob(1); legacy();
    const s = sceneFor('skateboard');
    mountAtmosphere(s, 'nightGame');
    expect(s.fogDensity).toBe(HAZE_DENSITY.nightGame);
  });
  it('outside the first wave nothing changes', () => {
    knob(1);
    const s = sceneFor('kart');
    mountAtmosphere(s, 'goldenHour');
    expect(s.fogDensity).toBe(HAZE_DENSITY.goldenHour);
  });
  it('on: golden and night take their EXP2 haze and restore on dispose', () => {
    knob(1);
    for (const mood of ['goldenHour', 'nightGame'] as const) {
      const s = sceneFor('dunk');
      const h = mountAtmosphere(s, mood)!;
      const P = felHazeForMood(mood)!;
      expect(s.fogMode).toBe(Scene.FOGMODE_EXP2);
      expect(s.fogDensity).toBe(P.density);
      expect(s.fogColor.toHexString().toLowerCase()).toBe(P.color.toLowerCase());
      h.dispose();
      expect(s.fogMode).toBe(Scene.FOGMODE_NONE);
    }
  });
  it('on: the dome keeps applyFog false and its horizon band is the haze colour', () => {
    knob(1);
    for (const mood of ['goldenHour', 'nightGame'] as const) {
      const s = sceneFor('dunkduel'); const d = dome(s);
      expect(mountSkyDome(s, mood, 'desktop')).not.toBeNull();
      expect(d.applyFog).toBe(false);
      const p = (d.material as unknown as { pluginManager: { _plugins: { haze?: Color3 }[] } }).pluginManager._plugins.find((x) => x.haze)!;
      expect(p.haze!.toHexString().toLowerCase()).toBe(felHazeForMood(mood)!.color.toLowerCase());
    }
  });
});
