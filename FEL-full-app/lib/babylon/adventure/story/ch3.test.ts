// CHAPTER 3'S SCAFFOLD (quality pass 24, audit Phase 15 second pass; docs/CHAPTER-3-AND-SIDE-STORIES.md). There is no approved outline
// for Chapter 3, so what is here is a DRAFT outline of beats behind `story.ch3`, which ships 0. This file holds:
//   - the switch: 0 as shipped; at 0 the index, the chapter files and the map are the very objects they were; it also needs story.ch2;
//   - the scaffold is honest: a placeholder title and cast, every HUD line and choice `[DRAFT]`, EVERY spoken line an open slot (no
//     agent wrote a line of Chapter 3), and it validates against the worlds that exist;
//   - the unlock: Chapter 3 starts only after Chapter 2's done flag, and old saves load unchanged with the switch off and on;
//   - a scripted playthrough from a real finished-Chapter-2 save to the chapter's end, the resume from every beat it saved, and the
//     switch turned off again over a save that is mid-Chapter-3.
// Nothing here says the chapter plays well, and it is not the chapter the owner will write: these are the sim's facts about a scaffold.
import { describe, expect, it, vi } from 'vitest';

const knob = vi.hoisted(() => ({ v: new Map<string, number>() }));
vi.mock('@/lib/feel-panel/feel', async (orig) => ({ ...(await orig<Record<string, unknown>>()), feel: (id: string, def: number) => knob.v.get(id) ?? def }));

import type { AdventureSave } from '../contracts';
import { STARTER_SPELLS } from '../magic/spells';
import { loadAdventureSave, storeAdventureSave, type SaveStorage } from '../save';
import { buildStoryMap, storyWorlds, validateStoryMap, type StoryMap } from '../world/story/storyMap';
import { PARTNER_BOLT } from './chapter';
import { CH2 } from './ch2';
import { CH3, CH3_ADD, STORY_CH3, ch3On } from './ch3';
import {
  ALL_CHAPTER_FILES, CH3_FILE, POLISHED_CHAPTER_FILES, STORY_INDEX, STORY_INDEX_CH2, STORY_INDEX_CH3, activeChapterFiles, activeStoryIndex, chapterById, nextChapterId, storyChapters,
} from './data';
import { chapterDoneFlag } from './flags';
import { DRAFT_PREFIX, PLACEHOLDER_PREFIX, chapterLines, validateChapter, validateStoryIndex, type ChapterContext } from './format';
import { playthroughSaveCh2, runPlaythrough } from './playthrough';
import { chapterEnding, storyProgress } from './progress';
import { StorySession, storyExtraEncounters, storyMapWithExtras } from './session';
import { shown } from './shown';
import { flagsRead, flagsWritten } from './sideStories';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const ch03 = ALL_CHAPTER_FILES[CH3_FILE];
const map2 = (): StoryMap => buildStoryMap(storyWorlds(true));
const map3 = (): StoryMap => storyMapWithExtras(storyWorlds(true), STORY_INDEX_CH3, false);
const memory = (): SaveStorage & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
};
const DEVICE = { device: true, server: false } as unknown as Parameters<typeof storeAdventureSave>[1]['policy'];
const withKnobs = <T,>(on: Record<string, number>, fn: () => T): T => {
  for (const [k, v] of Object.entries(on)) knob.v.set(k, v);
  try { return fn(); } finally { for (const k of Object.keys(on)) knob.v.delete(k); }
};
const ctxOf = (map: StoryMap): ChapterContext => ({
  cast: new Set(Object.keys(STORY_INDEX_CH3.cast)),
  worlds: new Map([...map.worlds.values()].map((w) => [w.id, {
    spawns: new Set(Object.keys(w.spawns)), encounters: new Set(w.encounters.map((e) => e.id)), gates: new Set(w.gates.map((g) => g.id)),
    callers: new Set((w.callers ?? []).map((c) => c.id)),
  }])),
  manuscript: null,
  spells: new Set([...STARTER_SPELLS.map((s) => s.id), PARTNER_BOLT]),
});
const LINE_SLOT = /^\[LINE SLOT: [^\]]+\]$/, REAL_SLOT = /^\[REAL-LIFE SLOT: [^\]]+\]$/;

// Fixtures, taken from real scripted runs (as pass 23's were): a finished Chapter 1, and a finished Chapter 2.
const ch1Run = runPlaythrough({ seed: 7 });
const ch1Done = clone(ch1Run.saves.at(-1)!.save);
const ch2Run = runPlaythrough({ save: playthroughSaveCh2(), index: STORY_INDEX_CH2, map: map2(), seed: 7, maxSec: 600 });
const ch2Done = clone(ch2Run.saves.at(-1)!.save);
const ch2Mid = clone(ch2Run.saves.find((x) => x.save.story.beatId === 'b12-balance')!.save);

describe('pass 24: story.ch3 as it ships', () => {
  it('is 0, and at 0 the index and the chapter files the game plays are the very objects they were', () => {
    expect(STORY_CH3).toBe(0);
    expect(ch3On()).toBe(false);
    expect(activeStoryIndex()).toBe(STORY_INDEX_CH2);   // the shipped story: Chapters 1 and 2 (story.ch2 1 since 2026-12-25)
    expect(activeChapterFiles()).toBe(ALL_CHAPTER_FILES);
    expect(withKnobs({ 'story.ch2': 0 }, () => activeStoryIndex())).toBe(STORY_INDEX);
    expect(withKnobs({ 'advStory.chapter2Polish': 1 }, () => activeChapterFiles())).toBe(POLISHED_CHAPTER_FILES);
    expect(STORY_INDEX.chapters.map((c) => c.id)).toEqual(['ch01']);
    expect(STORY_INDEX_CH2.chapters.map((c) => c.id)).toEqual(['ch01', 'ch02']);
    expect(Object.keys(STORY_INDEX_CH2.cast).sort()).toEqual(['friend', 'guide', 'mentor', 'shadow', 'warden']);
    expect(storyExtraEncounters(STORY_INDEX_CH2, false)).toEqual([]);
    // Chapter 2's file is the same object with and without the polish overlay's sibling entry for Chapter 3
    expect(POLISHED_CHAPTER_FILES[CH3_FILE]).toBe(ch03);
    expect(POLISHED_CHAPTER_FILES['01-first-gate']).toBe(ALL_CHAPTER_FILES['01-first-gate']);
  });

  it('needs Chapter 2: story.ch3 alone changes nothing; with story.ch2 it lists Chapter 3 third', () => {
    expect(withKnobs({ 'story.ch2': 0, 'story.ch3': 1 }, () => [ch3On(), activeStoryIndex() === STORY_INDEX])).toEqual([false, true]);
    expect(withKnobs({ 'story.ch2': 1, 'story.ch3': 1 }, () => [ch3On(), activeStoryIndex() === STORY_INDEX_CH3])).toEqual([true, true]);
    expect(STORY_INDEX_CH3.chapters.map((c) => c.id)).toEqual(['ch01', 'ch02', 'ch03']);
    expect(nextChapterId('ch02', STORY_INDEX_CH3)).toBe('ch03');
    expect(nextChapterId('ch03', STORY_INDEX_CH3)).toBeNull();
    expect(CH3.after).toBe(CH2.chapterId);
  });

  it('a session with the switches on lays Chapter 3\'s one encounter over World 2 and nothing else', () => {
    const s = withKnobs({ 'story.ch2': 1, 'story.ch3': 1 }, () => new StorySession({ save: clone(ch2Done), seed: 3, sideStories: false }));
    const plain = map2();
    for (const [id, w] of s.map.worlds) {
      const was = plain.worlds.get(id)!.encounters.map((e) => e.id);
      expect(w.encounters.map((e) => e.id), id).toEqual(id === 'w2' ? [...was, 'ch3.grey1'] : was);
    }
    expect(s.index).toBe(STORY_INDEX_CH3);
    expect(s.side).toBeNull();
    s.dispose();
  });
});

describe('pass 24: the scaffold is a draft and says so', () => {
  const map = map3();
  it('validates against the worlds that exist, as a placeholder chapter in a placeholder index', () => {
    expect(validateChapter(ch03, ctxOf(map))).toEqual([]);
    const chapters = new Map(storyChapters(STORY_INDEX_CH3).map((c) => [c.id, c]));
    expect([...chapters.keys()]).toEqual(['ch01', 'ch02', 'ch03']);
    expect(validateStoryIndex(STORY_INDEX_CH3, chapters, new Set(map.worlds.keys()))).toEqual([]);
    expect(validateStoryMap(map)).toEqual([]);
    expect(STORY_INDEX_CH3.placeholder).toBe(true);
    expect(STORY_INDEX_CH3.approved).toBeUndefined();
    expect(ch03.placeholder).toBe(true);
    expect(ch03.approved).toBeUndefined();
  });

  it('the title, the cast and the endings are marked; no name is an agent\'s', () => {
    expect(ch03.title).toBe('[PLACEHOLDER] Chapter 3 — Break Out');
    expect(CH3_ADD.chapter.title).toBe(ch03.title);
    expect(CH3_ADD.cast).toEqual({ teammate: { name: '[PLACEHOLDER] Teammate' } });
    expect(ch03.ending!.recap.startsWith(DRAFT_PREFIX)).toBe(true);
    expect(CH3_ADD.ending.title.startsWith(DRAFT_PREFIX) && CH3_ADD.ending.text.startsWith(DRAFT_PREFIX)).toBe(true);
    expect(ch03.title.startsWith(PLACEHOLDER_PREFIX)).toBe(true);
  });

  it('every spoken line is an open slot: no agent wrote a line of Chapter 3, and a player would see a pause', () => {
    const lines = chapterLines(ch03);
    expect(lines.map((l) => l.id)).toEqual(['c3l01', 'c3l02', 'c3l03', 'c3l04', 'c3l05', 'c3l06', 'c3l07', 'c3l08', 'c3l09', 'c3l10', 'c3l11', 'c3l12', 'c3l13']);
    for (const l of lines) expect(LINE_SLOT.test(l.text) || REAL_SLOT.test(l.text), l.id).toBe(true);
    expect(lines.filter((l) => REAL_SLOT.test(l.text)).map((l) => l.id)).toEqual(['c3l02', 'c3l05', 'c3l11']);
    for (const l of lines) expect(shown(l.text, false), l.id).toBe('…');
    for (const l of lines) expect(shown(l.text, true), l.id).toBe(l.text);   // review shows the note
    // every HUD line and every choice is an agent draft, marked
    for (const b of ch03.beats) if ('text' in b) expect(b.text.startsWith(DRAFT_PREFIX), b.id).toBe(true);
    for (const b of ch03.beats) if (b.kind === 'choice') for (const c of b.choices) expect(c.text.startsWith(DRAFT_PREFIX), c.id).toBe(true);
    for (const b of ch03.beats) if ('text' in b) expect(shown(b.text, false)).not.toMatch(/[\[\]]/);
  });

  it('the draft outline: ten beats of existing kinds in existing places, no boss, no court, no spell', () => {
    expect(ch03.beats.map((b) => [b.id, b.kind])).toEqual([
      ['b01-sky-opens', 'cutscene'], ['b02-to-the-edge', 'travel'], ['b03-first-flight', 'travel'], ['b04-team-calls', 'dialogue'], ['b05-your-part', 'choice'],
      ['b06-across-town', 'travel'], ['b07-meet-the-team', 'objective'], ['b08-grey-edges', 'fight'], ['b09-one-of-five', 'cutscene'], ['b10-people-you-lifted', 'cutscene'],
    ]);
    expect(ch03.beats.some((b) => b.learnSpell || b.xp)).toBe(false);
    expect(ch03.worldId).toBe('w2');   // a stand-in: the home continent is not built
  });

  it('it reads the two choices before it and its own; the flag it keeps for later is the team flag', () => {
    expect([...flagsRead(ch03.beats)].sort()).toEqual(['ch01.stance', 'ch02.answer', 'ch03.role']);
    expect([...flagsWritten(ch03.beats)].sort()).toEqual([CH3.roleFlag, CH3.teamFlag].sort());
  });

  it('its foes are existing bodies, and the beat that sends them off says they are restored', () => {
    expect(CH3_ADD.encounters.flatMap((e) => e.foes.map((f) => f.def)).sort()).toEqual(['drizzle', 'drizzle', 'drizzle', 'gust']);
    expect(chapterLines(ch03).find((l) => l.id === 'c3l08')!.text).toMatch(/nothing was hurt/);
    expect(JSON.stringify(ch03)).not.toMatch(/\b(kill|dead|die|destroy)/i);
  });
});

describe('pass 24: Chapter 3 unlocks after Chapter 2\'s done flag', () => {
  it('a finished Chapter 1 starts Chapter 2, not Chapter 3; a finished Chapter 2 starts Chapter 3', () => {
    expect(storyProgress(ch1Done, STORY_INDEX_CH3)).toMatchObject({ kind: 'start', chapterId: 'ch02', chaptersDone: 1, chaptersTotal: 3 });
    expect(storyProgress(ch2Mid, STORY_INDEX_CH3)).toMatchObject({ kind: 'continue', chapterId: 'ch02' });
    expect(storyProgress(ch2Done, STORY_INDEX_CH3)).toMatchObject({ kind: 'start', chapterId: 'ch03', chapterNumber: 3, chaptersDone: 2, chaptersTotal: 3, beatCount: 10, placeholder: true });
    expect(chapterEnding('ch02', ch2Done, STORY_INDEX_CH3)?.next).toEqual({ chapterId: 'ch03', chapterTitle: 'Chapter 3 — Break Out' });
    const a = new StorySession({ save: clone(ch1Done), seed: 5, index: STORY_INDEX_CH3, map: map3() });
    a.start();
    expect(a.runner.chapterId).toBe('ch02');
    a.dispose();
    const b = new StorySession({ save: clone(ch2Done), seed: 5, index: STORY_INDEX_CH3, map: map3() });
    expect(b.start()).toBe('chapter');
    expect([b.runner.chapterId, b.runner.beat?.id]).toEqual(['ch03', 'b01-sky-opens']);
    b.dispose();
  });

  it('with story.ch3 off the finished-Chapter-2 save is what it was: all chapters played, free roam', () => {
    expect(storyProgress(ch2Done, STORY_INDEX_CH2)).toMatchObject({ kind: 'explore', chaptersDone: 2, chaptersTotal: 2 });
    expect(chapterEnding('ch02', ch2Done, STORY_INDEX_CH2)?.next).toBeNull();
    const s = new StorySession({ save: clone(ch2Done), seed: 5, index: STORY_INDEX_CH2, map: map2() });
    expect(s.start()).toBe('free');
    s.dispose();
  });

  it.each([['a finished Chapter 1', ch1Done], ['mid Chapter 2', ch2Mid], ['a finished Chapter 2', ch2Done]] as const)('old saves load unchanged with Chapter 3 in the index: %s', (_n, save) => {
    const store = memory();
    expect(storeAdventureSave(clone(save), { now: 1, policy: DEVICE, storage: store }).status).toBe('stored');
    const back = loadAdventureSave({ now: 2, storage: store });
    expect(back.status).toBe('loaded');
    expect(back.save.story).toEqual(clone(save.story));
    expect(back.save.player).toEqual(clone(save.player));
    expect(back.save.partner).toEqual(clone(save.partner));
  });
});

describe('pass 24: the scaffold played by the script, from a real finished-Chapter-2 save', () => {
  const run = runPlaythrough({ save: clone(ch2Done), index: STORY_INDEX_CH3, map: map3(), seed: 7, maxSec: 400 });

  it('plays every beat in order and reaches the end, with no fall, no error and no broken number', () => {
    expect(run.session.runner.done).toBe(true);
    expect(Object.keys(run.beats)).toEqual(ch03.beats.map((b) => b.id));
    expect(run.session.runtime.respawns).toBe(0);
    expect(run.session.host.errors).toEqual([]);
    expect(run.nonFinite).toEqual([]);
    expect(run.storySec).toBeLessThan(300);
  });

  it('the first flight is a real flight out of World 2 to the hub, and the party comes back up through the upper gate', () => {
    const at = (id: string) => run.saves.find((x) => x.save.story.beatId === id)!;
    expect(at('b03-first-flight')).toBeDefined();
    expect(run.beats['b04-team-calls'] - run.beats['b03-first-flight']).toBeGreaterThan(5);   // seconds in the air, not a warp
    expect(run.session.save.story.worldsVisited).toEqual(expect.arrayContaining(['hub', 'w2']));
  });

  it('writes its done flag, its choice and its team flag, and nothing of the chapters before it changes', () => {
    const f = run.session.save.story.flags;
    expect(f[chapterDoneFlag('ch03')]).toBe(true);
    expect(['pass', 'score']).toContain(f[CH3.roleFlag]);
    expect(f[CH3.teamFlag]).toBe(true);
    const added = Object.keys(f).filter((k) => !(k in ch2Done.story.flags)).sort();
    expect(added).toEqual([chapterDoneFlag('ch03'), CH3.roleFlag, CH3.teamFlag].sort());
    for (const k of Object.keys(ch2Done.story.flags)) expect(f[k], k).toEqual(ch2Done.story.flags[k]);
    expect(run.session.save.story.clearedBosses).toEqual(ch2Done.story.clearedBosses);
    expect(run.session.save.player.spells).toEqual(ch2Done.player.spells);
    expect(run.session.save.story.beatId).toBeNull();
    expect(run.saves.at(-1)!.reason).toBe('chapter');
    expect(storyProgress(run.session.save, STORY_INDEX_CH3)).toMatchObject({ kind: 'explore', chaptersDone: 3, chaptersTotal: 3 });
    expect(chapterEnding('ch03', run.session.save, STORY_INDEX_CH3)).toMatchObject({ next: null, draft: true, xp: 0, spells: [] });
  });

  it('every step it saved resumes from a reloaded device save and plays on to the chapter\'s end', () => {
    const seen = new Set<string>();
    const stops = run.saves.filter((x) => { const id = x.save.story.beatId; if (!id || seen.has(id)) return false; seen.add(id); return true; });
    expect(stops.map((x) => x.save.story.beatId)).toEqual(ch03.beats.map((b) => b.id));
    for (const stop of stops) {
      const at = stop.save.story.beatId!;
      const store = memory();
      expect(storeAdventureSave(stop.save, { now: 1, policy: DEVICE, storage: store }).status, at).toBe('stored');
      const back = loadAdventureSave({ now: 2, storage: store });
      expect(back.save.story, at).toEqual(clone(stop.save.story));
      expect(storyProgress(back.save, STORY_INDEX_CH3), at).toMatchObject({ kind: 'continue', chapterId: 'ch03', beatCount: 10 });
      let first: string | null = null;
      const again = runPlaythrough({ seed: 11, save: back.save as AdventureSave, index: STORY_INDEX_CH3, map: map3(), maxSec: 400, beforeRun: (x) => { first = x.runner.beat?.id ?? null; } });
      expect(first, 'resumes at the saved beat').toBe(at);
      expect(again.session.runner.done, `from ${at}`).toBe(true);
      expect(again.session.save.story.flags[chapterDoneFlag('ch03')], at).toBe(true);
      expect(again.nonFinite, at).toEqual([]);
      expect(again.session.host.errors, at).toEqual([]);
    }
  });

  it('the switch turned off again over a save that is mid-Chapter-3: it loads into free roam and keeps its place', () => {
    const mid = clone(run.saves.find((x) => x.save.story.beatId === 'b07-meet-the-team')!.save);
    expect(storyProgress(mid, STORY_INDEX_CH2)).toMatchObject({ kind: 'explore', chaptersDone: 2, chaptersTotal: 2 });
    const s = new StorySession({ save: clone(mid), seed: 5, index: STORY_INDEX_CH2, map: map2() });
    expect(s.start()).toBe('free');
    for (let i = 0; i < 120; i++) s.tick();
    expect([s.save.story.chapterId, s.save.story.beatId]).toEqual(['ch03', 'b07-meet-the-team']);
    expect(s.host.errors).toEqual([]);
    s.dispose();
    // and with the story as a page builds it, as it ships and with Chapter 2 off too: still loads, still free roam, the place kept
    for (const ch2 of [1, 0]) withKnobs({ 'story.ch2': ch2 }, () => {
      const s1 = new StorySession({ save: clone(mid), seed: 5 });
      expect(s1.start(), `story.ch2 ${ch2}`).toBe('free');
      expect(chapterById('ch03')).toBeNull();
      expect([s1.save.story.chapterId, s1.save.story.beatId]).toEqual(['ch03', 'b07-meet-the-team']);
      s1.dispose();
    });
  });
});
