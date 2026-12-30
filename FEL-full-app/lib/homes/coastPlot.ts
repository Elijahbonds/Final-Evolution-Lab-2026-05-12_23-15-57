/**
 * HOMES: the plot on the coast (lane/homes-cities; plan slice 10; `homes.coast`, on since 2026-12-29). Your second home: on the grass behind the beach,
 * north of the harbour town, its front and its big windows to the sea and the sunset. Its own save beside the first home's.
 * The ground there rises 36 cm from the dunes to the back fence, so the plot is one level floor a step up from the sand (`y`), with a stone edge.
 * Pure: the Coast's layout, dressing and world-change read `onCoastPlot` (always false with the switch off).
 */
import { COAST_HOMES_KEY } from './save';
import { plotAt } from './plot';
import { homeTemplate } from './templates';
import type { BuildDoc } from './doc';

/** [TUNE] Its middle, its floor, and which way it looks (a quarter turn 3 faces -x, the sea). */
export const COAST_PLOT = plotAt({ id: 'coast', x: 113, y: 2.74, z: -80, t: 3, w: 32, d: 28 });
export const COAST_STORE = { key: COAST_HOMES_KEY, first: (): BuildDoc => homeTemplate('courtyard').make() } as const;
