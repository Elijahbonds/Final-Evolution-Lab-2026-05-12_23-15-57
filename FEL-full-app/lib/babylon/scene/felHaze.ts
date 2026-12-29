// FEL LOOK slice 6 — distance haze per preset (look.felHaze, default 0 = today's atmosphere, byte-identical).
// On, in a first-wave mode (lookPolicy.ts) and not under ?look=legacy, the existing EXP2 fog path (Atmosphere.ts) takes a per-preset haze:
// a thin warm-gold air for Venice Golden (~4 % at 50 m) and a slightly stronger deep blue for Venice Night (~8 % at 50 m), so the play area
// is untouched while far palms, the fence and the horizon lose contrast. The sky dome keeps applyFog = false and its horizon band takes the
// same colour, so dome and fog meet without a seam. Same fog define on materials already compiled: no draw, no texture, no pipeline.
// No purple or magenta anywhere (hues stay out of 260–320°).
import { feel } from '@/lib/feel-panel/feel';
import type { VenueMood } from './moods';
import { isLegacyLook } from './graphicsSetting';
import { felLookSliceOn } from './lookPolicy';
import { ONE_MOODS } from './oneLook';
import { urlLook } from './QualityTier';

/** look.felHaze default: 0 = off. */
export const FEL_HAZE = 1;

/** Is the preset haze on for this mode? Knob (or ?look.felHaze=) on, not ?look=legacy, first-wave mode. */
export function felHazeOn(modeId?: string | null): boolean {
  const v = urlLook('look.felHaze') ?? feel('look.felHaze', FEL_HAZE);
  return felLookSliceOn(v, isLegacyLook(), modeId);
}

export interface FelHaze { color: string; density: number }

/** EXP2 haze per mood: 1 - exp(-(d * 50)^2) is ~4 % (golden, d 0.004) and ~8 % (night, d 0.0058) at 50 m. */
export const FEL_HAZE_PRESETS: Partial<Record<VenueMood, FelHaze>> = {
  goldenHour: { color: '#e6bf84', density: 0.004 },
  nightGame: { color: '#1b2a4a', density: 0.0058 },
};

/** Pure: the preset haze for a mood, or null (every other mood keeps its own air). */
export function felHazeForMood(mood: VenueMood, oneLook = false): FelHaze | null {
  return FEL_HAZE_PRESETS[mood] ?? (oneLook ? ONE_MOODS[mood]?.haze ?? null : null);
}
