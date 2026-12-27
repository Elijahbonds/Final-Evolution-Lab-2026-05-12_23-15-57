// lane/rig-bar: the iron a hand can take hold of is the one on the screen. A dressed court draws the scanned hoop and hides the built one (visual/meshyProps.
// dressHoop), whose 'rim' ring is wider (courtDims.DUNK_RIM_RADIUS 0.45); the scan
// does not move. The glows (visual/HoopJuice, hoops/RimFx) lie on the number below too, and dip under a hang by 1.1 cm at most.
import { Vector3, type AbstractMesh, type Scene } from '@babylonjs/core';

/** The scan's iron as dressHoop places it: the middle of its round `r` from the ring's centre, `y` over (under) the rim's point, `tube` thick (radius), m.
 *  Measured on the file, `npx tsx scripts/probes/rig-bar/iron.mts`: the bar's section runs from 0.302 to 0.344 m and from 2.9 cm under the rim's point to 0.5 cm
 *  over it. The net's collar starts right inside it (0.28 to 0.30 m); counted in, the middle reads 0.30 to 0.31. The one number for every hang. */
export const SCAN_IRON = { r: 0.323, y: -0.012, tube: 0.019 } as const;
export interface Iron { at: Vector3; R: number; tube: number }

/** The iron on the screen nearest to `near`; null: no hoop `within` that many metres. */
export function seenIron(scene: Scene, near: Vector3, within = Infinity): Iron | null {
  let rim: AbstractMesh | null = null, least = within * within, box: { lo: Vector3; hi: Vector3; at: Vector3 } | null = null;
  for (const m of scene.meshes) {
    if (!/(^|_)rim$/i.test(m.name) || m.name === 'juice_rim' || m.isDisposed() || !m.isEnabled()) continue;
    m.computeWorldMatrix(true); const b = m.getBoundingInfo().boundingBox, d = Vector3.DistanceSquared(b.centerWorld, near); if (d < least) { least = d; rim = m; box = { lo: b.minimumWorld, hi: b.maximumWorld, at: b.centerWorld }; }
  }
  if (!rim || !box) return null;
  if (!rim.isVisible && scene.meshes.some((m) => m.name.startsWith('meshy_hoop_'))) return { at: box.at.add(new Vector3(0, SCAN_IRON.y, 0)), R: SCAN_IRON.r, tube: SCAN_IRON.tube };
  const tube = (box.hi.y - box.lo.y) / 2; return { at: box.at.clone(), R: (box.hi.x - box.lo.x) / 2 - tube, tube };
}
