/**
 * THE OPEN WORLD'S PLANE, DRAWN (lane/travel, slice 5): the shipped toy plane (racing/toyPlane), baked to two meshes with vertex colours, the
 * airframe and the prop: 2 draws where the racer's own is about 25 parts. No texture, no file. Shown only near; while you fly it the
 * place hides what you cannot use from up there (`onFlown`), so a phone's frame does not get dearer.
 */
import { Color3, Mesh, StandardMaterial, TransformNode, VertexBuffer, type PBRMaterial, type Scene } from '@babylonjs/core';
import { buildToyPlane, TOY_SCALE, TOY_SEAT } from '@/lib/babylon/racing/toyPlane';
import type { Plane } from './plane';

/** Past this it is not drawn (m), phone and computer. [TUNE] */
const SHOW_M = { phone: 150, desk: 320 } as const;
/** Where the pilot's body root sits against the seat (m): the seated pose's hips are this far above its feet. [TUNE] by eye */
const HIPS_M = 0.72;

/** The pilot, as the place may pose it: the body is placed from the actor every frame before `frame`, so a tilt here lasts one frame. */
export interface Pilot { body: TransformNode; model: TransformNode }
export interface PlaneView { frame(dt: number, me: { x: number; z: number }): void; readonly draws: number; dispose(): void }

/** Bake parts to one mesh, each part's paint in its vertices. */
function bake(name: string, parts: Mesh[], scene: Scene): Mesh {
  for (const p of parts) {
    p.computeWorldMatrix(true);
    const c = (p.material as PBRMaterial | null)?.albedoColor?.toGammaSpace() ?? Color3.White(), n = p.getTotalVertices(), col = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b, 1], i * 4);
    p.setVerticesData(VertexBuffer.ColorKind, col);
  }
  const m = Mesh.MergeMeshes(parts, true, true, undefined, false, false)!;
  m.name = name; m.isPickable = false; m.receiveShadows = false;
  void scene;
  return m;
}

export function mountPlaneView(scene: Scene, parent: TransformNode, plane: Plane, pilot: Pilot | null, phone: boolean, onFlown: (flown: boolean) => void = () => {}): PlaneView {
  const root = new TransformNode('travel_plane', scene);
  const toy = buildToyPlane(scene, 'travel', '#2E7D9A', '#FACC15');
  const hub = toy.prop.getAbsolutePosition().clone();
  const spins = toy.parts.filter((p) => p.isDescendantOf(toy.prop) && p !== toy.propDisc), airframe = toy.parts.filter((p) => !p.isDescendantOf(toy.prop));
  const mat = new StandardMaterial('travel_plane_mat', scene);
  mat.specularColor = new Color3(0.08, 0.08, 0.08);
  const prop = bake('travel_plane_prop', spins, scene), frame = bake('travel_plane_body', airframe, scene);
  // the wheels on the ground, the prop turning about its own middle
  const low = frame.getBoundingInfo().boundingBox.minimumWorld.y;
  prop.setPivotPoint(hub);
  for (const m of [prop, frame]) { m.parent = root; m.metadata = { felNoFade: true }; m.position.y = -low; m.material = mat; }
  toy.dispose();
  root.parent = parent;
  const seat = { y: TOY_SEAT.y * TOY_SCALE - low, z: TOY_SEAT.z * TOY_SCALE };

  let flown = false, spin = 0;
  const modelY = pilot?.model.position.y ?? 0;
  const letGo = (): void => {
    if (!pilot) return;
    pilot.body.rotation.x = 0; pilot.body.rotation.z = 0; pilot.model.position.y = modelY; pilot.model.position.z = 0;
  };
  return {
    get draws() { return root.isEnabled() ? 2 : 0; },
    frame(dt, me) {
      const s = plane.s;
      if (plane.flown !== flown) { flown = plane.flown; if (!flown) letGo(); onFlown(flown); }
      const near = Math.hypot(me.x - s.pos.x, me.z - s.pos.z) < (phone ? SHOW_M.phone : SHOW_M.desk);
      if (root.isEnabled() !== near) root.setEnabled(near);
      if (!near) return;
      root.position.copyFrom(s.pos);
      root.rotation.set(-s.pitch, s.heading, -s.roll);
      if (plane.mode !== 'parked') { spin = (spin + (8 + s.speed) * dt) % (Math.PI * 2); prop.rotation.z = spin; }
      if (flown && pilot && plane.mode !== 'board') {
        pilot.body.rotation.x = -s.pitch; pilot.body.rotation.z = -s.roll;
        pilot.model.position.y = modelY + seat.y - HIPS_M; pilot.model.position.z = seat.z;
      }
    },
    dispose() { if (flown) letGo(); prop.dispose(); frame.dispose(); mat.dispose(); root.dispose(); },
  };
}
