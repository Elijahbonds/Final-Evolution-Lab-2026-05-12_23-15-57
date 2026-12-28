/**
 * THE TRAVERSAL KIT'S VIEW OF THE OPEN WORLD (quality pass 12). Pure: no Babylon.
 *
 * The model (traverseModel.ts) asks three things: how high the ground is, where the world's edge is, and the world's sides. The hub
 * and the city answer the first and the last already (their WorldSource); the edge is read from the pieces by their ids:
 *   city.nogo.*   the city's no-go blocks (the bluffs, the water, the hills, Venice outside its park): cityWorld.NOGO_H walls
 *   venice.rim.*  the park's 1 m rim (the one the city switches off, its east side on the seam street, is not an edge)
 * Nothing else is an edge: a building, a container, a bench or a tree is a solid with a top, and whether that top has room to
 * stand on is the model's own check (standOn).
 */

import type { GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import type { TraverseWorld } from './traverseModel';

/** A piece that is the world's edge, by its id. */
export const isEdgePiece = (id: string): boolean => id.startsWith('city.nogo.') || id.startsWith('venice.rim.');

/** The world as the hub or the city built it (structural: lib/adventure/venice HubWorld, lib/adventure/city CityWorld). */
export interface TraverseWorldSource {
  source: { groundY(x: number, z: number): number | null; bounds?: { minX: number; maxX: number; minZ: number; maxZ: number } | null };
  /** Venice's own pieces (kept by reference: the solids and palms pushed in later are read too). */
  pieces: readonly GroundPiece[];
  /** The city's bucket index (CityWorld.index); absent in Venice alone. */
  index?: { at(x: number, z: number): readonly GroundPiece[] };
}

const covers = (p: GroundPiece, x: number, z: number): boolean => !p.off && x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ;

export function traverseWorldOf(world: TraverseWorldSource): TraverseWorld {
  const src = world.source, pieces = world.pieces, index = world.index;
  return {
    groundY: (x, z) => src.groundY(x, z),
    edge(x, z) {
      if (index) for (const p of index.at(x, z)) if (isEdgePiece(p.id) && covers(p, x, z)) return true;
      for (const p of pieces) if (isEdgePiece(p.id) && covers(p, x, z)) return true;
      return false;
    },
    get bounds() { return src.bounds ?? null; },
  };
}
