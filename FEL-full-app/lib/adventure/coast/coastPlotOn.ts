/** THE COAST, a home's plot (lane/homes-cities, homes.coast): is there one, and is this point on it? Lean on purpose: the zone's layout reads it, so it
 *  imports nothing. The mode sets it once, before anything reads the layout (as setZoneGrow); null = no plot, the zone as it was. */
export interface PlotRect { minX: number; maxX: number; minZ: number; maxZ: number }
let plot: PlotRect | null = null;
export function setCoastPlot(r: PlotRect | null): void { plot = r; }
export const coastPlotRect = (): PlotRect | null => plot;
export const onCoastPlot = (x: number, z: number, m = 0): boolean => !!plot && x > plot.minX - m && x < plot.maxX + m && z > plot.minZ - m && z < plot.maxZ + m;
