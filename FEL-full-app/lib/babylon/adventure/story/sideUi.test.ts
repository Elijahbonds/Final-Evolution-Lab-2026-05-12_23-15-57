// Quality pass 30 (wave 8 loose ends of pass 24; docs/CHAPTER-3-AND-SIDE-STORIES.md §7): the side stories' tracker and end
// card as far as the page. `advStory.sideStories` ships 1, and at 0 nothing is bound, there are no rows and no ending. On, the
// pause screen can ask for the rows and a finished side story raises the chapter card's own shape. Nothing here was seen: these
// are the sim's facts, a server render of the two components, and the page's wiring read from source.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { SideStoryEnd, SideTrackerList } from '@/components/adventure/SideStories';
import { StoryEndCard } from '@/components/adventure/StoryEndCard';
import type { AdventureSave } from '../contracts';
import { createInputMapper } from '../host/inputMap';
import { createPlaythroughDriver, runPlaythrough } from './playthrough';
import { chapterEnding } from './progress';
import { chapterDoneFlag } from './flags';
import { CH2 } from './ch2';
import { StorySession } from './session';
import { shownEnding } from './shown';
import { SIDE_STORIES, sideStoryById } from './sideData';
import { ADV_STORY_SIDE_STORIES, sideDoneFlag, type SideTrackerRow } from './sideStories';
import { SIDE_STATE_WORDS, SideUiBridge, sideEnding, sideMissingWords, sideRowLine, sideRowState, sideUi } from './sideUi';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const mentor = sideStoryById('side.mentor.lamplight')!;
const rival = sideStoryById('side.rival.echo')!;
const ch1Run = runPlaythrough({ seed: 7 });
const ch1Done = clone(ch1Run.saves.at(-1)!.save) as AdventureSave;
ch1Done.story.flags[chapterDoneFlag(CH2.chapterId)] = true;
const EXIT = { href: '/play', label: 'Back to Play' };
const html = (el: ReturnType<typeof createElement>): string => renderToStaticMarkup(el);
beforeEach(() => { sideUi.bind(null); });   // the playthrough above is a session of its own, and it binds too now that the side stories ship on
afterEach(() => { resetFeelForTests(); sideUi.bind(null); });

const row = (o: Partial<SideTrackerRow>): SideTrackerRow => ({
  id: 'side.mentor.x', kind: 'mentor', castId: 'guide', title: '[PLACEHOLDER] Side story — The Dark Lamp', state: 'available',
  missing: [], beatNumber: null, beatCount: 5, objective: null, hint: '[DRAFT] Someone is waiting at the south landing', ...o,
});

describe('wave 8: the side stories on the page (advStory.sideStories)', () => {
  it('the switch ships 1 (2026-12-30), and a session with it off binds nothing: no rows (the one empty list), no ending', () => {
    expect(ADV_STORY_SIDE_STORIES).toBe(1);
    const empty = sideUi.rows();
    const s = new StorySession({ save: clone(ch1Done), seed: 3, sideStories: false });
    expect(s.start()).toBe('free');
    expect(s.side).toBeNull();
    expect(sideUi.bound).toBe(false);
    expect(sideUi.rows()).toBe(empty);
    expect(sideUi.rows()).toHaveLength(0);
    expect(sideUi.getEnding()).toBeNull();
    for (let i = 0; i < 120; i++) s.tick();
    expect(sideUi.getEnding()).toBeNull();
    s.dispose();
    // and the two components draw nothing at all
    expect(html(createElement(SideTrackerList, { rows: sideUi.rows() }))).toBe('');
    expect(html(createElement(SideStoryEnd, { ending: sideUi.getEnding(), exit: EXIT }))).toBe('');
  });

  it('a session with it on binds its director: the tracker rows are the save\'s of the moment it is asked, and disposing unbinds', () => {
    const s = new StorySession({ save: clone(ch1Done), seed: 3, sideStories: true });
    expect(s.start()).toBe('free');
    expect(sideUi.bound).toBe(true);
    expect(sideUi.rows()).toEqual(s.side!.rows());
    expect(sideUi.rows()[0]).toMatchObject({ id: mentor.id, state: 'available', hint: mentor.hint });
    // pulled, not cached: a flag the save gains is in the next answer
    s.save.story.flags[sideDoneFlag(mentor.id)] = true;
    expect(sideUi.rows()[0]).toMatchObject({ id: mentor.id, state: 'done' });
    // a second session that is disposed later does not unbind this one's director
    const other = new StorySession({ save: clone(ch1Done), seed: 4, sideStories: false });
    other.dispose();
    expect(sideUi.bound).toBe(true);
    s.dispose();
    expect(sideUi.bound).toBe(false);
    expect(sideUi.rows()).toHaveLength(0);
  });

  it('a side story played to its end raises its card once, after its XP is in; closing it takes it down; a chapter\'s card is never raised for it', () => {
    const chapters: string[] = [];
    const s = new StorySession({ save: clone(ch1Done), seed: 3, sideStories: true, onEvent: (e) => { if (e.kind === 'chapter') chapters.push(e.chapterId); } });
    expect(s.start()).toBe('free');
    let heard = 0;
    const off = sideUi.subscribe(() => { heard++; });
    const mapper = createInputMapper();
    s.host.setInputSource(s.host.playerId, (out) => mapper.fill(out, { camYaw: 0, state: s.host.player.state }));
    const driver = createPlaythroughDriver(s, mapper);
    let upWhilePlaying = 0;
    for (let i = 0; i < 240 * 60 && s.save.story.flags[sideDoneFlag(mentor.id)] !== true; i++) {
      driver.step(); s.tick();
      if (s.side!.active && sideUi.getEnding()) upWhilePlaying++;
    }
    expect(s.save.story.flags[sideDoneFlag(mentor.id)]).toBe(true);
    expect(upWhilePlaying).toBe(0);
    expect(heard).toBe(1);
    const e = sideUi.getEnding()!;
    expect(e).toMatchObject({
      chapterId: mentor.id, chapterNumber: 0, chapterTitle: 'Side story — The Dark Lamp', placeholder: true, draft: true,
      xp: mentor.reward.xp, spells: [], unlocked: [], next: null, continued: null,
    });
    expect(e.recap).toBe('You walked back out to the first lamp and woke it. Some jobs only make sense once they are done.');
    expect(e.level).toBe(s.progressSave().player.level);
    expect(chapters).toEqual([]);                                   // the page's chapter end (and chapter pay) never hears a side story
    expect(sideUi.rows()[0]).toMatchObject({ id: mentor.id, state: 'done' });
    sideUi.dismiss();
    expect(sideUi.getEnding()).toBeNull();
    expect(heard).toBe(2);
    sideUi.dismiss();
    expect(heard).toBe(2);
    off();
    s.dispose();
  });

  it('the ending is the chapter card\'s own shape, a draft by rule, built from the data with no new words', () => {
    for (const st of SIDE_STORIES) {
      const e = sideEnding(st, st.reward.xp, 3);
      expect(e.draft, st.id).toBe(true);
      expect(e.placeholder, st.id).toBe(true);
      expect(e.chapterTitle, st.id).not.toMatch(/^\[/);
      expect(e.recap, st.id).toBeTruthy();
      expect(Object.keys(e).sort(), st.id).toEqual(Object.keys(chapterEnding('ch01', ch1Done)!).sort());
    }
    expect(sideEnding({ id: 'side.x', title: '[PLACEHOLDER] T' }, 0, 1).recap).toBeNull();
  });

  it('the bridge: bind and unbind take an ending down, a source that throws reads as no rows', () => {
    const b = new SideUiBridge();
    const src = { rows: (): SideTrackerRow[] => [row({})] };
    b.bind(src);
    expect(b.rows()).toHaveLength(1);
    b.finish(sideEnding(mentor, 40, 2));
    expect(b.getEnding()).not.toBeNull();
    b.unbind({ rows: () => [] });                                   // not the bound one: nothing happens
    expect(b.bound).toBe(true);
    expect(b.getEnding()).not.toBeNull();
    b.unbind(src);
    expect([b.bound, b.getEnding(), b.rows().length]).toEqual([false, null, 0]);
    b.bind({ rows: () => { throw new Error('x'); } });
    expect(b.rows()).toHaveLength(0);
  });
});

describe('wave 8: the tracker\'s words and its list', () => {
  it('what is missing, in plain words (never a flag name or a chapter id)', () => {
    expect(sideMissingWords('finish ch02')).toBe('Finish Chapter 2');
    expect(sideMissingWords('finish ch12')).toBe('Finish Chapter 12');
    expect(sideMissingWords('finish side.mentor.lamplight')).toBe('Finish another side story first');
    expect(sideMissingWords('bond 10')).toBe('Reach bond 10 with your partner');
    expect(sideMissingWords('reputation step 2')).toBe('Grow your reputation');
    expect(sideMissingWords('flag ch02.answer')).toBe('Something else in the story comes first');
    // every line the two drafts can produce is covered, and none leaks an id
    for (const st of SIDE_STORIES) {
      const r = row({ state: 'locked', missing: [...(st.unlock.chaptersDone ?? []).map((c) => `finish ${c}`), ...(st.unlock.bondMin !== undefined ? [`bond ${st.unlock.bondMin}`] : [])] });
      const line = sideRowLine(r);
      if (r.missing.length > 0) { expect(line, st.id).toBeTruthy(); expect(line!, st.id).not.toMatch(/ch0|side\.|flag /); }
    }
    expect(sideRowLine(row({ state: 'locked', missing: ['flag a', 'flag b'] }))).toBe('Something else in the story comes first');
  });

  it('a row\'s second line and its state chip, for each of the four states', () => {
    expect(sideRowLine(row({}))).toBe('[DRAFT] Someone is waiting at the south landing');
    expect(sideRowState(row({}))).toBe(SIDE_STATE_WORDS.available);
    const active = row({ state: 'active', hint: null, beatNumber: 3, objective: '[DRAFT] Send the grey off the old lamp' });
    expect(sideRowLine(active)).toBe('[DRAFT] Send the grey off the old lamp');
    expect(sideRowState(active)).toBe('NOW · STEP 3 OF 5');
    expect(sideRowLine(row({ state: 'done', hint: null }))).toBeNull();
    expect(sideRowState(row({ state: 'done' }))).toBe('DONE');
    expect(sideRowState(row({ state: 'locked' }))).toBe('LOCKED');
    // foes are sent off and restored in this story's words; the tracker adds none of its own about them
    for (const w of Object.values(SIDE_STATE_WORDS)) expect(w).not.toMatch(/kill|dead|die|destroy|defeat/i);
  });

  it('the list: one row per story, the state in words, a player sees no bracket tag; the owner\'s review shows them and a DRAFT chip', () => {
    const rows = [
      row({}),
      row({ id: rival.id, kind: 'rival', title: rival.title, state: 'locked', hint: null, missing: ['finish ch02', 'bond 10'] }),
    ];
    const plain = html(createElement(SideTrackerList, { rows }));
    expect(plain).toContain('data-testid="adventure-side-tracker"');
    expect(plain.split('data-testid="adventure-side-row"').length - 1).toBe(2);
    expect(plain).toContain('SIDE STORIES');
    expect(plain).toContain('Someone is waiting at the south landing');
    expect(plain).toContain('Finish Chapter 2 · Reach bond 10 with your partner');
    expect(plain).toContain('WAITING');
    expect(plain).toContain('LOCKED');
    expect(plain).toContain('MENTOR');
    expect(plain).toContain('RIVAL');
    expect(plain).not.toMatch(/\[PLACEHOLDER\]|\[DRAFT\]/);
    expect(plain).not.toContain('adventure-side-draft');
    expect(plain).not.toMatch(/<button|<a /);                       // a read-only list: no control that could do nothing
    const review = html(createElement(SideTrackerList, { rows, tags: true }));
    expect(review).toContain('[PLACEHOLDER] Side story — The Dark Lamp');
    expect(review).toContain('adventure-side-draft');
    expect(html(createElement(SideTrackerList, { rows: [] }))).toBe('');
  });
});

describe('wave 8: the end card takes a side story additively', () => {
  const chapter = chapterEnding('ch01', ch1Done)!;

  it('a chapter\'s card is the card it was: its heading, its test id and its label, and no word of a side story', () => {
    const before = html(createElement(StoryEndCard, { ending: shownEnding(chapter), exit: EXIT, onExplore: () => {} }));
    const named = html(createElement(StoryEndCard, { ending: shownEnding(chapter), exit: EXIT, onExplore: () => {}, kind: 'chapter' }));
    expect(named).toBe(before);
    expect(before).toContain('data-testid="story-end-card"');
    expect(before).toContain('aria-label="Chapter complete"');
    expect(before.replace(/<!-- -->/g, '')).toContain(`CHAPTER ${chapter.chapterNumber} COMPLETE`);
    expect(before).not.toMatch(/SIDE STORY|side-end-card|fight-ends/);
  });

  it('a side story\'s card says so, shows its recap and what it paid, and a player sees no draft tag', () => {
    const e = sideEnding(mentor, mentor.reward.xp, 4);
    const card = html(createElement(SideStoryEnd, { ending: e, exit: EXIT }));
    expect(card).toContain('data-testid="side-end-card"');
    expect(card).toContain('aria-label="Side story complete"');
    expect(card).toContain('SIDE STORY COMPLETE');
    expect(card).not.toMatch(/CHAPTER/);
    expect(card).toContain('Side story — The Dark Lamp');
    expect(card).toContain('You walked back out to the first lamp and woke it.');
    expect(card).toContain(`+${mentor.reward.xp} Open Run XP · level 4`);
    expect(card).toContain('Keep exploring');
    expect(card).not.toMatch(/\[PLACEHOLDER\]|\[DRAFT\]|story-end-draft|story-end-next|story-end-continued/);
    // the owner's review: the DRAFT chip, as on a draft chapter's card
    setFeelUser(true); setFeelSession(null);
    expect(setFeelOverride('story.showDraftTags', 1)).not.toBeNull();
    expect(html(createElement(SideStoryEnd, { ending: e, exit: EXIT }))).toContain('story-end-draft');
  });

  it('the page mounts the tracker beside the SKILLS entry and the card where a chapter\'s goes; the mode file is not edited for either', () => {
    const page = readFileSync('app/play/adventure/stage.tsx', 'utf8');
    expect(page).toMatch(/<SkillTreeEntry \/>\s*<SideStoryTracker \/>/);
    expect(page.split('<SideStoryTracker />').length - 1).toBe(1);
    expect(page).toContain('{gate === \'ready\' && playing && !ui.ending && !ui.dialogue && <SideStoryEnd ending={sideEnd} exit={exit} />}');
    expect(page).toContain('!ui.dialogue && !ui.ending && !sideEnd && (');   // the touch buttons are not drawn over the card
    const mode = readFileSync('lib/babylon/modes/AdventureMode.ts', 'utf8');
    expect(mode).not.toMatch(/sideUi|fightEnds/);
  });
});
