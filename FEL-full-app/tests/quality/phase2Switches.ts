// The eight switches of quality phase 2 (PR 909). They shipped at 0 on 2026-12-26 and the owner had them turned on the same day ("Turn it on", lane/art-on).
// ui.heightSilhouette went back to 0 the same day: it breaks the height decision in force (heightSilhouetteSwitch.ts). SHIPPED is what each one stands at now; a test of one switch sets the rest to 0 by hand with onlyPhase2(), so its "off = as before" half keeps running.
import { expect } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { CLOSET_BUILDER_TABS } from '@/lib/ui/closetBuilderTabs';
import { CLOSET_FACE_MORPHS } from '@/lib/babylon/core/faceMorphSwitch';
import { HEIGHT_SILHOUETTE } from '@/lib/babylon/core/heightSilhouetteSwitch';
import { CLOTHING_FABRIC } from '@/lib/babylon/core/clothingFabricSwitch';
import { STYLIZED_SHADING } from '@/lib/babylon/core/stylizedShadingSwitch';
import { CLEAN_RIGGING } from '@/lib/babylon/core/cleanRiggingSwitch';
import { ANATOMICAL_SCULPT } from '@/lib/babylon/core/anatomicalSculptSwitch';
import { MUSCLE_DEFORMATION } from '@/lib/babylon/core/muscleDeformationSwitch';

export const SHIPPED = {
  'ui.closetBuilderTabs': 1, 'ui.closetFaceMorphs': 1, 'ui.heightSilhouette': 0, 'ui.clothingFabric': 1,
  'ui.stylizedShading': 1, 'ui.cleanRigging': 1, 'ui.anatomicalSculpt': 1, 'ui.muscleDeformation': 1,
} as const;
export type Phase2Id = keyof typeof SHIPPED;
const CODE: Record<Phase2Id, number> = {
  'ui.closetBuilderTabs': CLOSET_BUILDER_TABS, 'ui.closetFaceMorphs': CLOSET_FACE_MORPHS, 'ui.heightSilhouette': HEIGHT_SILHOUETTE, 'ui.clothingFabric': CLOTHING_FABRIC,
  'ui.stylizedShading': STYLIZED_SHADING, 'ui.cleanRigging': CLEAN_RIGGING, 'ui.anatomicalSculpt': ANATOMICAL_SCULPT, 'ui.muscleDeformation': MUSCLE_DEFORMATION,
};

/** Every one of the eight at 0 but these, which stand at 1. */
export function onlyPhase2(...ids: Phase2Id[]): void {
  resetFeelForTests(); setFeelUser(true); setFeelSession(null);
  for (const id of Object.keys(SHIPPED) as Phase2Id[]) setFeelOverride(id, ids.includes(id) ? 1 : 0);
}
/** The constant in the code, the knob's default and SHIPPED say the same, for all eight or for these. */
export function expectShipped(...ids: Phase2Id[]): void {
  for (const id of ids.length ? ids : (Object.keys(SHIPPED) as Phase2Id[])) {
    expect(CODE[id], `${id} in the code`).toBe(SHIPPED[id]);
    expect(FEEL_KNOB_BY_ID.get(id)?.def, `${id} on the Feel Panel`).toBe(SHIPPED[id]);
  }
}
