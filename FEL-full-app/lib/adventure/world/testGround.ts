// lane/travel: the city's real ground for tests (its buildings are its ground).
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
let world: ReturnType<typeof wrapCityWorld> | null = null;
export function cityGroundY(x: number, z: number): number {
  if (!world) { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); world = wrapCityWorld(v); }
  return world.source.groundY(x, z) ?? -99;
}
