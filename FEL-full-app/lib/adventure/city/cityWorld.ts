/**
 * LANTERNSIDE, THE CITY SHELL — the walkable city as the Adventure host's world (lane/city-shell, phase C1).
 *
 * Grown from Venice's, never instead of it: Venice's own world (lib/adventure/venice/hubWorld.buildHubWorld, its solids, the
 * palms added once the dressing lands) stays the ground inside Venice's park, read live from Venice's own piece list. The city
 * adds round it:
 *   * one floor under the whole city (y 0);
 *   * Venice's park opens east on the seam street (cityLayout.SEAM): Venice's east rim is switched off and the rest of Venice
 *     outside the park (the sea, the pier, the unbuilt districts) is held off by no-go blocks, so Venice walks exactly as before
 *     everywhere but that one opening;
 *   * every city building, tree trunk and lamp post is a block (cityBlocks: one source for what is drawn and what is solid);
 *   * the edges (the bluffs, the harbour water, the hills) are no-go blocks.
 * A block taller than the movement sim's step is a wall (adventure/world/pieces); nothing is retuned.
 *
 * THE INDEX. The pieces list Venice's world scans in place is "tens, not thousands" (pieces.ts); the city has a few thousand, so
 * they are bucketed by 64 m piece (the plan's Phase F "chunk index"): a ground query reads one bucket, a sight line the buckets
 * its box touches. Venice's own list is still scanned in place, and only inside Venice's park.
 * Pure: no Babylon.
 */

import { block, flat, pieceY, segmentHitsBlock, type BlockPiece, type GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import type { Vec3 } from '@/lib/babylon/adventure/contracts';
import type { HubWorld } from '@/lib/adventure/venice/hubWorld';
import { v1Area } from '@/lib/adventure/venice/hubWorld';
import { HUB_MIN_X, HUB_MIN_Z, HUB_COLS, HUB_ROWS } from '@/lib/adventure/venice/layout';
import { CITY_COLS, CITY_DISTRICTS, CITY_MIN_X, CITY_MIN_Z, CITY_RECT, CITY_ROWS, PIECE_M, SEAM, pieceRect, type Rect } from './cityLayout';
import { cityPieces, squareFurniture } from './cityBlocks';
import { DOORS_OFF, type DoorsOn } from './cityDoors';   // lane/city-c2: a door's solids (its hoops' poles, the gym, the hedges)

/** A no-go block's height (m): well above a jump, so the edges and Venice's unbuilt land are walls you cannot stand on. */
export const NOGO_H = 6;
/** Venice's block (layout.ts): its own grid, kept. */
export const VENICE_RECT: Rect = { minX: HUB_MIN_X, maxX: HUB_MIN_X + HUB_COLS * PIECE_M, minZ: HUB_MIN_Z, maxZ: HUB_MIN_Z + HUB_ROWS * PIECE_M };

/** Venice outside its park and the seam street: held off (the sea, the bike path's sand, the unbuilt districts). */
export function veniceNoGo(): BlockPiece[] {
  const V = VENICE_RECT, a = v1Area(), S = SEAM;
  return [
    block('city.nogo.venice.w', V.minX, a.minX, V.minZ, V.maxZ, NOGO_H),
    block('city.nogo.venice.n', a.minX, V.maxX, V.minZ, a.minZ, NOGO_H),
    block('city.nogo.venice.s', a.minX, V.maxX, a.maxZ, V.maxZ, NOGO_H),
    block('city.nogo.venice.ne', a.maxX, V.maxX, a.minZ, S.minZ, NOGO_H),
    block('city.nogo.venice.se', a.maxX, V.maxX, S.maxZ, a.maxZ, NOGO_H),
  ];
}

/** Every city solid: the buildings (not their open parts: canopies, jibs, lamp banks), tree trunks, lamp posts, the edges.
 *  lane/city-c2: with C2's switches, the doors' lots (DOORS_OFF = C1's city). */
export function citySolids(doors: DoorsOn = DOORS_OFF): BlockPiece[] {
  const out: BlockPiece[] = [];
  for (const p of cityPieces(doors)) {
    for (const b of p.buildings) if (!b.open) out.push(block(b.id, b.minX, b.maxX, b.minZ, b.maxZ, b.h, b.y0 ?? 0));
    for (const [i, s] of p.props.entries()) {
      const half = s.kind === 'lamp' ? 0.15 : 0.35;
      out.push(block(`city.${p.k}.${p.r}.prop.${i}`, s.x - half, s.x + half, s.z - half, s.z + half, s.kind === 'lamp' ? 6 : 4));
    }
  }
  for (const b of squareFurniture()) out.push(block(b.id, b.minX, b.maxX, b.minZ, b.maxZ, b.h));
  for (const d of CITY_DISTRICTS) if (!d.walkable) for (const [k, r] of d.cells) {
    const q = pieceRect(k, r);
    out.push(block(`city.nogo.${d.id}.${k}.${r}`, q.minX, q.maxX, q.minZ, q.maxZ, NOGO_H));
  }
  return out;
}

/** A bucket index of pieces by 64 m city piece (a piece spanning several buckets is in each). */
export class PieceIndex {
  private readonly buckets: GroundPiece[][];
  constructor(pieces: readonly GroundPiece[]) {
    this.buckets = Array.from({ length: CITY_COLS * CITY_ROWS }, () => []);
    for (const p of pieces) this.add(p);
  }
  private col(x: number): number { return Math.max(0, Math.min(CITY_COLS - 1, Math.floor((x - CITY_MIN_X) / PIECE_M))); }
  private row(z: number): number { return Math.max(0, Math.min(CITY_ROWS - 1, Math.floor((z - CITY_MIN_Z) / PIECE_M))); }
  add(p: GroundPiece): void {
    for (let r = this.row(p.minZ); r <= this.row(p.maxZ); r++) for (let k = this.col(p.minX); k <= this.col(p.maxX); k++) this.buckets[r * CITY_COLS + k].push(p);
  }
  /** The highest piece under (x, z), or null. */
  groundY(x: number, z: number): number | null {
    let best: number | null = null;
    for (const p of this.buckets[this.row(z) * CITY_COLS + this.col(x)]) {
      const y = pieceY(p, x, z);
      if (y !== null && (best === null || y > best)) best = y;
    }
    return best;
  }
  /** No live block between a and b (the buckets the segment's box touches). */
  clear(a: Vec3, b: Vec3): boolean {
    const r0 = this.row(Math.min(a.z, b.z)), r1 = this.row(Math.max(a.z, b.z)), k0 = this.col(Math.min(a.x, b.x)), k1 = this.col(Math.max(a.x, b.x));
    for (let r = r0; r <= r1; r++) for (let k = k0; k <= k1; k++) {
      for (const p of this.buckets[r * CITY_COLS + k]) if (p.kind === 'block' && !p.off && segmentHitsBlock(a, b, p)) return false;
    }
    return true;
  }
  /** Pieces in the bucket under (x, z) (the probes' stuck check). */
  at(x: number, z: number): readonly GroundPiece[] { return this.buckets[this.row(z) * CITY_COLS + this.col(x)]; }
}

const inRect = (x: number, z: number, r: Rect): boolean => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

export interface CityWorld extends HubWorld { index: PieceIndex }

/**
 * The city round Venice's world. `venice` is buildHubWorld()'s (its `pieces` array is kept by reference: Venice's solids and
 * palms pushed into it later are still the ground in the park). Returns a HubWorld whose source is the city's.
 */
export function wrapCityWorld(venice: HubWorld, doors: DoorsOn = DOORS_OFF): CityWorld {
  // Venice's east rim opens on the seam street (the no-go blocks hold the rest of that side)
  for (const p of venice.pieces) if (p.id === 'venice.rim.e') p.off = true;
  const index = new PieceIndex([flat('city.floor', CITY_RECT.minX, CITY_RECT.maxX, CITY_RECT.minZ, CITY_RECT.maxZ, 0), ...veniceNoGo(), ...citySolids(doors)]);
  const park = v1Area();
  const vp = venice.pieces;
  const groundY = (x: number, z: number): number | null => {
    const c = index.groundY(x, z);
    if (!inRect(x, z, park)) return c;
    let best = c;
    for (const p of vp) { const y = pieceY(p, x, z); if (y !== null && (best === null || y > best)) best = y; }
    return best;
  };
  const clear = (a: Vec3, b: Vec3): boolean => {
    if (!index.clear(a, b)) return false;
    if (!inRect(a.x, a.z, park) && !inRect(b.x, b.z, park)) return true;
    for (const p of vp) if (p.kind === 'block' && !p.off && segmentHitsBlock(a, b, p)) return false;
    return true;
  };
  const source: WorldSource = {
    groundY, clear,
    // lane/travel: the no-go blocks (the sea, the bluffs, the hills) are flown over and never stood on; read only by a body with `flow`
    edge: (x, z) => index.at(x, z).some((p) => p.id.startsWith('city.nogo.') && pieceY(p, x, z) !== null),
    rails: venice.source.rails,
    walls: venice.source.walls,
    bounds: { minX: CITY_RECT.minX, maxX: CITY_RECT.maxX, minZ: CITY_RECT.minZ, maxZ: CITY_RECT.maxZ },
  };
  return { pieces: venice.pieces, area: { ...CITY_RECT }, spawn: venice.spawn, source, index };
}

/** Is (x, z) somewhere a player can stand (on the floor, not inside a solid, inside the city)? The saved position's check. */
export function standable(world: Pick<CityWorld, 'source'>, x: number, z: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !inRect(x, z, CITY_RECT)) return false;
  const y = world.source.groundY(x, z);
  return y !== null && y < 0.46;
}
