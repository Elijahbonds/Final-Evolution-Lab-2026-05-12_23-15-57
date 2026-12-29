/**
 * ONE WORLD (lane/world-integrate, knob world.one; docs/WORLD-ONE.md). The switch that makes the open world's parts act as one: the city with
 * Venice's park, the Coast, the Sanctuary's island, the homes and the city street, travel, and magic that changes the ground.
 *
 * At 1 it counts each of these as on, wherever it is asked (each keeps its own switch and its own default):
 *   world.seams                  no page and no loading line between the places
 *   homes.on, .city, .doors, .coast   your home, the street, the walk-in rooms, the home on the Coast
 *   world.showMoves              strikes, guard and spells on the same buttons in every place
 *   world.changeSoft (computers), world.changeReact, world.changeStory   what your magic leaves behind
 *   travel.coastStrip            the plane's strip on the Coast, flown to from Skyfield and back (needs travel.plane, on as shipped)
 * and it mounts what only exists between them: magic, the home and a sparring ring on the Coast you flew to, one set of spells handed back
 * when you leave, and one memory budget over every place that stands.
 *
 * Not included, each still its own: world.restore (the owner keeps it off), world.changeShared (needs the party server), travel.whistle, travel.poses.
 * At 0 nothing here is asked, loaded or drawn. No import but the knob: every small switch file may read it.
 */
import { feel } from '@/lib/feel-panel/feel';

export const WORLD_ONE = 0;
export const oneWorldOn = (): boolean => feel('world.one', WORLD_ONE) >= 0.5;
