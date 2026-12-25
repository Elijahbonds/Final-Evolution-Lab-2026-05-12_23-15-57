// THE ONE LOOK (lane/one-look, 2026-12-24; owner: "What about a bigger uniform fix that'll raise the overall quality").
//
// One standard every mode can be held to (docs/ONE-LOOK.md): light and shadow with a direction, a sky that belongs to the place, no large
// surface left one flat colour, things that stand on the ground, one colour family a frame. The nine FEL Look pieces already do this for four
// modes at golden hour and at night; this file gives the other moods their own numbers in the same family, and says which modes take them.
//
//   look.oneLook 0 = every mode exactly as it was; 1 = the modes in ONE_LOOK_MODES, proven one at a time from pictures (shipped);
//                2 = every mode, to look at one before it joins the list (the first four keep the look they already have).
//
// The four first-wave modes are never touched by this file: their picture is signed off. Nothing here moves a camera (felHeroCam stays
// first-wave only), a ball, a body or a clock.
import { feel } from '@/lib/feel-panel/feel';
import type { KickerDef } from './KickerLight';
import type { FelBloomPreset } from './felBloom';
import { GOLDEN_RIG } from './felGoldenRig';
import type { FelHaze } from './felHaze';
import { MOODS, type MoodCurves, type MoodDef, type VenueMood } from './moods';
import { isLegacyLook } from './graphicsSetting';
import { FEL_LOOK_FIRST_WAVE, sceneModeId } from './lookPolicy';
import { urlLook } from './QualityTier';

/** look.oneLook default: 1 = on for the modes in ONE_LOOK_MODES (owner 2026-12-24, "I say yes"; docs/ONE-LOOK.md). 0 = every mode as before. */
export const ONE_LOOK = 1;

/** The modes the look has been proven on, by runtime `felModeId`. Penalty stamps 'soccer'. A mode joins after its before/after pictures are judged. */
export const ONE_LOOK_MODES: ReadonlySet<string> = new Set<string>(['tennis', 'football', 'golf', 'onevone', 'threevthree', 'threepoint', 'tiebreak', 'derby', 'baseball', 'soccer', 'sprint']);

/** Pure: does a knob value reach a mode? The first wave never, no id (a preview, a test scene) never. */
export function oneLookReaches(value: number, legacy: boolean, modeId: string | null | undefined): boolean {
  if (!modeId || legacy || !(value >= 0.5) || FEL_LOOK_FIRST_WAVE.has(modeId)) return false;
  return value >= 1.5 || ONE_LOOK_MODES.has(modeId);
}

/** Is the one look on for this mode? */
export function oneLookOn(modeId?: string | null): boolean {
  if (!modeId) return false;
  return oneLookReaches(urlLook('look.oneLook') ?? feel('look.oneLook', ONE_LOOK), isLegacyLook(), modeId);
}
export const sceneOneLook = (scene: { metadata?: unknown }): boolean => oneLookOn(sceneModeId(scene));

type Light = Partial<Pick<MoodDef, 'sun' | 'sunIntensity' | 'sunDir' | 'sky' | 'ground' | 'hemiIntensity' | 'exposure' | 'contrast' | 'clearColor' | 'shadowDarkness' | 'vignetteWeight'>>;
export interface OneMood { light: Light; kicker: KickerDef; grade: MoodCurves; bloom: FelBloomPreset; haze: FelHaze }

const grade = (globalSat: number, hh: number, hd: number, hs: number, sh: number, sd: number, ss: number): MoodCurves =>
  ({ globalSat, highlightsHue: hh, highlightsDensity: hd, highlightsSat: hs, shadowsHue: sh, shadowsDensity: sd, shadowsSat: ss });

/**
 * The moods the first wave did not have. One recipe: a key with a colour and a low enough heading to throw a shadow across the ground, a
 * weaker fill of the opposite temperature, warm light over cool shade in the grade, bloom only on what is really bright, thin air in the
 * sky's own horizon colour. goldenHour and nightGame take the FEL Look's own numbers (felGoldenRig, felNightRig), nothing here.
 */
export const ONE_MOODS: Partial<Record<VenueMood, OneMood>> = {
  daylight: {
    light: { sun: '#fff0d2', sunIntensity: 3.0, sunDir: [-0.62, -0.78, -0.46], sky: '#b4d4f0', ground: '#6f6a58', hemiIntensity: 0.55, exposure: 1.05, contrast: 1.12, clearColor: '#a9cfe8' },
    kicker: { color: '#fff2da', intensity: 1.1 }, grade: grade(8, 44, 16, 10, 205, 18, 8), bloom: { threshold: 0.86, weight: 0.2 }, haze: { color: '#c3dcea', density: 0.0034 },
  },
  overcast: {
    light: { sun: '#f4efe4', sunIntensity: 1.5, sunDir: [-0.5, -0.85, -0.4], sky: '#cbd8e2', ground: '#747468', hemiIntensity: 0.75, exposure: 1.04, contrast: 1.1, clearColor: '#c3ced6', shadowDarkness: 0.45 },
    kicker: { color: '#eef2f6', intensity: 1.1 }, grade: grade(2, 48, 10, 6, 208, 16, 6), bloom: { threshold: 0.92, weight: 0.16 }, haze: { color: '#cbd5da', density: 0.0045 },
  },
  alpine: {
    light: { sun: '#ffeccb', sunIntensity: 2.0, sunDir: [-0.66, -0.7, -0.4], sky: '#b9d3f2', ground: '#8496b0', hemiIntensity: 0.5, exposure: 0.94, contrast: 1.14, clearColor: '#b4d2ee' },
    kicker: { color: '#fff1da', intensity: 1.1 }, grade: grade(6, 42, 14, 12, 212, 22, 10), bloom: { threshold: 0.92, weight: 0.18 }, haze: { color: '#c9dcee', density: 0.0038 },
  },
  dusk: {
    light: { sun: '#ffa05e', sunIntensity: 2.4, sunDir: [-0.74, -0.46, -0.36], sky: '#a9bcd8', ground: '#4a3b34', hemiIntensity: 0.55, exposure: 1.08, contrast: 1.14, clearColor: '#5b6a86' },
    kicker: { color: '#ffcf9c', intensity: 1.6 }, grade: grade(8, 34, 24, 14, 215, 24, 8), bloom: { threshold: 0.74, weight: 0.32 }, haze: { color: '#c79a7e', density: 0.0044 },
  },
  dojoWarm: {
    light: { sun: '#ffb27a', sunIntensity: 2.2, sunDir: [-0.5, -0.8, -0.55], sky: '#e6cfae', ground: '#4a382c', hemiIntensity: 0.55 },
    kicker: { color: '#ffd7a8', intensity: 1.4 }, grade: grade(5, 38, 20, 12, 200, 16, 6), bloom: { threshold: 0.8, weight: 0.2 }, haze: { color: '#d9bd98', density: 0.0028 },
  },
  indoorArena: {
    light: { sun: '#fff0d8', sunIntensity: 2.4, sunDir: [-0.32, -1, -0.26], sky: '#d6e2ee', ground: '#6a5c4c', hemiIntensity: 0.62, exposure: 1.05, contrast: 1.13 },
    kicker: { color: '#fff0dc', intensity: 1.5 }, grade: grade(6, 42, 16, 10, 208, 18, 6), bloom: { threshold: 0.84, weight: 0.24 }, haze: { color: '#5c6470', density: 0.0022 },
  },
};

/** Pure: the unit direction toward the light a one-look mood really has (the sky's sun stands where the shadows point away from). */
export function oneLookToSun(mood: VenueMood): { x: number; y: number; z: number } {
  const d = ONE_MOODS[mood]?.light.sunDir ?? (mood === 'goldenHour' ? GOLDEN_RIG.sunDir : MOODS[mood].sunDir), l = Math.hypot(d[0], d[1], d[2]) || 1;
  return { x: -d[0] / l, y: -d[1] / l, z: -d[2] / l };
}

/** A floodlit field: the FEL Look's night rig was tuned for a court ten metres deep; over a pitch its players stood darker than before.
 *  More fill, a stronger edge light and a little more exposure, laid over nightMood; the first wave keeps the rig as it is. */
export const ONE_NIGHT = { hemiIntensity: 0.68, sunIntensity: 2.7, ground: '#26303c', exposure: 1.14, kicker: { color: '#bcd6ff', intensity: 2.2 } as KickerDef };
export function oneNight(M: MoodDef): MoodDef {
  const { kicker: _k, ...light } = ONE_NIGHT; void _k;
  return { ...M, ...light };
}

/** Pure: a mood with the one look's light laid over it (a copy), or the mood itself where the FEL Look already has its numbers. */
export function oneLookMood(mood: VenueMood, M: MoodDef): MoodDef {
  const o = ONE_MOODS[mood];
  return o ? { ...M, ...o.light } : M;
}
