/**
 * NOBODY LEAVES THE ISLAND (lane/br-edge; knob combat.brIslandEdge). The 4 m rim stopped a run and the flight code holds a flyer in, but one jump went over the
 * rim, and past it there is no ground: a fall that lasted until the storm took the last of the health (93 s measured), while the others fought on. The
 * movement system now ends every body's step inside this box (`keepIn`): the middle of the rim's own top, so the rim can still be climbed and stood on.
 */
import { feel } from '@/lib/feel-panel/feel';
import type { WorldBounds } from '../flight/params';
import { BR_MAP_HALF } from './map';

/** combat.brIslandEdge: 1 = the island's edge holds everyone; 0 = as before. Read when a match is made (online: every page the default). */
export const BR_ISLAND_EDGE = 1;
/** The ground's own edge; the movement system keeps a body 0.5 m inside it (movement/solid.ts SIDE_KEEP_M). */
const EDGE: WorldBounds = { minX: -BR_MAP_HALF, maxX: BR_MAP_HALF, minZ: -BR_MAP_HALF, maxZ: BR_MAP_HALF };
export const brIslandEdge = (): WorldBounds | null => (feel('combat.brIslandEdge', BR_ISLAND_EDGE) >= 0.5 ? EDGE : null);
