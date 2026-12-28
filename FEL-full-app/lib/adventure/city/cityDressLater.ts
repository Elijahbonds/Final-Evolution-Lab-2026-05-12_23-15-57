/**
 * LANTERNSIDE — THE DRESSING KIT'S DOOR. The kit and its twelve districts (cityDressKit.ts, cityDressSpecs.ts,
 * cityDressDistricts.ts) are 58 KB of code and data, and every place page carries every mode, so a static import had each player
 * downloading a dressing that ships off. This file is all CityMode holds: with the switches at 0 it returns null and nothing is
 * fetched; with a district switched on the kit's file is fetched and mounted when it arrives (the city stands meanwhile).
 */
import type { Scene, TransformNode } from '@babylonjs/core';
import { cityDistrictDressedOn } from './cityDress';
import { cityDressAllOn, cityDressCrossroadsOn, cityDressKitOn } from './cityDressSwitches';
import type { DressKitView, mountDressKit } from './cityDressKit';

/** At least one district is the kit's to draw: the same answer as `dressKitDistricts().length > 0`, without the kit (held by the test). */
export const dressKitWanted = (): boolean => cityDressAllOn() || cityDressCrossroadsOn() || (cityDressKitOn() && cityDistrictDressedOn());

export interface DressKitLater {
  /** The kit once it is here, else null. */
  view(): DressKitView | null;
  /** Settles when the kit is mounted, or was not needed any more (the tests wait on it). */
  ready: Promise<void>;
  dispose(): void;
}

export function mountDressKitLater(scene: Scene, parent: TransformNode | null, o: Parameters<typeof mountDressKit>[2]): DressKitLater | null {
  if (!dressKitWanted()) return null;
  let view: DressKitView | null = null, gone = false;
  const ready = import('./cityDressKit').then((kit) => {
    if (!gone && !scene.isDisposed) view = kit.mountDressKit(scene, parent, o);
  }).catch(() => { /* the file did not arrive (offline, an old tab): the city as it is without the dressing */ });
  return { view: () => view, ready, dispose() { gone = true; view?.dispose(); view = null; } };
}
