/**
 * THE AGENT OFFICE DOORWAY, BUILT (docs/AGENT-OFFICE-OPEN-WORLD-LINK-SPEC.md §3).
 *
 * A lit doorway at the yard's gate with a gold walk-up ring, in the city's service-door look. Every part is merged into
 * ONE mesh, so the doorway costs one draw. Built only when the door's own switch is on (agentOfficeDoor.ts, off by
 * default); the caller checks that.
 */

import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, VertexData, type Scene } from '@babylonjs/core';
import { officeDoorway, type OfficeDoorway } from '@/lib/agents/agentOfficeDoor';

export interface DoorwayHandle {
  readonly root: TransformNode;
  readonly draws: number;
  readonly door: OfficeDoorway;
  dispose(): void;
}

function paint(m: Mesh, hex: string): Mesh {
  const c = Color3.FromHexString(hex);
  const n = m.getTotalVertices();
  const col: number[] = [];
  for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b, 1);
  m.setVerticesData('color', col);
  return m;
}

export function buildOfficeDoorway(scene: Scene, d: OfficeDoorway = officeDoorway()): DoorwayHandle {
  const root = new TransformNode('__agent_office_door', scene);
  const [x, z] = d.at;
  const parts: Mesh[] = [];
  const box = (w: number, h: number, dp: number, px: number, py: number, pz: number, hex: string) => {
    const m = MeshBuilder.CreateBox('__agent_door_p', { width: w, height: h, depth: dp }, scene);
    m.position.set(px, py, pz);
    parts.push(paint(m, hex));
  };
  // two posts and a lintel, the opening lit
  box(0.5, 3.4, 0.5, x, 1.7, z - 1.5, '#3b3340');
  box(0.5, 3.4, 0.5, x, 1.7, z + 1.5, '#3b3340');
  box(0.6, 0.5, 3.6, x, 3.6, z, '#3b3340');
  box(0.08, 2.9, 2.5, x, 1.8, z, '#f2c46d');          // the lit opening
  box(0.12, 0.45, 3.2, x - 0.05, 3.95, z, '#1d4ed8');  // the sign band
  // the gold walk-up ring on the town side
  const ring = MeshBuilder.CreateTorus('__agent_door_ring', { diameter: d.ringR * 2, thickness: 0.12, tessellation: 40 }, scene);
  ring.position.set(d.ring[0], 0.03, d.ring[1]);
  parts.push(paint(ring, '#e0b040'));

  const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, false);
  const mesh = merged ?? MeshBuilder.CreateBox('__agent_office_doorway', { size: 0.01 }, scene);
  mesh.name = '__agent_office_doorway';
  const mat = new StandardMaterial('__agent_office_door_mat', scene);
  mat.diffuseColor = Color3.White();
  mat.specularColor = Color3.Black();
  mat.emissiveColor = new Color3(0.18, 0.18, 0.18);
  mesh.material = mat;
  mesh.parent = root;
  mesh.isPickable = false;
  void VertexData;
  return {
    root,
    draws: 1,
    door: d,
    dispose() { mesh.material?.dispose(); mesh.dispose(); root.dispose(); },
  };
}
