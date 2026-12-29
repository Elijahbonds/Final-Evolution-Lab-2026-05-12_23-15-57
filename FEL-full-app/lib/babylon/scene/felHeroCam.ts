// FEL LOOK slice 9 — camera feel & juice (look.felHeroCam, default 0 = today's camera, byte-identical).
// On, in a first-wave mode (lookPolicy.ts) and not under ?look=legacy, CameraDirector adds a presentation-only Plant–Takeoff–Hang–Contact
// profile: a takeoff FOV punch, a micro shake on contact and the hit-stop / flash numbers a mode may ask for. Gameplay timing is untouched.
import { feel } from '@/lib/feel-panel/feel';
import { CALM_HITSTOP_MS } from '@/lib/a11y/reducedMotion';
import { isLegacyLook } from './graphicsSetting';
import { felLookFirstWave, felLookSliceOn } from './lookPolicy';
import { urlLook } from './QualityTier';

/** look.felHeroCam default: 0 = off. */
export const FEL_HERO_CAM = 1;

/** A hit-stop never freezes the bodies longer than this (JuiceKit's own cap). */
export const HITSTOP_MAX_MS = 90;

/** Locked contact-flash palette. No purple. */
export const FEL_HERO_CAM_COLORS = { success: '#FFD700', perfect: '#00E5FF' } as const;

/** Is the hero cam on for this mode? Knob (or ?look.felHeroCam=) on, not ?look=legacy, first-wave mode. */
export function felHeroCamOn(modeId?: string | null): boolean {
  const v = urlLook('look.felHeroCam') ?? feel('look.felHeroCam', FEL_HERO_CAM);
  return felLookFirstWave(modeId) && felLookSliceOn(v, isLegacyLook(), modeId);   // the one look (look.oneLook) never moves a camera
}

export interface FelHeroCamProfile {
  /** Takeoff low-angle FOV punch, degrees, eased back over fovPunchMs. */
  fovPunchDeg: number;
  fovPunchMs: number;
  lightHitstopMs: number;
  heavyHitstopMs: number;
  hitstopMaxMs: number;
  /** Contact micro shake: peak amplitude in world units, damped over shakeMs. */
  shakeAmplitude: number;
  shakeMs: number;
  flashEnabled: boolean;
  flashColors: typeof FEL_HERO_CAM_COLORS;
  particleScale: number;
}

const NORMAL: FelHeroCamProfile = {
  fovPunchDeg: 3, fovPunchMs: 240,
  lightHitstopMs: 48, heavyHitstopMs: 80, hitstopMaxMs: HITSTOP_MAX_MS,
  shakeAmplitude: 0.07, shakeMs: 110,
  flashEnabled: true, flashColors: FEL_HERO_CAM_COLORS, particleScale: 1,
};

const REDUCED: FelHeroCamProfile = {
  fovPunchDeg: 0, fovPunchMs: 0,
  lightHitstopMs: CALM_HITSTOP_MS, heavyHitstopMs: CALM_HITSTOP_MS, hitstopMaxMs: CALM_HITSTOP_MS,
  shakeAmplitude: 0, shakeMs: 0,
  flashEnabled: false, flashColors: FEL_HERO_CAM_COLORS, particleScale: 0.5,
};

/** Pure: the profile for the motion preference. */
export function felHeroCamProfile(reducedMotion = false): FelHeroCamProfile {
  return reducedMotion ? REDUCED : NORMAL;
}

/** Pure: a hit-stop made safe — finite, non-negative, never over the cap (30 ms under reduced motion). */
export function clampHitstopMs(ms: number, reducedMotion = false): number {
  const cap = felHeroCamProfile(reducedMotion).hitstopMaxMs;
  return Number.isFinite(ms) ? Math.min(cap, Math.max(0, ms)) : 0;
}

/** Pure: ease-out 1→0 remaining share of a timed effect `elapsedMs` into `totalMs`. */
export function felHeroCamDecay(elapsedMs: number, totalMs: number): number {
  if (!(totalMs > 0) || elapsedMs >= totalMs) return 0;
  const k = 1 - Math.max(0, elapsedMs) / totalMs;
  return k * k;
}
