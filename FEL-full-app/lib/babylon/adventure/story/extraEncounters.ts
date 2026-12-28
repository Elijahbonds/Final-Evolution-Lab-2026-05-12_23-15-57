/**
 * Encounters a story add-on brings with it (quality pass 24: Chapter 3's scaffold and the side stories). A story world's own encounters
 * are written in its world file with raw positions. An add-on does not own a world file, so it names an EXISTING place and offsets its
 * foes from it:
 *
 *   { "id": "ch3.grey1", "worldId": "w2", "at": "w2.court", "foes": [{ "id": "...", "def": "drizzle", "dx": -5, "dz": 10 }] }
 *
 * `withExtraEncounters` returns the worlds with those encounters added (copies: a world's own object and its own encounter list are
 * never written), so the story runtime spawns and clears them exactly as it does a world's own (world/story/runtime.ts). With no
 * extras it returns the very array it was given. An extra that names a missing world or spawn throws: the data moved under it.
 * The foes are existing bestiary keys only (world/ch1/bestiary.ts STORY_BESTIARY, STORY_BOSSES): an add-on brings no new body.
 * Pure: no Babylon.
 */

import type { EncounterSpec, StoryWorldSpec } from '../world/story/spec';

export interface ExtraFoe { id: string; def: string; dx: number; dz: number; dy?: number; fly?: boolean }
export interface ExtraEncounter {
  id: string;
  worldId: string;
  /** The spawn of that world the foes are placed round. */
  at: string;
  foes: ExtraFoe[];
  boss?: { id: string; def: string; dx: number; dz: number };
}

/** One extra as the runtime's own encounter shape, placed round its spawn. Null when the world has no such spawn. */
export function resolveExtra(x: ExtraEncounter, world: StoryWorldSpec): EncounterSpec | null {
  const s = world.spawns[x.at];
  if (!s) return null;
  const at = (dx: number, dy: number, dz: number) => ({ x: s.pos.x + dx, y: s.pos.y + dy, z: s.pos.z + dz });
  return {
    id: x.id,
    monsters: x.foes.map((f) => ({ id: f.id, def: f.def, pos: at(f.dx, f.dy ?? 0, f.dz), ...(f.fly ? { fly: true } : {}) })),
    ...(x.boss ? { boss: { id: x.boss.id, def: x.boss.def, pos: at(x.boss.dx, 0, x.boss.dz) } } : {}),
  };
}

/** The worlds with the extras added. An extra whose world is not in the list is skipped (its add-on cannot be played on this map:
 *  the caller checks that, story/sideStories.ts `sidePlayable`); one whose spawn is missing throws. */
export function withExtraEncounters(worlds: StoryWorldSpec[], extras: readonly ExtraEncounter[]): StoryWorldSpec[] {
  if (!extras.length) return worlds;
  return worlds.map((w) => {
    const mine = extras.filter((x) => x.worldId === w.id);
    if (!mine.length) return w;
    const add = mine.map((x) => {
      const e = resolveExtra(x, w);
      if (!e) throw new Error(`extra encounter ${x.id}: world ${w.id} has no spawn ${x.at}`);
      return e;
    });
    return { ...w, encounters: [...w.encounters, ...add] };
  });
}
