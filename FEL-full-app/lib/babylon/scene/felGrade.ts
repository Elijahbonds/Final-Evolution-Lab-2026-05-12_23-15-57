// FEL LOOK slice 7 — cyan/gold grade (look.felGrade, default 0 = today's colour curves, byte-identical).
// On, in a first-wave mode (lookPolicy.ts) and not under ?look=legacy, the mood's existing ColorCurves (LightRig moodColorCurves, one define on
// the image-processing pass that already runs) take a per-mood preset: warm gold highlights over cool teal shadows at golden hour, cool cyan
// highlights over deep blue shadows at night. No LUT texture, no pass, no draw; ACES tone mapping and exposure are never touched.
// No purple anywhere (hues stay out of 260–320°).
import { feel } from '@/lib/feel-panel/feel';
import type { MoodCurves, VenueMood } from './moods';
import { isLegacyLook } from './graphicsSetting';
import { felLookSliceOn } from './lookPolicy';
import { ONE_MOODS } from './oneLook';
import { urlLook } from './QualityTier';

/** look.felGrade default: 0 = off. */
export const FEL_GRADE = 1;

/** Is the FEL grade on for this mode? Knob (or ?look.felGrade=) on, not ?look=legacy, first-wave mode. */
export function felGradeOn(modeId?: string | null): boolean {
  const v = urlLook('look.felGrade') ?? feel('look.felGrade', FEL_GRADE);
  return felLookSliceOn(v, isLegacyLook(), modeId);
}

export const FEL_GRADE_PRESETS: Partial<Record<VenueMood, MoodCurves>> = {
  goldenHour: { globalSat: 6, highlightsHue: 43, highlightsDensity: 26, highlightsSat: 12, shadowsHue: 198, shadowsDensity: 20, shadowsSat: 8 },
  nightGame: { globalSat: 6, highlightsHue: 200, highlightsDensity: 14, highlightsSat: 14, shadowsHue: 225, shadowsDensity: 28, shadowsSat: 6 },
};

/** Pure: the grade preset for a mood, or null (every other mood keeps its own curves). */
export function felGradeForMood(mood: VenueMood, oneLook = false): MoodCurves | null {
  return FEL_GRADE_PRESETS[mood] ?? (oneLook ? ONE_MOODS[mood]?.grade ?? null : null);
}
