/**
 * THE GARDEN RUN'S LINE (lane/sanctuary-finish; docs/SANCTUARY-PLAN.md §3.5, sanctuary.exhibitionsOn): the start and finish line across
 * the course, a flat white strip on the grass, shown while a run is on. One mesh, one draw, built only with the switch on (0 builds
 * nothing). Drawn into the phone shadow map as a mover from the start (ShadowCache.markShadowMover, finish-p6's rule for what is shown
 * and hidden in play), so showing it never re-bakes the garden's map.
 */

import { Color3, MeshBuilder, StandardMaterial, type Mesh, type Scene } from '@babylonjs/core';
import { markShadowMover } from '@/lib/babylon/scene/ShadowCache';

export interface RaceLine { show(on: boolean): void; readonly mesh: Mesh; dispose(): void }

export function mountRaceLine(scene: Scene, at: { x: number; z: number; yaw: number; length: number }): RaceLine {
  const mat = new StandardMaterial('sanct_race_line', scene);
  mat.diffuseColor = Color3.White(); mat.emissiveColor = new Color3(0.55, 0.55, 0.55); mat.specularColor = Color3.Black();
  const mesh = MeshBuilder.CreateBox('sanct_race_line', { width: at.length, height: 0.02, depth: 0.28 }, scene);
  mesh.material = mat; mesh.isPickable = false; mesh.receiveShadows = true;
  // the box's width runs along its local x; the line runs along the start's normal (yaw is that normal's heading)
  mesh.position.set(at.x, 0.03, at.z); mesh.rotation.y = at.yaw - Math.PI / 2;
  markShadowMover(mesh);
  mesh.setEnabled(false);
  return {
    mesh,
    show(on) { if (mesh.isEnabled() !== on) mesh.setEnabled(on); },
    dispose() { mesh.dispose(); mat.dispose(); },
  };
}
