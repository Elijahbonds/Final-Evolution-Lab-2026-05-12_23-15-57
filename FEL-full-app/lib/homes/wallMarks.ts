/** HOMES AND BUILDINGS: what the city has already put on its walls (lane/homes-cities): every door, stand and sign, so the street's clothes
 *  (blockDress.ts) leave those walls' lower parts alone. Pure. */
import { cityDarkArches, darkArchBoxes } from '@/lib/adventure/city/cityArches';
import { artsDoorBoxes, cityArtsDoors } from '@/lib/adventure/city/cityArts';
import { cityEdgesDoors, edgesDoorBoxes } from '@/lib/adventure/city/cityEdges';
import { cityLifeDoors, lifeDoorBoxes } from '@/lib/adventure/city/cityLifePlaces';
import { cityServiceDoors, serviceDoorBoxes } from '@/lib/adventure/city/cityServices';
import { citySportsDoors, sportsDoorBoxes } from '@/lib/adventure/city/citySports';
import { cityStormDoors } from '@/lib/adventure/city/cityStormside';
import type { DoorsOn } from '@/lib/adventure/city/cityDoors';
import type { Mark } from './blockDress';

export function wallMarks(o: DoorsOn): Mark[] {
  return [
    ...darkArchBoxes(cityDarkArches(o)), ...serviceDoorBoxes(cityServiceDoors(o)), ...artsDoorBoxes(cityArtsDoors(o)), ...sportsDoorBoxes(citySportsDoors(o)), ...edgesDoorBoxes(cityEdgesDoors(o)), ...lifeDoorBoxes(cityLifeDoors(o)),
    ...cityStormDoors(o).filter((d) => d.onWall).map((d) => ({ minX: d.x - 1.5, maxX: d.x + 1.5, minZ: d.z - 0.1, maxZ: d.z + 0.1 })),
  ];
}
