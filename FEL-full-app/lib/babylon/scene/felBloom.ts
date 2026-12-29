// FEL LOOK slice 8 — selective bloom (look.felBloom, default 0 = today's bloom settings, byte-identical).
// On, in a first-wave mode (lookPolicy.ts) and not under ?look=legacy, the existing DefaultRenderingPipeline bloom takes a higher threshold and
// a tuned weight per mood, so only the brightest lights and sky bloom. Bloom scale, kernel and the tier multiplier are untouched (phones keep
// their cheaper bloom); no new pass, no GlowLayer, no draw.
import { feel } from '@/lib/feel-panel/feel';
import type { VenueMood } from './moods';
import { isLegacyLook } from './graphicsSetting';
import { felLookSliceOn } from './lookPolicy';
import { ONE_MOODS } from './oneLook';
import { urlLook } from './QualityTier';

/** look.felBloom default: 0 = off. */
export const FEL_BLOOM = 1;

/** Is the FEL bloom on for this mode? Knob (or ?look.felBloom=) on, not ?look=legacy, first-wave mode. */
export function felBloomOn(modeId?: string | null): boolean {
  const v = urlLook('look.felBloom') ?? feel('look.felBloom', FEL_BLOOM);
  return felLookSliceOn(v, isLegacyLook(), modeId);
}

export interface FelBloomPreset { threshold: number; weight: number }

export const FEL_BLOOM_PRESETS: Partial<Record<VenueMood, FelBloomPreset>> = {
  goldenHour: { threshold: 0.82, weight: 0.24 },
  nightGame: { threshold: 0.68, weight: 0.4 },
  dojoWarm: { threshold: 0.8, weight: 0.2 },
};

/** Pure: the bloom preset for a mood, or null (every other mood keeps its own bloom). */
export function felBloomForMood(mood: VenueMood, oneLook = false): FelBloomPreset | null {
  return (oneLook ? ONE_MOODS[mood]?.bloom : null) ?? FEL_BLOOM_PRESETS[mood] ?? null;
}
