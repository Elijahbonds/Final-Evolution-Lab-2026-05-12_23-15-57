/**
 * WORLDS COME BACK TO LIFE — the life level (lane/env-restore, 2026-12-14; the owner's pick "worlds come back to life": each planet is a
 * rung of the rise AND a world the grey drained of the game, which you bring back — docs/OWNER-DECISIONS.md 2026-12-03 "Meaning: Both",
 * docs/WORLD-LOCATIONS-SPEC.md §2.6). PURE: no Babylon, no DOM, no storage. The look it drives is in ./mount.ts, the per-world wiring
 * in ./worlds.ts.
 *
 * A world's LIFE is a number from 0 (drained: desaturated, cooler, emptier, quieter, no signs of play) to 1 (alive). 1 is TODAY'S LOOK,
 * exactly: today's tuned art is the alive end, and nothing is added at 1 — the drained end only takes away.
 *
 * WHERE IT COMES FROM: the story's EXISTING progress, read-only (`save.story`: chapterId, beatId, flags). No quest logic, story text,
 * path or trigger is read for anything else or changed. The rule, for any world a chapter plays in (`chapter.worldId`):
 *   - a chapter in that world IN PROGRESS (save.story.chapterId, its `chapter.<id>.done` flag unset): the share of its fights and
 *     bosses already won (the beats before the current one) — you land on a grey world and each camp you clear brings a share back;
 *   - otherwise (the chapter finished, or never started, or no save at all, or a flag this code does not know): 1, today's look.
 * So a missing flag is today's look, and an existing save file reads the same as before: only a save that is positively mid-chapter
 * in that world is drained. Chapter 1 plays in World 1 (Stonerise, `w1`): its four wins (camp 1, Stonebanner, camp 2, the Stillwarden)
 * relight it a quarter each.
 *
 * THE CORE PLACES. Venice and the Sanctuary are "core: never drained" in docs/WORLD-LOCATIONS-SPEC.md (Venice "is the shipped home ground;
 * it is never greyed"; the Garden Gate "core (open from day one)"). The lane brief asks for both to be covered; the two are reconciled
 * behind `world.coreByStory`: 0 (shipped) = they stay alive (life 1) whatever the story says — the spec — and their wiring is complete
 * for the planets' themed versions (Tidemere's beach courts, the themed gardens) and for previews; 1 = they follow Chapter 1 as Stonerise
 * does, never below CORE_FLOOR. That choice is the owner's (flagged in the lane report).
 *
 * OTHER WORLDS (the hook; Lanternside's phase C7 reuses it): `lifeFromStory(worldId, story)` for a world a chapter plays in, and
 * `lifeFromFlags(flags, story)` for a place relit by named flags (WORLD-LOCATIONS-SPEC §2.6's table: `chapter.ch01.done`, `ch02.b04`…):
 * the share of the flags set, and 1 while the story has never been started (a save with no story is today's look).
 *
 * Every switch is a feel knob (group "World · life"); `world.lifeOn` 0 (shipped) = every world exactly as today. `?world.life=<0..1>`
 * forces a level on every world for one load (a preview, the evidence strips), whatever the switch says.
 */

import { CHAPTER_FILES, STORY_INDEX, storyChapters } from '@/lib/babylon/adventure/story/data';
import type { StoryChapter, StoryIndex } from '@/lib/babylon/adventure/story/format';
import { chapterDoneFlag } from '@/lib/babylon/adventure/story/flags';
import { feel } from '@/lib/feel-panel/feel';

/** world.lifeOn: 1 = the story's progress drives each world's life level; 0 = every world exactly as today (shipped). */
export const WORLD_LIFE_ON = 0;
/** world.coreByStory: 1 = Venice and the Sanctuary follow Chapter 1's progress too; 0 = they stay alive, as the city spec says (shipped). */
export const WORLD_CORE_BY_STORY = 0;
/** world.drainSaturation: how much colour the drained end takes from the grade (ColorCurves global saturation points, of 100). */
export const WORLD_DRAIN_SATURATION = 42;
/** world.drainCool: how far the drained end's light, haze and shadows lean cool and grey (0 = none, 1 = all the way). */
export const WORLD_DRAIN_COOL = 0.6;
/** world.drainPeople: the share of people, creatures and wildlife the drained end keeps (1 = all of them). */
export const WORLD_DRAIN_PEOPLE = 0.25;
/** world.drainSound: the ambient bed's level at the drained end (× today's), where the world has a bed. */
export const WORLD_DRAIN_SOUND = 0.55;
/** world.lifeEaseSec: seconds a change in the life level takes to show (a camp cleared, the colour floods back). */
export const WORLD_LIFE_EASE_SEC = 3;

/** A core place (Venice, the Sanctuary) following the story never greys below this. `assumption:` the home ground half-greys at most. */
export const CORE_FLOOR = 0.35;
/** The life level at or above which a world is drawn exactly as today (every write handed back). */
export const ALIVE = 0.999;

/** What the life level reads of the save: `save.story`'s three progress fields. Anything else in the save is never read. */
export interface StoryProgressView {
  chapterId: string | null;
  beatId: string | null;
  flags: Readonly<Record<string, unknown>>;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const isWin = (kind: string): boolean => kind === 'fight' || kind === 'boss';

/** A story that has never been started: no chapter in progress and no chapter finished. */
export function storyUnstarted(story: StoryProgressView | null | undefined, ix: StoryIndex = STORY_INDEX): boolean {
  if (!story) return true;
  if (story.chapterId) return false;
  return !ix.chapters.some((c) => story.flags?.[chapterDoneFlag(c.id)] === true);
}

/**
 * Pure: a chapter's share won so far — the fights and bosses before the current beat, of all of them. null when this chapter is not
 * the one in progress (then it says nothing about the world). A beat id the chapter does not have reads as its start (0), the way the
 * session resumes an unknown beat. A chapter with no fights reads 0 until it is done.
 */
export function chapterLife(chapter: StoryChapter, story: StoryProgressView | null | undefined): number | null {
  if (!story || story.chapterId !== chapter.id || story.flags?.[chapterDoneFlag(chapter.id)] === true) return null;
  const wins = chapter.beats.filter((b) => isWin(b.kind)).length;
  if (wins === 0) return 0;
  const at = story.beatId ? chapter.beats.findIndex((b) => b.id === story.beatId) : 0;
  const before = at > 0 ? chapter.beats.slice(0, at).filter((b) => isWin(b.kind)).length : 0;
  return clamp01(before / wins);
}

/** Pure: the life of a world a chapter plays in (`worldId`, the story's ids: 'w1' = Stonerise). 1 unless a chapter there is in progress. */
export function lifeFromStory(worldId: string, story: StoryProgressView | null | undefined, ix: StoryIndex = STORY_INDEX, files: Readonly<Record<string, StoryChapter>> = CHAPTER_FILES): number {
  for (const c of storyChapters(ix, files)) {
    if (c.worldId !== worldId) continue;
    const l = chapterLife(c, story);
    if (l !== null) return l;
  }
  return 1;
}

/**
 * Pure, the hook for a place relit by named flags (the city's districts, a planet's places): the share of `flags` set (=== true, or a
 * truthy number or string), 1 while the story was never started (a save with no story is today's look) and 1 for an empty list.
 */
export function lifeFromFlags(flags: readonly string[], story: StoryProgressView | null | undefined, ix: StoryIndex = STORY_INDEX): number {
  if (!flags.length || storyUnstarted(story, ix)) return 1;
  const set = flags.filter((f) => { const v = story!.flags?.[f]; return v === true || (typeof v === 'number' && v > 0) || (typeof v === 'string' && v !== ''); }).length;
  return clamp01(set / flags.length);
}

/** The worlds this lane covers, and the story world each one follows. */
export type LifeWorld = 'stonerise' | 'venice' | 'sanctuary';
export const STORY_WORLD_OF: Readonly<Record<LifeWorld, string>> = { stonerise: 'w1', venice: 'w1', sanctuary: 'w1' };
/** The core places (WORLD-LOCATIONS-SPEC: "Core: never drained"). */
export const CORE_WORLDS: ReadonlySet<LifeWorld> = new Set(['venice', 'sanctuary']);

export interface LifeSwitches { on: boolean; coreByStory: boolean }

/** Pure: a world's life from the story, under the switches (off = 1, today). */
export function worldLife(world: LifeWorld, story: StoryProgressView | null | undefined, sw: LifeSwitches): number {
  if (!sw.on) return 1;
  if (CORE_WORLDS.has(world)) {
    if (!sw.coreByStory) return 1;
    return CORE_FLOOR + (1 - CORE_FLOOR) * lifeFromStory(STORY_WORLD_OF[world], story);
  }
  return lifeFromStory(STORY_WORLD_OF[world], story);
}

/** The switches and the look's numbers, through the feel panel (each read is a Map lookup at most). */
export function lifeSwitches(): LifeSwitches {
  return { on: (urlNumber('world.lifeOn') ?? feel('world.lifeOn', WORLD_LIFE_ON)) >= 0.5, coreByStory: feel('world.coreByStory', WORLD_CORE_BY_STORY) >= 0.5 };
}
export interface DrainLook { saturation: number; cool: number; people: number; sound: number; easeSec: number }
export function drainLook(): DrainLook {
  return {
    saturation: Math.max(0, feel('world.drainSaturation', WORLD_DRAIN_SATURATION)),
    cool: clamp01(feel('world.drainCool', WORLD_DRAIN_COOL)),
    people: clamp01(feel('world.drainPeople', WORLD_DRAIN_PEOPLE)),
    sound: clamp01(feel('world.drainSound', WORLD_DRAIN_SOUND)),
    easeSec: Math.max(0, feel('world.lifeEaseSec', WORLD_LIFE_EASE_SEC)),
  };
}

/** `?<id>=<number>` for one load (a preview), or null. Never throws. */
export function urlNumber(id: string, search?: string): number | null {
  try {
    const s = search ?? (typeof window !== 'undefined' ? window.location.search : '');
    const q = new URLSearchParams(s).get(id);
    if (q === null || q === '') return null;
    const v = Number(q);
    return Number.isFinite(v) ? v : null;
  } catch { return null; }
}

/** `?world.life=<0..1>`: a forced level for every world this load (a preview, the evidence strips), or null. */
export function forcedLife(search?: string): number | null {
  const v = urlNumber('world.life', search);
  return v === null ? null : clamp01(v);
}

// ── the look at a level (pure) ────────────────────────────────────────────────────────────────────────────────────────────────

/** The share of a group kept at `life` (people, creatures, wildlife): `keep0` at 0, all of them at 1. */
export function keepShare(life: number, keep0: number): number {
  const l = clamp01(life);
  return l >= ALIVE ? 1 : clamp01(keep0) + (1 - clamp01(keep0)) * l;
}
/** How many of `n` to keep (at least one while the share is above 0, so a flock never vanishes before the share does). */
export function keepCount(n: number, share: number): number {
  if (share >= 1) return n;
  if (share <= 0 || n <= 0) return 0;
  return Math.max(1, Math.min(n, Math.round(n * share)));
}
/** A sign of play is there at or above its level. */
export const signShown = (life: number, showAt: number): boolean => clamp01(life) >= showAt;

/** The bed's gain at `life` (× today's): `sound` at 0, today's at 1. */
export function bedGain(life: number, sound: number): number {
  const l = clamp01(life);
  return l >= ALIVE ? 1 : sound + (1 - sound) * l;
}

/**
 * SoundKit.setAmbientLevel's argument for a bed gain `m` (× the bed's base). SoundKit plays base × (0.35 + 2.2 k): k = (m − 0.35) / 2.2,
 * so m = 1 is k = 0.295… and today's level exactly. Clamped to what the setter can play (m 0.35…2.55).
 */
export function ambientLevelFor(m: number): number { return clamp01((m - 0.35) / 2.2); }

/** The grade the drained end leans toward (ColorCurves values; hues in degrees). [look] `assumption:` a cool grey-blue, never a tint. */
export const DRAINED_TONE = { highlightsHue: 205, shadowsHue: 220, highlightsDensity: 28, shadowsDensity: 42 } as const;

export interface GradeValues {
  globalSaturation: number;
  highlightsHue: number; highlightsDensity: number; highlightsSaturation: number;
  shadowsHue: number; shadowsDensity: number; shadowsSaturation: number;
}
const wrapHue = (h: number): number => ((h % 360) + 360) % 360;
/** A hue lerped the short way round the wheel. */
export function lerpHue(a: number, b: number, t: number): number { return wrapHue(a + ((((b - a + 540) % 360) - 180) * t)); }

/**
 * Pure: a split-tone zone (hue, density) toward a target tone, `c` of the way. Near hues turn the short way; far ones (a warm base to the
 * cool target) never sweep through the hues between (orange to blue would pass magenta): the base tint fades out over the first half and
 * the cool one fades in over the second.
 */
export function toneToward(hue: number, density: number, toHue: number, toDensity: number, c: number): { hue: number; density: number } {
  const t = clamp01(c);
  const gap = Math.abs((((toHue - hue + 540) % 360) - 180));
  if (density <= 0) return { hue: toHue, density: toDensity * t };
  if (gap <= 90) return { hue: lerpHue(hue, toHue, t), density: density + (toDensity - density) * t };
  return t < 0.5 ? { hue, density: density * (1 - 2 * t) } : { hue: toHue, density: toDensity * (2 * t - 1) };
}

/** Pure: the grade at drain `k` (0 = the base, untouched; 1 = the drained end) from the base the scene had. */
export function drainedGrade(base: GradeValues, k: number, look: Pick<DrainLook, 'saturation' | 'cool'>): GradeValues {
  const d = clamp01(k), c = look.cool * d, lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  if (d <= 0) return { ...base };
  const hi = toneToward(base.highlightsHue, base.highlightsDensity, DRAINED_TONE.highlightsHue, DRAINED_TONE.highlightsDensity, c);
  const sh = toneToward(base.shadowsHue, base.shadowsDensity, DRAINED_TONE.shadowsHue, DRAINED_TONE.shadowsDensity, c);
  return {
    globalSaturation: Math.max(-100, base.globalSaturation - look.saturation * d),
    highlightsHue: hi.hue, highlightsDensity: hi.density,
    highlightsSaturation: lerp(base.highlightsSaturation, Math.min(base.highlightsSaturation, -10), c),
    shadowsHue: sh.hue, shadowsDensity: sh.density,
    shadowsSaturation: lerp(base.shadowsSaturation, Math.min(base.shadowsSaturation, -10), c),
  };
}

/** A cool grey of the same brightness (the drained light). Rec. 709 luma; the tint keeps the luma. */
const COOL = [0.9, 0.98, 1.16] as const;
const COOL_LUMA = 0.2126 * COOL[0] + 0.7152 * COOL[1] + 0.0722 * COOL[2];
/** Pure: a light (or haze) colour at drain `k`: toward a cool grey of its own brightness, `cool` of the way at the drained end. */
export function drainedColor(rgb: readonly [number, number, number], k: number, cool: number): [number, number, number] {
  const t = clamp01(k) * clamp01(cool);
  const y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return [0, 1, 2].map((i) => rgb[i] + ((y * COOL[i]) / COOL_LUMA - rgb[i]) * t) as [number, number, number];
}

/** A glow (a lantern, a lamp head) at drain `k`: down to a quarter at the drained end — the lamps the grey put out. [look] */
export const GLOW_DRAINED = 0.25;
export function glowGain(k: number): number { return 1 - (1 - GLOW_DRAINED) * clamp01(k); }

/** Pure: the eased level, `easeSec` to cover the whole range (0 = at once). */
export function easeToward(cur: number, target: number, dt: number, easeSec: number): number {
  if (easeSec <= 0 || !(dt > 0)) return easeSec <= 0 ? target : cur;
  const step = dt / easeSec;
  return cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
}
