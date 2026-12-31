import { describe, expect, it } from 'vitest';
import {
  BED_AREAS, BED_LAYERS, CLEAR, CYCLE_SEC, ENV_AMBIENT_BEDS, ENV_RAIN_FX, ENV_STORY_STORM, ENV_TIME_OF_DAY, ENV_WEATHER_SANCTUARY, ENV_WEATHER_VENICE,
  ENV_WEATHER_WORLD1, ENV_WET_GROUND, IDENTITY, SKIES, STORY_STORM, TIMES, WEATHER_WORLDS, addTint, bedMixAt, blendLook, composeLook, cueWait, cycleSky,
  isIdentity, lookFor, pickOf, rainAlpha, reaches, skyBedScale, skyFor, stepWet, stormWeight, timeOf, wetMaterial, wetTarget, worldForMode,
} from './plan';

describe('env-weather plan', () => {
  it('ships today: every weather and the hour at 0, the beds off, the gathering storm on (2026-12-30); the rain and wet-ground switches only act in rain', () => {
    expect([ENV_WEATHER_WORLD1, ENV_WEATHER_VENICE, ENV_WEATHER_SANCTUARY, ENV_TIME_OF_DAY, ENV_STORY_STORM]).toEqual([0, 0, 0, 0, 1]);
    expect(ENV_AMBIENT_BEDS).toBeGreaterThanOrEqual(0);
    expect([ENV_RAIN_FX, ENV_WET_GROUND].every((v) => v >= 0 && v <= 2)).toBe(true);
    // a clear sky at the world's own hour is today's look, exactly
    for (const w of [0, 0.5, 1]) expect(isIdentity(lookFor('own', CLEAR, w))).toBe(true);
  });

  it('the worlds by mode: the city (another mode id) is not Venice', () => {
    expect(worldForMode('venice_hub')).toBe('venice');
    expect(worldForMode('adventure')).toBe('stonerise');
    expect(worldForMode('sanctuary')).toBe('sanctuary');
    expect(worldForMode('city')).toBeNull();
    expect(worldForMode(null)).toBeNull();
  });

  it('knob values: picks and hours clamp onto their lists; a tier switch reaches desktop at 1, phones at 2', () => {
    expect([0, 1, 2, 3, 4, 9, -3, NaN].map(pickOf)).toEqual(['clear', 'overcast', 'rain', 'storm', 'changing', 'changing', 'clear', 'clear']);
    expect([0, 1, 2, 3, 7].map(timeOf)).toEqual(['own', 'morning', 'golden', 'dusk', 'dusk']);
    expect([reaches(0, false), reaches(1, false), reaches(1, true), reaches(2, true)]).toEqual([false, true, false, true]);
  });

  it('the look: clouds dim the sun and grey the frame; rain and storm darken further; every factor stays positive and inside the grade', () => {
    const o = lookFor('own', SKIES.overcast), r = lookFor('own', SKIES.rain), s = lookFor('own', SKIES.storm);
    expect(o.sunK).toBeLessThan(0.3); expect(o.hemiK).toBeGreaterThan(1);
    expect(o.midSat).toBeLessThan(0); expect(o.skyGrey).toBeGreaterThan(0.5);
    expect(r.sunK).toBeLessThan(o.sunK); expect(s.sunK).toBeLessThan(r.sunK);
    expect(s.exposure).toBeLessThan(r.exposure); expect(r.exposure).toBeLessThan(o.exposure);
    expect(r.fogK).toBeGreaterThan(o.fogK);
    for (const t of TIMES) for (const k of ['clear', 'overcast', 'rain', 'storm'] as const) {
      const L = lookFor(t, SKIES[k]);
      for (const f of [L.sunK, L.hemiK, L.envK, L.skyK, L.fogK]) expect(f).toBeGreaterThan(0);
      expect(L.density).toBeLessThanOrEqual(60); expect(L.exposure).toBeGreaterThanOrEqual(-60);
      expect(L.midSat).toBeGreaterThanOrEqual(-80); expect(L.midSat).toBeLessThanOrEqual(40);
      expect(L.hue).toBeGreaterThanOrEqual(0); expect(L.hue).toBeLessThan(360);
    }
    // dusk is the dimmest hour; golden is warm (a hue in the oranges), dusk cool (blues)
    expect(lookFor('dusk', CLEAR).sunK).toBeLessThan(lookFor('morning', CLEAR).sunK);
    expect(lookFor('golden', CLEAR).hue).toBeGreaterThan(15); expect(lookFor('golden', CLEAR).hue).toBeLessThan(60);
    expect(lookFor('dusk', CLEAR).hue).toBeGreaterThan(200); expect(lookFor('dusk', CLEAR).hue).toBeLessThan(280);
  });

  it('weights: 0 is today, 1 the full look, in between a blend; composing with today changes nothing', () => {
    const full = lookFor('dusk', SKIES.rain);
    expect(isIdentity(blendLook(full, 0))).toBe(true);
    expect(blendLook(full, 1)).toEqual(full);
    const half = lookFor('dusk', SKIES.rain, 0.5);
    expect(half.sunK).toBeCloseTo((1 + full.sunK) / 2, 6);
    expect(half.density).toBeCloseTo(full.density / 2, 6);
    expect(composeLook(full, IDENTITY)).toEqual({ ...full, hue: expect.any(Number) });
    expect(composeLook(full, IDENTITY).hue).toBeCloseTo(full.hue, 6);
  });

  it('tints add on the hue wheel: equal and opposite cancel, the same hue adds', () => {
    expect(addTint(30, 10, 210, 10).density).toBeCloseTo(0, 6);
    const same = addTint(40, 10, 40, 5);
    expect(same.hue).toBeCloseTo(40, 6); expect(same.density).toBeCloseTo(15, 6);
    expect(addTint(0, 0, 0, 0)).toEqual({ hue: 0, density: 0 });
  });

  it('the changing sky is continuous, covers every stop, and each world is offset', () => {
    const seen = new Set<string>();
    let prev = cycleSky(0, 'venice');
    for (let t = 1; t <= CYCLE_SEC * 2; t++) {
      const s = cycleSky(t, 'venice');
      expect(Math.abs(s.cover - prev.cover)).toBeLessThan(0.1);
      expect(Math.abs(s.rain - prev.rain)).toBeLessThan(0.1);
      seen.add(s.rain > 0.5 ? 'rain' : s.cover > 0.9 ? 'overcast' : s.cover < 0.01 ? 'clear' : 'turn');
      prev = s;
    }
    expect([...seen].sort()).toEqual(['clear', 'overcast', 'rain', 'turn']);
    expect(cycleSky(100, 'venice')).not.toEqual(cycleSky(100, 'sanctuary'));
    expect(cycleSky(100, 'venice')).toEqual(cycleSky(100 + CYCLE_SEC, 'venice'));
    expect(skyFor('rain', 'venice', 0)).toEqual(SKIES.rain);
    expect(skyFor('changing', 'stonerise', 50)).toEqual(cycleSky(50, 'stonerise'));
  });

  it('wet ground: soaks in rain, dries slower, frame-rate independent; roughness never rises; albedo darkens up to 30 %', () => {
    expect(wetTarget(CLEAR)).toBe(0); expect(wetTarget(SKIES.overcast)).toBe(0);
    expect(wetTarget(SKIES.rain)).toBeCloseTo(0.6, 6); expect(wetTarget({ cover: 1, rain: 0.1, storm: 0 })).toBe(0.35);
    let a = 0, b = 0;
    for (let i = 0; i < 60; i++) a = stepWet(a, 1, 1 / 60);
    for (let i = 0; i < 30; i++) b = stepWet(b, 1, 1 / 30);
    expect(a).toBeCloseTo(b, 9);
    const soak = stepWet(0, 1, 5), dry = 1 - stepWet(1, 0, 5);
    expect(soak).toBeGreaterThan(dry);
    expect(wetMaterial(0.9, 1).roughness).toBeCloseTo(0.18, 6);
    expect(wetMaterial(0.1, 1).roughness).toBeCloseTo(0.1, 6);   // already glossier than wet: left alone
    expect(wetMaterial(0.9, 0)).toEqual({ roughness: 0.9, albedoK: 1 });
    expect(wetMaterial(0.9, 1).albedoK).toBeCloseTo(0.7, 6);
  });

  it('the rain sheet: hidden without rain, stronger with more', () => {
    expect(rainAlpha(CLEAR)).toBe(0); expect(rainAlpha(SKIES.overcast)).toBe(0);
    expect(rainAlpha(SKIES.storm)).toBeGreaterThan(rainAlpha(SKIES.rain));
    expect(rainAlpha(SKIES.rain)).toBeGreaterThan(0);
  });

  it('the gathering storm: full at the Stormside gate, gone far from it', () => {
    expect(stormWeight(STORY_STORM.gate.x, STORY_STORM.gate.z)).toBe(1);
    expect(stormWeight(0, STORY_STORM.gate.z - STORY_STORM.far - 1)).toBe(0);
    expect(stormWeight(0, -8)).toBeGreaterThan(0); expect(stormWeight(0, -8)).toBeLessThan(1);   // the hub's home spawn: a distant darkening
    expect(stormWeight(-22, -566)).toBe(0);   // Stonerise: none
  });

  it('the beds: each area is heard inside its own circle, the mix is a blend, and every level stays 0..1', () => {
    for (const w of WEATHER_WORLDS) {
      for (const a of BED_AREAS[w]) {
        const m = bedMixAt(w, a.x, a.z);
        for (const l of BED_LAYERS) { expect(m[l]).toBeGreaterThanOrEqual(0); expect(m[l]).toBeLessThanOrEqual(1); }
        const top = Object.entries(a.mix).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0))[0][0] as keyof typeof m;
        expect(m[top]).toBeGreaterThan(0.45 * (a.mix[top] ?? 0));
      }
    }
    expect(bedMixAt('venice', -128, -64).waves).toBeGreaterThan(bedMixAt('venice', 52, -64).waves);
    expect(bedMixAt('venice', 52, -64).crowd).toBeGreaterThan(bedMixAt('venice', -128, -64).crowd);
    expect(bedMixAt('stonerise', 0, -560).wind).toBeGreaterThan(bedMixAt('stonerise', 0, -170).wind);
    // Stonerise's birds are the story's own (storySfx): none added
    expect(bedMixAt('stonerise', 0, -330).birds).toBe(0);
  });

  it('the sky moves the beds: birds hush in rain, wind rises in a storm; a cue at level 0 never plays', () => {
    expect(skyBedScale(SKIES.rain).birds).toBeLessThan(0.5); expect(skyBedScale(CLEAR).birds).toBe(1);
    expect(skyBedScale(SKIES.storm).wind).toBeGreaterThan(skyBedScale(CLEAR).wind);
    expect(cueWait({ min: 2, span: 2 }, 0, 0.5)).toBe(Infinity);
    expect(cueWait({ min: 2, span: 2 }, 1, 0.5)).toBe(3);
    expect(cueWait({ min: 2, span: 2 }, 0.5, 0.5)).toBe(6);
  });
});
