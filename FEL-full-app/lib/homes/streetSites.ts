/** HOMES AND BUILDINGS: where the first street's buildings stand (lane/homes-cities). Lean: no import, so the city's block and return code can read it. */
export interface StreetSite { template: string; spot: string; /** the document's middle and its quarter turn (its front, +z, turned) */ x: number; z: number; t: 0 | 1 | 2 | 3; /** the house itself on the ground, and its top (m) */ minX: number; maxX: number; minZ: number; maxZ: number; h: number }
export const STREET_CELL: readonly [k: number, r: number] = [8, 12];
/** The placeholder blocks that make room (cityBlocks ids: the two north ones and the south-west one). */
export const STREET_CLEARED: ReadonlySet<string> = new Set(['city.8.12.00', 'city.8.12.10', 'city.8.12.01']);
/** The paving in front of the five and round the apartments. */
export const STREET_PAVING = [{ minX: 357, maxX: 411, minZ: 325, maxZ: 327, color: '#B9AE9E', y: 0.026 }, { minX: 357, maxX: 387, minZ: 337, maxZ: 379, color: '#A9A296', y: 0.02 }] as const;

/** North front: x falls as a document's x rises (its front is turned to -z). Left to right from the street: centre, gym, cafe, barber, store. */
const ROW: ReadonlyArray<readonly [template: string, squares: number, h: number]> = [['store', 5, 6.1], ['barber', 4, 6.1], ['cafe', 5, 6.1], ['gym', 6, 3], ['centre', 6, 3]];
const GAP = 0.5, D = 10;
export const STREET_SITES: readonly StreetSite[] = (() => {
  const out: StreetSite[] = []; let x = 357;
  for (const [template, n, h] of ROW) { const w = n * 2; out.push({ template, spot: `sts.street.${template}`, x: x + w / 2, z: 325 + (D + 2) / 2, t: 2, minX: x, maxX: x + w, minZ: 327, maxZ: 327 + D, h }); x += w + GAP; }
  out.push({ template: 'flats', spot: 'sts.street.flats', x: 357 + 7, z: 360, t: 3, minX: 359, maxX: 371, minZ: 352, maxZ: 368, h: 12.5 });
  return out;
})();
export const STREET_SPOTS: readonly string[] = STREET_SITES.map((s) => s.spot);
