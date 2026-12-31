/**
 * YOUR BOARD ON THE COAST (lane/travel, world.seams): the travel button did nothing here. The city's own ride view with no racks and no errands: the
 * same board under you, the same pace and pose, on the sand, the grass and the decks. At the water you step off. One small mesh, one draw, only
 * while you ride.
 */
import type { Scene, TransformNode } from '@babylonjs/core';
import { mountRideView, type Rider } from '@/lib/adventure/city/cityRideView';
import { SEA_Y, surfaceY } from './zoneLayout';

/** A rolling board wants ground this far out of the sea (m). [TUNE] */
export const BOARD_DRY_M = 0.05;
export const boardRolls = (x: number, z: number): boolean => surfaceY(x, z) > SEA_Y + BOARD_DRY_M;

export interface CoastBoard { frame(dt: number, x: number, z: number): void; /** the board's pace for the sim; undefined = the run */ top(): number | undefined; dispose(): void }
export function mountCoastBoard(scene: Scene, parent: TransformNode, rider: Rider): CoastBoard {
  const v = mountRideView(scene, parent, { tier: 'mobile', streamOn: false, racks: [], places: [], rider, vehicles: true });
  return {
    frame(dt, x, z) { v.frame(dt, x, z, { inRoom: !boardRolls(x, z), inVenicePark: false, peopleM: Infinity, open: true }); },
    top: () => v.top(),
    dispose() { v.dispose(); },
  };
}
