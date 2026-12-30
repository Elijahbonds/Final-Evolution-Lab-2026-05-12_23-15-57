/**
 * Side stories (quality pass 24, audit Phase 15 second pass; docs/CHAPTER-3-AND-SIDE-STORIES.md). The reusable part, with no owner
 * words in it: a short OPTIONAL arc of 3 to 5 beats attached to a mentor or a rival.
 *
 *   the data      one JSON file per side story beside the chapters (`lib/adventure/story/side/*.json`): who it belongs to (a cast id),
 *                 where it starts (an existing spawn), what unlocks it, its beats (the chapter format's own beats, story/format.ts),
 *                 the encounters it brings (existing foes placed round an existing spawn, story/extraEncounters.ts) and what it pays.
 *   unlocking     `sideUnlocked`: chapters finished (their done flags), other flags, the partner's bond, a reputation step, other
 *                 side stories finished. The bond and the reputation step come in as PLAIN NUMBERS: this file imports neither the
 *                 partner system nor lib/reputation.
 *   the tracker   `sideTracker`: locked (and what is missing), available, active (which beat of how many, its HUD line) or done.
 *   the save      three story flags per the existing `story.flags` record, and nothing else: `side.active` (the id of the one in
 *                 progress), `<id>.beat` (its beat) and `<id>.done`. No save version, no new field. A save from before side stories
 *                 has none of them and loads unchanged. A side story never writes `story.chapterId` or `story.beatId`.
 *   rewards       Adventure XP through the story's own grant (the bus `xp` event, source 'story'), and a story fusion (the partner
 *                 system's own `storyFuse`, which is what grows the bond). There is no direct bond grant in the game, and this adds
 *                 none.
 *   playing it    `sideChapter` turns a side story into the chapter shape, so the one chapter runner plays it (`start(..., { aside })`,
 *                 story/chapter.ts); story/sideDirector.ts offers, starts, resumes and finishes it.
 *
 * Switch: `advStory.sideStories`, ships 1 since 2026-12-30. At 0 no side story is offered, no flag is written, and the story map carries none of their
 * encounters. The two files that ship are DRAFTS that exercise the system: `[PLACEHOLDER]` titles, `[DRAFT]` lines an agent wrote,
 * and `[REAL-LIFE SLOT: …]` where the owner's own moments go (the owner writes the story's names and real-life moments).
 * Pure: no Babylon, no DOM.
 */

import { feel } from '@/lib/feel-panel/feel';
import { chapterDoneFlag } from './flags';
import type { ExtraEncounter } from './extraEncounters';
import {
  DRAFT_PREFIX, PLACEHOLDER_PREFIX, STORY_FORMAT_VERSION, chapterLines, validateChapter,
  type ChapterContext, type FlagValue, type StoryBeat, type StoryChapter,
} from './format';

/** advStory.sideStories (see the header). Ships 1 since 2026-12-30 (the owner read every line and said yes). */
export const ADV_STORY_SIDE_STORIES = 1;
export function sideStoriesOn(): boolean { return feel('advStory.sideStories', ADV_STORY_SIDE_STORIES) >= 0.5; }

export const SIDE_KINDS = ['mentor', 'rival'] as const;
export type SideKind = (typeof SIDE_KINDS)[number];
/** A side story is short: this many beats, no fewer and no more. */
export const SIDE_BEATS = { min: 3, max: 5 } as const;
/** Every side story id starts with this (so its flags can never collide with a chapter's). */
export const SIDE_ID_PREFIX = 'side.';
/** The flag that names the side story in progress. */
export const SIDE_ACTIVE_FLAG = 'side.active';
export const sideDoneFlag = (id: string): string => `${id}.done`;
export const sideBeatFlag = (id: string): string => `${id}.beat`;
/** The most Adventure XP one side story may pay. assumption: a camp's worth, well under a chapter. Never felt. */
export const SIDE_XP_MAX = 200;

export interface SideUnlock {
  /** Chapters that must be finished (their `chapter.<id>.done` flags). */
  chaptersDone?: string[];
  /** Other flags that must hold exactly these values. */
  flags?: Record<string, FlagValue>;
  /** The partner's bond, at least (0..100). */
  bondMin?: number;
  /** The player's reputation step, at least. A plain number the caller passes in. */
  reputationStepMin?: number;
  /** Side stories that must be finished first. */
  sideDone?: string[];
}

export interface SideStory {
  formatVersion: typeof STORY_FORMAT_VERSION;
  /** `side.<kind>.<name>`: a save key, never renamed once shipped. */
  id: string;
  kind: SideKind;
  /** The mentor or the rival it belongs to: a cast id of the story index. */
  castId: string;
  /** `[PLACEHOLDER] …` until the owner names it. */
  title: string;
  placeholder: boolean;
  /** The world its reach goals are read in first (as a chapter's `worldId`). */
  worldId: string;
  /** Where it is picked up: stand at this spawn, in free roam. */
  start: { worldId: string; spawnId: string; radiusM: number };
  /** The HUD's line while it waits to be picked up. */
  hint: string;
  unlock: SideUnlock;
  beats: StoryBeat[];
  encounters?: ExtraEncounter[];
  /** `xp`: Adventure XP at the end. `fuse`: a story fusion at the end (the bond grows through the partner system's own rule). */
  reward: { xp: number; fuse?: boolean };
  /** Flags it writes on purpose for a later story to read (every other flag it writes must be read by one of its own lines). */
  keeps?: string[];
  ending?: { recap: string };
}

/** The owner's own lines (owner 2026-12-30, picked and read by them; docs/OWNER-DECISIONS.md), by line id. The lint holds each to these exact words, unmarked. */
export const SIDE_OWNER_LINES: Readonly<Record<string, string>> = {
  sml02: 'I had you help the others before your own work. You asked me what that had to do with you.',
  sml05: 'So. What did you learn out there?',
  sre04: 'Nobody was watching anymore, and there you were again. You said nobody cared.',
  sre07: 'When you talk now, I get quiet and I pray. Then I get up.',
};

/** What the unlock rule is judged on. `bond` and `reputationStep` are plain numbers from the caller. */
export interface SideUnlockInputs {
  flags: Readonly<Record<string, FlagValue>>;
  bond: number;
  reputationStep: number;
}

/** Is it unlocked, and if not, what is still missing (plain words for a tracker row). */
export function sideUnlocked(s: SideStory, i: SideUnlockInputs): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  const u = s.unlock ?? {};
  for (const c of u.chaptersDone ?? []) if (i.flags[chapterDoneFlag(c)] !== true) missing.push(`finish ${c}`);
  for (const [k, v] of Object.entries(u.flags ?? {})) if (i.flags[k] !== v) missing.push(`flag ${k}`);
  for (const d of u.sideDone ?? []) if (i.flags[sideDoneFlag(d)] !== true) missing.push(`finish ${d}`);
  if (u.bondMin !== undefined && !(i.bond >= u.bondMin)) missing.push(`bond ${u.bondMin}`);
  if (u.reputationStepMin !== undefined && !(i.reputationStep >= u.reputationStepMin)) missing.push(`reputation step ${u.reputationStepMin}`);
  return { ok: missing.length === 0, missing };
}

export const sideDone = (s: SideStory, flags: Readonly<Record<string, FlagValue>>): boolean => flags[sideDoneFlag(s.id)] === true;
/** The id of the side story in progress, per the save's flags (null = none). */
export function sideActiveId(flags: Readonly<Record<string, FlagValue>>): string | null {
  const v = flags[SIDE_ACTIVE_FLAG];
  return typeof v === 'string' && v ? v : null;
}

export type SideState = 'locked' | 'available' | 'active' | 'done';

export interface SideTrackerRow {
  id: string;
  kind: SideKind;
  castId: string;
  title: string;
  state: SideState;
  /** Locked: what is missing. */
  missing: string[];
  /** Active: the beat it stands at (1-based) of how many, and that beat's HUD line when it has one. */
  beatNumber: number | null;
  beatCount: number;
  objective: string | null;
  /** Available: the line that says where to pick it up. */
  hint: string | null;
}

/** One side story's row for a tracker. */
export function sideTracker(s: SideStory, i: SideUnlockInputs): SideTrackerRow {
  const base = { id: s.id, kind: s.kind, castId: s.castId, title: s.title, beatCount: s.beats.length };
  if (sideDone(s, i.flags)) return { ...base, state: 'done', missing: [], beatNumber: null, objective: null, hint: null };
  if (sideActiveId(i.flags) === s.id) {
    const at = Math.max(0, s.beats.findIndex((b) => b.id === i.flags[sideBeatFlag(s.id)]));
    const b = s.beats[at];
    return { ...base, state: 'active', missing: [], beatNumber: at + 1, objective: b && 'text' in b ? b.text : null, hint: null };
  }
  const u = sideUnlocked(s, i);
  if (!u.ok) return { ...base, state: 'locked', missing: u.missing, beatNumber: null, objective: null, hint: null };
  return { ...base, state: 'available', missing: [], beatNumber: null, objective: null, hint: s.hint };
}

/** Every side story's row, in the order given. */
export function sideLog(stories: readonly SideStory[], i: SideUnlockInputs): SideTrackerRow[] { return stories.map((s) => sideTracker(s, i)); }

/** A side story in the chapter shape, for the one chapter runner (played `aside`: story/chapter.ts). */
export function sideChapter(s: SideStory): StoryChapter {
  return { formatVersion: s.formatVersion, id: s.id, number: 1, title: s.title, placeholder: s.placeholder, worldId: s.worldId, beats: s.beats, ...(s.ending ? { ending: s.ending } : {}) };
}

/** Can this map and this cast play it at all (its worlds exist, its mentor or rival is in the cast)? Chapter 2's rival needs World 2. */
export function sidePlayable(s: SideStory, worlds: ReadonlySet<string>, cast: ReadonlySet<string>): boolean {
  if (!cast.has(s.castId) || !worlds.has(s.worldId) || !worlds.has(s.start.worldId)) return false;
  for (const e of s.encounters ?? []) if (!worlds.has(e.worldId)) return false;
  for (const b of s.beats) {
    if (b.checkpoint && !worlds.has(b.checkpoint.worldId)) return false;
    if (b.kind === 'travel' && !worlds.has(b.to.worldId)) return false;
    for (const l of 'lines' in b ? b.lines : []) if (l.speaker !== 'partner' && l.speaker !== 'player' && !cast.has(l.speaker)) return false;
  }
  return true;
}

/** Every flag a story's beats write (beat flags and choice flags). */
export function flagsWritten(beats: readonly StoryBeat[]): Set<string> {
  const out = new Set<string>();
  for (const b of beats) {
    for (const k of Object.keys(b.setFlags ?? {})) out.add(k);
    if (b.kind === 'choice') for (const c of b.choices ?? []) out.add(c.flag ?? b.id);
  }
  return out;
}
/** Every flag a story's lines read (`ifFlag`). */
export function flagsRead(beats: readonly StoryBeat[]): Set<string> {
  const out = new Set<string>();
  for (const b of beats) for (const l of 'lines' in b ? b.lines : []) if (l.ifFlag) out.add(l.ifFlag.flag);
  return out;
}

export interface SideContext extends ChapterContext {
  /** Chapter ids the story index (any switch on) knows. */
  chapters: ReadonlySet<string>;
  /** Every side story id there is. */
  sideIds: ReadonlySet<string>;
  /** Foe keys and boss keys that have a def (the story bestiary). */
  foes: ReadonlySet<string>;
  bosses: ReadonlySet<string>;
  /** Flags something outside this story writes (chapters' beats and choices, the story's own gates). */
  knownFlags: ReadonlySet<string>;
}

const BEAT_OK = new Set<StoryBeat['kind']>(['cutscene', 'dialogue', 'choice', 'objective', 'fight', 'boss', 'travel']);

/**
 * Authoring lint for one side story (an empty list = valid). On top of the chapter format's own checks (every beat kind exists, every
 * place exists in a world, every encounter exists, every speaker is in the cast): it is 3 to 5 beats; it uses only beats the side
 * runner can judge (no Chapter 2 storm, callers or court); every foe has a def; and no flag dangles: every flag it reads is written by
 * something, every flag it writes is its own (`<id>.…`) and is read by one of its lines or listed in `keeps`.
 */
export function validateSideStory(s: SideStory, ctx: SideContext): string[] {
  if (!s || typeof s !== 'object') return ['side story: not an object'];
  const where = (m: string) => `${s.id ?? '?'}: ${m}`;
  const errs: string[] = [];
  if (typeof s.id !== 'string' || !s.id.startsWith(SIDE_ID_PREFIX) || !/^[a-z0-9.]+$/.test(s.id) || s.id.length > 48) errs.push(where(`id must be lowercase, start ${SIDE_ID_PREFIX} and be at most 48 characters`));
  if (s.id === SIDE_ACTIVE_FLAG) errs.push(where('id is the tracker\'s own flag'));
  if (!(SIDE_KINDS as readonly string[]).includes(s.kind)) errs.push(where(`kind must be one of ${SIDE_KINDS.join(', ')}`));
  if (!ctx.cast.has(s.castId)) errs.push(where(`unknown cast ${String(s.castId)}`));
  if (s.placeholder !== true) errs.push(where('a side story is a placeholder until the owner writes it (there is no approved side story)'));
  if (!Array.isArray(s.beats) || s.beats.length < SIDE_BEATS.min || s.beats.length > SIDE_BEATS.max) errs.push(where(`needs ${SIDE_BEATS.min} to ${SIDE_BEATS.max} beats`));
  if (!Array.isArray(s.beats) || !s.beats.length) return errs;

  // the chapter format's own lint: kinds, places, encounters, speakers, line ids, the placeholder title, the [DRAFT] recap
  errs.push(...validateChapter(sideChapter(s), ctx));

  for (const b of s.beats) {
    if (!BEAT_OK.has(b.kind)) errs.push(where(`${b.id}: a side story cannot use a ${b.kind} beat (Chapter 2's director judges it)`));
    if (b.kind === 'objective' && b.goal?.type !== 'reach' && b.goal?.type !== 'gate') errs.push(where(`${b.id}: a side story's objective is a reach or a gate`));
    if (b.learnSpell) errs.push(where(`${b.id}: a side story teaches no spell (spells are the chapters')`));
    if (b.kind === 'cutscene' && b.fuse) errs.push(where(`${b.id}: a side story's fusion is its reward, not a cutscene effect`));
    if ('text' in b && typeof b.text === 'string' && !b.text.startsWith(DRAFT_PREFIX)) errs.push(where(`${b.id}: its HUD line must start ${DRAFT_PREFIX} until the owner writes it`));
    if (b.kind === 'choice') for (const c of b.choices ?? []) if (!c.text.startsWith(DRAFT_PREFIX)) errs.push(where(`${b.id}/${c.id}: a choice must start ${DRAFT_PREFIX} until the owner writes it`));
  }
  // a draft's words: every line is an agent draft (marked) or an open slot for the owner
  for (const l of chapterLines(sideChapter(s))) {
    if (Object.prototype.hasOwnProperty.call(SIDE_OWNER_LINES, l.id)) { if (l.text !== SIDE_OWNER_LINES[l.id]) errs.push(where(`${l.id}: not the owner's words`)); continue; }
    if (!l.text.startsWith(DRAFT_PREFIX) && !/^\[REAL-LIFE SLOT: [^\]]+\]$/.test(l.text)) errs.push(where(`${l.id}: a line is ${DRAFT_PREFIX} or a [REAL-LIFE SLOT: …] until the owner writes it`));
  }
  if (typeof s.hint !== 'string' || !s.hint.startsWith(DRAFT_PREFIX)) errs.push(where(`hint must start ${DRAFT_PREFIX}`));
  if (typeof s.title !== 'string' || !s.title.startsWith(PLACEHOLDER_PREFIX)) errs.push(where(`title must start ${PLACEHOLDER_PREFIX}`));

  // where it starts
  const st = s.start;
  if (!st || !ctx.worlds.get(st.worldId)?.spawns.has(st.spawnId)) errs.push(where(`start ${st?.worldId}/${st?.spawnId} is no spawn`));
  if (!(st?.radiusM > 0 && st.radiusM <= 20)) errs.push(where('start radius must be in (0, 20]'));

  // what unlocks it
  const u = s.unlock ?? {};
  for (const c of u.chaptersDone ?? []) if (!ctx.chapters.has(c)) errs.push(where(`unlock: unknown chapter ${c}`));
  for (const d of u.sideDone ?? []) if (!ctx.sideIds.has(d) || d === s.id) errs.push(where(`unlock: unknown side story ${d}`));
  if (u.bondMin !== undefined && !(u.bondMin >= 0 && u.bondMin <= 100)) errs.push(where('unlock: bondMin must be 0..100'));
  if (u.reputationStepMin !== undefined && !(Number.isInteger(u.reputationStepMin) && u.reputationStepMin >= 0)) errs.push(where('unlock: reputationStepMin must be a whole number, 0 or more'));
  if (!(u.chaptersDone?.length)) errs.push(where('unlock: a side story opens after a chapter (name at least one)'));

  // what it pays
  const r = s.reward;
  if (!r || !(Number.isFinite(r.xp) && r.xp >= 0 && r.xp <= SIDE_XP_MAX)) errs.push(where(`reward: xp must be 0..${SIDE_XP_MAX}`));
  // every foe has a def; an encounter it brings is its own and is used
  const encIds = new Set<string>();
  for (const e of s.encounters ?? []) {
    if (!e.id.startsWith(`${s.id}.`)) errs.push(where(`encounter ${e.id} must be named ${s.id}.…`));
    if (encIds.has(e.id)) errs.push(where(`duplicate encounter ${e.id}`));
    encIds.add(e.id);
    if (!ctx.worlds.get(e.worldId)?.spawns.has(e.at)) errs.push(where(`encounter ${e.id}: ${e.worldId}/${e.at} is no spawn`));
    if (!e.foes.length && !e.boss) errs.push(where(`encounter ${e.id} is empty`));
    for (const f of e.foes) {
      if (!ctx.foes.has(f.def)) errs.push(where(`encounter ${e.id}: foe ${f.id} has no def ${f.def}`));
      if (!f.id.startsWith(SIDE_ID_PREFIX)) errs.push(where(`encounter ${e.id}: foe id ${f.id} must start ${SIDE_ID_PREFIX}`));
    }
    if (e.boss && !ctx.bosses.has(e.boss.def)) errs.push(where(`encounter ${e.id}: boss ${e.boss.id} has no def ${e.boss.def}`));
    if (e.boss && !e.boss.id.startsWith(SIDE_ID_PREFIX)) errs.push(where(`encounter ${e.id}: boss id ${e.boss.id} must start ${SIDE_ID_PREFIX}`));
    if (!s.beats.some((b) => (b.kind === 'fight' || b.kind === 'boss') && b.encounterId === e.id)) errs.push(where(`encounter ${e.id} is used by no beat`));
  }

  // no dangling flag
  const written = flagsWritten(s.beats), read = flagsRead(s.beats);
  const keeps = new Set(s.keeps ?? []);
  for (const k of written) {
    if (!k.startsWith(`${s.id}.`)) errs.push(where(`writes a flag that is not its own: ${k}`));
    if (k === sideDoneFlag(s.id) || k === sideBeatFlag(s.id)) errs.push(where(`writes the tracker's own flag ${k}`));
    if (!read.has(k) && !keeps.has(k)) errs.push(where(`writes ${k}, which nothing reads (read it in a line, or list it in keeps)`));
  }
  for (const k of keeps) if (!written.has(k)) errs.push(where(`keeps ${k}, which it never writes`));
  for (const k of [...read, ...Object.keys(u.flags ?? {})]) {
    if (!written.has(k) && !ctx.knownFlags.has(k)) errs.push(where(`reads ${k}, which nothing writes`));
  }
  return errs;
}

/** Lint across the whole set: ids unique, and no two side stories bring the same encounter or foe id. */
export function validateSideSet(stories: readonly SideStory[]): string[] {
  const errs: string[] = [];
  const ids = new Set<string>(), enc = new Set<string>(), foe = new Set<string>(), lines = new Set<string>();
  const once = (set: Set<string>, id: string, what: string) => { if (set.has(id)) errs.push(`duplicate ${what} ${id}`); set.add(id); };
  for (const s of stories) {
    once(ids, s.id, 'side story');
    for (const e of s.encounters ?? []) { once(enc, e.id, 'encounter'); for (const f of e.foes) once(foe, f.id, 'foe'); if (e.boss) once(foe, e.boss.id, 'foe'); }
    for (const l of chapterLines(sideChapter(s))) once(lines, l.id, 'line');
  }
  return errs;
}
