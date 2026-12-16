/**
 * lane/city-c2 (2026-12-15): whether the city's doors that wait on the story are drawn drained, through env-restore's life level
 * (lib/worldLife: `world.lifeOn` and the story's flags, read-only; never forked). Off (`world.lifeOn` 0, shipped) every door is alive:
 * today's look. On, a door whose `unlock` flag is unset is drained (the Lantern Gym, until Chapter 2) — and still opens every game on
 * its card (owner pick 3). Core places are never drained (owner 2026-12-15: "No to the drained question"); no door here is one.
 */
import { lifeFromFlags, lifeSwitches, type StoryProgressView } from '@/lib/worldLife/level';
import { readDeviceStory } from '@/lib/worldLife/worlds';
import { CITY_DOORS, type DoorsOn } from './cityDoors';
import { artsDrained } from './cityArts';   // lane/city-c4a: the arts places that wait on a chapter
import { sportsDrained } from './citySports';   // lane/city-c5: the sports places that wait on a chapter
import { edgesDrained } from './cityEdges';   // lane/city-c6: the edges' places and grids that wait on Chapter 3

/** Pure: drained under these switches and this story — the switch on, and a waiting door's flag unset (a story never started reads
 *  as today's look, lifeFromFlags' rule). */
export function doorsDrained(on: boolean, story: StoryProgressView | null | undefined): boolean {
  if (!on) return false;
  return CITY_DOORS.some((d) => !!d.drained && !!d.unlock && lifeFromFlags([d.unlock], story) < 1);
}

/** The city's switches with the life level read on this device (the mode's world, its view and the stage's card all read this). */
export function cityDoorsLive(o: DoorsOn): DoorsOn {
  let drained = false, arts: string[] = [], sports: string[] = [], edges: string[] = [];
  try {
    drained = doorsDrained(lifeSwitches().on, readDeviceStory());
    // lane/city-c4a: each arts place by its own flag (Chapter 1 or 2), the same rule
    if (o.arts) { const story = readDeviceStory(); arts = artsDrained(lifeSwitches().on, (f) => lifeFromFlags([f], story) < 1); }
    if (o.sports) { const story = readDeviceStory(); sports = sportsDrained(lifeSwitches().on, (f) => lifeFromFlags([f], story) < 1); }   // lane/city-c5
    if (o.edges) { const story = readDeviceStory(); edges = edgesDrained(lifeSwitches().on, (f) => lifeFromFlags([f], story) < 1); }   // lane/city-c6
  } catch { drained = false; arts = []; sports = []; edges = []; }
  return { ...o, drained, ...(o.arts ? { artsDrained: arts } : {}), ...(o.sports ? { sportsDrained: sports } : {}), ...(o.edges ? { edgesDrained: edges } : {}) };   // lane/city-c6: edges
}
