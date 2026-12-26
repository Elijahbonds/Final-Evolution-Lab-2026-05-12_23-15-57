// lane/story (2026-11-21; docs/STORY-FINISH-PLAN.md): where the player is in the story (the start screen's START / CONTINUE / EXPLORE)
// and what a chapter's end card says. Played, not assumed: the chapter is run headless to its end, and from EVERY step it saved on
// the way, the save is written to a device store, read back as a reload would, and the chapter is played on from it to its end —
// the save-and-continue proof. The end card's words are data: [DRAFT] until the owner approves them, and Chapter 1's were approved as
// drafted (owner 2026-12-03, card v14), so they ship with no mark. The [DRAFT] rule's mutation checks run on a placeholder copy.
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave, type AdventureSave } from '../contracts';
import { loadAdventureSave, storeAdventureSave, type SaveStorage } from '../save';
import { STARTER_SPELLS } from '../magic/spells';
import { buildStoryMap } from '../world/story/storyMap';
import { PARTNER_BOLT } from './chapter';
import { MANUSCRIPTS, STORY_INDEX, STORY_INDEX_CH2, activeStoryIndex, chapterById, storyChapters } from './data';
import { chapterDoneFlag, FLAG_FLIGHT_UNLOCKED } from './flags';
import { DRAFT_PREFIX, validateChapter, validateStoryIndex, type StoryChapter, type StoryIndex } from './format';
import { runPlaythrough } from './playthrough';
import { bare, chapterEnding, progressLine, SHUT_GATE_LINE, STORY_SHUT_GATE_LINE, storyProgress } from './progress';
import { partnerFromPick } from './party';
import { OWNER_CARD_2026_12_25, OWNER_CARD_V14 } from './names';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const ch1 = chapterById('ch01')!;
/** Chapter 1 and the index as they were before the card: placeholders, with [DRAFT] words. */
const placeholderCh1 = (): StoryChapter => {
  const p = clone(ch1); p.placeholder = true; p.title = `[PLACEHOLDER] ${ch1.title}`; delete p.approved;
  p.ending = { recap: `${DRAFT_PREFIX} ${ch1.ending!.recap}` };
  return p;
};
const placeholderIndex = (): StoryIndex => {
  const ix = clone(STORY_INDEX); ix.placeholder = true; delete ix.approved;
  ix.chapters = ix.chapters.map((e) => (e.id === 'ch01' ? { ...e, title: `[PLACEHOLDER] ${e.title}` } : e));
  ix.ending = { title: `${DRAFT_PREFIX} ${STORY_INDEX.ending!.title}`, text: `${DRAFT_PREFIX} ${STORY_INDEX.ending!.text}` };
  return ix;
};
const memory = (): SaveStorage & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
};
const DEVICE = { device: true, server: false } as unknown as Parameters<typeof storeAdventureSave>[1]['policy'];

describe('the start screen: START, CONTINUE, EXPLORE', () => {
  it('a fresh save STARTs Chapter 1', () => {
    const p = storyProgress(emptyAdventureSave(0));
    expect(p).toMatchObject({ kind: 'start', chapterId: 'ch01', chapterNumber: 1, button: 'START', chaptersDone: 0, chaptersTotal: 2, placeholder: false });   // two chapters since story.ch2 shipped 1 (owner 2026-12-25)
    expect(storyProgress(emptyAdventureSave(0), STORY_INDEX)).toMatchObject({ kind: 'start', chapterId: 'ch01', chaptersDone: 0, chaptersTotal: 1 });   // Chapter 1's own index, as before
    expect(p.chapterTitle).toBe(bare(ch1.title));
    expect(p.chapterTitle).toBe('Chapter 1 — Where You Go, I Go');   // the owner's title (card v14)
    expect(p.chapterTitle).not.toMatch(/PLACEHOLDER/);
    expect(progressLine(p)).toBe('CHAPTER 1');
  });

  it('a save mid-chapter CONTINUEs at its saved step, and says which', () => {
    const s = emptyAdventureSave(0);
    s.story.chapterId = 'ch01'; s.story.beatId = 'b08-camp1';
    const p = storyProgress(s);
    expect(p).toMatchObject({ kind: 'continue', chapterId: 'ch01', button: 'CONTINUE', beatNumber: 8, beatCount: ch1.beats.length, beatLine: 'Clear the camp' });
    expect(progressLine(p)).toBe(`CHAPTER 1 · 8 OF ${ch1.beats.length} · Clear the camp`);
  });

  it('every chapter played: EXPLORE THE COURT (the hub, Crossroads Court, is free roam until the next chapter lands)', () => {
    const s = emptyAdventureSave(0);
    s.story.chapterId = 'ch01'; s.story.beatId = null; s.story.flags[chapterDoneFlag('ch01')] = true;
    // Chapter 1's own index (the story with story.ch2 at 0): one chapter, played
    const p1 = storyProgress(s, STORY_INDEX);
    expect(p1).toMatchObject({ kind: 'explore', chapterId: null, button: 'EXPLORE THE COURT', chaptersDone: 1, chaptersTotal: 1 });
    expect(progressLine(p1)).toBe('ALL 1 CHAPTER PLAYED · CROSSROADS COURT IS YOURS TO EXPLORE');
    // the story as it ships (story.ch2 1, owner 2026-12-25): a finished Chapter 1 STARTs Chapter 2, under the owner's title
    const next = storyProgress(s);
    expect(next).toMatchObject({ kind: 'start', chapterId: 'ch02', chapterNumber: 2, chapterTitle: 'Chapter 2 — Play Through It', button: 'START', placeholder: false, chaptersDone: 1, chaptersTotal: 2 });
    expect(progressLine(next)).toBe('CHAPTER 2 · NEW');
    // and both played is EXPLORE
    s.story.chapterId = 'ch02'; s.story.flags[chapterDoneFlag('ch02')] = true;
    const p = storyProgress(s);
    expect(p).toMatchObject({ kind: 'explore', chapterId: null, button: 'EXPLORE THE COURT', chaptersDone: 2, chaptersTotal: 2 });
    expect(progressLine(p)).toBe('ALL 2 CHAPTERS PLAYED · CROSSROADS COURT IS YOURS TO EXPLORE');
  });

  it('with a second chapter in the index, a finished first chapter STARTs the second, and its end card names it (no rule edit)', () => {
    const ch2 = { ...clone(ch1), id: 'ch02', number: 2, title: '[PLACEHOLDER] Two' } as StoryChapter;
    const ix: StoryIndex = { ...clone(STORY_INDEX), chapters: [...STORY_INDEX.chapters, { id: 'ch02', file: 'two', worldId: 'w1', title: ch2.title }] };
    const files = { '01-first-gate': ch1, two: ch2 };
    const s = emptyAdventureSave(0);
    s.story.chapterId = 'ch01'; s.story.flags[chapterDoneFlag('ch01')] = true;
    expect(storyProgress(s, ix, files)).toMatchObject({ kind: 'start', chapterId: 'ch02', chapterNumber: 2, chapterTitle: 'Two', chaptersDone: 1, chaptersTotal: 2 });
    expect(progressLine(storyProgress(s, ix, files))).toBe('CHAPTER 2 · NEW');
    const e = chapterEnding('ch01', s, ix, files)!;
    expect(e.next).toEqual({ chapterId: 'ch02', chapterTitle: 'Two' });
    expect(e.continued).toBeNull();
  });
});

describe('Chapter 1 played to the end: its end card, and CONTINUE from every step it saved', () => {
  const run = runPlaythrough({ seed: 7 });
  const s = run.session;
  const end = s.progressSave();

  it('the chapter finishes and its end card says what it paid and what comes next: Chapter 2 (and, on Chapter 1\'s own index, "to be continued")', () => {
    expect(s.runner.done).toBe(true);
    // the card on Chapter 1's own index (card v14's words; the story with story.ch2 at 0), every line as before
    const e = chapterEnding('ch01', end, STORY_INDEX)!;
    expect(e).toBeTruthy();
    expect(e.chapterNumber).toBe(1);
    expect(e.xp).toBe(ch1.beats.reduce((n, b) => n + (b.xp ?? 0), 0));
    expect(e.xp).toBe(370);
    expect(e.level).toBe(end.player.level);
    expect(e.level).toBeGreaterThan(1);
    expect(e.spells).toEqual([`bolt.${end.partner!.element}`]);
    expect(end.player.spells.known).toContain(e.spells[0]);
    expect(e.unlocked).toEqual(['fusion', 'flight']);
    expect(e.next).toBeNull();                        // the index has no chapter after ch01 yet
    expect(e.continued?.title).toBe('To be continued');
    expect(e.continued?.text.length).toBeGreaterThan(10);
    expect(e.recap).toBe(ch1.ending!.recap);
    expect(e.draft).toBe(false);                      // the owner approved these words (card v14)
    expect(e.chapterTitle).toBe('Chapter 1 — Where You Go, I Go');
    expect(`${e.recap} ${e.continued?.title} ${e.continued?.text} ${e.chapterTitle}`).not.toMatch(/\[(DRAFT|PLACEHOLDER)\]/);
    // a returning player is told the chapters are played
    expect(storyProgress(end, STORY_INDEX).kind).toBe('explore');
    // the card as it ships (story.ch2 1, owner 2026-12-25): the same card, and what comes next is Chapter 2 under the owner's title
    const shipped = chapterEnding('ch01', end)!;
    expect(shipped).toEqual({ ...e, next: { chapterId: 'ch02', chapterTitle: 'Chapter 2 — Play Through It' }, continued: null });
    expect(shipped.draft).toBe(false);
    // a returning player STARTs Chapter 2
    expect(storyProgress(end)).toMatchObject({ kind: 'start', chapterId: 'ch02', button: 'START' });
    // Chapter 2's own card: no pay, Timeout learned, the owner's "to be continued", no draft mark
    const done2 = clone(end); done2.story.flags[chapterDoneFlag('ch02')] = true;
    expect(chapterEnding('ch02', done2)).toMatchObject({
      chapterNumber: 2, chapterTitle: 'Chapter 2 — Play Through It', placeholder: false, xp: 0, spells: ['mind.slowTime'], next: null, draft: false,
      recap: "The storm came for your court. You answered the voices without running, outplayed your own shadow, and kept the lights on. And you didn't play alone: your friend is on the court now.",
      continued: { title: 'To be continued', text: 'Next: you break out of the storm, and the world opens up.' },
    });
  });

  it('after the chapter the hub is free roam; its gates with no chapter behind them answer shut (the HUD then says so)', () => {
    expect(s.storyMode).toBe('free');
    expect(s.runner.objective()).toBeNull();
    const shut = [...s.map.worlds.get('hub')!.gates].filter((g) => !g.to);
    expect(shut.length).toBeGreaterThan(0);
    for (const g of shut) {
      s.host.player.pos.x = g.pos.x; s.host.player.pos.y = g.pos.y; s.host.player.pos.z = g.pos.z;
      expect(s.runtime.gateAt(), g.id).toEqual({ id: g.id, open: false });
    }
    expect(SHUT_GATE_LINE).toBe('This gate is still asleep');
    expect(STORY_SHUT_GATE_LINE).toBe(1);
  });

  it('every step the chapter saved resumes from a reloaded device save and plays on to the end', () => {
    const seen = new Set<string>();
    const stops = run.saves.filter((x) => x.save.story.beatId && !seen.has(x.save.story.beatId) && seen.add(x.save.story.beatId));
    expect(stops.length).toBeGreaterThanOrEqual(ch1.beats.length - 1);   // a save at (nearly) every beat: the "saved at every step" line
    for (const stop of stops) {
      const dev = memory();
      expect(storeAdventureSave(stop.save, { now: 1, policy: DEVICE, storage: dev }).status).toBe('stored');
      const back = loadAdventureSave({ now: 2, storage: dev });
      expect(back.status, stop.save.story.beatId!).toBe('loaded');
      const p = storyProgress(back.save);
      expect(p.kind, stop.save.story.beatId!).toBe('continue');
      expect(ch1.beats[p.beatNumber! - 1].id).toBe(stop.save.story.beatId);
      let first: string | null = null;
      const again = runPlaythrough({ seed: 11, save: back.save as AdventureSave, beforeRun: (x) => { first = x.runner.beat?.id ?? null; } });
      expect(first, 'resumes at the saved beat').toBe(stop.save.story.beatId);
      expect(again.session.runner.done, `from ${stop.save.story.beatId}`).toBe(true);
      expect(again.session.save.story.flags[chapterDoneFlag('ch01')]).toBe(true);
      expect(again.session.save.story.flags[FLAG_FLIGHT_UNLOCKED]).toBe(true);
      expect(again.session.host.errors).toEqual([]);
    }
  });
});

describe('the end card\'s words are data: [DRAFT] until the owner approves them (Chapter 1\'s are approved, card v14)', () => {
  const map = buildStoryMap();
  const worlds = new Map([...map.worlds.values()].map((w) => [w.id, {
    spawns: new Set(Object.keys(w.spawns)), encounters: new Set(w.encounters.map((e) => e.id)), gates: new Set(w.gates.map((g) => g.id)),
    callers: new Set((w.callers ?? []).map((c) => c.id)),
  }]));
  const ctx = (c: StoryChapter) => ({
    cast: new Set(Object.keys(activeStoryIndex().cast)), worlds, manuscript: c.manuscript ? MANUSCRIPTS[c.manuscript] ?? null : null,
    spells: new Set([...STARTER_SPELLS.map((x) => x.id), PARTNER_BOLT]),
  });

  it('the shipped chapters and indexes carry their endings, approved (Chapter 1: card v14; Chapter 2: owner 2026-12-25) and with no mark', () => {
    expect(storyChapters().map((c) => [c.id, c.approved])).toEqual([['ch01', OWNER_CARD_V14], ['ch02', OWNER_CARD_2026_12_25]]);
    for (const c of storyChapters()) {
      expect(c.ending?.recap.startsWith(DRAFT_PREFIX), c.id).toBe(false);
      expect(validateChapter(c, ctx(c))).toEqual([]);
    }
    expect(STORY_INDEX.approved).toBe(OWNER_CARD_V14);
    expect(STORY_INDEX.ending?.title).toBe('To be continued');
    expect(STORY_INDEX.ending?.text.startsWith(DRAFT_PREFIX)).toBe(false);
    expect(activeStoryIndex()).toBe(STORY_INDEX_CH2);
    expect(STORY_INDEX_CH2.approved).toBe(OWNER_CARD_2026_12_25);
    expect(STORY_INDEX_CH2.ending).toEqual({ title: 'To be continued', text: 'Next: you break out of the storm, and the world opens up.' });
  });

  it('a placeholder chapter whose recap loses its [DRAFT] mark fails, as does an empty or overlong one (mutation checks)', () => {
    expect(validateChapter(placeholderCh1(), ctx(placeholderCh1()))).toEqual([]);
    const bad = placeholderCh1(); bad.ending = { recap: 'Written by nobody.' };
    expect(validateChapter(bad, ctx(bad)).join('\n')).toMatch(/recap must start \[DRAFT\]/);
    const empty = placeholderCh1(); empty.ending = { recap: ' ' };
    expect(validateChapter(empty, ctx(empty)).join('\n')).toMatch(/no recap/);
    const long = placeholderCh1(); long.ending = { recap: `${DRAFT_PREFIX} ${'x'.repeat(300)}` };
    expect(validateChapter(long, ctx(long)).join('\n')).toMatch(/longer than 280/);
    const longApproved = clone(ch1); longApproved.ending = { recap: 'x'.repeat(300) };
    expect(validateChapter(longApproved, ctx(longApproved)).join('\n')).toMatch(/longer than 280/);
  });

  it('a placeholder index whose "to be continued" loses its [DRAFT] mark fails (mutation check)', () => {
    const chapters = new Map(storyChapters().map((c) => [c.id, c]));
    const ok = validateStoryIndex(STORY_INDEX, chapters, new Set(map.worlds.keys()));
    expect(ok).toEqual([]);
    const pch = new Map([['ch01', placeholderCh1()]]);
    expect(validateStoryIndex(placeholderIndex(), pch, new Set(map.worlds.keys()))).toEqual([]);
    const ix = placeholderIndex(); ix.ending = { title: 'To be continued', text: `${DRAFT_PREFIX} x` };
    expect(validateStoryIndex(ix, pch, new Set(map.worlds.keys())).join('\n')).toMatch(/ending title must start \[DRAFT\]/);
  });

  it('a placeholder chapter\'s end card still says DRAFT (the rule a Chapter 2 draft ships under)', () => {
    const s = emptyAdventureSave(0); s.story.flags.fusionUnlocked = true; s.story.flags.flightUnlocked = true;
    const ix = placeholderIndex();
    const e = chapterEnding('ch01', s, ix, { '01-first-gate': placeholderCh1() })!;
    expect(e.draft).toBe(true);
    expect(e.recap).toBe(ch1.ending!.recap);                  // bare: the mark is a tag on screen, not words
    expect(chapterEnding('ch01', s)!.draft).toBe(false);
  });

  it('a partner-less save still gets a card (no element: the plain bolt)', () => {
    const s = emptyAdventureSave(0);
    s.story.flags.fusionUnlocked = true; s.story.flags.flightUnlocked = true;
    expect(chapterEnding('ch01', s)?.spells).toEqual(['bolt']);
    const withPartner = { ...s, partner: partnerFromPick({ kind: 'creature', speciesId: 'strideraptor' }) };
    expect(chapterEnding('ch01', withPartner)?.spells[0]).toMatch(/^bolt\.\w+$/);
    expect(chapterEnding('nope', s)).toBeNull();
  });
});
