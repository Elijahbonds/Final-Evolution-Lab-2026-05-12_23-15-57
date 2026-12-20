// FEL LOOK slice 5 — Venice Night (look.felNightRig, default 0 = today's nightGame, untouched).
// On, for the nightGame mood, in a first-wave mode (lookPolicy.ts) and not under ?look=legacy: a cool-white floodlight key over a deep
// blue hemisphere fill with a dark ground (the surround stays dark, the court stays lit), a lower exposure so the sky and sea stay dark
// while the lit court sits in the upper mid-tones, and a procedural night sky on the existing dome (indigo-navy zenith, lighter blue-grey
// horizon haze, a moon with a soft halo and a glitter path on the sea). Same lights, same dome, same ACES and CSM bias: no draw, no
// texture, no pipeline. Other moods are never touched. Phones get the gradient and the horizon band only (no clouds, moon or glitter).
// No purple or magenta anywhere: every hue stays in 215–235°.
import { feel } from '@/lib/feel-panel/feel';
import type { MoodDef } from './moods';
import type { KickerDef } from './KickerLight';
import { isLegacyLook } from './graphicsSetting';
import { felLookSliceOn } from './lookPolicy';
import { urlLook } from './QualityTier';

/** look.felNightRig default: 0 = off. */
export const FEL_NIGHT_RIG = 1;

/** Is the night rig on for this mode? Knob (or ?look.felNightRig=) on, not ?look=legacy, first-wave mode. */
export function felNightRigOn(modeId?: string | null): boolean {
  const v = urlLook('look.felNightRig') ?? feel('look.felNightRig', FEL_NIGHT_RIG);
  return felLookSliceOn(v, isLegacyLook(), modeId);
}

export const NIGHT_RIG = {
  sun: '#eef3ff', sunIntensity: 2.25,
  sky: '#9fb7ff', ground: '#0a0e18', hemiIntensity: 0.45,
  exposure: 1.0, clearColor: '#060a14', shadowDarkness: 0.4,
  kicker: { color: '#9fc4ff', intensity: 1.6 } as KickerDef,
};

/** The nightGame mood with the night rig's light laid over it (a copy; MOODS is never mutated). The sun keeps nightGame's heading. */
export function nightMood(M: MoodDef): MoodDef {
  const N = NIGHT_RIG;
  return { ...M, sun: N.sun, sunIntensity: N.sunIntensity, sky: N.sky, ground: N.ground, hemiIntensity: N.hemiIntensity, exposure: N.exposure, clearColor: N.clearColor, shadowDarkness: N.shadowDarkness };
}

/** The sky palette. All hues 215–235°. */
export const SKY_NIGHT = {
  top: '#080e22',       // deep indigo-navy
  mid: '#111c3a',
  horizon: '#2b3d5e',   // slightly lighter blue-grey
  ocean: '#101a30',
  oceanDeep: '#070d1b',
  glitter: '#c8dcff',
  moon: '#e4edff',
  cloudLit: '#3d4f78',
  cloudShade: '#121b31',
};

/** Gradient stops as [elevation (direction y), colour]. */
export const SKY_NIGHT_STOPS: ReadonlyArray<readonly [number, string]> = [
  [1.0, SKY_NIGHT.top], [0.42, SKY_NIGHT.mid], [0.0, SKY_NIGHT.horizon],
];

export const SKY_NIGHT_PARAMS = {
  /** Direction TOWARD the moon: ahead of the camera (it looks along +z), up and to the left. */
  moonToward: [-0.35, 0.3, 0.9] as [number, number, number],
  moonGlow: 0.35,
  oceanDepth: 0.075,
  /** The faint glitter line along the horizon, and the stronger path under the moon (desktop/high only). */
  glitter: 0.2,
  glitterPath: 0.7,
  /** Desktop/high only: a thin, dim cloud cover. */
  cloudCover: 0.15,
};

/** Pure: whether a tier's night sky carries cloud noise. Phones: gradient + horizon band only. */
export function felNightSkyClouds(tier: string): boolean {
  return tier !== 'mobile';
}
