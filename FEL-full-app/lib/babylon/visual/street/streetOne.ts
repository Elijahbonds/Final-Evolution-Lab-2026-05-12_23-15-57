/**
 * THE STREET SET (lane/rich-street, 2026-12-30; the owner, on the nature set: "Let's do that for all components of the
 * game"). The second code-made set: what stands on a pavement. Street lamps, benches, bins, bollards, planters, fence
 * panels, bike racks, a bus shelter, signposts and hydrants, each with a near and a far shape, in painted metal, steel,
 * wood and concrete. Every shape and picture is made in code in this folder; nothing is downloaded.
 *
 *   streetOne.ts       this file: the switch and the tiers
 *   streetPixels.ts    one sheet of materials and sign faces, as plain pixels
 *   streetGeo.ts       the shapes, near and far
 *   streetMaterial.ts  one material: the nature set's light, plus a shine on metal and a glow in the lamps
 *   streetField.ts     the batches (the nature set's: one draw per kind per distance)
 *   streetShowcase.ts  the furniture stood in the nature set's test scene (the only place it is shown)
 *
 * Knob art.streetOne: 0. Nothing in the city, the Coast or Venice reads this folder.
 */
import { feel } from '@/lib/feel-panel/feel';
import type { NatureTier } from '../nature/natureOne';

/** art.streetOne: 1 = the street set is built where a scene asks for it; 0 = nothing of it is built. */
export const ART_STREET_ONE = 0;
export function streetOneOn(): boolean { return feel('art.streetOne', ART_STREET_ONE) >= 0.5; }

/** What a tier decides [TUNE]: the sheet's side, the near ring, and how far the small things are drawn at all. */
export interface StreetBudget { atlasPx: number; nearM: number; smallCullM: number }
export const STREET_BUDGET: Record<NatureTier, StreetBudget> = {
  desktop: { atlasPx: 1024, nearM: 30, smallCullM: Infinity },
  mobile: { atlasPx: 512, nearM: 13, smallCullM: 70 },
};
/** How bright the lamps' glass is in the late sun (0 = unlit, 1 = night). [TUNE] */
export const LAMP_GLOW_LATE = 0.55;
