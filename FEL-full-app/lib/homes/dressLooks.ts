/** HOMES AND BUILDINGS: which plain blocks wear the street's clothes, and in what colours (lane/homes-cities). Lean: the city's block data
 *  reads it, so a block far away already has the colour it will have when you come near (blockDress.ts puts the rest on). Pure. */
import type { Building } from '@/lib/adventure/city/cityBlocks';
import { PAINTS, ROOFS } from './lists';

/** What a building may wear: its wall's paint, its ground floor's, its trim's (PAINTS), its walls' rows of the sheet (upper, ground), its cornice's (ROOFS). */
export const LOOKS: ReadonlyArray<readonly [wall: number, base: number, trim: number, row: number, baseRow: number, roof: number]> = [
  [4, 0, 1, 2, 3, 5], [2, 20, 19, 0, 3, 0], [15, 1, 0, 1, 0, 2], [5, 19, 0, 2, 0, 5], [10, 0, 1, 1, 3, 1], [0, 18, 11, 0, 2, 6], [20, 21, 1, 2, 3, 1], [7, 0, 12, 0, 3, 3], [3, 1, 19, 0, 2, 0], [13, 1, 17, 1, 3, 2],
];
export const hashOf = (id: string): number => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return (h ^ (h >>> 13)) >>> 0; };
/** The districts whose plain blocks wear them: Stormside and its neighbour across the avenue, the market. */
export const DRESS_DISTRICTS: ReadonlySet<string> = new Set(['stormside', 'market']);
/** Is this one of the plain blocks (a grown box with painted windows, standing on the ground)? */
export const plainBlock = (b: Building): boolean => !!b.windows && !b.open && !b.landmark && !(b.y0 ?? 0) && b.h >= 5 && b.h <= 40 && b.maxX - b.minX > 5 && b.maxZ - b.minZ > 5;
/** The block as it looks from far away: its own wall and roof colours. */
export function farColours(b: Building): Building { if (!plainBlock(b)) return b; const L = LOOKS[hashOf(b.id) % LOOKS.length]; return { ...b, wall: PAINTS[L[0]].hex, roof: ROOFS[L[5]].hex }; }
/** The garden's old tree from far away: a trunk and a crown in place of a green heap, inside the tree gardenDress.ts plants near. */
export function farTree(b: Building): Building[] {
  if (b.id !== 'sts.garden.canopy.old') return [b];
  const x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2, crown = 2.5, trunk = 0.5;
  return [{ ...b, minX: x - crown, maxX: x + crown, minZ: z - crown, maxZ: z + crown, y0: 8.2, h: 13.2 }, { ...b, id: 'sts.garden.trunk.old', minX: x - trunk, maxX: x + trunk, minZ: z - trunk, maxZ: z + trunk, y0: 0, h: 8.4, wall: '#6B4A32', roof: '#6B4A32' }];
}
/** The same tree when nothing is planted over it (`homes.on` without `homes.city`): a trunk and three crowns, one over the other. In the mesh the city
 *  already is, so no draw more. Middle's half width, foot and top (m), and the greens of its sides and its top. [TUNE] */
export const TREE_TIERS: ReadonlyArray<readonly [half: number, y0: number, top: number, wall: string, roof: string]> = [
  [5.6, 4.6, 9.2, '#47803A', '#558C43'], [4.3, 8.2, 12, '#519043', '#60A04E'], [2.8, 11.2, 14.6, '#5C9F4C', '#6DB058'],
];
export function plainTree(b: Building): Building[] {
  if (b.id !== 'sts.garden.canopy.old') return [b];
  const x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2, at = (h: number) => ({ minX: x - h, maxX: x + h, minZ: z - h, maxZ: z + h });
  return [{ ...b, ...at(0.6), id: 'sts.garden.trunk.old', y0: 0, h: 5.2, wall: '#6B4A32', roof: '#6B4A32' },
    ...TREE_TIERS.map(([half, y0, h, wall, roof], i) => ({ ...b, ...at(half), id: `sts.garden.canopy.old${i ? i : ''}`, y0, h, wall, roof }))];
}
