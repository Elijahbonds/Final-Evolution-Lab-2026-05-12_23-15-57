/** HOMES: where your plot is, for the city's own block and return code (lane/homes-cities). Lean on purpose: no import, no home in it. */
/** Your Place's id, in the spec's list and on every way back. */
export const HOME_SPOT = 'sts.home';
/** Its city piece, in Stormside. */
export const HOME_CELL: readonly [k: number, r: number] = [7, 11];
/** The placeholder blocks that make room for it (cityBlocks ids). */
export const HOME_CLEARED: ReadonlySet<string> = new Set(['city.7.11.10', 'city.7.11.11']);
/** The grass under and round the plot (the lot's east half): one patch of the city's ground. */
export const HOME_GRASS = { minX: 318, maxX: 347, minZ: 261, maxZ: 315, color: '#78AE5E', y: 0.012 } as const;
