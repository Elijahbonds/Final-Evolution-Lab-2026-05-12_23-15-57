/**
 * ONE HOST, ANOTHER GROUND (lane/travel, world.seams): the ground the sim stands on, changed while it runs. The host keeps the source it was built
 * with, so that source hands every question on to the place you are in. Neither the city nor the Coast has rails or walls to run on. Pure.
 */
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';

export interface TwoGrounds { source: WorldSource; /** null: back to the ground it was made with */ use(other: WorldSource | null): void }
export function twoGrounds(home: WorldSource): TwoGrounds {
  let now = home;
  return {
    use(other) { now = other ?? home; },
    source: {
      rails: home.rails, walls: home.walls,
      groundY: (x, z) => now.groundY(x, z),
      clear: (a, b) => now.clear(a, b),
      edge: (x, z) => now.edge?.(x, z) ?? false,
      // lane/world-integrate: stone between two bodies, and a walk round it, are the place's you are in; and on another place's ground the city's soft
      // marks rest, as they do in a room
      walled: (a, b) => now.walled?.(a, b) ?? false,
      roundStone: (self, move, target) => now.roundStone?.(self, move, target),
      indoors: () => now !== home || (home.indoors?.() ?? false),
      get bounds() { return now.bounds; },
    },
  };
}
