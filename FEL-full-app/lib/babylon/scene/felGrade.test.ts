import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('./EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

import { NullEngine, Scene } from '@babylonjs/core';
import { mountLightRig, moodColorCurves } from './LightRig';
import { MOODS } from './moods';
import { FEL_GRADE, FEL_GRADE_PRESETS, felGradeForMood, felGradeOn } from './felGrade';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as feelMod from '@/lib/feel-panel/feel';

const knob = (v: number) => vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felGrade' ? v : def));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const legacy = () => vi.stubGlobal('window', { location: { search: '?look=legacy' } });
const sceneFor = (modeId: string | null): Scene => {
  const s = new Scene(new NullEngine());
  if (modeId) s.metadata = { felModeId: modeId };
  return s;
};
const WAVE = ['skateboard', 'karate-vs', 'dunk', 'dunkduel'];
const hues = (c: { globalHue: number; highlightsHue: number; midtonesHue: number; shadowsHue: number }) =>
  [c.globalHue, c.highlightsHue, c.midtonesHue, c.shadowsHue];
const snap = (mood: 'goldenHour' | 'nightGame', mode: string | null) => {
  const rig = mountLightRig(sceneFor(mode), mood, 'mobile');
  const ip = rig.pipeline.imageProcessing;
  return { ip, json: JSON.stringify(ip.colorCurves.serialize()), tm: [ip.toneMappingEnabled, ip.toneMappingType, ip.exposure] };
};

describe('look.felGrade knob', () => {
  it('is appended after look.felHaze with default 1', () => {
    const ids = FEEL_KNOBS.map((k) => k.id);
    expect(ids.indexOf('look.felGrade')).toBeGreaterThan(ids.indexOf('look.felHaze'));
    expect(FEEL_KNOBS.find((k) => k.id === 'look.felGrade')?.def).toBe(FEL_GRADE);
    expect(FEL_GRADE).toBe(1);
  });
});

describe('felGradeOn gating', () => {
  it('is off by default', () => {
    knob(0);
    for (const m of WAVE) expect(felGradeOn(m)).toBe(false);
  });
  it('is on in the first wave only', () => {
    knob(1);
    for (const m of WAVE) expect(felGradeOn(m)).toBe(true);
    for (const m of ['kart', 'freerun', null, undefined]) expect(felGradeOn(m)).toBe(false);
  });
  it('?look=legacy wins over the knob', () => {
    knob(1); legacy();
    for (const m of WAVE) expect(felGradeOn(m)).toBe(false);
  });
});

describe('presets', () => {
  it('golden: warm gold highlights, teal shadows, modest saturation', () => {
    const p = felGradeForMood('goldenHour')!;
    expect(p.highlightsHue).toBeGreaterThanOrEqual(40); expect(p.highlightsHue).toBeLessThanOrEqual(45);
    expect(p.shadowsHue).toBeGreaterThanOrEqual(190); expect(p.shadowsHue).toBeLessThanOrEqual(205);
    expect(p.globalSat).toBeGreaterThanOrEqual(4); expect(p.globalSat).toBeLessThanOrEqual(8);
  });
  it('night: cool highlights, deep blue shadows, modest saturation', () => {
    const p = felGradeForMood('nightGame')!;
    expect(p.highlightsHue).toBeGreaterThanOrEqual(195); expect(p.highlightsHue).toBeLessThanOrEqual(215);
    expect(p.shadowsHue).toBeGreaterThanOrEqual(215); expect(p.shadowsHue).toBeLessThanOrEqual(235);
    expect(p.globalSat).toBeGreaterThanOrEqual(4); expect(p.globalSat).toBeLessThanOrEqual(8);
  });
  it('other moods have no preset', () => {
    expect(felGradeForMood('daylight')).toBeNull();
  });
  it('no purple hue in any curve', () => {
    for (const p of Object.values(FEL_GRADE_PRESETS)) {
      for (const h of hues(moodColorCurves(p!))) expect(h >= 260 && h <= 320).toBe(false);
    }
  });
});

describe('wired into the rig colour curves', () => {
  it('default 0 leaves curves identical to the mood, every mode', () => {
    knob(0);
    for (const mood of ['goldenHour', 'nightGame'] as const) {
      const want = JSON.stringify(moodColorCurves(MOODS[mood].curves).serialize());
      expect(snap(mood, 'dunk').json).toBe(want);
    }
  });
  it('1 applies the preset and leaves ACES and exposure alone', () => {
    for (const mood of ['goldenHour', 'nightGame'] as const) {
      knob(0);
      const base = snap(mood, 'dunk');
      knob(1);
      const on = snap(mood, 'dunk');
      expect(on.json).toBe(JSON.stringify(moodColorCurves(felGradeForMood(mood)!).serialize()));
      expect(on.json).not.toBe(base.json);
      expect(on.tm).toEqual(base.tm);
    }
  });
  it('1 leaves non-first-wave and legacy untouched', () => {
    knob(1);
    const want = JSON.stringify(moodColorCurves(MOODS.goldenHour.curves).serialize());
    expect(snap('goldenHour', 'volleyball').json).toBe(want);
    expect(snap('goldenHour', null).json).toBe(want);
    legacy();
    expect(snap('goldenHour', 'dunk').ip.colorCurvesEnabled).toBe(false);
  });
});
