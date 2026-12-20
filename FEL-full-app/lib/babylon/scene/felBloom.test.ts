import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('./EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

import { NullEngine, Scene } from '@babylonjs/core';
import { mountLightRig } from './LightRig';
import { MOODS } from './moods';
import { FEL_BLOOM, felBloomForMood, felBloomOn } from './felBloom';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as feelMod from '@/lib/feel-panel/feel';

const knob = (v: number) => vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felBloom' ? v : def));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const legacy = () => vi.stubGlobal('window', { location: { search: '?look=legacy' } });
const WAVE = ['skateboard', 'karate-vs', 'dunk', 'dunkduel'];
const snap = (mood: 'goldenHour' | 'nightGame' | 'dojoWarm', mode: string | null, tier: 'mobile' | 'medium' | 'high' = 'mobile') => {
  const s = new Scene(new NullEngine());
  if (mode) s.metadata = { felModeId: mode };
  const rig = mountLightRig(s, mood, tier);
  const p = rig.pipeline;
  return { t: p.bloomThreshold, w: p.bloomWeight, sc: p.bloomScale, k: p.bloomKernel, glow: rig.glow };
};
const within = (v: number, lo: number, hi: number) => { expect(v).toBeGreaterThanOrEqual(lo); expect(v).toBeLessThanOrEqual(hi); };

describe('look.felBloom knob', () => {
  it('is appended after look.felGrade with default 1', () => {
    const ids = FEEL_KNOBS.map((k) => k.id);
    expect(ids.indexOf('look.felBloom')).toBeGreaterThan(ids.indexOf('look.felGrade'));
    expect(FEEL_KNOBS.find((k) => k.id === 'look.felBloom')?.def).toBe(FEL_BLOOM);
    expect(FEL_BLOOM).toBe(1);
  });
});

describe('felBloomOn gating', () => {
  it('is off by default', () => {
    knob(0);
    for (const m of WAVE) expect(felBloomOn(m)).toBe(false);
  });
  it('is on in the first wave only', () => {
    knob(1);
    for (const m of WAVE) expect(felBloomOn(m)).toBe(true);
    for (const m of ['kart', 'freerun', null, undefined]) expect(felBloomOn(m)).toBe(false);
  });
  it('?look=legacy wins over the knob', () => {
    knob(1); legacy();
    for (const m of WAVE) expect(felBloomOn(m)).toBe(false);
  });
});

describe('presets', () => {
  it('golden, night and dojo are in range; other moods have none', () => {
    const g = felBloomForMood('goldenHour')!, n = felBloomForMood('nightGame')!, d = felBloomForMood('dojoWarm')!;
    within(g.threshold, 0.8, 0.85); within(g.weight, 0.2, 0.28);
    within(n.threshold, 0.65, 0.72); within(n.weight, 0.35, 0.45);
    expect(d.threshold).toBe(0.8); within(d.weight, 0.18, 0.22);
    expect(felBloomForMood('daylight')).toBeNull();
  });
});

describe('wired into the rig bloom', () => {
  it('default 0 is byte-identical to the mood, desktop and mobile, with GlowLayer unchanged', () => {
    knob(0);
    // outdoor moods cascade shadows on desktop, which NullEngine cannot build; dojoWarm covers the desktop tier
    for (const tier of ['mobile', 'high'] as const) {
      for (const mood of (tier === 'mobile' ? ['goldenHour', 'nightGame', 'dojoWarm'] : ['dojoWarm']) as ('goldenHour' | 'nightGame' | 'dojoWarm')[]) {
        const a = snap(mood, 'dunk', tier);
        const none = snap(mood, null, tier);
        expect(a.t).toBe(MOODS[mood].bloomThreshold);
        expect(a.w).toBe(MOODS[mood].bloomWeight);
        expect([a.sc, a.k, !!a.glow]).toEqual([none.sc, none.k, !!none.glow]);
      }
    }
  });
  it('?look=legacy forces tuning off even when on', () => {
    knob(1); legacy();
    const a = snap('goldenHour', 'dunk');
    expect([a.t, a.w]).toEqual([MOODS.goldenHour.bloomThreshold, MOODS.goldenHour.bloomWeight]);
  });
  it('1 applies the presets on first-wave modes only', () => {
    knob(1);
    for (const m of WAVE) {
      const g = snap('goldenHour', m); within(g.t, 0.8, 0.85); within(g.w, 0.2, 0.28);
      const n = snap('nightGame', m); within(n.t, 0.65, 0.72); within(n.w, 0.35, 0.45);
      const d = snap('dojoWarm', m); expect(d.t).toBe(0.8); within(d.w, 0.18, 0.22);
    }
    expect(snap('goldenHour', 'kart').t).toBe(MOODS.goldenHour.bloomThreshold);
    expect(snap('goldenHour', null).w).toBe(MOODS.goldenHour.bloomWeight);
  });
  it('mobile keeps its tier scale and kernel and never gets a GlowLayer', () => {
    knob(0);
    const base = snap('nightGame', 'dunk');
    knob(1);
    const on = snap('nightGame', 'dunk');
    expect([on.sc, on.k]).toEqual([base.sc, base.k]);
    expect(on.glow).toBeNull();
    expect(on.sc).toBeCloseTo(MOODS.nightGame.bloomScale * 0.5);
  });
});
