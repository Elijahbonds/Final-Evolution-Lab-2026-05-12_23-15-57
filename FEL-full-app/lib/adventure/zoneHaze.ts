/**
 * THE ZONES' AIR (the depth pass, phase 8: docs/DEPTH-PASS-AUDIT.md finding 9, "the Coast's far island is as crisp and saturated as
 * the pier"; knob look.zoneHaze, 0 = today).
 *
 * The rig already lays the mood's aerial haze over the Venice hub and the Coast (scene/Atmosphere.ts, read here, never edited: EXP2
 * in the mood's horizon colour, half gone at ~244 m at golden hour and ~296 m by day). Those numbers were set for the long
 * procedural worlds; the zones are smaller, so their middle and far distance (the courts across the square, the islands across
 * the water at 100–200 m) keep full colour. This thickens the same haze, in the same colour, on these two zones only: the
 * density moves from the mood's toward the zone's own (half gone at ZONE_HALF_M), by the knob's strength. Nothing else fogs these
 * scenes (Atmosphere's own rule), the colour is the mood's, and a density is one uniform: no shader changes, every tier.
 *
 * Mounted by one line in each zone's load(); it waits for the rig's haze (mounted at the load → ready boundary) and adjusts it once.
 */

import { Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';

export type HazeZone = 'venice' | 'coast';
/** look.zoneHaze: 0 = the mood's haze (the look before 2026-12-01 exactly); 1 = the zone's own; between, a blend.
 *  0.5 (owner 2026-12-01, round 2, haze on hub and Coast: "Half strength (0.5)"; was 0). */
export const ZONE_HAZE = 0.5;
/** Where each zone's own haze has taken half a colour (m). 150 / 130 showed nothing in the first pictures (the Coast's island is
 *  ~60 m out, the hub's courts 40–70 m): at 110 / 80 the courts take 9–24 % and the island ~32 %, the play area under 3 % at 15 m. */
export const ZONE_HALF_M: Readonly<Record<HazeZone, number>> = Object.freeze({ venice: 110, coast: 80 });
/** EXP2: the fraction left at d is exp(-(ρd)²), so half is gone at d = √ln2 / ρ. */
const SQRT_LN2 = Math.sqrt(Math.LN2);

/** Pure: the EXP2 density with half gone at `halfM` metres. */
export function densityForHalf(halfM: number): number { return SQRT_LN2 / halfM; }

/** Pure: the density a zone's haze takes at `strength` (0..1) over the rig's `base`. Never thinner than the base. */
export function zoneHazeDensity(zone: HazeZone, strength: number, base: number): number {
  const k = Math.max(0, Math.min(1, strength));
  const own = Math.max(base, densityForHalf(ZONE_HALF_M[zone]));
  return base + (own - base) * k;
}

export interface ZoneHaze { dispose(): void }

/** Thicken the rig's haze on this zone (look.zoneHaze). Null when the knob is 0. Gives up after `waitFrames` without a haze (the
 *  rig's air is off, e.g. `?look=legacy`, or a held mode): then nothing changes. */
export function mountZoneHaze(scene: Scene, zone: HazeZone, waitFrames = 900): ZoneHaze | null {
  const k = feel('look.zoneHaze', ZONE_HAZE);
  if (!(k > 0)) return null;
  let frames = 0, base: number | null = null;
  const obs = scene.onBeforeRenderObservable.add(() => {
    if (scene.fogMode === Scene.FOGMODE_EXP2 && scene.fogDensity > 0) {
      base = scene.fogDensity;
      scene.fogDensity = zoneHazeDensity(zone, k, base);
      console.info(`[FEL-AIR] ${zone} zone haze ${scene.fogDensity.toFixed(4)} (half at ${Math.round(SQRT_LN2 / scene.fogDensity)} m; the mood's ${base})`);
      scene.onBeforeRenderObservable.remove(obs);
    } else if (++frames > waitFrames) scene.onBeforeRenderObservable.remove(obs);
  });
  return {
    dispose() {
      scene.onBeforeRenderObservable.remove(obs);
      if (base !== null && !scene.isDisposed && scene.fogMode === Scene.FOGMODE_EXP2) scene.fogDensity = base;
    },
  };
}
