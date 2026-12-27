/**
 * #25 One clear key light per time of day (behind `look.p5KeyLight`, default 0).
 * Acts only on allowed modes outside the FEL Look first wave and one-look modes.
 * Never mutates MOODS.
 */
import { feel } from '@/lib/feel-panel/feel';
import type { MoodDef, VenueMood } from './moods';
import { felLookFirstWave } from './lookPolicy';
import { oneLookOn } from './oneLook';
import { phase5Allowed } from './phase5Guard';

export const P5_KEY_LIGHT = 0;

export function p5KeyLightOn(modeId: string | null | undefined): boolean {
  if (!phase5Allowed(modeId)) return false;
  if (felLookFirstWave(modeId) || oneLookOn(modeId)) return false;
  try {
    return feel('look.p5KeyLight', P5_KEY_LIGHT) >= 0.5;
  } catch {
    return P5_KEY_LIGHT >= 0.5;
  }
}

interface Phase5MoodOverride {
  sunColor: string;
  sunIntensity: number;
  sunDir: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  shadowDarkness?: number;
}

export const PHASE5_KEY_OVERRIDES: Partial<Record<VenueMood, Phase5MoodOverride>> = {
  goldenHour: {
    sunColor: '#ffbc72',
    sunIntensity: 2.8,
    sunDir: [-0.62, -0.5, -0.6],
    hemiSky: '#b8d8e6',
    hemiGround: '#8a6a48',
    hemiIntensity: 0.6,
    shadowDarkness: 0.32,
  },
  nightGame: {
    sunColor: '#eef3ff',
    sunIntensity: 2.4,
    sunDir: [-0.55, -0.72, -0.42],
    hemiSky: '#9fb7ff',
    hemiGround: '#0a0e18',
    hemiIntensity: 0.5,
    shadowDarkness: 0.38,
  },
  dojoWarm: {
    sunColor: '#ffb27a',
    sunIntensity: 2.4,
    sunDir: [-0.55, -0.62, -0.56],
    hemiSky: '#e6cfae',
    hemiGround: '#4a382c',
    hemiIntensity: 0.5,
    shadowDarkness: 0.32,
  },
  daylight: {
    sunColor: '#fff0d2',
    sunIntensity: 3.0,
    sunDir: [-0.62, -0.78, -0.46],
    hemiSky: '#b4d4f0',
    hemiGround: '#6f6a58',
    hemiIntensity: 0.55,
  },
};

export function phase5KeyMood(mood: VenueMood, base: MoodDef): MoodDef {
  const ov = PHASE5_KEY_OVERRIDES[mood];
  if (!ov) return { ...base, sunDir: [...base.sunDir] as [number, number, number] };
  return {
    ...base,
    sun: ov.sunColor,
    sunIntensity: ov.sunIntensity,
    sunDir: [...ov.sunDir] as [number, number, number],
    sky: ov.hemiSky,
    ground: ov.hemiGround,
    hemiIntensity: ov.hemiIntensity,
  };
}

export function phase5ShadowDarkness(mood: VenueMood): number | null {
  return PHASE5_KEY_OVERRIDES[mood]?.shadowDarkness ?? null;
}
