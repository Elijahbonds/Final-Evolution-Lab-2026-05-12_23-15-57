// FEL LOOK slice 2 — the Venice Golden procedural sky (look.felSkyGolden, default 0 = today's sky, untouched).
// On, in a first-wave mode (lookPolicy.ts) and not under ?look=legacy: SkyDome's plugin replaces the photograph with a pale cool
// teal-grey zenith -> soft warm cream -> pale gold horizon gradient, a low sun with a soft glow, and a thin ocean band under the
// horizon with a faint glitter line. Same dome mesh and material (applyFog stays false): no draw, no texture. Phones get the
// gradient and the band only (no cloud noise, no sun glow).
import { feel } from '@/lib/feel-panel/feel';
import { isLegacyLook } from './graphicsSetting';
import { felLookSliceOn } from './lookPolicy';
import { urlLook } from './QualityTier';

/** look.felSkyGolden default: 0 = off. */
export const FEL_SKY_GOLDEN = 1;

/** Is the golden sky on for this mode? Knob (or ?look.felSkyGolden=) on, not ?look=legacy, first-wave mode. */
export function felSkyGoldenOn(modeId?: string | null): boolean {
  const v = urlLook('look.felSkyGolden') ?? feel('look.felSkyGolden', FEL_SKY_GOLDEN);
  return felLookSliceOn(v, isLegacyLook(), modeId);
}

/** The palette. No purple or magenta anywhere (hues stay in 30–200°). */
export const SKY_GOLDEN = {
  top: '#a9c4c6',       // pale cool teal-grey
  mid: '#f1e3c6',       // soft warm cream
  horizon: '#f6dc9c',   // pale gold
  ocean: '#bfc9bd',     // the thin band under the horizon: a muted sea-green grey
  oceanDeep: '#8fa8a6',
  glitter: '#fff1c4',
  sun: '#ffd89a',
  cloudLit: '#fff4de',
  cloudShade: '#d9d2c0',
};

/** Gradient stops as [elevation (direction y), colour]: the shader blends top <- mid <- horizon along these. */
export const SKY_GOLDEN_STOPS: ReadonlyArray<readonly [number, string]> = [
  [1.0, SKY_GOLDEN.top], [0.42, SKY_GOLDEN.mid], [0.0, SKY_GOLDEN.horizon],
];

export const SKY_GOLDEN_PARAMS = {
  /** Direction TOWARD the sun: low, on the golden rig's far side (it travels -x,-z, toward the lens). */
  sunToward: [0.62, 0.13, 0.6] as [number, number, number],
  sunGlow: 0.55,
  /** Ocean band: half-depth below the horizon in direction-y, glitter strength. */
  oceanDepth: 0.075,
  glitter: 0.35,
  /** Desktop/high only: a thin, subtle cloud cover (the phone tier gets none). */
  cloudCover: 0.2,
};

/** Pure: whether a tier's golden sky carries cloud noise. Phones: gradient + horizon band only. */
export function felSkyGoldenClouds(tier: string): boolean {
  return tier !== 'mobile';
}
