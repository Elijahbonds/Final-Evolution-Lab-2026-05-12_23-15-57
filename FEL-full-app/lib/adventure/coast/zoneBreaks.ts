/**
 * WHAT BREAKS ON THE COAST (lane/world-change, slice 4, world.breaks): the palms, bushes and rocks that stand there already, and two new
 * things: crates (breaking one gives back energy) and an old ring of stones on Palm Key, whole until a slam opens it, with a spring of
 * energy inside. Pure. The crates and the ring stand only with the switch on. Every number and place [TUNE].
 */
import type { Thing, ThingKind } from '@/lib/adventure/change/breaks';
import { ISLANDS, deckAt, mainlandShoreX, terrainY, zoneProps, type PropPlace } from './zoneLayout';
import { ALL_SPOTS, buildingTopAt } from './zoneTown';

/** world.breaks: 1 = things on the Coast break, burn and grow back (needs world.change); 0 = they stand as before. */
export const WORLD_BREAKS = 1;
/** The ring's roof: a slab over it, so a hop onto the wall is not a way in. */
export const ROOF_ID = 'ruinroof', ROOF_HALF = 3.3, ROOF_H = 0.5;
export const CRATE_M = 1.1, RUIN_H = 3.4, RUIN_HALF = 0.72, RUIN_R = 3.9, RUIN_N = 16;
/** Energy a crate gives back, and the ring's heart. */
export const CRATE_ENERGY = 25;
const palm = ISLANDS[0];
export const RUIN_AT: readonly [x: number, z: number] = [palm.at[0] - 14, palm.at[1] + 12];

const kindOfModel = (m: string): ThingKind => (m.startsWith('rock') ? 'rock' : m === 'bush' ? 'bush' : 'palm');
export const propId = (p: Pick<PropPlace, 'x' | 'z'>): string => `p${p.x.toFixed(2)},${p.z.toFixed(2)}`;
export function propThing(p: PropPlace): Thing {
  const kind = kindOfModel(p.model);
  return { id: propId(p), kind, x: p.x, y: p.y, z: p.z, r: kind === 'palm' ? 0.6 : kind === 'bush' ? 1.1 : 0.45 * p.scale, h: kind === 'palm' ? p.scale * 1.3 : kind === 'bush' ? 1.3 : p.scale * 0.6, half: 0 };
}

const clearOf = (x: number, z: number, r: number): boolean => !deckAt(x, z) && buildingTopAt(x, z) === null && terrainY(x, z) > 0.25
  && !ALL_SPOTS.some((s) => Math.hypot(x - s.at[0], z - s.at[1]) < s.radius + r) && !zoneProps().some((p) => Math.hypot(x - p.x, z - p.z) < r + 0.8);

/** Three piles on the beach and one on Palm Key: a crate, its neighbour. */
export function coastCrates(): Thing[] {
  const out: Thing[] = [];
  const pile = (cx: number, cz: number): void => { for (const [dx, dz] of [[0, 0], [1.25, 0.2], [0.5, 1.3]]) { const x = cx + dx, z = cz + dz; if (clearOf(x, z, 0.8)) out.push({ id: `crate${out.length}`, kind: 'crate', x, y: terrainY(x, z), z, r: 0.75, h: CRATE_M, half: CRATE_M / 2 }); } };
  pile(mainlandShoreX(44) + 20, 44); pile(mainlandShoreX(84) + 18, 84); pile(mainlandShoreX(-60) + 16, -60); pile(palm.at[0] + 20, palm.at[1] + 12);
  return out;
}
/** The ring: blocks shoulder to shoulder, too high to jump. It stands on nothing else's place. */
export function coastRuin(): Thing[] {
  const walls: Thing[] = Array.from({ length: RUIN_N }, (_, k) => {
    const a = (k / RUIN_N) * Math.PI * 2, x = RUIN_AT[0] + Math.cos(a) * RUIN_R, z = RUIN_AT[1] + Math.sin(a) * RUIN_R;
    return { id: `ruin${k}`, kind: 'ruin' as const, x, y: terrainY(x, z) - 0.3, z, r: 0.85, h: RUIN_H + 0.3, half: RUIN_HALF, group: 'ring' };
  });
  const top = Math.max(...walls.map((w) => w.y + w.h));
  for (const w of walls) w.h = top - w.y;   // the hill slopes; the wall's top does not
  // a slam against the wall or on the roof brings it all down to stumps: between tall walls the camera had no room (seen on film)
  return [...walls, { id: ROOF_ID, kind: 'ruin', x: RUIN_AT[0], y: top - 0.05, z: RUIN_AT[1], r: 2.9, h: ROOF_H, half: ROOF_HALF, group: 'ring' }];
}
export const inRing = (x: number, z: number): boolean => Math.hypot(x - RUIN_AT[0], z - RUIN_AT[1]) < RUIN_R - 1;
/** A prop that would stand in the ring or its wall is not drawn with the switch on. */
export const inRuinWay = (p: Pick<PropPlace, 'x' | 'z'>): boolean => Math.hypot(p.x - RUIN_AT[0], p.z - RUIN_AT[1]) < RUIN_R + 1.6;

export function coastThings(extra: readonly PropPlace[] = []): Thing[] {
  return [...[...zoneProps(), ...extra].filter((p) => !inRuinWay(p)).map(propThing), ...coastCrates(), ...coastRuin()];
}
