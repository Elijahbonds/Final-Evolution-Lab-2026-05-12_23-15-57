/**
 * QUALITY PASS 26: THE WORLD REGISTRY (docs/WORLDS-AND-PLANETS.md §3, §4). The list of worlds written as data (worlds/spec.ts),
 * each behind its own switch. A world is LISTED only when its switch is on AND it passes the lint (worlds/validate.ts) against the
 * worlds already on the map: a world that fails is left out, so a bad spec cannot put a player in a place they can fall out of.
 *
 * THE TRAVEL SEAM. `withRegisteredWorlds` is the one hook, called by world/story/storyMap.ts `storyWorlds()`: it returns the
 * story's worlds with each listed world added and the hub given the gate that leads to it. Everything after that is code that
 * existed before this pass and is not changed: the story map lays the worlds on one ground plane, HubGates answers which gate the
 * player stands in, and the story runtime's free-roam warp moves the party to the gate's spawn (world/story/runtime.ts). With
 * nothing listed (as it ships) the hook returns THE SAME ARRAY it was given.
 *
 * TO ADD A WORLD: write a WorldSpec, add a switch that defaults 0, add one line to WORLD_REGISTRY. Nothing else.
 * Pure: no Babylon, no DOM.
 */

import type { RoamZone } from '../roam/data';
import { HUB_ID } from '../world/hub/hub';
import type { StoryWorldSpec } from '../world/story/spec';
import { PROVING_WORLD } from './proving';
import { compileWorld, type CompiledWorld, type WorldAnchor, type WorldMood, type WorldSpec } from './spec';
import { provingOn } from './switches';
import { validateWorld } from './validate';

export interface WorldEntry {
  spec: WorldSpec;
  /** The world's own switch. Every one ships off. */
  on: () => boolean;
}

/** Every world written as data. One line per world. */
export const WORLD_REGISTRY: readonly WorldEntry[] = [
  { spec: PROVING_WORLD, on: provingOn },
];

const compiled = new WeakMap<WorldSpec, CompiledWorld>();
const compiledOf = (spec: WorldSpec): CompiledWorld => {
  let c = compiled.get(spec);
  if (!c) { c = compileWorld(spec); compiled.set(spec, c); }
  return c;
};

/** The entries whose switch is on (not yet linted). */
export const switchedOn = (entries: readonly WorldEntry[] = WORLD_REGISTRY): WorldEntry[] => entries.filter((e) => e.on());

/** `base` with the hub given `c`'s gate and `c`'s world added (copies: nothing of `base` is written). */
function join(base: readonly StoryWorldSpec[], c: CompiledWorld): StoryWorldSpec[] {
  return [...base.map((w) => (w.id === HUB_ID ? { ...w, gates: [...w.gates, c.hubGate] } : w)), c.world];
}

/**
 * The worlds that are on and pass the lint against `base` (each is linted against the map as it stands with the ones before it
 * added), and the problems of any that are on and do not.
 */
export function listWorlds(base: readonly StoryWorldSpec[], entries: readonly WorldEntry[] = WORLD_REGISTRY): { listed: CompiledWorld[]; problems: string[]; worlds: readonly StoryWorldSpec[] } {
  const listed: CompiledWorld[] = [], problems: string[] = [];
  let worlds: readonly StoryWorldSpec[] = base;
  for (const e of switchedOn(entries)) {
    const c = compiledOf(e.spec), errs = validateWorld(e.spec, { base: worlds, hubId: HUB_ID }, c);
    if (errs.length) { problems.push(...errs); continue; }
    listed.push(c);
    worlds = join(worlds, c);
  }
  return { listed, problems, worlds };
}

/** THE HOOK (see the header). The very array it was given when nothing is listed. */
export function withRegisteredWorlds(base: StoryWorldSpec[], entries: readonly WorldEntry[] = WORLD_REGISTRY): StoryWorldSpec[] {
  if (!switchedOn(entries).length) return base;
  const r = listWorlds(base, entries);
  return r.listed.length ? (r.worlds as StoryWorldSpec[]) : base;
}

const onSpec = (worldId: string, entries: readonly WorldEntry[]): WorldSpec | null => entries.find((e) => e.spec.id === worldId && e.on())?.spec ?? null;

/** A registered world's colours, for the two view files that draw every story world (null: not a registered world, or it is off). */
export function registeredMood(worldId: string, entries: readonly WorldEntry[] = WORLD_REGISTRY): WorldMood | null {
  return onSpec(worldId, entries)?.mood ?? null;
}

/** The kept ground of the registered worlds among `worldIds` (worlds/keeper.ts). */
export function registeredKeeps(worldIds: readonly string[], entries: readonly WorldEntry[] = WORLD_REGISTRY): CompiledWorld['keep'][] {
  return worldIds.flatMap((id) => { const s = onSpec(id, entries); return s ? [compiledOf(s).keep] : []; });
}

/** The roaming zones of the registered worlds among `worldIds` (pass the ids of the map's worlds, so only listed worlds answer). */
export function registeredRoamZones(worldIds: readonly string[], entries: readonly WorldEntry[] = WORLD_REGISTRY): RoamZone[] {
  return worldIds.flatMap((id) => { const s = onSpec(id, entries); return s ? compiledOf(s).zones : []; });
}

/** The side-story anchors of the registered worlds among `worldIds`. Each is also a spawn of its world on the map. */
export function registeredAnchors(worldIds: readonly string[], entries: readonly WorldEntry[] = WORLD_REGISTRY): (WorldAnchor & { worldId: string })[] {
  return worldIds.flatMap((id) => { const s = onSpec(id, entries); return s ? compiledOf(s).anchors.map((a) => ({ ...a, worldId: id })) : []; });
}
