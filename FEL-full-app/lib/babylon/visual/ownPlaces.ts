// ONE GEOMETRY A MASTER (lane/play-fixes-b, 2026-12-24; its own file since lane/scenery-seat, which found the same fault in the Adventure and the
// city). Babylon keeps thin-instance places (world0..3, their light) ON the geometry: of two masters on one geometry the last to upload wins, and
// the other is drawn at ITS places. A clone, and anything put on another mesh's geometry, shares it until it is given its own here.
import type { AbstractMesh, Geometry, Mesh } from '@babylonjs/core';

const PLACE_KINDS = /^(world\d|previousWorld\d|instanceColor)$/;
const hasPlaces = (m: AbstractMesh): boolean => (m as Mesh).hasThinInstances === true;

/** Somebody's places are already on this geometry (a set that draws nothing just now counts). */
export const placesOn = (g: Geometry): boolean => g.isVerticesDataPresent('world0');

/** `m` on its own copy of its geometry, without another master's places. */
export function ownGeometry(m: Mesh): void {
  m.makeGeometryUnique();
  for (const k of m.getVerticesDataKinds()) if (PLACE_KINDS.test(k)) m.removeVerticesData(k);   // another master's places, copied with the shape
}

/** Every master past the first on a geometry gets its own copy of it, before anything is uploaded; a model placed one way only still shares. */
export function ownPlaces(masters: readonly Mesh[]): void {
  const taken = new Set<unknown>();
  for (const m of masters) {
    const g = m.geometry;
    if (!g) continue;
    if (!taken.has(g) && !g.meshes.some((o) => o !== m && hasPlaces(o))) { taken.add(g); continue; }
    ownGeometry(m);
  }
}
