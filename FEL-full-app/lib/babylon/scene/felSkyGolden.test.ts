import { afterEach, describe, expect, it, vi } from 'vitest';
import { Color3, MeshBuilder, NullEngine, Scene, StandardMaterial, Texture } from '@babylonjs/core';
import { mountSkyDome } from './SkyDome';
import { FEL_SKY_GOLDEN, SKY_GOLDEN, SKY_GOLDEN_STOPS, SKY_GOLDEN_PARAMS, felSkyGoldenClouds, felSkyGoldenOn } from './felSkyGolden';
import { felLookFirstWave } from './lookPolicy';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as feelMod from '@/lib/feel-panel/feel';

const knob = (v: number) => vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felSkyGolden' ? v : def));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

interface P {
  golden: boolean; clouds: boolean; cover: number; glow: number; disc: number; soften: number;
  getUniforms(): { ubo: { name: string }[] };
  getCustomCode(t: string): Record<string, string>;
  prepareDefines(d: Record<string, unknown>): void;
}
const mount = (modeId: string | null, tier: 'desktop' | 'mobile' | 'high') => {
  const s = new Scene(new NullEngine());
  if (modeId) s.metadata = { felModeId: modeId };
  const d = MeshBuilder.CreateSphere('bk_dome', { diameter: 40 }, s);
  const m = new StandardMaterial('bk_dome_m', s); m.emissiveTexture = new Texture('/backdrops/baked/beach.jpg', s); m.disableLighting = true;
  d.material = m; d.applyFog = false;
  const h = mountSkyDome(s, 'goldenHour', tier);
  return { d, h, p: m.pluginManager?.getPlugin('FELSky') as unknown as P | undefined };
};
const hue = (hex: string): number => {
  const { r, g, b } = Color3.FromHexString(hex); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

describe('look.felSkyGolden knob and gating', () => {
  it('exists with default 1 matching the constant, appended after look.felGoldenRig', () => {
    const k = FEEL_KNOBS.find((x) => x.id === 'look.felSkyGolden');
    expect(k).toBeTruthy();
    expect(k!.def).toBe(1);
    expect(FEL_SKY_GOLDEN).toBe(1);
    expect(FEEL_KNOBS.findIndex((x) => x.id === 'look.felSkyGolden')).toBeGreaterThan(FEEL_KNOBS.findIndex((x) => x.id === 'look.felGoldenRig'));
  });
  it('first wave only; on by default, off with knob 0, off under ?look=legacy', () => {
    for (const id of ['skateboard', 'karate-vs', 'dunk', 'dunkduel']) expect(felLookFirstWave(id), id).toBe(true);
    expect(felSkyGoldenOn('dunk')).toBe(true);
    knob(0);
    expect(felSkyGoldenOn('dunk')).toBe(false);
    knob(1);
    for (const id of ['skateboard', 'karate-vs', 'dunk', 'dunkduel']) expect(felSkyGoldenOn(id), id).toBe(true);
    for (const id of ['volleyball', 'onevone', null, undefined]) expect(felSkyGoldenOn(id), String(id)).toBe(false);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    expect(felSkyGoldenOn('dunk')).toBe(false);
  });
  it('the URL override turns it on without the knob', () => {
    vi.stubGlobal('window', { location: { search: '?look.felSkyGolden=1' } });
    expect(felSkyGoldenOn('skateboard')).toBe(true);
    vi.stubGlobal('window', { location: { search: '?look.felSkyGolden=1&look=legacy' } });
    expect(felSkyGoldenOn('skateboard')).toBe(false);
  });
});

describe('SkyDome with the golden sky', () => {
  it('knob 0 leaves today\'s sky unchanged (no golden uniforms or defines)', () => {
    knob(0);
    const { p, h } = mount('dunk', 'desktop');
    expect(h).toBeTruthy();
    expect(p!.golden).toBe(false);
    expect(p!.getUniforms().ubo.some((u) => u.name.startsWith('felGold'))).toBe(false);
    const d: Record<string, unknown> = {}; (p as unknown as { isEnabled: boolean }).isEnabled = true; p!.prepareDefines(d);
    expect(d.FEL_SKY_GOLDEN).toBe(false);
  });
  it('?look=legacy forces it off even with the knob at 1', () => {
    knob(1);
    vi.stubGlobal('window', { location: { search: '?look=legacy' } });
    expect(mount('dunk', 'desktop').p!.golden).toBe(false);
  });
  it('a non-first-wave mode keeps today\'s sky with the knob at 1', () => {
    knob(1);
    expect(mount('volleyball', 'desktop').p!.golden).toBe(false);
  });
  it('on: gradient, sun disc and glow, ocean band, applyFog false, no baked blur', () => {
    knob(1);
    const { p, d } = mount('dunk', 'desktop');
    expect(p!.golden).toBe(true);
    expect(d.applyFog).toBe(false);
    expect(p!.glow).toBeGreaterThan(0);
    expect(p!.disc).toBe(1);
    expect(p!.soften).toBe(0);
    expect(p!.clouds).toBe(true);
    expect(p!.cover).toBe(SKY_GOLDEN_PARAMS.cloudCover);
    expect(p!.getUniforms().ubo.map((u) => u.name)).toEqual(expect.arrayContaining(['felGoldTop', 'felGoldMid', 'felGoldHorizon', 'felGoldOcean', 'felGoldParams']));
    const frag = p!.getCustomCode('fragment').CUSTOM_FRAGMENT_BEFORE_FOG;
    expect(frag).toContain('FEL_SKY_GOLDEN');
    expect(frag).toContain('felGoldOcean');
  });
  it('phone tier: gradient and horizon band only: no cloud noise, no sun glow or disc', () => {
    knob(1);
    const { p, d } = mount('dunk', 'mobile');
    expect(p!.golden).toBe(true);
    expect(p!.clouds).toBe(false);
    expect(p!.cover).toBe(0);
    expect(p!.glow).toBe(0);
    expect(p!.disc).toBe(0);
    expect(d.applyFog).toBe(false);
    expect(felSkyGoldenClouds('mobile')).toBe(false);
    expect(felSkyGoldenClouds('desktop')).toBe(true);
    const defs: Record<string, unknown> = {}; (p as unknown as { isEnabled: boolean }).isEnabled = true; p!.prepareDefines(defs);
    expect(defs.FEL_SKY_CLOUDS).toBe(false);
    expect(defs.FEL_SKY_GOLDEN).toBe(true);
  });
});

describe('Venice Golden palette', () => {
  const lum = (hex: string) => { const c = Color3.FromHexString(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
  it('top pale cool teal-grey, mid soft warm cream, horizon pale gold', () => {
    const [top, mid, hor] = [SKY_GOLDEN.top, SKY_GOLDEN.mid, SKY_GOLDEN.horizon].map((h) => Color3.FromHexString(h));
    expect(top.b).toBeGreaterThanOrEqual(top.r);                                    // cool
    expect(hue(SKY_GOLDEN.top)).toBeGreaterThan(150); expect(hue(SKY_GOLDEN.top)).toBeLessThan(200);
    expect(mid.r).toBeGreaterThan(mid.b); expect(hue(SKY_GOLDEN.mid)).toBeGreaterThan(30); expect(hue(SKY_GOLDEN.mid)).toBeLessThan(55);
    expect(hor.r).toBeGreaterThan(hor.b + 0.25); expect(hue(SKY_GOLDEN.horizon)).toBeGreaterThan(35); expect(hue(SKY_GOLDEN.horizon)).toBeLessThan(55);
    for (const h of [SKY_GOLDEN.top, SKY_GOLDEN.mid, SKY_GOLDEN.horizon]) expect(lum(h), h).toBeGreaterThan(0.6);   // pale
    expect(SKY_GOLDEN_STOPS.map(([y]) => y)).toEqual([1, 0.42, 0]);
    expect(SKY_GOLDEN_STOPS.map(([, c]) => c)).toEqual([SKY_GOLDEN.top, SKY_GOLDEN.mid, SKY_GOLDEN.horizon]);
    expect(SKY_GOLDEN_PARAMS.sunToward[1]).toBeLessThan(0.2);                        // a low sun
    expect(SKY_GOLDEN_PARAMS.oceanDepth).toBeGreaterThan(0);
  });
  it('no purple or magenta anywhere', () => {
    for (const [k, h] of Object.entries(SKY_GOLDEN)) {
      expect(h.toLowerCase(), k).not.toBe('#2a1e33');
      const c = Color3.FromHexString(h);
      if (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 0.03) { expect(hue(h) < 260 || hue(h) > 320, `${k} ${h}`).toBe(true); }
    }
  });
});
