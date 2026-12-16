/**
 * LANTERNSIDE, PHASE 7 — drained → restored: which place is drained now, the grey grade round it, the square's fountain
 * (lane/city-c7; docs/WORLD-LOCATIONS-SPEC.md §2.6, §6 phase 7; the switches and the story table are cityRestoreLinks.ts).
 *
 * REUSES env-restore, never forks it (lib/worldLife): a place's life is `lifeFromFlags(its flags, the save's story)` — read-only, a
 * story never started is today's look, `world.lifeOn` 0 (shipped) is today's look — and, under `city.restore`, 1 once your play
 * relit it (cityRestoreLinks.readRelit). The look is env-restore's mount through the seam it left for this phase,
 * `HubExtension.life` (VeniceHubMode): `cityLifeSpec` hands the mount
 *   level()   the life of the drained place you stand by (0), else Venice's own level (1: Venice is core);
 *   weight()  how much of the frame that place fills: 1 inside it, fading to 0 DRAIN_FADE_M past it; and 0 by any core place
 *             (owner 2026-12-15, "No to the drained question": the square, the gate ring, the Map Stone, home, the Garden Gate,
 *             every real-service door are never drained, so the grade lifts within CORE_CLEAR_M of their rings);
 *   groups    none of Venice's people (Venice is core: a drained Stormside never thins Venice's gulls), unless `world.coreByStory`
 *             is on, when Venice's own spec stands as env-restore left it;
 *   glows     the city's lamp heads (`city_prop_mat`), at a quarter where drained (env-restore's lamps the grey put out);
 *   bed       Venice's bed (the hub's sound): quieter where drained ("no music").
 * So the grade is per place: the drained First Court greys the frame round it, and the Garden Gate beside it is never grey.
 * Nothing is added on a phone for the grey state: the grade is uniforms, and a drained place's own pieces are fewer than its
 * restored ones (cityStormside.test).
 *
 *   ?city.life=<0..1>  a preview for one load (the evidence strips): every story place at that level, whatever the switches and
 *                      the save say. `?world.life=` (env-restore's) still greys every world, the city's core included.
 *
 * Pure apart from the URL and the device's storage it reads (both in try/catch).
 */

import { lifeFromFlags, lifeSwitches, urlNumber, type StoryProgressView } from '@/lib/worldLife/level';
import type { LifeGroup, WorldLifeSpec } from '@/lib/worldLife/mount';
import { CH01_DONE, STORY_PLACES, cityRestoreOn, isStoryPlace, readRelit } from './cityRestoreLinks';
import { CITY_DOORS, doorDrained, type DoorsOn } from './cityDoors';
import { cityArtsDoors } from './cityArts';
import { citySportsDoors } from './citySports';   // lane/city-c5's places, drained by the same rule
import { cityEdgesDoors } from './cityEdges';   // lane/city-c6's places and start grids, the same
import { BLOCK_COURT, FIRST_COURT, SCHOOL_YARD, cityStormDoors, type StormKind } from './cityStormside';

/** A drained place greys the frame fully within its own reach, fading to nothing this far past it (m). [TUNE] first cut */
export const DRAIN_FADE_M = 18;
/** The grade lifts by a core place: none within CORE_CLEAR_M of its ring, all of it CORE_FADE_M further on (m). [TUNE] first cut */
export const CORE_CLEAR_M = 6;
export const CORE_FADE_M = 8;
/** The city's lamp heads and trunks (cityView propMaster's material): dimmed where drained. */
export const CITY_GLOWS = /^city_prop_mat$/;

export interface RestoreRule {
  /** `city.restore` on. */
  restore: boolean;
  /** `world.lifeOn` on (or `?world.lifeOn=1`). */
  lifeOn: boolean;
  /** `?city.life=` for this load, or null. */
  preview: number | null;
  story: StoryProgressView | null;
  relit: ReadonlySet<string>;
}

/** `?city.life=<0..1>`, or null. */
export function cityLifePreview(search?: string): number | null {
  const v = urlNumber('city.life', search);
  return v === null ? null : Math.max(0, Math.min(1, v));
}

/** The rule on this device (the switches, the preview, the story read-only, the places relit by play). */
export function restoreRule(story: StoryProgressView | null, search?: string): RestoreRule {
  let restore = false, lifeOn = false, preview: number | null = null, relit: ReadonlySet<string> = new Set();
  try { restore = cityRestoreOn(); lifeOn = lifeSwitches().on; preview = cityLifePreview(search); relit = restore ? readRelit() : new Set(); } catch { /* today */ }
  return { restore, lifeOn, preview, story, relit };
}

/** Whether the drained / restored look is drawn at all this load (else: today's city, with C2's and C4a's own `world.lifeOn` rule). */
export const restoreDrawn = (r: Pick<RestoreRule, 'restore' | 'lifeOn' | 'preview'>): boolean => r.preview !== null || (r.restore && r.lifeOn);

/**
 * Pure: a place's life (1 = alive). Not a story place: 1 (core). The preview: its level. `world.lifeOn` off: 1 (today). Relit by your
 * play (`city.restore` on): 1. Else env-restore's rule on its flags (any one set relights it; a story never started is 1).
 * With `city.restore` off this is exactly C2's and C4a's rule: `world.lifeOn` and the flag.
 */
export function placeLife(id: string, r: RestoreRule, flags: readonly string[] | undefined = STORY_PLACES[id]?.flags): number {
  if (!flags?.length) return 1;
  if (r.preview !== null) return r.preview;
  if (!r.lifeOn) return 1;
  if (r.restore && r.relit.has(id)) return 1;
  return Math.max(...flags.map((f) => lifeFromFlags([f], r.story)));
}
export const placeDrained = (id: string, r: RestoreRule, flags?: readonly string[]): boolean => placeLife(id, r, flags) < 1;

/** The square's fountain (§2.6: "the square's fountain runs as light" once Chapter 1 is done). The stone is core and never changes;
 *  'today' = as C1 drew it (the switch off, or `world.lifeOn` off). */
export type FountainState = 'today' | 'dry' | 'light';
export function fountainState(r: RestoreRule): FountainState {
  if (!restoreDrawn(r)) return 'today';
  const l = r.preview !== null ? r.preview : lifeFromFlags([CH01_DONE], r.story);
  return l >= 1 ? 'light' : 'dry';
}

// ── the grey grade round a drained place ─────────────────────────────────────────────────────────────────────────────────

/** A drained place: where it stands, its reach (m: inside it the frame is fully its own) and its life. */
export interface DrainSource { id: string; x: number; z: number; r: number; life: number }

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Pure: the drain at (x, z): the strongest drained place's level and weight, lifted by the nearest core place. */
export function drainAt(sources: readonly DrainSource[], cores: ReadonlyArray<readonly [number, number]>, x: number, z: number): { level: number; weight: number; id: string | null } {
  let best: DrainSource | null = null, bw = 0;
  for (const s of sources) {
    if (s.life >= 1) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    const w = d <= s.r ? 1 : clamp01(1 - (d - s.r) / DRAIN_FADE_M);
    if (w * (1 - s.life) > bw * (1 - (best?.life ?? 1))) { best = s; bw = w; }
  }
  if (!best || bw <= 0) return { level: 1, weight: 0, id: null };
  let core = Infinity;
  for (const c of cores) core = Math.min(core, Math.hypot(c[0] - x, c[1] - z));
  const lift = clamp01((core - CORE_CLEAR_M) / CORE_FADE_M);
  return { level: best.life, weight: bw * lift, id: best.id };
}

/** A door's reach (m) round its ring: inside it the frame is the place's own. [TUNE] first cut */
export const DOOR_REACH_M = 7;
const rectSource = (R: { minX: number; maxX: number; minZ: number; maxZ: number }): { x: number; z: number; r: number } =>
  ({ x: (R.minX + R.maxX) / 2, z: (R.minZ + R.maxZ) / 2, r: Math.min(R.maxX - R.minX, R.maxZ - R.minZ) / 2 });
const STORM_COURTS: Partial<Record<StormKind, { x: number; z: number; r: number }>> = {
  firstcourt: rectSource(FIRST_COURT), schoolyard: rectSource(SCHOOL_YARD), blockcourt: rectSource(BLOCK_COURT),
};

/** Pure: the drained places under these switches (cityLife.cityDoorsLive's verdict): the Lantern Gym's door (C2), the arts doors
 *  drawn drained (C4a), the sports places drawn drained (C5), the edges' (C6), Stormside's six drawn drained — a court by its own ground, a door by its ring. `life`: theirs (0, or the
 *  `?city.life=` preview's level). */
export function cityDrainSources(o: DoorsOn, life = 0): DrainSource[] {
  const out: DrainSource[] = [];
  for (const d of CITY_DOORS) if (doorDrained(d, o)) out.push({ id: d.id, x: d.ring[0], z: d.ring[1], r: DOOR_REACH_M, life });
  for (const d of cityArtsDoors(o)) if (d.isDrained) out.push({ id: d.id, x: d.ring[0], z: d.ring[1], r: DOOR_REACH_M, life });
  for (const d of citySportsDoors(o)) if (d.isDrained) out.push({ id: d.id, x: d.ring[0], z: d.ring[1], r: DOOR_REACH_M, life });
  for (const d of cityEdgesDoors(o)) if (d.isDrained) out.push({ id: d.id, x: d.ring[0], z: d.ring[1], r: DOOR_REACH_M, life });
  for (const d of cityStormDoors(o)) if (d.isDrained) {
    const c = STORM_COURTS[d.kind];
    out.push(c ? { id: d.id, ...c, life } : { id: d.id, x: d.ring[0], z: d.ring[1], r: DOOR_REACH_M, life });
  }
  return out;
}

/** A walk-up's place id (a dark arch's spot is `dark.<place>`). */
export const placeOfSpot = (spotId: string): string => (spotId.startsWith('dark.') ? spotId.slice(5) : spotId);
/** The core places among the city's walk-ups: every spot whose place has no story gate (the doors, the services, home, the gates). */
export const coreSpots = (spots: ReadonlyArray<{ id: string; at: readonly [number, number] }>): Array<readonly [number, number]> =>
  spots.filter((s) => !isStoryPlace(placeOfSpot(s.id))).map((s) => s.at);

export interface CityLifeInput {
  /** Where the player is (null before the mode has mounted). */
  at(): { x: number; z: number } | null;
  sources: readonly DrainSource[];
  cores: ReadonlyArray<readonly [number, number]>;
}

/**
 * The city's spec for env-restore's mount (HubExtension.life), given Venice's. The drain is looked up at most every 0.5 m walked.
 * `coreByStory` on: Venice's own spec as env-restore left it (its people, its lamps), the drained places' grade on top where you stand.
 */
export function cityLifeSpec(venice: WorldLifeSpec, input: CityLifeInput, coreByStory: boolean): WorldLifeSpec {
  let last: { x: number; z: number } | null = null, cur = { level: 1, weight: 0, id: null as string | null };
  const look = (): typeof cur => {
    const p = input.at();
    if (!p) return cur;
    if (!last || Math.abs(p.x - last.x) > 0.5 || Math.abs(p.z - last.z) > 0.5) { last = { x: p.x, z: p.z }; cur = drainAt(input.sources, input.cores, p.x, p.z); }
    return cur;
  };
  const groups: LifeGroup[] = coreByStory ? [...(venice.groups ?? [])] : [];
  return {
    id: 'city',
    level: () => { const d = look(); return d.weight > 0 ? d.level : venice.level(); },
    weight: () => { const d = look(); return d.weight > 0 ? d.weight : (venice.weight ? venice.weight() : 1); },
    groups,
    glows: coreByStory && venice.glows ? new RegExp(`${venice.glows.source}|${CITY_GLOWS.source}`) : CITY_GLOWS,
    particles: venice.particles,
    bed: venice.bed,
  };
}
