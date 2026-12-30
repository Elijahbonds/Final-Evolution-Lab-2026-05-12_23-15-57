/**
 * WHERE PEOPLE LIVE (lane/world-change, world.changeSoft; docs/WORLD-CHANGE-PLAN.md §2): Lanternside and Venice take only soft marks that mend
 * in seconds: flowers, frost, a puddle, chalk, a breath of wind. Never a hole, a wall, a burn or anything broken (table.ts SOFT_OF).
 *
 * ONLY OPEN, LEVEL STREET. A mark lies where the ground is level all round it and at the street's own height: so never on a roof, a kerb,
 * a bench, a stall, a wall or a person's step, and never inside a room. Pure.
 */
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import type { ChangePlace } from '../cast';

/** The street is at 0 in both places (cityWorld city.floor, hubWorld venice.floor); level = within this of it (m), all round this far out. */
export const STREET = { y: 0, level: 0.06, ring: 1.6 } as const;
const ROUND = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)] as const);

export function softPlace(source: Pick<WorldSource, 'groundY'>, o: { indoors: () => boolean }): ChangePlace {
  const street = (x: number, z: number): boolean => { const y = source.groundY(x, z); return y !== null && Math.abs(y - STREET.y) <= STREET.level; };
  return {
    get cls() { return o.indoors() ? 'still' as const : 'soft' as const; },
    seaY: -Infinity,   // the sea there is behind the rim: no ice paths
    terrainY: (x, z) => source.groundY(x, z) ?? STREET.y, surfaceY: (x, z) => source.groundY(x, z) ?? STREET.y,
    materialAt: () => 'ground',
    deckAt: (x, z) => !street(x, z) || ROUND.some(([u, v]) => !street(x + u * STREET.ring, z + v * STREET.ring)),
    propDist: () => 0, someoneAt: () => true,
  };
}
