/**
 * ENV · SCALE — the switches (lane/env-scale, 2026-12-15). Light on purpose: the light rig imports this file in every mode, so it holds
 * only the knobs' shipped values, the tier rule and which mode shows which world; everything else (./envScalePlan.ts, ./envScale.ts)
 * loads on demand, and only in the three worlds, only when a switch reaches this tier.
 *
 * Each knob: 0 = the world exactly as before (nothing built, nothing loaded, nothing changed); 1 = desktop and TV; 2 = phones too.
 * Shipped values and why: docs/FEEL-PANEL.md "env-scale".
 */
import { feel } from '@/lib/feel-panel/feel';

/** art.envHorizon: the far horizon ring (hills, ridges, a skyline, islands: impostor cards round the camera). */
export const ENV_HORIZON = 0;
/** art.envFoliage: the dense grass (GPU thin instances, thinned by distance in the shader). */
export const ENV_FOLIAGE = 0;
/** art.envDecals: cracks, fallen leaves and puddles on the ground. */
export const ENV_DECALS = 0;
/** art.envLod: small still scenery is not drawn past the distance where it would cover a pixel or two. */
export const ENV_LOD = 0;
/** art.envOcclusion: the engine's occlusion queries on the big still scenery. */
export const ENV_OCCLUSION = 0;

export type EnvPart = 'horizon' | 'foliage' | 'decals' | 'lod' | 'occlusion';
export const ENV_PARTS: readonly EnvPart[] = ['horizon', 'foliage', 'decals', 'lod', 'occlusion'];

/** Each knob read by its own literal id (the feel panel's catalogue test finds them so). */
export function envKnob(part: EnvPart): number {
  switch (part) {
    case 'horizon': return feel('art.envHorizon', ENV_HORIZON);
    case 'foliage': return feel('art.envFoliage', ENV_FOLIAGE);
    case 'decals': return feel('art.envDecals', ENV_DECALS);
    case 'lod': return feel('art.envLod', ENV_LOD);
    default: return feel('art.envOcclusion', ENV_OCCLUSION);
  }
}

/** Pure: does a knob value reach this tier? 1 = desktop and TV; 2 = every tier (the art-courts rule). */
export function envReaches(v: number, tier: string): boolean { return v >= 1.5 || (v >= 0.5 && tier !== 'mobile'); }

export type EnvWorld = 'venice' | 'stonerise' | 'sanctuary';
export const ENV_WORLDS: readonly EnvWorld[] = ['venice', 'stonerise', 'sanctuary'];
/** The mode that shows each world (scene.metadata.felModeId). The city (Lanternside, grown round Venice) is NOT one: its phone row has
 *  no draw to spare (76 of 76), so it keeps today's look until it is measured on its own. */
export function envWorldOf(modeId: string | null | undefined): EnvWorld | null {
  return modeId === 'venice_hub' ? 'venice' : modeId === 'adventure' ? 'stonerise' : modeId === 'sanctuary' ? 'sanctuary' : null;
}

/** The parts wanted for a mode on a tier (empty: nothing is loaded at all). */
export function envPartsWanted(modeId: string | null | undefined, tier: string): EnvPart[] {
  if (!envWorldOf(modeId)) return [];
  return ENV_PARTS.filter((p) => envReaches(envKnob(p), tier));
}
