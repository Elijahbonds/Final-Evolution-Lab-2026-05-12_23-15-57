// lane/rig-bar: the iron a hand can take hold of is the one on the screen. A dressed court draws the scanned hoop and hides the built one (visual/meshyProps.
// dressHoop), whose 'rim' ring is wider (courtDims.DUNK_RIM_RADIUS 0.45); the glow ring of HoopJuice is as wide and dips under a hang, and the scan does not.
import { Vector3, type AbstractMesh, type Scene } from '@babylonjs/core';

/** The scan's iron as dressHoop places it: the middle of its round `r` from the ring's centre, `y` over (under) the rim's point, `tube` thick (radius), m.
 *  Measured on the file: `npx tsx scripts/probes/rig-bar/iron.mts`. */
export const SCAN_IRON = { r: 0.31, y: -0.022, tube: 0.028 } as const;
export interface Iron { at: Vector3; R: number; tube: number }

/** The iron on the screen nearest to `near`; null: this scene has no hoop. */
export function seenIron(scene: Scene, near: Vector3): Iron | null {
  let rim: AbstractMesh | null = null, least = Infinity, box: { lo: Vector3; hi: Vector3; at: Vector3 } | null = null;
  for (const m of scene.meshes) {
    if (m.name !== 'rim' || m.isDisposed() || !m.isEnabled()) continue;
    m.computeWorldMatrix(true); const b = m.getBoundingInfo().boundingBox, d = Vector3.DistanceSquared(b.centerWorld, near); if (d < least) { least = d; rim = m; box = { lo: b.minimumWorld, hi: b.maximumWorld, at: b.centerWorld }; }
  }
  if (!rim || !box) return null;
  if (!rim.isVisible && scene.meshes.some((m) => m.name.startsWith('meshy_hoop_'))) return { at: box.at.add(new Vector3(0, SCAN_IRON.y, 0)), R: SCAN_IRON.r, tube: SCAN_IRON.tube };
  const tube = (box.hi.y - box.lo.y) / 2; return { at: box.at.clone(), R: (box.hi.x - box.lo.x) / 2 - tube, tube };
}
