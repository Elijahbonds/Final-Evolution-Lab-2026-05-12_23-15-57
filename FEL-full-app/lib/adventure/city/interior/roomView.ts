/**
 * LANTERNSIDE, PHASE C4 — the shared interior kit, drawn (lane/city-c4a; docs/WORLD-LOCATIONS-SPEC.md §5.3, §5.8 "An interior: ≤ 150
 * draws, ≤ 100 active meshes, ≤ 32 MB, ≤ 6 bodies").
 *
 * A room (roomKit.RoomSpec) is ONE mesh: its shell (walls facing in, the ceiling facing down: a camera outside a wall sees through it)
 * and every kit piece, painted by vertex colour, with no texture and no file. Its material carries its own light (an emissive lift), so
 * a room reads as lit from inside whatever the sky is doing. Its name keeps it out of the light rig's shadow casters (scene/LightRig
 * NEVER_CAST: `venue_props_*`). Built when you go in, disposed when you come out.
 */

import { Color3, Mesh, StandardMaterial, TransformNode, VertexData, type Scene } from '@babylonjs/core';
import { roomBoxes, type KitQuad, type RoomSpec } from './roomKit';
import { mountRoomDress } from './roomDress';   // quality pass 11
import { roomDressThemeOf } from '../cityRoomDressSpecs';   // quality pass 11
import { cityDressRoomsOn } from '../cityDressSwitches';   // quality pass 11

/** The room's own light: how much of each colour it shows with no light on it (0–1). [TUNE] */
export const ROOM_SELF_LIGHT = 0.45;

export interface RoomGeometry { positions: number[]; normals: number[]; colors: number[]; indices: number[] }

/** The room's geometry (room frame). Pure apart from Babylon's colour parse; the tests count it. */
export function roomGeometry(spec: RoomSpec, quads?: readonly KitQuad[]): RoomGeometry {   // lane/homes-cities: `quads`: other walls and floor marks than the kit's own (a room in its own building)
  const g: RoomGeometry = { positions: [], normals: [], colors: [], indices: [] };
  const quad = (p: ReadonlyArray<readonly [number, number, number]>, n: readonly [number, number, number], hex: string) => {
    const base = g.positions.length / 3, c = Color3.FromHexString(hex);
    for (let i = 0; i < 4; i++) { g.positions.push(p[i][0], p[i][1], p[i][2]); g.normals.push(n[0], n[1], n[2]); g.colors.push(c.r, c.g, c.b, 1); }
    // cityView's winding (Babylon is left-handed: corners anticlockwise seen from the front)
    g.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const draw = roomBoxes(spec);
  for (const q of quads ?? draw.quads) quad(q.p, q.n, q.color);
  for (const b of draw.boxes) {
    const t: Array<[number, number, number]> = [[b.minX, b.y1, b.minZ], [b.maxX, b.y1, b.minZ], [b.maxX, b.y1, b.maxZ], [b.minX, b.y1, b.maxZ]];
    const lo: Array<[number, number, number]> = [[b.minX, b.y0, b.minZ], [b.maxX, b.y0, b.minZ], [b.maxX, b.y0, b.maxZ], [b.minX, b.y0, b.maxZ]];
    quad(t, [0, 1, 0], b.top);
    quad([lo[0], lo[1], t[1], t[0]], [0, 0, -1], b.side);
    quad([lo[1], lo[2], t[2], t[1]], [1, 0, 0], b.side);
    quad([lo[2], lo[3], t[3], t[2]], [0, 0, 1], b.side);
    quad([lo[3], lo[0], t[0], t[3]], [-1, 0, 0], b.side);
  }
  return g;
}

export interface RoomView { root: TransformNode; mesh: Mesh; tris: number; dispose(): void }

/** Draw a room with its centre at world (x, z). */
export function mountRoom(scene: Scene, spec: RoomSpec, at: readonly [x: number, z: number], own?: { quads: readonly KitQuad[]; parent: TransformNode }): RoomView {
  const root = new TransformNode(`city_room_${spec.id}`, scene);
  root.position.set(at[0], 0, at[1]);
  if (own) root.parent = own.parent;   // lane/homes-cities
  const g = roomGeometry(spec, own?.quads);
  const mesh = new Mesh(`venue_props_city_room_${spec.id}`, scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.indices = g.indices; vd.colors = g.colors;
  vd.applyToMesh(mesh, false);
  const mat = new StandardMaterial(`city_room_mat_${spec.id}`, scene);
  mat.specularColor = new Color3(0.04, 0.04, 0.04);
  mat.emissiveColor = new Color3(ROOM_SELF_LIGHT, ROOM_SELF_LIGHT, ROOM_SELF_LIGHT);
  mat.backFaceCulling = true;   // the dollhouse cut: a wall seen from outside is not drawn
  mesh.material = mat;
  mesh.parent = root;
  mesh.isPickable = false;
  root.computeWorldMatrix(true);
  mesh.freezeWorldMatrix();
  // quality pass 11 (city.dressRooms, ships 0 = nothing below is built): the room's dressing, at most two more meshes, nothing solid
  const theme = cityDressRoomsOn() ? roomDressThemeOf(spec.id) : undefined;
  const dress = theme ? mountRoomDress(scene, spec, theme, root, ROOM_SELF_LIGHT) : null;
  return {
    root, mesh, tris: g.indices.length / 3,
    dispose() { dress?.dispose(); mesh.dispose(); mat.dispose(); root.dispose(); },
  };
}
