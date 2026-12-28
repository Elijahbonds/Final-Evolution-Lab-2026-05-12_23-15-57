// quality pass 28 (audit Phase 16, world audio): weather sound, the model. Pure: nothing here is heard.
import { describe, expect, it } from 'vitest';
import { BED_CUES, BED_GAIN, SKIES } from '@/lib/envWeather/plan';
import { bedLoopLevels } from '@/lib/envWeather/beds';
import {
  CLEAR_SKY, GUST_GAIN, GUST_INDOOR_K, GUST_SEC, GustModel, INDOOR_PER_SEC, RAIN_FALL_PER_SEC, RAIN_GAIN_MAX, RAIN_RISE_PER_SEC, RAIN_TONE, THUNDER,
  THUNDER_INDOOR_K, THUNDER_MAX_RISE_PER_SEC, THUNDER_SEC, ThunderClock, WeatherSoundModel, gustShape, rainLevel, rainTone, thunderEnvelope, thunderPeak,
  thunderPoints, weatherGainMax, windiness,
} from './weatherSound';

const rng = (seed: number) => { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; };
const STORM = SKIES.storm, RAIN = SKIES.rain;

describe('the rain', () => {
  it('is the level lib/envWeather plays for the same sky (the measured one), and nothing under a clear or an overcast sky', () => {
    for (const sky of [SKIES.clear, SKIES.overcast, SKIES.rain, SKIES.storm, { cover: 1, rain: 0.3, storm: 0.5 }]) {
      expect(rainLevel(sky)).toBeCloseTo(bedLoopLevels({ mix: null, sky, life: 1, weatherSound: true }, true).rain, 12);
    }
    expect(rainLevel(CLEAR_SKY)).toBe(0); expect(rainLevel(SKIES.overcast)).toBe(0);
    expect(rainLevel(STORM)).toBeGreaterThan(rainLevel(RAIN));
    expect(rainLevel({ cover: 1, rain: 1, storm: 1 })).toBeCloseTo(RAIN_GAIN_MAX, 12);
    expect(RAIN_GAIN_MAX).toBe(BED_GAIN.stormRain);
  });

  it('sounds like what it lands on: stone is the bright one, grass softer, and under a roof it is low and quieter', () => {
    expect(RAIN_TONE.hard.lowpassHz).toBeGreaterThan(RAIN_TONE.water.lowpassHz);
    expect(RAIN_TONE.water.lowpassHz).toBeGreaterThan(RAIN_TONE.soft.lowpassHz);
    expect(RAIN_TONE.indoor.lowpassHz).toBeLessThan(RAIN_TONE.soft.lowpassHz / 4);
    expect(RAIN_TONE.indoor.k).toBeLessThan(0.5);
    for (const t of Object.values(RAIN_TONE)) { expect(t.k).toBeGreaterThan(0); expect(t.k).toBeLessThanOrEqual(1); }
    expect(rainTone([{ ground: 'hard', w: 1 }], 0)).toEqual({ lowpassHz: expect.closeTo(7000, 6), k: 1 });
    expect(rainTone([{ ground: 'soft', w: 1 }], 1).lowpassHz).toBeCloseTo(RAIN_TONE.indoor.lowpassHz, 6);
    expect(rainTone([], 0).lowpassHz).toBeCloseTo(RAIN_TONE.hard.lowpassHz, 6);
  });

  it('the tone moves smoothly between two grounds and through a door: monotone, never outside the two ends', () => {
    let prev = rainTone([{ ground: 'hard', w: 1 }, { ground: 'soft', w: 0 }], 0);
    for (let i = 1; i <= 100; i++) {
      const t = rainTone([{ ground: 'hard', w: 1 - i / 100 }, { ground: 'soft', w: i / 100 }], 0);
      expect(t.lowpassHz).toBeLessThanOrEqual(prev.lowpassHz); expect(t.lowpassHz).toBeGreaterThanOrEqual(RAIN_TONE.soft.lowpassHz - 1e-6);
      expect(prev.lowpassHz / t.lowpassHz).toBeLessThan(1.01);
      prev = t;
    }
    prev = rainTone([{ ground: 'hard', w: 1 }], 0);
    for (let i = 1; i <= 100; i++) {
      const t = rainTone([{ ground: 'hard', w: 1 }], i / 100);
      expect(t.lowpassHz).toBeLessThan(prev.lowpassHz); expect(t.k).toBeLessThan(prev.k);
      prev = t;
    }
  });
});

describe('the gusts', () => {
  it('a clear sky has none; the wind rises with the cloud and most with the storm', () => {
    expect(windiness(CLEAR_SKY)).toBe(0);
    expect(windiness(SKIES.overcast)).toBeGreaterThan(0);
    expect(windiness(STORM)).toBeGreaterThan(windiness(RAIN));
    const g = new GustModel(), r = rng(1);
    for (let i = 0; i < 3000; i++) expect(g.step(0.1, CLEAR_SKY, r)).toBe(0);
  });

  it('a gust is a swell and a fall with no corner: starts at 0, ends at 0, never over 1, never faster than its limit', () => {
    expect(gustShape(0)).toBe(0); expect(gustShape(1)).toBe(0); expect(gustShape(0.5)).toBeCloseTo(1, 12);
    const g = new GustModel(), r = rng(5), DT = 0.05;
    let prev = 0, peak = 0, gusts = 0, was = false;
    for (let i = 0; i < 20000; i++) {
      const v = g.step(DT, STORM, r);
      expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1);
      expect(Math.abs(v - prev)).toBeLessThanOrEqual(GustModel.MAX_SLOPE_PER_SEC * DT + 1e-9);
      if (v > 0 && !was) gusts++;
      was = v > 0; peak = Math.max(peak, v); prev = v;
    }
    expect(gusts).toBeGreaterThan(20);   // 1000 s of storm: they keep coming
    expect(peak).toBeGreaterThan(0.5);
    expect(GUST_SEC.min).toBeGreaterThanOrEqual(3);
  });

  it('is deterministic: the same random source gives the same gusts', () => {
    const run = () => { const g = new GustModel(), r = rng(42), out: number[] = []; for (let i = 0; i < 2000; i++) out.push(g.step(0.1, STORM, r)); return out; };
    expect(run()).toEqual(run());
  });
});

describe('the thunder (the kids rule: no sudden bang)', () => {
  it('the envelope starts at nothing, takes 1.2 s to reach its top, and ends at nothing', () => {
    expect(THUNDER.attackSec).toBeGreaterThanOrEqual(1.2);
    expect(THUNDER.attackSec).toBeGreaterThanOrEqual(BED_CUES.thunder.attackSec * 2);   // twice as slow as the older roll's 0.6 s
    expect(thunderEnvelope(-1)).toBe(0); expect(thunderEnvelope(0)).toBe(0);
    expect(thunderEnvelope(THUNDER.attackSec)).toBeCloseTo(1, 12);
    expect(thunderEnvelope(THUNDER_SEC)).toBe(0); expect(thunderEnvelope(THUNDER_SEC + 5)).toBe(0);
    // a tenth of a second in it is still under 2 % of its top: there is no front edge to startle
    expect(thunderEnvelope(0.1)).toBeLessThan(0.02);
    expect(thunderEnvelope(0.3)).toBeLessThan(0.15);
  });

  it('rises only, then holds, then falls only; never over 1; never faster than its limit', () => {
    const DT = 0.001;
    let prev = 0;
    for (let t = DT; t <= THUNDER_SEC + 0.01; t += DT) {
      const v = thunderEnvelope(t), d = v - prev;
      expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1);
      if (t <= THUNDER.attackSec) expect(d).toBeGreaterThanOrEqual(-1e-12);
      else if (t > THUNDER.attackSec + THUNDER.holdSec + DT) expect(d).toBeLessThanOrEqual(1e-12);
      expect(d).toBeLessThanOrEqual(THUNDER_MAX_RISE_PER_SEC * DT + 1e-9);
      prev = v;
    }
    expect(THUNDER_MAX_RISE_PER_SEC).toBeLessThan(1.5);   // under 1.5 of its top per second at the steepest
  });

  it('the level is bounded: never over the older roll\'s peak times the knob, less in a weaker storm, less indoors', () => {
    expect(THUNDER.peakGain).toBeCloseTo(0.32 * BED_CUES.thunder.volume, 12);   // lib/envWeather's playThunder: 0.32 × its cue volume
    for (const storm of [0, 0.2, 0.6, 1, 7]) for (const vol of [0, 0.5, 1, 2]) for (const indoor of [0, 0.5, 1]) {
      const p = thunderPeak(storm, vol, indoor);
      expect(p).toBeGreaterThanOrEqual(0); expect(p).toBeLessThanOrEqual(THUNDER.peakGain * vol + 1e-12);
    }
    expect(thunderPeak(0.5, 1, 0)).toBeLessThan(thunderPeak(1, 1, 0));
    expect(thunderPeak(1, 1, 1)).toBeCloseTo(THUNDER.peakGain * THUNDER_INDOOR_K, 12);
    expect(thunderPeak(1, NaN, 0)).toBe(0);
  });

  it('the points handed to the audio clock are the envelope: first and last 0, none over the peak, times rising', () => {
    const pts = thunderPoints(0.05);
    expect(pts[0]).toEqual({ t: 0, gain: 0 }); expect(pts[pts.length - 1].gain).toBe(0); expect(pts[pts.length - 1].t).toBeCloseTo(THUNDER_SEC, 12);
    for (let i = 1; i < pts.length; i++) { expect(pts[i].t).toBeGreaterThan(pts[i - 1].t); expect(pts[i].gain).toBeLessThanOrEqual(0.05 + 1e-12); expect(pts[i].gain).toBeCloseTo(0.05 * thunderEnvelope(pts[i].t), 12); }
    // between two points the ramp is linear: its slope is under the envelope's own limit
    for (let i = 1; i < pts.length; i++) expect((pts[i].gain - pts[i - 1].gain) / (pts[i].t - pts[i - 1].t)).toBeLessThanOrEqual(0.05 * THUNDER_MAX_RISE_PER_SEC + 1e-9);
    expect(thunderPoints(-1).every((p) => p.gain === 0)).toBe(true);
  });

  it('rolls only in a storm, never two at once, and at the older roll\'s own waits', () => {
    const none = new ThunderClock(), r = rng(9);
    for (let i = 0; i < 5000; i++) { expect(none.step(0.1, RAIN, r)).toBeNull(); expect(none.step(0.1, CLEAR_SKY, r)).toBeNull(); }
    const c = new ThunderClock(), at: number[] = [];
    for (let i = 0; i < 36000; i++) { if (c.step(0.1, STORM, r) !== null) at.push(i * 0.1); }   // an hour of storm
    expect(at.length).toBeGreaterThan(20);
    for (let i = 1; i < at.length; i++) {
      expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(THUNDER_SEC - 0.11);
      expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(BED_CUES.thunder.min - 0.11);
    }
  });
});

describe('the weather over time', () => {
  const ask = (over: Partial<Parameters<WeatherSoundModel['step']>[1]> = {}) => ({ sky: STORM, indoor: false, ground: [{ ground: 'hard' as const, w: 1 }], volume: 1, allowed: true, ...over });

  it('clear weather is silence: no rain, no gust, no thunder, for as long as you like', () => {
    const m = new WeatherSoundModel(), r = rng(2);
    for (let i = 0; i < 3000; i++) {
      const o = m.step(0.1, ask({ sky: i % 2 ? null : CLEAR_SKY }), r);
      expect(o.rain).toBe(0); expect(o.gust).toBe(0); expect(o.thunder).toBeNull();
    }
  });

  it('the rain comes on and goes off no faster than its rates, and walking into a room is a glide', () => {
    const m = new WeatherSoundModel(), r = rng(4), DT = 0.1;
    let prev = 0, prevHz = 0;
    for (let i = 0; i < 600; i++) {
      const sky = i < 200 ? STORM : i < 400 ? CLEAR_SKY : RAIN, indoor = i >= 100 && i < 150;
      const o = m.step(DT, ask({ sky, indoor }), r);
      // (the level × the tone's share: the tone can move the product a little as a door opens)
      expect(o.rain - prev).toBeLessThanOrEqual(RAIN_GAIN_MAX * RAIN_RISE_PER_SEC * DT + RAIN_GAIN_MAX * INDOOR_PER_SEC * DT + 1e-12);
      expect(prev - o.rain).toBeLessThanOrEqual(RAIN_GAIN_MAX * RAIN_FALL_PER_SEC * DT + RAIN_GAIN_MAX * INDOOR_PER_SEC * DT + 1e-12);
      if (prevHz > 0) expect(Math.max(o.rainLowpassHz / prevHz, prevHz / o.rainLowpassHz)).toBeLessThan(1.5);   // under 0.6 of an octave a step
      expect(o.rain).toBeLessThanOrEqual(RAIN_GAIN_MAX + 1e-12);
      prev = o.rain; prevHz = o.rainLowpassHz;
    }
    expect(prev).toBeGreaterThan(0);
  });

  it('in a room the rain is muffled and quieter, and the gusts and thunder are less', () => {
    const out = new WeatherSoundModel(), room = new WeatherSoundModel(), r1 = rng(6), r2 = rng(6);
    let o = out.step(0.1, ask(), r1), i = room.step(0.1, ask({ indoor: true }), r2);
    let gustOut = 0, gustIn = 0;
    for (let n = 0; n < 400; n++) { o = out.step(0.1, ask(), r1); i = room.step(0.1, ask({ indoor: true }), r2); gustOut = Math.max(gustOut, o.gust); gustIn = Math.max(gustIn, i.gust); }
    expect(i.indoor01).toBe(1); expect(o.indoor01).toBe(0);
    expect(i.rainLowpassHz).toBeCloseTo(RAIN_TONE.indoor.lowpassHz, 6); expect(o.rainLowpassHz).toBeCloseTo(RAIN_TONE.hard.lowpassHz, 6);
    expect(i.rain).toBeCloseTo(o.rain * RAIN_TONE.indoor.k, 9);
    expect(gustIn).toBeCloseTo(gustOut * GUST_INDOOR_K, 9);
  });

  it('not allowed (muted, hidden): everything fades to nothing and no roll starts', () => {
    const m = new WeatherSoundModel(), r = rng(8);
    for (let n = 0; n < 200; n++) m.step(0.1, ask(), r);
    let last = m.step(0.1, ask(), r);
    expect(last.rain).toBeGreaterThan(0);
    for (let n = 0; n < 400; n++) { const o = m.step(0.1, ask({ allowed: false }), r); expect(o.rain).toBeLessThanOrEqual(last.rain + 1e-12); expect(o.thunder).toBeNull(); last = o; }
    expect(last.rain).toBe(0); expect(last.gust).toBe(0);
  });

  it('nothing ever passes the weather\'s share of the headroom, at any volume', () => {
    for (const vol of [0.5, 1, 2]) {
      const m = new WeatherSoundModel(), r = rng(13);
      const full = { cover: 1, rain: 1, storm: 1 };
      let top = 0;
      for (let n = 0; n < 6000; n++) {
        const o = m.step(0.1, ask({ sky: full, volume: vol }), r);
        expect(o.rain).toBeLessThanOrEqual(RAIN_GAIN_MAX * vol + 1e-12);
        expect(o.gust).toBeLessThanOrEqual(GUST_GAIN * vol + 1e-12);
        if (o.thunder !== null) expect(o.thunder).toBeLessThanOrEqual(THUNDER.peakGain * vol + 1e-12);
        top = Math.max(top, o.rain + o.gust + (o.thunder ?? 0));
      }
      expect(top).toBeLessThanOrEqual(weatherGainMax(vol) + 1e-12);
      expect(top).toBeGreaterThan(0);
    }
  });
});
