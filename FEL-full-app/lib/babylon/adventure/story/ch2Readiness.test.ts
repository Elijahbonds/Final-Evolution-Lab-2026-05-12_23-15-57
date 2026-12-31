// CHAPTER 2 READINESS (quality pass 23, audit Phase 15; docs/CHAPTER-2-READINESS.md). Written while Chapter 2 was off; since 2026-12-25 it
// ships ON with the owner's approved words (`story.ch2` 1, docs/OWNER-DECISIONS.md), so "as it ships" here means two chapters, and the
// story without Chapter 2 is asked for by name (`withoutCh2`). This file is the audit's proof of what lies between "built" and "a player can start it, finish it and keep their
// save", played headless and never assumed:
//   - saves: a real Chapter-1-complete save and a real mid-Chapter-1 save load unchanged, with the new knob off and on;
//   - the handoff: Chapter 1 played to its end in one session, then Chapter 2 starts in that same session and plays every beat;
//   - save and continue: from EVERY step Chapter 2 saved, the save goes to a device store, is read back as a reload would, and the
//     chapter plays on to its end;
//   - the switch off again: a save that is mid-Chapter-2 still loads and plays (free roam) and keeps its place for when it is on;
//   - the finish pass (`advStory.chapter2Polish`, ships 0): with it off the chapter's data is the very same object as before; with it on
//     the overlay validates, Stormside's beat flags are written, the choice of beat 13 is answered, a caller reads as plain words and the
//     flight up to the gate cannot strand the party.
// Nothing here says the chapter plays well: no one has seen it. These are the sim's facts.
import { describe, expect, it, vi } from 'vitest';

const knob = vi.hoisted(() => ({ v: new Map<string, number>() }));
vi.mock('@/lib/feel-panel/feel', async (orig) => ({ ...(await orig<Record<string, unknown>>()), feel: (id: string, def: number) => knob.v.get(id) ?? def }));

import type { AdventureSave } from '../contracts';
import { createInputMapper } from '../host/inputMap';
import { STARTER_SPELLS } from '../magic/spells';
import { loadAdventureSave, readAdventureSave, storeAdventureSave, type SaveStorage } from '../save';
import { buildStoryMap, storyWorlds, worldAt } from '../world/story/storyMap';
import { W2_CALLERS, W2_COURTS } from '../world/ch2/world2';
import { FRIEND_ON_COURT } from '../world/ch2/storm';
import { CH02_BEAT_FLAGS, CH02_DONE, STORY_PLACES } from '@/lib/adventure/city/cityRestoreLinks';
import { lifeFromFlags } from '@/lib/worldLife/level';
import { PARTNER_BOLT } from './chapter';
import { CH2 } from './ch2';
import { ADV_STORY_CH2_POLISH, CH2_POLISH, REFUSE_AFTER_SEC, callerWords, ch2PolishDrafts, ch2PolishOn, keepFusedOn, polishChapter } from './ch2Polish';
import { ALL_CHAPTER_FILES, CH2_FILE, POLISHED_CHAPTER_FILES, STORY_INDEX, STORY_INDEX_CH2, activeChapterFiles, chapterById, storyChapters } from './data';
import { chapterDoneFlag, FLAG_FLIGHT_UNLOCKED, FLAG_FUSION_UNLOCKED } from './flags';
import { chapterLines, validateChapter, type ChapterContext } from './format';
import { createPlaythroughDriver, playthroughSaveCh2, runPlaythrough } from './playthrough';
import { chapterEnding, storyProgress } from './progress';
import { StorySession } from './session';

const POLISH = 'advStory.chapter2Polish';
const withPolish = <T,>(fn: () => T): T => { knob.v.set(POLISH, 1); try { return fn(); } finally { knob.v.delete(POLISH); } };
/** The story with Chapter 2 switched off again (the owner's way back): `story.ch2` 0. */
const withoutCh2 = <T,>(fn: () => T): T => { knob.v.set('story.ch2', 0); try { return fn(); } finally { knob.v.delete('story.ch2'); } };
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const map2 = () => buildStoryMap(storyWorlds(true));
const ch02 = ALL_CHAPTER_FILES[CH2_FILE];
const ch02p = POLISHED_CHAPTER_FILES[CH2_FILE];
const memory = (): SaveStorage & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
};
const DEVICE = { device: true, server: false } as unknown as Parameters<typeof storeAdventureSave>[1]['policy'];
const OPEN_SLOT = '[REAL-LIFE SLOT: a voice that calls you away]';

const ctxOf = (): ChapterContext => {
  const map = map2();
  return {
    cast: new Set(Object.keys(STORY_INDEX_CH2.cast)),
    worlds: new Map([...map.worlds.values()].map((w) => [w.id, {
      spawns: new Set(Object.keys(w.spawns)), encounters: new Set(w.encounters.map((e) => e.id)), gates: new Set(w.gates.map((g) => g.id)),
      callers: new Set((w.callers ?? []).map((c) => c.id)),
    }])),
    manuscript: null,
    spells: new Set([...STARTER_SPELLS.map((s) => s.id), PARTNER_BOLT]),
  };
};

/** Drive a session with the playthrough's own script until its chapter is done (or the limit), from wherever it stands. */
function drive(s: StorySession, maxSec: number, each?: (s: StorySession) => void): { ticks: number; beats: string[] } {
  const mapper = createInputMapper();
  s.host.setInputSource(s.host.playerId, (out) => mapper.fill(out, { camYaw: 0, state: s.host.player.state }));
  const driver = createPlaythroughDriver(s, mapper);
  const beats: string[] = [];
  let ticks = 0;
  for (; ticks < maxSec * 60 && !s.runner.done; ticks++) {
    driver.step();
    s.tick();
    const id = s.runner.beat?.id;
    if (id && beats[beats.length - 1] !== id) beats.push(id);
    each?.(s);
  }
  return { ticks, beats };
}

/** A Chapter 2 session resumed at a beat (ch2.test.ts's helper: the checkpoint is the last one before it). */
function sessionAt(beatId: string): StorySession {
  const save = playthroughSaveCh2('lead');
  const at = ch02.beats.findIndex((b) => b.id === beatId);
  save.story.chapterId = 'ch02';
  save.story.beatId = beatId;
  save.story.checkpoint = ch02.beats.slice(0, at + 1).reverse().find((b) => b.checkpoint)?.checkpoint ?? save.story.checkpoint;
  const s = new StorySession({ save, seed: 3, index: STORY_INDEX_CH2, map: map2() });
  s.start();
  return s;
}

// Chapter 1 as it ships, played once: its saves are this file's fixtures (a real mid-chapter save, the real finished one).
const ch1Run = runPlaythrough({ seed: 7 });
const ch1Done = clone(ch1Run.saves.at(-1)!.save);
const ch1Mid = clone(ch1Run.saves.find((x) => x.reason === 'checkpoint' && x.save.story.beatId === 'b08-camp1')?.save
  ?? ch1Run.saves[Math.floor(ch1Run.saves.length / 2)].save);

describe('pass 23: the switches as they ship', () => {
  it('advStory.chapter2Polish is 0, and at 0 the chapter files are the very objects they were (nothing of the overlay is read)', () => {
    expect(ADV_STORY_CH2_POLISH).toBe(0);
    expect(ch2PolishOn()).toBe(false);
    expect(activeChapterFiles()).toBe(ALL_CHAPTER_FILES);
    expect(chapterById('ch02', STORY_INDEX_CH2)).toBe(ch02);
    expect(storyChapters(STORY_INDEX_CH2)[1]).toBe(ch02);
    expect(storyChapters().map((c) => c.id)).toEqual(['ch01', 'ch02']);   // Chapter 2 itself ships on (story.ch2 1), as the owner approved it
    expect(storyChapters()[1]).toBe(ch02);
    // the chapter's own data carries none of the overlay
    expect(JSON.stringify(ch02)).not.toMatch(/ch02\.b0|c2p0/);
    expect(ch02.beats.length).toBe(17);
  });

  it('at 1 only Chapter 2\'s file differs: Chapter 1 is the same object, and the approved index is untouched', () => {
    withPolish(() => {
      expect(ch2PolishOn()).toBe(true);
      expect(activeChapterFiles()).toBe(POLISHED_CHAPTER_FILES);
      expect(chapterById('ch01')).toBe(ALL_CHAPTER_FILES['01-first-gate']);
      expect(chapterById('ch02', STORY_INDEX_CH2)).toBe(ch02p);
      expect(withoutCh2(() => storyChapters().map((c) => c.id))).toEqual(['ch01']);   // the polish knob never turns Chapter 2 on
      expect(STORY_INDEX.chapters.map((c) => c.id)).toEqual(['ch01']);
    });
  });
});

describe('pass 23: the overlay is data, validated', () => {
  it('lays over the chapter without adding, removing or reordering a beat, and validates against World 2', () => {
    expect(validateChapter(ch02p, ctxOf())).toEqual([]);
    expect(ch02p.beats.map((b) => [b.id, b.kind])).toEqual(ch02.beats.map((b) => [b.id, b.kind]));
    expect([ch02p.placeholder, ch02p.approved]).toEqual([ch02.placeholder, ch02.approved]);   // the owner's approved chapter underneath; the five lines are not (below)
    expect(ch02p.title).toBe(ch02.title);
    expect(ch02p.ending).toEqual(ch02.ending);
    for (const b of ch02p.beats) expect(b.xp ?? 0, b.id).toBe(0);   // still pays nothing
    // every line the chapter had is still there, in its order; the overlay's five sit among them
    const before = chapterLines(ch02).map((l) => l.id), after = chapterLines(ch02p).map((l) => l.id);
    expect(after.filter((id) => !id.startsWith('c2p'))).toEqual(before);
    expect(after.filter((id) => id.startsWith('c2p'))).toEqual(['c2p01', 'c2p02', 'c2p03', 'c2p04', 'c2p05']);
    // the owner's own words are not touched: every line that was there says what it said, and the callers keep the owner's labels
    expect(chapterLines(ch02p).filter((l) => !l.id.startsWith('c2p'))).toEqual(chapterLines(ch02));
    for (const c of W2_CALLERS) expect(callerWords(c.id, c.label), c.id).toBe(c.label);
  });

  it('the drafts: eight strings, the party\'s own voices only, short, clean (the clean-combat rule) and no health claim', () => {
    const drafts = ch2PolishDrafts();
    expect(drafts.length).toBe(8);
    for (const l of CH2_POLISH.lines) expect(['partner', 'player'], l.line.id).toContain(l.line.speaker);
    for (const t of drafts) {
      expect(t.length, t).toBeLessThanOrEqual(120);
      expect(t, t).not.toMatch(/\b(kill|killed|dead|die|dies|death|blood|gore|wound|hurt|destroy|gun|shoot|hate|stupid)\b/i);
      expect(t, t).not.toMatch(/\b(heal|cure|treat|therapy|medical|medicine|doctor|diagnos|anxiety|depress|calorie|weight)\w*/i);
      expect(t, t).not.toMatch(/\[|\]/);   // no bracket tag and no slot of its own
    }
    // the same checks hold for the chapter's own words (an audit of what was built)
    for (const l of chapterLines(ch02)) expect(l.text, l.id).not.toMatch(/\b(kill|killed|dead|die|dies|death|blood|gore|wound|gun)\b/i);
    for (const b of ch02.beats) if ('text' in b) expect(b.text, b.id).not.toMatch(/\b(kill|dead|die|death|blood|destroy)\b/i);
  });

  it('an overlay that names a beat or a line the chapter does not have throws (it must never vanish quietly)', () => {
    expect(() => polishChapter(ch02, { ...CH2_POLISH, setFlags: { 'b99-nope': { x: true } } })).toThrow(/no beat b99-nope/);
    expect(() => polishChapter(ch02, { ...CH2_POLISH, lines: [{ beat: 'b11-mentor', after: 'nope', line: { id: 'x1', speaker: 'partner', text: 'x' } }] })).toThrow(/no line nope/);
    expect(() => polishChapter(ch02, { ...CH2_POLISH, lines: [{ beat: 'b04-first-shots', after: 'c2l01', line: { id: 'x1', speaker: 'partner', text: 'x' } }] })).toThrow(/has no lines/);
    expect(JSON.stringify(polishChapter(ch02))).toBe(JSON.stringify(ch02p));   // pure: the same every time
  });

  it('the beat flags are the city\'s own names for Stormside (cityRestoreLinks CH02_BEAT_FLAGS), on the beats its table names', () => {
    const flagOf = (beatId: string) => Object.keys(ch02p.beats.find((b) => b.id === beatId)?.setFlags ?? {});
    expect(flagOf('b04-first-shots')).toEqual([CH02_BEAT_FLAGS.firstCourt]);
    expect(flagOf('b09-wall')).toEqual([CH02_BEAT_FLAGS.schoolYard]);
    expect(flagOf('b10-downpour')).toEqual([CH02_BEAT_FLAGS.blockCourt]);
    expect(Object.keys(CH2_POLISH.setFlags).length).toBe(3);
    expect(chapterDoneFlag('ch02')).toBe(CH02_DONE);
    // the mentor's beat keeps its own flag beside nothing new
    expect(ch02p.beats.find((b) => b.id === 'b11-mentor')?.setFlags).toEqual({ 'learned:slowTime': true });
  });
});

describe('pass 23: existing saves load unchanged (a real Chapter-1-complete save, a real mid-Chapter-1 save)', () => {
  const fixtures: [string, AdventureSave][] = [['chapter 1 complete', ch1Done], ['mid chapter 1', ch1Mid]];

  it('the fixtures are what they say', () => {
    expect(ch1Done.story.flags[chapterDoneFlag('ch01')]).toBe(true);
    expect(ch1Done.story.beatId).toBeNull();
    expect(ch1Mid.story.chapterId).toBe('ch01');
    expect(ch1Mid.story.beatId).toBeTruthy();
    expect(ch1Mid.story.flags[chapterDoneFlag('ch01')]).toBeUndefined();
  });

  it.each(fixtures)('%s: read back equal to itself, with the knob off and on, and reading is stable', (_name, fx) => {
    for (const on of [false, true]) {
      const read = on ? withPolish(() => readAdventureSave(JSON.stringify(fx), 0)) : readAdventureSave(JSON.stringify(fx), 0);
      expect(read.ok).toBe(true);
      if (!read.ok) continue;
      expect(read.save).toEqual(fx);
      const again = readAdventureSave(JSON.stringify(read.save), 0);
      expect(again.ok && again.save).toEqual(fx);
    }
  });

  it.each(fixtures)('%s: the start screen and the session pick the same place with the knob off and on, in the story as it ships and with Chapter 2 off', (_name, fx) => {
    const pick = () => {
      const p = storyProgress(fx);
      const s = new StorySession({ save: clone(fx), seed: 5 });
      const mode = s.start();
      const out = { p, mode, beat: s.runner.beat?.id ?? null, chapter: s.runner.chapterId, story: clone(s.save.story), world: worldAt(s.map, s.host.player.pos) };
      s.dispose();
      return out;
    };
    const off = pick(), on = withPolish(pick);
    expect(on).toEqual(off);
    // a finished Chapter 1 goes on to Chapter 2, from the hub, at its first beat; mid Chapter 1 stays exactly where it was
    if (fx === ch1Done) expect(off).toMatchObject({ mode: 'chapter', chapter: 'ch02', beat: 'b01-gate-wakes', world: 'hub', p: { kind: 'start', chapterId: 'ch02' } });
    else expect(off).toMatchObject({ mode: 'chapter', chapter: 'ch01', beat: fx.story.beatId, p: { kind: 'continue', chapterId: 'ch01' } });
    expect(off.story.flags).toEqual(fx.story.flags);   // starting writes no flag
    const alone = withoutCh2(pick);
    expect(withoutCh2(() => withPolish(pick))).toEqual(alone);
    if (fx === ch1Done) expect(alone).toMatchObject({ mode: 'free', beat: null, p: { kind: 'explore' } });
    else expect(alone).toEqual({ ...off, p: { ...off.p, chaptersTotal: 1 } });   // the same place; the count on the card is of the chapters there are
    expect(alone.story.flags).toEqual(fx.story.flags);
  });

  it('mid chapter 1: played on to its end with the polish knob on, exactly as with it off', () => {
    const off = runPlaythrough({ seed: 11, save: clone(ch1Mid) });
    const on = withPolish(() => runPlaythrough({ seed: 11, save: clone(ch1Mid) }));
    expect(off.session.runner.done).toBe(true);
    expect(on.ticks).toBe(off.ticks);
    expect(on.beats).toEqual(off.beats);
    expect(on.session.save.story).toEqual(off.session.save.story);
  });
});

describe('pass 23: Chapter 1 complete → Chapter 2 unlocks', () => {
  it('the start screen: EXPLORE with the switch off; with it on, Chapter 2, new, from the real finished save', () => {
    expect(withoutCh2(() => storyProgress(ch1Done))).toMatchObject({ kind: 'explore', chaptersDone: 1, chaptersTotal: 1 });
    expect(storyProgress(ch1Done)).toEqual(storyProgress(ch1Done, STORY_INDEX_CH2));   // on is how it ships
    expect(storyProgress(ch1Done, STORY_INDEX_CH2)).toMatchObject({ kind: 'start', chapterId: 'ch02', chapterNumber: 2, chaptersDone: 1, chaptersTotal: 2, button: 'START' });
    expect(chapterEnding('ch01', ch1Done, STORY_INDEX_CH2)?.next?.chapterId).toBe('ch02');
  });

  it('the upper gate: shut until Chapter 2 is reached, open from its first beat (it still needs flight)', () => {
    const s = new StorySession({ save: clone(ch1Done), seed: 5, index: STORY_INDEX_CH2, map: map2() });
    const gate = () => s.gates.stateOf('gate.w2', { flight: s.save.story.flags[FLAG_FLIGHT_UNLOCKED] === true, reached: (id) => s.reached(id) });
    expect(gate()).toEqual({ open: false, shut: 'unreached' });
    expect(s.start()).toBe('chapter');
    expect(s.runner.chapterId).toBe('ch02');
    expect(s.runner.beat?.id).toBe('b01-gate-wakes');
    expect(gate()).toEqual({ open: true, shut: null });
    expect(s.gates.stateOf('gate.w2', { flight: false, reached: () => true })).toEqual({ open: false, shut: 'flight' });
    s.dispose();
  });

  // THE HANDOFF, in one session: a first-run save plays Chapter 1 to its end with Chapter 2 in the story; the end card closes
  // (session.advance, the hand-off that ships since 2026-12-25); Chapter 2 starts there and plays every beat to its done flag.
  const first = runPlaythrough({ seed: 7, index: STORY_INDEX_CH2, map: map2(), maxSec: 600 });
  const s = first.session;
  const afterCh1 = { done: s.runner.done, mode: s.storyMode, flags: clone(s.save.story.flags), world: worldAt(s.map, s.host.player.pos), beats: Object.keys(first.beats) };
  const mode2 = s.advance();
  const startedAt = s.runner.beat?.id ?? null;
  const second = drive(s, 600);

  it('Chapter 1 ends as it always did (the hub, flight unlocked), and the story is in free roam until the card closes', () => {
    expect(afterCh1.done).toBe(true);
    expect(afterCh1.mode).toBe('free');
    expect(afterCh1.world).toBe('hub');
    expect(afterCh1.flags[chapterDoneFlag('ch01')]).toBe(true);
    expect(afterCh1.flags[FLAG_FUSION_UNLOCKED]).toBe(true);
    expect(afterCh1.flags[FLAG_FLIGHT_UNLOCKED]).toBe(true);
    expect(afterCh1.beats).toEqual(chapterById('ch01')!.beats.map((b) => b.id));
  });

  it('closing the card starts Chapter 2 at its first beat, and it plays every beat in order to its done flag', () => {
    expect(mode2).toBe('chapter');
    expect(startedAt).toBe('b01-gate-wakes');
    expect(second.beats).toEqual(ch02.beats.map((b) => b.id));
    expect(s.runner.done).toBe(true);
    expect(s.storyMode).toBe('free');
    expect(s.save.story.flags[chapterDoneFlag('ch02')]).toBe(true);
    expect(s.save.story.flags[chapterDoneFlag('ch01')]).toBe(true);   // Chapter 1's progress is kept
    expect(s.save.story.clearedBosses).toEqual(['boss.ch1', 'boss.shadow']);
    expect(s.save.story.worldsVisited).toEqual(['w1', 'hub', 'w2']);
    expect(s.save.player.spells.known).toContain('mind.slowTime');
    expect(s.host.errors).toEqual([]);
    expect(second.ticks / 60).toBeLessThan(600);
  });

  it('with nothing left to play, closing a card is free roam, as before (and a second close changes nothing)', () => {
    expect(s.advance()).toBe('free');
    expect(s.runner.done).toBe(true);
    const only1 = withoutCh2(() => runPlaythrough({ seed: 7 }));   // the story with Chapter 2 switched off
    expect(only1.session.advance()).toBe('free');
    expect(only1.session.runner.chapterId).toBe('ch01');
  });

  it('the finished story\'s save round-trips, and the start screen then says EXPLORE (2 of 2)', () => {
    const store = memory();
    expect(storeAdventureSave(s.progressSave(), { now: 1, policy: DEVICE, storage: store }).status).toBe('stored');
    const back = loadAdventureSave({ now: 2, storage: store });
    expect(back.status).toBe('loaded');
    expect(back.save.story.flags[chapterDoneFlag('ch02')]).toBe(true);
    expect(back.save.story.beatId).toBeNull();
    expect(storyProgress(back.save, STORY_INDEX_CH2)).toMatchObject({ kind: 'explore', chaptersDone: 2, chaptersTotal: 2 });
    expect(chapterEnding('ch02', back.save, STORY_INDEX_CH2)).toMatchObject({ next: null, draft: false, spells: ['mind.slowTime'] });   // the owner's approved words: no draft tag
    expect(storyProgress(back.save)).toMatchObject({ kind: 'explore', chaptersDone: 2, chaptersTotal: 2 });
    // with the switch off again, the same save is still a finished story (Chapter 1 of 1) and loads into free roam
    expect(withoutCh2(() => storyProgress(back.save))).toMatchObject({ kind: 'explore', chaptersDone: 1, chaptersTotal: 1 });
  });
});

describe.each([['as built (the polish knob 0)', false], ['with the finish pass (the polish knob 1)', true]] as const)('pass 23: Chapter 2 saved and continued, %s', (_name, polish) => {
  const wrap = <T,>(fn: () => T): T => (polish ? withPolish(fn) : fn());
  const run = wrap(() => runPlaythrough({ save: playthroughSaveCh2(), index: STORY_INDEX_CH2, map: map2(), seed: 7, maxSec: 600 }));

  it('the run finishes and saved at every beat', () => {
    expect(run.session.runner.done).toBe(true);
    const saved = new Set(run.saves.map((x) => x.save.story.beatId).filter(Boolean));
    expect([...saved]).toEqual(ch02.beats.map((b) => b.id));
    expect(run.saves.at(-1)!.reason).toBe('chapter');
  });

  it('every step it saved resumes from a reloaded device save and plays on to the chapter\'s end', () => {
    const seen = new Set<string>();
    const stops = run.saves.filter((x) => {
      const id = x.save.story.beatId;
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    expect(stops.length).toBe(17);
    for (const stop of stops) {
      const at = stop.save.story.beatId!;
      const store = memory();
      expect(storeAdventureSave(stop.save, { now: 1, policy: DEVICE, storage: store }).status, at).toBe('stored');
      const back = loadAdventureSave({ now: 2, storage: store });
      expect(back.status, at).toBe('loaded');
      expect(back.save.story, at).toEqual(clone(stop.save.story));   // the story's place survives the store, field for field
      const p = storyProgress(back.save, STORY_INDEX_CH2);
      expect(p, at).toMatchObject({ kind: 'continue', chapterId: 'ch02', beatCount: 17 });
      expect(ch02.beats[p.beatNumber! - 1].id).toBe(at);
      let first: string | null = null;
      const again = wrap(() => runPlaythrough({
        seed: 11, save: back.save as AdventureSave, index: STORY_INDEX_CH2, map: map2(), maxSec: 600, beforeRun: (x) => { first = x.runner.beat?.id ?? null; },
      }));
      expect(first, 'resumes at the saved beat').toBe(at);
      expect(again.session.runner.done, `from ${at}`).toBe(true);
      const f = again.session.save.story.flags;
      expect(f[chapterDoneFlag('ch02')], at).toBe(true);
      expect([f[chapterDoneFlag('ch01')], f[FLAG_FUSION_UNLOCKED], f[FLAG_FLIGHT_UNLOCKED]], at).toEqual([true, true, true]);
      expect(again.session.save.story.clearedBosses, at).toContain('boss.shadow');
      expect(again.session.save.player.spells.known, at).toContain(CH2.spell);
      expect(again.nonFinite, at).toEqual([]);
      expect(again.session.host.errors, at).toEqual([]);
    }
  });
});

describe('pass 23: the switch turned off again over a save that is mid-Chapter-2', () => {
  const mid = (() => {
    const run = runPlaythrough({ save: playthroughSaveCh2(), index: STORY_INDEX_CH2, map: map2(), seed: 7, maxSec: 600 });
    return clone(run.saves.find((x) => x.save.story.beatId === 'b12-balance')!.save);
  })();

  it('loads, plays as free roam in the hub, and keeps its place in Chapter 2 for when the switch is on again', () => {
    const read = readAdventureSave(JSON.stringify(mid), 0);
    expect(read.ok && read.save.story).toEqual(mid.story);
    expect(withoutCh2(() => storyProgress(mid))).toMatchObject({ kind: 'explore', chaptersDone: 1, chaptersTotal: 1 });
    const s = withoutCh2(() => new StorySession({ save: clone(mid), seed: 5 }));   // Chapter 2 off: no World 2 in the map
    expect(s.ch2).toBeNull();
    expect(s.start()).toBe('free');
    expect(worldAt(s.map, s.host.player.pos)).toBe('hub');           // its World 2 checkpoint is no spawn here: home
    for (let i = 0; i < 120; i++) s.tick();
    expect(s.host.errors).toEqual([]);
    expect(s.progressSave().story).toMatchObject({ chapterId: 'ch02', beatId: 'b12-balance', checkpoint: mid.story.checkpoint });
    const kept = clone(s.progressSave());
    s.dispose();
    // on again: CONTINUE at the same beat
    expect(storyProgress(kept, STORY_INDEX_CH2)).toMatchObject({ kind: 'continue', chapterId: 'ch02', beatNumber: 12 });
    const s2 = new StorySession({ save: kept, seed: 5, index: STORY_INDEX_CH2, map: map2() });
    expect(s2.start()).toBe('chapter');
    expect(s2.runner.beat?.id).toBe('b12-balance');
    expect(worldAt(s2.map, s2.host.player.pos)).toBe('w2');
    s2.dispose();
  });
});

describe('a save in the middle of Chapter 2, in the story as it ships (every new switch 0)', () => {
  const run = runPlaythrough({ save: clone(ch1Done), seed: 7, maxSec: 600 });   // no index, no map: what a player's page builds
  it('is read back as written, and the page puts the player back at their beat, in their world, with the same words on the start screen', () => {
    expect(run.session.runner.done).toBe(true);
    const seen = new Set<string>();
    for (const stop of run.saves) {
      const at = stop.save.story.beatId;
      if (!at || seen.has(at)) continue;
      seen.add(at);
      const store = memory();
      expect(storeAdventureSave(stop.save, { now: 1, policy: DEVICE, storage: store }).status, at).toBe('stored');
      const back = loadAdventureSave({ now: 2, storage: store });
      expect(back.status, at).toBe('loaded');
      expect(back.save.story, at).toEqual(clone(stop.save.story));
      expect(back.save.player, at).toEqual(clone(stop.save.player));
      expect(back.save.partner, at).toEqual(clone(stop.save.partner));
      const place = storyProgress(back.save);
      expect(place, at).toMatchObject({ kind: 'continue', chapterId: 'ch02' });
      expect(ch02.beats[place.beatNumber! - 1].id).toBe(at);
      const s = new StorySession({ save: clone(back.save) as AdventureSave, seed: 5, sideStories: false });   // the side stories ship on since 2026-12-30; they are off here
      expect(s.side, at).toBeNull();
      expect(s.start(), at).toBe('chapter');
      expect([s.runner.chapterId, s.runner.beat?.id]).toEqual(['ch02', at]);
      expect(worldAt(s.map, s.host.player.pos), at).toBe(s.save.story.checkpoint!.worldId);
      s.dispose();
    }
    expect([...seen]).toEqual(ch02.beats.map((b) => b.id));
  });
});

describe('pass 23: the finish pass, played (advStory.chapter2Polish 1)', () => {
  const lifeOf = (place: string, story: AdventureSave['story']) => Math.max(...STORY_PLACES[place].flags.map((f) => lifeFromFlags([f], story, STORY_INDEX_CH2)));
  const relitAt: Record<string, string[]> = {};
  const said: string[] = [];
  const run = withPolish(() => runPlaythrough({
    save: playthroughSaveCh2(), index: STORY_INDEX_CH2, map: map2(), seed: 7, maxSec: 600,
    afterTick: (s) => {
      const v = s.runner.view();
      if (v.active && v.text && said[said.length - 1] !== v.text) said.push(v.text);
      const b = s.runner.beat?.id;
      if (b && !relitAt[b]) relitAt[b] = ['sts.firstcourt', 'sts.schoolyard', 'sts.cornerstore', 'sts.blockcourt', 'sts.stoop', 'sts.fence'].filter((p) => lifeOf(p, s.save.story) >= 1);
    },
  }));
  const asBuilt = runPlaythrough({ save: playthroughSaveCh2(), index: STORY_INDEX_CH2, map: map2(), seed: 7, maxSec: 600 });

  it('plays every beat to the end, as the chapter as built does', () => {
    expect(Object.keys(run.beats)).toEqual(ch02.beats.map((b) => b.id));
    expect(run.session.runner.done).toBe(true);
    expect(run.nonFinite).toEqual([]);
    expect(run.session.host.errors).toEqual([]);
  });

  it('Stormside in the city relights beat by beat: the First Court after beat 4, the School Yard and the store after 9, the Block Court after 10, the rest at the end', () => {
    expect(relitAt['b04-first-shots']).toEqual([]);
    expect(relitAt['b05-storm']).toEqual(['sts.firstcourt']);
    expect(relitAt['b09-wall']).toEqual(['sts.firstcourt']);
    expect(relitAt['b10-downpour']).toEqual(['sts.firstcourt', 'sts.schoolyard', 'sts.cornerstore']);
    expect(relitAt['b11-mentor']).toEqual(['sts.firstcourt', 'sts.schoolyard', 'sts.cornerstore', 'sts.blockcourt']);
    const end = run.session.save.story;
    for (const p of ['sts.firstcourt', 'sts.schoolyard', 'sts.cornerstore', 'sts.blockcourt', 'sts.stoop', 'sts.fence']) expect(lifeOf(p, end), p).toBe(1);
    expect([end.flags['ch02.b04'], end.flags['ch02.b09'], end.flags['ch02.b10']]).toEqual([true, true, true]);
    // as built: nothing wrote them, so Stormside relit only at the chapter's end
    const f = asBuilt.session.save.story.flags;
    expect([f['ch02.b04'], f['ch02.b09'], f['ch02.b10']]).toEqual([undefined, undefined, undefined]);
    // and the flags survive the save's sanitiser
    const read = readAdventureSave(JSON.stringify(run.session.progressSave()), 0);
    expect(read.ok && [read.save.story.flags['ch02.b04'], read.save.story.flags['ch02.answer']]).toEqual([true, end.flags['ch02.answer']]);
  });

  it('the Downpour is said to be restored, and the choice of beat 13 is answered: only the lines for the answer given play', () => {
    const text = (id: string) => CH2_POLISH.lines.find((l) => l.line.id === id)!.line.text;
    const answer = run.session.save.story.flags['ch02.answer'];
    expect(answer).toBe('together');   // the script moves the highlight down, as it does in Chapter 1
    expect(said).toContain(text('c2p01'));
    expect(said).toContain(text('c2p03'));
    expect(said).toContain(text('c2p05'));
    expect(said).not.toContain(text('c2p02'));
    expect(said).not.toContain(text('c2p04'));
    // the other answer plays the other pair (the runner's own rule, on the overlaid beat)
    const s = withPolish(() => sessionAt('b15-pulls-back'));
    s.save.story.flags['ch02.answer'] = 'playing';
    const heard: string[] = [];
    withPolish(() => {
      s.runner.start(ch02p, 'b15-pulls-back');
      for (let i = 0; i < 60 * 40 && s.runner.beat?.id === 'b15-pulls-back'; i++) {
        s.tick();
        const v = s.runner.view();
        if (v.active && v.text && heard[heard.length - 1] !== v.text) heard.push(v.text);
        if (v.active && v.shown >= v.text.length) { s.runner.press(); s.runner.release(); }
      }
    });
    expect(heard).toContain(text('c2p02'));
    expect(heard).not.toContain(text('c2p03'));
    s.dispose();
  });

  it('a caller reads as the owner\'s own words with the knob off, on and in review; the stand-in is only for a slot still open', () => {
    const line = (): string => {
      const s = sessionAt('b07-caller');
      s.tick();
      const o = s.ch2!.objective(s.runner.objective() ?? '');
      s.dispose();
      return o;
    };
    expect(line()).toBe('Homework · answer it');   // the owner filled the slot on 2026-12-25 (names.ts CH2_NAMES)
    expect(withPolish(line)).toBe('Homework · answer it');
    knob.v.set('story.showDraftTags', 1);
    try { expect(withPolish(line)).toBe(`${W2_CALLERS[0].label} · answer it`); } finally { knob.v.delete('story.showDraftTags'); }
    // the rule itself: an open slot reads as the stand-in, filled words win, a caller with no stand-in keeps what it has
    expect(callerWords('caller.first', OPEN_SLOT)).toBe('A voice at the gate');
    expect(callerWords('caller.first', 'Mum at the gate')).toBe('Mum at the gate');
    expect(callerWords('caller.unknown', OPEN_SLOT)).toBe(OPEN_SLOT);
  });

  it('the friend comes onto the court at the pass and is still there after the chapter (as built: outside the fence, then hidden)', () => {
    const E = W2_COURTS.event;
    const onPainted = (p: { x: number; z: number }) => Math.abs(p.x - E.x) <= E.halfW && Math.abs(p.z - E.z) <= E.halfL;
    // after the chapter, in World 2
    const end = withPolish(() => run.session.ch2!.view());
    expect(end.court).toBeNull();                       // the storm is over
    expect(end.friend.onCourt).toBe(true);
    expect(end.friend.pos).toEqual(FRIEND_ON_COURT);
    expect(onPainted(end.friend.pos)).toBe(true);
    const built = asBuilt.session.ch2!.view();
    expect(built.friend.onCourt).toBe(false);           // as built the view hides the friend here (court null)
    expect(onPainted(built.friend.pos)).toBe(false);
    // beat 16: outside the fence until the pass, on the court from it
    const s = withPolish(() => sessionAt('b16-friend'));
    withPolish(() => {
      s.tick();
      const before = s.ch2!.view().friend;
      expect([before.passed, before.onCourt, onPainted(before.pos)]).toEqual([false, false, false]);
      const p = s.host.player; p.pos.x = before.pos.x; p.pos.z = before.pos.z; p.pos.y = 0;
      s.tick();
      const after = s.ch2!.view().friend;
      expect([after.passed, after.onCourt, onPainted(after.pos)]).toEqual([true, true, true]);
    });
    // the same moment with the knob off: passed, and still at the fence
    expect(s.ch2!.view().friend).toMatchObject({ passed: true, onCourt: false });
    s.dispose();
    // a reload after the chapter (the done flag, standing in World 2) finds the friend on the court; in the hub there is no friend
    const done = clone(run.session.progressSave());
    const back = withPolish(() => new StorySession({ save: done, seed: 5, index: STORY_INDEX_CH2, map: map2() }));
    withPolish(() => {
      expect(back.start()).toBe('free');
      back.tick();
      expect(back.ch2!.view().friend.onCourt).toBe(worldAt(back.map, back.host.player.pos) === 'w2');
      back.host.player.pos.x = 0; back.host.player.pos.z = 0; back.host.player.pos.y = 0.3;
      back.tick();
      expect(back.ch2!.view().friend.onCourt).toBe(false);
    });
    back.dispose();
  });

  it('the flight up to the gate: a fusion that runs out on the plaza is asked for again (as built, the party stays unfused below the gate)', () => {
    const stand = (sec: number) => {
      const s = sessionAt('b02-up-to-gate');
      let fusedTicks = 0, starts = 0, was = false, unfusedRun = 0, longestUnfused = 0;
      for (let i = 0; i < sec * 60; i++) {
        s.tick();
        const f = s.host.player.fusion.active;
        if (f) { fusedTicks++; unfusedRun = 0; } else { unfusedRun++; longestUnfused = Math.max(longestUnfused, unfusedRun); }
        if (f && !was) starts++;
        was = f;
      }
      const out = { beat: s.runner.beat?.id, fusedNow: s.host.player.fusion.active, starts, fusedTicks, longestUnfusedSec: longestUnfused / 60, y: s.host.player.pos.y };
      s.dispose();
      return out;
    };
    knob.v.set('advStory.keepFused', 0);   // the game as it was
    const off = stand(150);
    knob.v.delete('advStory.keepFused');
    expect(off.beat).toBe('b02-up-to-gate');
    expect(off.starts).toBe(1);            // fused once, on entering the beat
    expect(off.fusedNow).toBe(false);      // …and it ran out: the gate is 8 m up and nothing in the hub refills the meter
    expect(off.y).toBeLessThan(1);
    const on = withPolish(() => stand(150));
    expect(on.beat).toBe('b02-up-to-gate');
    expect(on.starts).toBeGreaterThan(1);
    expect(on.longestUnfusedSec).toBeLessThan(REFUSE_AFTER_SEC + 2);   // never left unfused for long
    // the same fix on its own switch, with none of the drafted lines
    // (it ships on: a player who lingered was left under the gate until a reload)
    expect(keepFusedOn()).toBe(true);
    {
      expect(ch2PolishOn()).toBe(false);
      expect(storyChapters()[1]).toBe(ch02);
      const alone = stand(150);
      expect([alone.beat, alone.starts]).toEqual(['b02-up-to-gate', on.starts]);
      expect(alone.longestUnfusedSec).toBeLessThan(REFUSE_AFTER_SEC + 2);
    }
  });
});
