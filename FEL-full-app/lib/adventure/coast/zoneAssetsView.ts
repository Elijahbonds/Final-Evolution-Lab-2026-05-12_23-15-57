/** The Coast's detail boxes, built (open-world pass, phase 5; zoneAssets.ts is the data): one vertex-coloured box each, for
 *  the caller to merge into a mesh it already draws. */
import { Color4, MeshBuilder, VertexBuffer, type Mesh, type Scene } from '@babylonjs/core';
import type { DetailBox } from './zoneAssets';

export function buildDetailBox(scene: Scene, b: DetailBox): Mesh {
  const m = MeshBuilder.CreateBox(`coast_detail_${b.id}`, { width: b.w, height: b.h, depth: b.d }, scene);
  const c = Color4.FromHexString(`${b.color}FF`), n = m.getTotalVertices(), a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = c.r; a[i * 4 + 1] = c.g; a[i * 4 + 2] = c.b; a[i * 4 + 3] = 1; }
  m.setVerticesData(VertexBuffer.ColorKind, a, false);
  m.position.set(b.x, b.y, b.z);
  if (b.yaw) m.rotation.y = b.yaw;
  if (b.roll) m.rotation.z = b.roll;
  return m;
}
