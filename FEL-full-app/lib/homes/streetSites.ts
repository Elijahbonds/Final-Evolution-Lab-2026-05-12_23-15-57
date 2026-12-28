/** HOMES AND BUILDINGS: where the first street's buildings stand (lane/homes-cities). Lean: no import, so the city's block and return code can read it. */
export interface StreetSite { template: string; spot: string; /** the document's middle and its quarter turn (its front, +z, turned) */ x: number; z: number; t: 0 | 1 | 2 | 3; /** the house itself on the ground, and its top (m) */ minX: number; maxX: number; minZ: number; maxZ: number; h: number }
/** One side of a street: its city piece, the placeholder blocks that make room for it (cityBlocks ids), its paving, and its middle. */
export interface StreetBlock { id: string; cell: readonly [k: number, r: number]; cleared: readonly string[]; paving: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number; color: string; y: number }>; mid: readonly [number, number]; sites: readonly StreetSite[] }
const GAP = 0.5, D = 10;
/** North front: x falls as a document's x rises (its front is turned to -z), so a row reads right to left from the street. */
function row(at: number, list: ReadonlyArray<readonly [template: string, squares: number, h: number]>): StreetSite[] {
  const out: StreetSite[] = []; let x = at;
  for (const [template, n, h] of list) { const w = n * 2; out.push({ template, spot: `sts.street.${template}`, x: x + w / 2, z: 325 + (D + 2) / 2, t: 2, minX: x, maxX: x + w, minZ: 327, maxZ: 327 + D, h }); x += w + GAP; }
  return out;
}
export const STREET_BLOCKS: readonly StreetBlock[] = [
  { id: 'one', cell: [8, 12], cleared: ['city.8.12.00', 'city.8.12.10', 'city.8.12.01'], mid: [384, 342],
    paving: [{ minX: 357, maxX: 411, minZ: 325, maxZ: 327, color: '#B9AE9E', y: 0.026 }, { minX: 357, maxX: 387, minZ: 337, maxZ: 379, color: '#A9A296', y: 0.02 }],
    sites: [...row(357, [['store', 5, 6.1], ['barber', 4, 6.1], ['cafe', 5, 6.1], ['gym', 6, 3], ['centre', 6, 3]]), { template: 'flats', spot: 'sts.street.flats', x: 357 + 7, z: 360, t: 3, minX: 359, maxX: 371, minZ: 352, maxZ: 368, h: 12.5 }] },
  // the app's own rooms, one piece further along the same street
  { id: 'two', cell: [9, 12], cleared: ['city.9.12.00', 'city.9.12.10'], mid: [448, 332],
    paving: [{ minX: 421, maxX: 475, minZ: 325, maxZ: 327, color: '#B9AE9E', y: 0.026 }],
    sites: row(421.5, [['tailor', 5, 6.1], ['library', 6, 3], ['coaches', 4, 6.1], ['workshop', 6, 3], ['cards', 4, 6.1]]) },
];
export const STREET_CELLS: ReadonlySet<string> = new Set(STREET_BLOCKS.map((b) => b.cell.join('.')));
export const STREET_CLEARED: ReadonlySet<string> = new Set(STREET_BLOCKS.flatMap((b) => b.cleared));
export const STREET_SITES: readonly StreetSite[] = STREET_BLOCKS.flatMap((b) => b.sites);
export const STREET_SPOTS: readonly string[] = STREET_SITES.map((s) => s.spot);
