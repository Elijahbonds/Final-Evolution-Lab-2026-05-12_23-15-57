/**
 * EVERY PLACE YOU CAN FLY OR SAIL TO (lane/travel, world.seams step 4): the city and the Coast (./crossings) and the Sanctuary, an island in the sea west
 * of the Coast. Its own table, so the first two stay as they are; only the one-scene world uses it. assumption: west of the Coast, a first cut.
 */
import { SANCTUARY_HREF } from '@/lib/sanctuary/door';
import { PLACES, type Place, type PlaceId, type Places } from './crossings';

export type WorldPlace = PlaceId | 'sanctuary';
/** Half the island's water, each way (m): 200 m of sea between the cloud and the beach. [TUNE] */
export const ISLE_HALF = 260;

/** The places as they are today: without the garden's door, the city and the Coast. */
export function openPlaces(garden: boolean): Places<WorldPlace> {
  if (garden) return WORLD;
  return { city: WORLD.city, coast: { ...WORLD.coast, exits: WORLD.coast.exits.filter((e) => e.to !== 'sanctuary') } } as unknown as Places<WorldPlace>;
}

export const WORLD: Record<WorldPlace, Place<WorldPlace>> = {
  city: PLACES.city,
  coast: { ...PLACES.coast, exits: [...PLACES.coast.exits, { side: 'w', to: 'sanctuary', into: 'e', span: [-150, 150] }] },
  sanctuary: {
    id: 'sanctuary', name: 'The Sanctuary', route: SANCTUARY_HREF, rect: { minX: -ISLE_HALF, maxX: ISLE_HALF, minZ: -ISLE_HALF, maxZ: ISLE_HALF }, air: PLACES.coast.air,
    exits: [{ side: 'e', to: 'coast', into: 'w', span: [-120, 120] }],
  },
};
