/**
 * The trainer, drawn (lane/open-fire; the rules are trainer.ts): a plain capsule figure with a cap and a clipboard, and a ring on the floor
 * where the lesson is. One vertex-painted mesh, one draw, no texture: a stand-in in the friend's manner (world/ch2/view.ts) until the owner
 * says who they are. It turns to the player when they are near.
 */
import { Color3, Color4, Mesh, MeshBuilder, StandardMaterial, VertexBuffer, type Scene } from '@babylonjs/core';
import type { Vec3 } from '../contracts';
import { TRAINER_AT, TRAINER_REACH_M } from './trainer';

const paint = (m: Mesh, hex: string): Mesh => {
  const c = Color4.FromHexString(`${hex}FF`), n = m.getTotalVertices(), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = c.r; a[i * 4 + 1] = c.g; a[i * 4 + 2] = c.b; a[i * 4 + 3] = 1; }
  m.setVerticesData(VertexBuffer.ColorKind, a, false);
  return m;
};

export interface TrainerView { sync(player: Readonly<Vec3>): void; dispose(): void }

export function mountTrainerView(scene: Scene): TrainerView {
  const at = (m: Mesh, x: number, y: number, z: number): Mesh => { m.position.set(x, y, z); return m; };
  const ring = at(paint(MeshBuilder.CreateTorus('trainer_part', { diameter: TRAINER_REACH_M * 2, thickness: 0.07, tessellation: 40 }, scene), '#FFD166'), 0, 0.03, 0);
  ring.scaling.y = 0.3;
  const board = at(paint(MeshBuilder.CreateBox('trainer_part', { width: 0.3, height: 0.4, depth: 0.03 }, scene), '#F8FAFC'), 0.2, 0.98, 0.36);
  board.rotation.x = -0.5;
  const mesh = Mesh.MergeMeshes([
    ring, board,
    at(paint(MeshBuilder.CreateCapsule('trainer_part', { height: 1.5, radius: 0.29 }, scene), '#2F6F8F'), 0, 0.75, 0),
    at(paint(MeshBuilder.CreateSphere('trainer_part', { diameter: 0.4, segments: 10 }, scene), '#C9A26B'), 0, 1.62, 0),
    at(paint(MeshBuilder.CreateCylinder('trainer_part', { height: 0.14, diameterTop: 0.36, diameterBottom: 0.43, tessellation: 18 }, scene), '#B23A3A'), 0, 1.8, 0),
    at(paint(MeshBuilder.CreateBox('trainer_part', { width: 0.34, height: 0.03, depth: 0.24 }, scene), '#B23A3A'), 0, 1.75, 0.26),
  ], true, true)!;
  mesh.name = 'story_hub_trainer'; mesh.isPickable = false;
  const mat = new StandardMaterial('story_hub_trainer_mat', scene);
  mat.specularColor = new Color3(0.06, 0.06, 0.06);
  mesh.material = mat;
  mesh.position.set(TRAINER_AT.x, TRAINER_AT.y, TRAINER_AT.z);
  mesh.rotation.y = Math.atan2(-TRAINER_AT.x, -8 - TRAINER_AT.z);   // toward the home dais
  return {
    sync(p) {
      const dx = p.x - TRAINER_AT.x, dz = p.z - TRAINER_AT.z, d = Math.hypot(dx, dz);
      if (d > 8 || d < 0.3) return;
      const want = Math.atan2(dx, dz); let e = want - mesh.rotation.y;
      while (e > Math.PI) e -= Math.PI * 2; while (e < -Math.PI) e += Math.PI * 2;
      mesh.rotation.y += e * 0.1;
    },
    dispose() { mesh.dispose(); mat.dispose(); },
  };
}
