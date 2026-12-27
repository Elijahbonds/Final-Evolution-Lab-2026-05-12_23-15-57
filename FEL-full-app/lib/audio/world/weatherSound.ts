// quality pass 28 (audit Phase 16, world audio) — WEATHER SOUND, THE MODEL.
//
// Read-only over the weather the city already has (lib/envWeather: `city.weather` and the Block Court's rain; this file never
// writes it, and never reads a knob of it): the rain's level from the sky, its tone from what it lands on (stone, grass or sand,
// water, a roof over your head), the wind's gusts, and a far thunder that is a soft rumble.
//
// THE KIDS RULE (lib/envWeather/plan BED_CUES: "no sudden bang"): the thunder's level is bounded and it swells in slowly. Its
// envelope is a function here so a test can read every point of it.
//
// Every number is an `assumption:` nobody has heard (docs/FEEL-PANEL.md "quality pass 28"), except the rain's two levels, which
// are lib/envWeather's own measured ones.
// Pure: arithmetic and small state machines with the random source handed in. No audio, no DOM.
import { BED_CUES, BED_GAIN as ENV_BED_GAIN, cueWait, type Sky } from '@/lib/envWeather/plan';
import { MAX_STEP_SEC, slewToward, type DistrictGround } from './districtAmbience';

const c01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
export const CLEAR_SKY: Sky = Object.freeze({ cover: 0, rain: 0, storm: 0 });

// ── the rain ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The rain's node gain for a sky: lib/envWeather/beds.ts's own curve and its measured levels (0.015 steady, 0.0235 in a storm). */
export function rainLevel(sky: Sky): number {
  if (!(sky.rain > 0.02)) return 0;
  return (ENV_BED_GAIN.rain + (ENV_BED_GAIN.stormRain - ENV_BED_GAIN.rain) * c01(sky.storm)) * Math.min(1, 0.3 + 0.7 * c01(sky.rain));
}
/** The loudest the rain's gain can be at volume 1 (a full storm). */
export const RAIN_GAIN_MAX = ENV_BED_GAIN.stormRain;

export type RainGround = DistrictGround | 'indoor';
/** The rain by what it lands on: the low-pass it is heard through and its share of the level. assumption: stone is the bright one
 *  (lib/envWeather's own rain is low-passed at 7 kHz), grass and sand take the top off, a roof leaves a low drumming. */
export const RAIN_TONE: Readonly<Record<RainGround, { lowpassHz: number; k: number }>> = Object.freeze({
  hard: { lowpassHz: 7000, k: 1 },
  soft: { lowpassHz: 4200, k: 0.8 },
  water: { lowpassHz: 5500, k: 0.9 },
  indoor: { lowpassHz: 650, k: 0.45 },
});

/** The rain's tone for shares of ground (the districts heard here) and how far indoors (0 outside … 1 in a room): the cut-off is
 *  blended in octaves, the level share linearly. Continuous in both. */
export function rainTone(ground: ReadonlyArray<{ ground: DistrictGround; w: number }>, indoor01: number): { lowpassHz: number; k: number } {
  let wsum = 0, logHz = 0, k = 0;
  for (const g of ground) {
    const w = Math.max(0, g.w);
    wsum += w; logHz += Math.log2(RAIN_TONE[g.ground].lowpassHz) * w; k += RAIN_TONE[g.ground].k * w;
  }
  const out = wsum > 0 ? { lowpassHz: Math.pow(2, logHz / wsum), k: k / wsum } : { ...RAIN_TONE.hard };
  const i = c01(indoor01), room = RAIN_TONE.indoor;
  return { lowpassHz: Math.pow(2, Math.log2(out.lowpassHz) * (1 - i) + Math.log2(room.lowpassHz) * i), k: out.k * (1 - i) + room.k * i };
}

/** How fast "indoors" (0..1) moves through a door, per second. assumption: a door is about two thirds of a second. */
export const INDOOR_PER_SEC = 1.5;
/** The rain's level may rise / fall this fast (share of RAIN_GAIN_MAX per second). assumption: a shower comes on over a few seconds. */
export const RAIN_RISE_PER_SEC = 0.4;
export const RAIN_FALL_PER_SEC = 0.3;

// ── the gusts ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** How windy a sky is, 0..1. A clear sky has no gusts (the districts' own `air` bed is the still air). assumption. */
export const windiness = (sky: Sky): number => c01(0.25 * c01(sky.cover) + 0.75 * c01(sky.storm));
/** A gust's node gain at full strength, volume 1. assumption: level with the wind layer (0.028). */
export const GUST_GAIN = 0.03;
/** A gust lasts between these (s), and the wait before the next is between these at full wind (longer in less). assumption. */
export const GUST_SEC = Object.freeze({ min: 3, span: 3 });
export const GUST_WAIT_SEC = Object.freeze({ min: 2.5, span: 6 });
/** Indoors a gust is this share. assumption. */
export const GUST_INDOOR_K = 0.3;

/** A gust's shape over its length, 0..1: a raised cosine (0 at both ends, no corner anywhere). */
export const gustShape = (u: number): number => (u <= 0 || u >= 1 ? 0 : 0.5 - 0.5 * Math.cos(2 * Math.PI * u));

/** The gusts over time: each a swell and a fall, sized by the wind, a wait between. Deterministic for a given random source. */
export class GustModel {
  private wait: number;
  private at = 0;
  private len = 0;
  private peak = 0;
  constructor(firstWaitSec = 1.5) { this.wait = firstWaitSec; }
  /** The gust's level now, 0..1. */
  step(dt: number, sky: Sky, rand: () => number): number {
    const t = Math.max(0, Math.min(MAX_STEP_SEC, Number.isFinite(dt) ? dt : 0));
    const wind = windiness(sky);
    if (this.len > 0) {
      this.at += t;
      if (this.at >= this.len) { this.len = 0; this.at = 0; this.wait = (GUST_WAIT_SEC.min + GUST_WAIT_SEC.span * c01(rand())) / Math.max(0.25, wind); }
    } else if (wind > 0.02) {
      this.wait -= t;
      if (this.wait <= 0) { this.len = GUST_SEC.min + GUST_SEC.span * c01(rand()); this.at = 0; this.peak = wind * (0.6 + 0.4 * c01(rand())); }
    }
    return this.len > 0 ? c01(this.peak * gustShape(this.at / this.len)) : 0;
  }
  /** The fastest a gust's level can move (per second): a raised cosine of the shortest length at full strength. */
  static readonly MAX_SLOPE_PER_SEC = Math.PI / GUST_SEC.min;
}

// ── the thunder ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * A far thunder roll. The level is lib/envWeather's own (its peak 0.32 × its cue volume 0.2 = 0.064); the swell in is twice as
 * slow as its 0.6 s. assumption: 1.2 s to the top, a short hold, a long fall to nothing.
 */
export const THUNDER = Object.freeze({ attackSec: 1.2, holdSec: 0.4, releaseSec: 3.4, peakGain: 0.064, lowpassHz: 170 });
export const THUNDER_SEC = THUNDER.attackSec + THUNDER.holdSec + THUNDER.releaseSec;
/** Indoors the roll is this share (a room keeps the low end, so less is taken off than from the rain). assumption. */
export const THUNDER_INDOOR_K = 0.6;

/** The roll's shape at `t` seconds, 0..1: a half-cosine up, a hold, a half-cosine down. 0 before it and after it. */
export function thunderEnvelope(t: number): number {
  if (!(t > 0) || t >= THUNDER_SEC) return 0;
  if (t < THUNDER.attackSec) return 0.5 - 0.5 * Math.cos((Math.PI * t) / THUNDER.attackSec);
  if (t <= THUNDER.attackSec + THUNDER.holdSec) return 1;
  return 0.5 + 0.5 * Math.cos((Math.PI * (t - THUNDER.attackSec - THUNDER.holdSec)) / THUNDER.releaseSec);
}
/** The steepest the shape rises, per second (the half-cosine's middle). */
export const THUNDER_MAX_RISE_PER_SEC = Math.PI / (2 * THUNDER.attackSec);

/** A roll's peak node gain for a storm (0..1), the volume knob and how far indoors. Never over THUNDER.peakGain × volume. */
export function thunderPeak(storm: number, volume: number, indoor01: number): number {
  const v = Math.max(0, Number.isFinite(volume) ? volume : 0), i = c01(indoor01);
  return THUNDER.peakGain * c01(storm) * v * (1 - i + THUNDER_INDOOR_K * i);
}

/** The roll as points for the audio clock (linear ramps between them): time from its start, and gain. Starts and ends at 0. */
export function thunderPoints(peak: number, n = 24): Array<{ t: number; gain: number }> {
  const steps = Math.max(4, Math.floor(n)), out: Array<{ t: number; gain: number }> = [];
  for (let i = 0; i <= steps; i++) { const t = (THUNDER_SEC * i) / steps; out.push({ t, gain: Math.max(0, peak) * thunderEnvelope(t) }); }
  out[0].gain = 0; out[steps].gain = 0;
  return out;
}

/** When the next roll starts: lib/envWeather's own waits (BED_CUES.thunder: 14 s plus up to 18, longer in a weaker storm). */
export class ThunderClock {
  private wait: number;
  constructor(firstWaitSec = 6) { this.wait = firstWaitSec; }
  /** The storm's strength if a roll starts on this step, else null. No storm, no roll. */
  step(dt: number, sky: Sky, rand: () => number): number | null {
    const storm = c01(sky.storm);
    if (!(storm > 0.05)) return null;
    this.wait -= Math.max(0, Math.min(MAX_STEP_SEC, Number.isFinite(dt) ? dt : 0));
    if (this.wait > 0) return null;
    const w = cueWait(BED_CUES.thunder, storm, rand());
    this.wait = Math.max(THUNDER_SEC, Number.isFinite(w) ? w : THUNDER_SEC);   // never two rolls at once
    return storm;
  }
}

// ── the whole weather over time ──────────────────────────────────────────────────────────────────────────────────────────
export interface WeatherAsk {
  sky: Sky | null;
  indoor: boolean;
  ground: ReadonlyArray<{ ground: DistrictGround; w: number }>;
  /** The volume knob. */
  volume: number;
  /** False: everything fades to nothing (muted, the tab hidden). */
  allowed: boolean;
}
export interface WeatherOut {
  /** The rain's node gain and the low-pass it is heard through. */
  rain: number;
  rainLowpassHz: number;
  /** The gust's node gain. */
  gust: number;
  /** A roll starts now at this peak gain, or null. */
  thunder: number | null;
  indoor01: number;
}

/** The weather's sound levels over time, every one slew-limited or a smooth shape. */
export class WeatherSoundModel {
  private rain01 = 0;
  private indoor01 = 0;
  private readonly gusts = new GustModel();
  private readonly clock = new ThunderClock();
  step(dt: number, a: WeatherAsk, rand: () => number): WeatherOut {
    const sky = a.allowed && a.sky ? a.sky : CLEAR_SKY;
    const v = Math.max(0, Number.isFinite(a.volume) ? a.volume : 0);
    this.indoor01 = c01(slewToward(this.indoor01, a.indoor ? 1 : 0, dt, INDOOR_PER_SEC, INDOOR_PER_SEC));
    const tone = rainTone(a.ground, this.indoor01);
    this.rain01 = c01(slewToward(this.rain01, rainLevel(sky) / RAIN_GAIN_MAX, dt, RAIN_RISE_PER_SEC, RAIN_FALL_PER_SEC));
    const gust = this.gusts.step(dt, sky, rand) * GUST_GAIN * v * (1 - this.indoor01 + GUST_INDOOR_K * this.indoor01);
    const strike = this.clock.step(dt, sky, rand);
    return {
      rain: this.rain01 * RAIN_GAIN_MAX * tone.k * v,
      rainLowpassHz: tone.lowpassHz,
      gust,
      thunder: strike === null ? null : thunderPeak(strike, v, this.indoor01),
      indoor01: this.indoor01,
    };
  }
  reset(): void { this.rain01 = 0; }
}

/** The most the weather's gains can sum to at a volume: a storm's rain on stone, a full gust and a roll at its top, outdoors. */
export const weatherGainMax = (volume: number): number => (RAIN_GAIN_MAX * RAIN_TONE.hard.k + GUST_GAIN + THUNDER.peakGain) * Math.max(0, volume);
