// FEL LOOK slice 1 — the golden rig (look.felGoldenRig, default 0 = every mood exactly as it was).
// On, in a first-wave mode (lookPolicy.ts) and not under ?look=legacy: a warm low-sun key, a cool hemisphere fill under it, a warm
// non-purple clear colour and kicker. Shadows, tone mapping (ACES), CSM bias and the mobile shadow path are untouched; only the
// mood's colour/intensity numbers and the sun's heading change, so no draw is added.
import { feel } from '@/lib/feel-panel/feel';
import type { MoodDef } from './moods';
import type { KickerDef } from './KickerLight';
import { isLegacyLook } from './graphicsSetting';
import { felLookSliceOn } from './lookPolicy';
import { urlLook } from './QualityTier';

/** look.felGoldenRig default: 0 = off. */
export const FEL_GOLDEN_RIG = 0;

/** Is the golden rig on for this mode? Knob (or ?look.felGoldenRig=) on, not ?look=legacy, first-wave mode. */
export function felGoldenRigOn(modeId?: string | null): boolean {
  const v = urlLook('look.felGoldenRig') ?? feel('look.felGoldenRig', FEL_GOLDEN_RIG);
  return felLookSliceOn(v, isLegacyLook(), modeId);
}

// assumption: the camera looks along +z, so a sun travelling toward -z puts shadows diagonally toward the lens.
export const GOLDEN_RIG = {
  sun: '#ffbc72', sunIntensity: 2.8, sunDir: [-0.62, -0.5, -0.6] as [number, number, number],
  sky: '#b8d8e6', ground: '#8a6a48', hemiIntensity: 0.6,
  exposure: 1.08, clearColor: '#e3c9a1',
  kicker: { color: '#ffd0a0', intensity: 1.4 } as KickerDef,
};

/** The mood with the golden rig's light laid over it (a copy; MOODS is never mutated). */
export function goldenMood(M: MoodDef): MoodDef {
  const G = GOLDEN_RIG;
  return { ...M, sun: G.sun, sunIntensity: G.sunIntensity, sunDir: [...G.sunDir], sky: G.sky, ground: G.ground, hemiIntensity: G.hemiIntensity, exposure: G.exposure, clearColor: G.clearColor };
}
