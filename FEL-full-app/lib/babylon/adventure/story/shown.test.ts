// lane/story (coordinator 2026-11-21: "Players must never see the literal bracket tags"). Chapter 1 is played to its end headless, and
// every story string that reaches a player's screen is built the way AdventureMode builds it and RENDERED (the dialogue box and the
// end card as markup; the HUD's spell and partner line, the objective line and the start screen as the stage writes them). With
// story.showDraftTags at 0 (the default) nothing rendered says [PLACEHOLDER] or [DRAFT] and no tag chip shows; at 1 (the owner's
// review) the chips are back — the mutation check. The DATA keeps its marks (progress.test / data.test hold that).
// owner 2026-12-03 (card v14): Chapter 1's words, the spells and the story's names are the owner's now, so they carry no mark; the
// A2 monsters and the moves the owner has not named still do, and the chip checks run on a placeholder copy of Chapter 1.
import { afterEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DialogueBox } from '@/components/adventure/DialogueBox';
import { StoryEndCard } from '@/components/adventure/StoryEndCard';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { STARTER_SPELLS } from '../magic/spells';
import { MONSTERS } from '../combat/monsters/defs';
import { SPELL_NAMES } from './names';
import type { StoryChapter, StoryIndex } from './format';
import { emptyAdventureSave } from '../contracts';
import { STORY_INDEX, chapterById, storyChapters } from './data';
import { runPlaythrough } from './playthrough';
import { chapterEnding, progressLine, storyProgress } from './progress';
import { shown, shownDialogue, shownEnding, shownOrNull, showDraftTags, STORY_SHOW_DRAFT_TAGS } from './shown';
import type { StoryDialogueSnapshot, StoryUiCommands } from './uiBridge';

const TAGS = /\[(PLACEHOLDER|DRAFT)\]/;
const NOOP: StoryUiCommands = { press() {}, release() {}, choose() {}, skip() {}, setMirror() {}, reloadBindings() {}, dismissEnding() {} };
const EXIT = { href: '/play', label: 'Back to Play' };

/** Every dialogue snapshot the chapter shows (fully revealed), as the runner hands them to the mode. */
function playChapter() {
  const raw: StoryDialogueSnapshot[] = [];
  const seen = new Set<string>();
  const run = runPlaythrough({
    seed: 7,
    afterTick: (s) => {
      const v = s.runner.view();
      if (!s.paused || !v.active) return;
      const k = `${v.speaker}|${v.text}|${(v.choices ?? []).map((c) => c.text).join('/')}`;
      if (seen.has(k)) return;
      seen.add(k);
      raw.push({ speaker: v.speaker, text: v.text, shown: v.text.length, placeholder: v.placeholder, choices: v.choices, choiceIndex: v.choiceIndex, hold01: 0 });
    },
  });
  return { run, raw };
}

/** What the stage writes for the HUD line and the objective, from the mode's values (app/play/adventure/stage.tsx Hud). */
const hudLine = (spell: string | null, partner: string | null) => `SLOT 1${spell ? ` · ${spell}` : ''}${partner ? ` · PARTNER ${partner.toUpperCase()}` : ''}`;

afterEach(() => { resetFeelOverride('story.showDraftTags'); setFeelUser(false); });

describe('story.showDraftTags 0 (the default): no bracket tag and no tag chip on any story screen', () => {
  const { run, raw } = playChapter();

  it('ships at 0; Chapter 1 and the spells are the owner\'s now (no mark), and what is not named yet still is tagged', () => {
    expect(STORY_SHOW_DRAFT_TAGS).toBe(0);
    expect(showDraftTags()).toBe(false);
    expect(run.session.runner.done).toBe(true);
    expect(raw.length).toBeGreaterThan(10);
    expect(raw.some((d) => d.placeholder)).toBe(false);                    // the approved chapter's lines carry no PLACEHOLDER mark
    for (const sp of STARTER_SPELLS) expect(sp.name, sp.id).toBe(SPELL_NAMES[sp.id]);   // the court words, untagged
    expect(TAGS.test(chapterById('ch01')!.title)).toBe(false);
    expect(TAGS.test(chapterById('ch01')!.ending!.recap)).toBe(false);
    expect(TAGS.test(MONSTERS.swarm.name)).toBe(true);                      // the A2 monsters are not named yet: the tag is still there
  });

  it('the dialogue box, every line and choice of the chapter: plain words, no PLACEHOLDER chip', () => {
    for (const d of raw) {
      const html = renderToStaticMarkup(createElement(DialogueBox, { d: shownDialogue(d), cmd: NOOP }));
      expect(html, d.text).not.toMatch(TAGS);
      expect(html).not.toMatch(/adventure-placeholder-tag/);
      expect(html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')).toContain(shown(d.text));
    }
  });

  it('the end card: plain words, no DRAFT chip', () => {
    const card = (e: NonNullable<ReturnType<typeof chapterEnding>>) => renderToStaticMarkup(createElement(StoryEndCard, { ending: shownEnding(e), exit: EXIT, onExplore: () => {} }))
      .replace(/&#x27;/g, "'");
    // Chapter 1's card on its own index (the story with story.ch2 at 0), as before
    const html = card(chapterEnding('ch01', run.session.progressSave(), STORY_INDEX)!);
    expect(html).not.toMatch(TAGS);
    expect(html).not.toMatch(/story-end-draft/);
    expect(html).toContain('To be continued');
    expect(html).toContain('You crossed the first world');
    // Chapter 1's card as it ships (story.ch2 1, owner 2026-12-25): what comes next is Chapter 2, by the owner's title
    const shipped = card(chapterEnding('ch01', run.session.progressSave())!);
    expect(shipped).not.toMatch(TAGS);
    expect(shipped).not.toMatch(/story-end-draft/);
    expect(shipped).toContain('You crossed the first world');
    expect(shipped).toContain('Next: <b>Chapter 2 — Play Through It</b>');
    expect(shipped).not.toMatch(/story-end-continued/);
    // Chapter 2's card: the owner's recap and "to be continued", plain, no DRAFT chip, Timeout by its name
    const two = card(chapterEnding('ch02', run.session.progressSave())!);
    expect(two).not.toMatch(TAGS);
    expect(two).not.toMatch(/story-end-draft/);
    expect(two).toContain('Chapter 2 — Play Through It');
    expect(two).toContain("And you didn't play alone: your friend is on the court now.");
    expect(two).toContain('To be continued');
    expect(two).toContain('Next: you break out of the storm, and the world opens up.');
    expect(two).toContain('Learned: Timeout');
  });

  it('the HUD: every spell\'s name and the partner line plain (the owner\'s "Hot Hand", where it said "[PLACEHOLDER] Fire Bolt")', () => {
    for (const sp of STARTER_SPELLS) expect(hudLine(shown(sp.name), shownOrNull('follow')), sp.id).not.toMatch(TAGS);
    const fire = STARTER_SPELLS.find((sp) => sp.id === 'bolt.fire')!;
    expect(hudLine(shown(fire.name), null)).toBe('SLOT 1 · Hot Hand');
  });

  it('the start screen at every point of the story: plain', () => {
    const fresh = emptyAdventureSave(0);
    const mid = emptyAdventureSave(0); mid.story.chapterId = 'ch01'; mid.story.beatId = 'b08-camp1';
    for (const s of [fresh, mid, run.session.progressSave()]) {
      const p = storyProgress(s);
      expect(shown(progressLine(p))).not.toMatch(TAGS);
      expect(shownOrNull(p.chapterTitle) ?? '').not.toMatch(TAGS);
    }
    // the start screen's fallback with its progress line switched off: the chapter's raw title
    expect(shown(storyChapters()[0].title)).toBe('Chapter 1 — Where You Go, I Go');
  });

  it('shown() drops every tag wherever it sits, and leaves untagged words alone', () => {
    expect(shown('[PLACEHOLDER] Fire Bolt')).toBe('Fire Bolt');
    expect(shown('SLOT 1 · [PLACEHOLDER] Fire Bolt')).toBe('SLOT 1 · Fire Bolt');
    expect(shown('[DRAFT] To be continued')).toBe('To be continued');
    expect(shown('Clear the camp')).toBe('Clear the camp');
    expect(shownOrNull(null)).toBeNull();
  });
});

describe('story.showDraftTags 1 (the owner\'s review): the tags and the chips come back (mutation check)', () => {
  it('the dialogue box keeps its PLACEHOLDER chip, the end card its DRAFT chip, the HUD the raw spell name', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('story.showDraftTags', 1);
    expect(showDraftTags()).toBe(true);
    const d: StoryDialogueSnapshot = { speaker: 'Guide', text: 'You made it home.', shown: 17, placeholder: true, choices: null, choiceIndex: 0, hold01: 0 };
    expect(renderToStaticMarkup(createElement(DialogueBox, { d: shownDialogue(d), cmd: NOOP }))).toMatch(/adventure-placeholder-tag/);
    const s = emptyAdventureSave(0); s.story.flags.fusionUnlocked = true; s.story.flags.flightUnlocked = true;
    // a placeholder copy of Chapter 1 (the rule a Chapter 2 draft ships under): its [DRAFT] recap brings the chip back for review
    const ch = JSON.parse(JSON.stringify(chapterById('ch01'))) as StoryChapter;
    ch.placeholder = true; ch.title = `[PLACEHOLDER] ${ch.title}`; delete ch.approved; ch.ending = { recap: `[DRAFT] ${ch.ending!.recap}` };
    const ix = { ...STORY_INDEX, placeholder: true, approved: undefined, chapters: [{ ...STORY_INDEX.chapters[0], title: ch.title }] } as StoryIndex;
    const e = chapterEnding('ch01', s, ix, { '01-first-gate': ch })!;
    expect(chapterEnding('ch01', s)!.draft).toBe(false);   // the shipped, approved chapter: no chip even in review
    expect(renderToStaticMarkup(createElement(StoryEndCard, { ending: shownEnding(e), exit: EXIT, onExplore: () => {} }))).toMatch(/story-end-draft/);
    expect(shown('[PLACEHOLDER] Fire Bolt')).toBe('[PLACEHOLDER] Fire Bolt');
  });
});
