/**
 * THE STORY'S WORLDS AS A PLACE MAGIC CAN CHANGE (lane/world-change; docs/WORLD-CHANGE-PLAN.md §8b). Pure.
 *
 * WHERE. The two wide floors of World 1: the field's grass beside its causeway, and the last arena, where the restless groups roam. Nowhere
 * else: the hub is home, the narrow lanes hang over a drop, World 2's streets are where people live.
 * WHEN. Between chapters only (`active`).
 * NO HOLES. The floor is one flat slab, and in the arena it is paved with an old court: a cast from the air leaves its mark and no crater.
 */
import { groundYOf } from '@/lib/babylon/adventure/world/pieces';
import { pavingOf, solidsOf } from '@/lib/babylon/adventure/world/art/stonerisePlan';
import { ROAM_CHALLENGES_DATA } from '@/lib/babylon/adventure/roam/data';
import type { StoryMap } from '@/lib/babylon/adventure/world/story/storyMap';
import type { ChangePlace } from '../cast';
import type { ChangeField, KeepOut } from '../state';

export interface OpenGround { minX: number; maxX: number; minZ: number; maxZ: number; y: number }
/** A floor this wide is open ground; this much of its edge is left alone, so nothing rises over a drop (m). [TUNE] */
export const OPEN = { wideM: 30, edgeM: 3, spawnM: 3, markerM: 6, solidM: 0.9 } as const;

/** The worlds whose wide floors may change. */
export const STORY_CHANGE_WORLDS: readonly string[] = ['w1'];

export function storyOpenGround(map: StoryMap): OpenGround[] {
  const out: OpenGround[] = [];
  for (const id of STORY_CHANGE_WORLDS) for (const p of map.worlds.get(id)?.pieces ?? []) {
    if (p.kind !== 'flat' || p.maxX - p.minX < OPEN.wideM) continue;
    const e = OPEN.edgeM; out.push({ minX: p.minX + e, maxX: p.maxX - e, minZ: p.minZ + e, maxZ: p.maxZ - e, y: p.y });
  }
  return out;
}

const box = (id: string, x: number, z: number, r: number, why: KeepOut['why']): KeepOut => ({ id, minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, why });

/** No stone on a place the story sets you down, a gate, a challenge's circle, a cover block, a column or a lantern. Marks may lie there. */
export function storyKeepOuts(map: StoryMap): KeepOut[] {
  const out: KeepOut[] = [];
  for (const w of map.worlds.values()) {
    for (const [id, s] of Object.entries(w.spawns)) out.push(box(id, s.pos.x, s.pos.z, OPEN.spawnM, 'spot'));
    for (const g of w.gates) out.push(box(g.id, g.pos.x, g.pos.z, g.radius + 2, 'spot'));
    for (const p of w.pieces) if (p.kind === 'block') out.push({ id: p.id, minX: p.minX - 1, maxX: p.maxX + 1, minZ: p.minZ - 1, maxZ: p.maxZ + 1, why: 'spot' });
    const { solids, lanterns, banners } = solidsOf(w);
    solids.forEach((s, i) => out.push(box(`${w.id}.solid.${i}`, s.x, s.z, OPEN.solidM, 'spot')));
    [...lanterns, ...banners].forEach((s, i) => out.push(box(`${w.id}.post.${i}`, s.x, s.z, 0.5, 'spot')));
  }
  for (const c of ROAM_CHALLENGES_DATA) if (map.worlds.has(c.worldId)) out.push(box(c.id, c.marker.x, c.marker.z, OPEN.markerM, 'spot'));
  return out;
}

export interface StoryPlaceOptions { /** may the ground change now (no chapter runs)? */ active: () => boolean }

export function storyPlace(map: StoryMap, field: ChangeField, o: StoryPlaceOptions): ChangePlace & { open(x: number, z: number, pad?: number): boolean } {
  const rects = storyOpenGround(map), paved = STORY_CHANGE_WORLDS.flatMap((id) => { const w = map.worlds.get(id); return w ? pavingOf(w) : []; });
  const open = (x: number, z: number, pad = 0): boolean => rects.some((r) => x >= r.minX + pad && x <= r.maxX - pad && z >= r.minZ + pad && z <= r.maxZ - pad);
  // over a drop there is no ground: a bolt there falls on and fades
  const terrainY = (x: number, z: number): number => groundYOf(map.pieces, x, z) ?? -1000;
  return {
    get cls() { return o.active() ? 'wild' as const : 'still' as const; },
    seaY: -Infinity, terrainY, open,
    surfaceY: (x, z) => { const y = terrainY(x, z); return field.over(x, z, y); },
    materialAt: (x, z) => (paved.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) ? 'rock' : 'ground'),
    deckAt: (x, z) => !open(x, z),
    propDist: () => 0,   // no holes
    someoneAt: () => false,
  };
}
