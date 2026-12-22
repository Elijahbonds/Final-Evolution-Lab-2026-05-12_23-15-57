/**
 * lib/adventure/venice/minimapPaths.ts — THE PATHS ON THE VENICE MINI-MAP (lane/fel-quality-phase1, Track 1 quick win T1.4).
 *
 * The mini-map (app/play/venice/wayfinding.tsx) drew the four courts, their rings and you on a blank square: nothing said where the
 * ways through are. With `venue.veniceMinimapPaths` on it also draws, UNDER the courts: the bike path (a grey band east of the courts),
 * the boardwalk row's shop fronts, and the walking routes (the two corridors and the gap between the court rows) as dashed lines.
 * SVG only: no texture, nothing in the 3D scene. Every number is read from the world's own data (courtsView's bike path off
 * courtsRect, hubSolids' BOARDWALK_ROW, midground's KEEP_CLEAR). It shows only with venue.veniceWayfinding on (that mounts the map).
 * 0 = the map exactly as before. Pure: world metres out; the component maps them to pixels.
 */
import { feel } from '@/lib/feel-panel/feel';
import { courtsRect, v1Area } from './hubWorld';
import { BOARDWALK_ROW } from './hubSolids';
import { KEEP_CLEAR } from './midground';

/** venue.veniceMinimapPaths: 1 = the bike path, the boardwalk row and the walking routes on the mini-map; 0 = the courts only, as before. */
export const VENICE_MINIMAP_PATHS = 0;
export const minimapPathsOn = (): boolean => feel('venue.veniceMinimapPaths', VENICE_MINIMAP_PATHS) >= 0.5;

/** The bike path as courtsView lays it: 8 m wide, centred 6 m east of the courts' rect. */
export const BIKE_PATH = { offsetX: 6, width: 8 } as const;
export const MINIMAP_PATH_STYLE = {
  bike: { fill: '#5A5F66', opacity: 0.55 },
  boardwalk: { fill: '#C7BBA6', stroke: '#8a7a60' },
  route: { stroke: '#ffffff', opacity: 0.35, dash: '3 3' },
} as const;

export interface WorldRect { minX: number; maxX: number; minZ: number; maxZ: number }
export interface WorldLine { x1: number; z1: number; x2: number; z2: number }
export interface MinimapPaths { bike: WorldRect; boardwalk: WorldRect; routes: WorldLine[] }

/** What the map draws, in world metres, clipped to the map's area. Pure. */
export function minimapPaths(): MinimapPaths {
  const a = v1Area(), c = courtsRect();
  const cx = c.maxX + BIKE_PATH.offsetX, hw = BIKE_PATH.width / 2;
  return {
    bike: { minX: cx - hw, maxX: cx + hw, minZ: a.minZ, maxZ: a.maxZ },
    boardwalk: { minX: BOARDWALK_ROW.minX, maxX: BOARDWALK_ROW.maxX, minZ: BOARDWALK_ROW.minZ, maxZ: BOARDWALK_ROW.maxZ },
    routes: [
      ...KEEP_CLEAR.corridorsX.map((x) => ({ x1: x, z1: a.minZ, x2: x, z2: a.maxZ })),
      { x1: a.minX, z1: KEEP_CLEAR.gapZ, x2: a.maxX, z2: KEEP_CLEAR.gapZ },
    ],
  };
}
