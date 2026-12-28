// The story's data (Phase B; plan "Placeholders" and "The autobiography pipeline"): the index and every chapter
// validate against the real worlds; a placeholder chapter keeps BOTH marks (placeholder: true and a [PLACEHOLDER]
// title); every sourceRef resolves (none yet); a chapter "from the book" with no sourceRef fails. The format is fixed
// now so Phase E's sourceRefs slot in.
// owner 2026-12-03 (card v14, "approve the draft"): Chapter 1 is the owner's approved script — not a placeholder, not from the
// book, citing its card, with no mark left anywhere. The placeholder guard's mutation checks run on a placeholder copy of it.
// owner 2026-12-25 (the interview, then "I approve this story"): Chapter 2 is the owner's approved script too, citing its own card,
// and story.ch2 ships 1, so the shipped story is two chapters. Chapter 1's own index (index.json, card v14) is unchanged.
import { describe, expect, it } from 'vitest';
import { STARTER_SPELLS } from '../magic/spells';
import { buildStoryMap } from '../world/story/storyMap';
import { ALL_CHAPTER_FILES, CHAPTER_FILES, MANUSCRIPTS, STORY_INDEX, STORY_INDEX_CH2, STORY_INDEX_CH3, activeStoryIndex, chapterById, nextChapterId, storyChapters } from './data';
import {
  PLACEHOLDER_PREFIX, chapterLines, placeholderMarks, validateChapter, validateStoryIndex, type ChapterContext, type StoryChapter,
} from './format';
import { PARTNER_BOLT } from './chapter';
import { CH2_NAMES, OWNER_CARD_2026_12_25, OWNER_CARD_V14, STORY_NAMES } from './names';

/** Chapter 1 as it shipped before the card: a placeholder (both marks, a [DRAFT] recap). The guard's mutation checks start here. */
const asPlaceholder = (c: StoryChapter): StoryChapter => {
  const p = JSON.parse(JSON.stringify(c)) as StoryChapter;
  p.placeholder = true; p.title = `${PLACEHOLDER_PREFIX} ${c.title}`; delete p.approved;
  if (p.ending) p.ending.recap = `[DRAFT] ${c.ending!.recap}`;
  return p;
};

const map = buildStoryMap();
const worlds = new Map([...map.worlds.values()].map((w) => [w.id, {
  spawns: new Set(Object.keys(w.spawns)), encounters: new Set(w.encounters.map((e) => e.id)), gates: new Set(w.gates.map((g) => g.id)),
  callers: new Set((w.callers ?? []).map((c) => c.id)),
}]));
const ctxFor = (c: StoryChapter): ChapterContext => ({
  cast: new Set(Object.keys(activeStoryIndex().cast)),
  worlds,
  manuscript: c.manuscript ? MANUSCRIPTS[c.manuscript] ?? null : null,
  spells: new Set([...STARTER_SPELLS.map((s) => s.id), PARTNER_BOLT]),
});
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe('the shipped story data', () => {
  const chapters = storyChapters();

  it('the index lists every chapter file, in order, each mapped to a real world, and validates', () => {
    // the story as it ships (story.ch2 1, owner 2026-12-25): Chapter 1, then Chapter 2
    const shipped = activeStoryIndex();
    expect(shipped).toBe(STORY_INDEX_CH2);
    expect(chapters.map((c) => c.id)).toEqual(['ch01', 'ch02']);
    expect(chapters.map((c) => c.id)).toEqual(shipped.chapters.map((e) => e.id));
    // every chapter file belongs to an index: the shipped two, and the Chapter 3 draft, which only story.ch3's index lists (quality pass 24, ships 0)
    expect(Object.keys(ALL_CHAPTER_FILES).sort()).toEqual(STORY_INDEX_CH3.chapters.map((e) => e.file).sort());
    expect(Object.keys(ALL_CHAPTER_FILES).filter((f) => !shipped.chapters.some((e) => e.file === f))).toEqual(['03-break-out']);
    expect(validateStoryIndex(shipped, new Map(chapters.map((c) => [c.id, c])), new Set(map.worlds.keys()))).toEqual([]);
    expect(nextChapterId(null)).toBe('ch01');
    expect(nextChapterId('ch01')).toBe('ch02');
    expect(nextChapterId('ch02')).toBeNull();
    expect(chapterById('ch01')?.worldId).toBe('w1');
    expect(chapterById('ch02')?.worldId).toBe('w2');
    // Chapter 1's own index (card v14; the story with the knob at 0) still lists exactly its file and validates on its own
    const ch1Only = storyChapters(STORY_INDEX);
    expect(ch1Only.map((c) => c.id)).toEqual(STORY_INDEX.chapters.map((e) => e.id));
    expect(Object.keys(CHAPTER_FILES).sort()).toEqual(STORY_INDEX.chapters.map((e) => e.file).sort());
    expect(validateStoryIndex(STORY_INDEX, new Map(ch1Only.map((c) => [c.id, c])), new Set(map.worlds.keys()))).toEqual([]);
    expect(nextChapterId('ch01', STORY_INDEX)).toBeNull();
  });

  it('every chapter validates against the worlds, the cast and the spell table', () => {
    for (const c of chapters) expect(validateChapter(c, ctxFor(c)), c.id).toEqual([]);
  });

  it('Chapter 1 is the owner\'s approved script (card v14): neither mark, its card cited, the owner\'s names; the index too', () => {
    const c = chapterById('ch01')!;
    expect(placeholderMarks(c)).toEqual({ flag: false, title: false });
    expect(c.approved).toBe(OWNER_CARD_V14);
    expect(c.manuscript).toBeUndefined();                 // not from the book: approved as drafted
    expect(c.title).toBe(STORY_NAMES.chapter1);
    expect(c.title).toBe('Chapter 1 — Where You Go, I Go');
    expect(STORY_INDEX.placeholder).toBe(false);
    expect(STORY_INDEX.approved).toBe(OWNER_CARD_V14);
    expect(STORY_INDEX.hub.title).toBe('Crossroads Court');
    expect(STORY_INDEX.cast).toEqual({ guide: { name: 'The Lamplighter' }, warden: { name: 'The Stillwarden' } });
    expect(JSON.stringify(c)).not.toMatch(/\[(PLACEHOLDER|DRAFT)\]/);
    expect(JSON.stringify(STORY_INDEX)).not.toMatch(/\[(PLACEHOLDER|DRAFT)\]/);
  });

  it('Chapter 1\'s lines are the approved draft, word for word (STORY-PROPOSALS-2026-12 §2); ids, speakers and beats unchanged', () => {
    const c = chapterById('ch01')!;
    const text = Object.fromEntries(chapterLines(c).map((l) => [l.id, [l.speaker, l.text]]));
    expect(text).toEqual({
      l01: ['guide', 'There you are. Every road out of here starts on this court, and every one leads back to it.'],
      l02: ['guide', 'Your partner found you before you found yourself. Stay close to each other out there.'],
      l03: ['partner', "I'm right here. Where you go, I go."],
      l04: ['guide', "The first gate is awake. Step through when you're ready. I'll keep the lights on."],
      l05: ['partner', 'So this is the first world. Only one way from here: forward, and up.'],
      l06: ['guide', "Build your speed, catch the rail, and don't look down."],
      l07: ['partner', 'Feel that? My element is yours now. Reach for it.'],
      l08: ['guide', "Your partner's power answers when you call. Use it, and it grows, like anything you practise."],
      l09: ['warden', 'Turn back. Nobody leaves this place. Nobody ever has.'],
      l10: ['partner', 'How do we face it?'],
      l11: ['partner', "It's falling apart. The ground is going. Take my hand!"],
      l12: ['guide', 'Now. Together, as one.'],
      l13: ['partner', "We're one. We can fly! Home is just across the void."],
      l14: ['guide', 'You came back. And you came back higher than you left.'],
      l15: ['partner', 'Look up. The high ground is ours now.'],
      l16: ['guide', 'Rest. The next gate opens on the courts where you first played. A storm is gathering there.'],
    });
    expect(c.ending?.recap).toBe('You crossed the first world, beat the warden who said nobody leaves, and came home fused with your partner. The high ground is open now.');
    expect(STORY_INDEX.ending).toEqual({
      title: 'To be continued',
      text: 'The next gate opens on the courts where you first played. A storm is closing in, and Chapter 2 is on its way.',
    });
    expect(c.beats.map((b) => b.id)).toEqual([
      'b01-home', 'b02-to-gate', 'b03-arrive', 'b04-arrival', 'b05-rail', 'b06-wall', 'b07-chain', 'b08-camp1', 'b09-mid', 'b10-learn',
      'b11-camp2', 'b12-choice', 'b13-boss', 'b14-fusion', 'b15-fly-home', 'b16-home-again',
    ]);
    const obj = Object.fromEntries(c.beats.filter((b) => 'text' in b).map((b) => [b.id, (b as { text: string }).text]));
    expect(obj['b09-mid']).toBe('Defeat Stonebanner');
    expect(obj['b13-boss']).toBe('Defeat the Stillwarden');
    const choice = c.beats.find((b) => b.kind === 'choice');
    expect(choice?.kind === 'choice' && choice.choices.map((x) => x.text)).toEqual(['Side by side', 'I go first. Watch my back']);
  });

  it('Chapter 2 is the owner\'s approved script (2026-12-25): neither mark, its card cited, the owner\'s names; its index too', () => {
    const c = chapterById('ch02')!;
    expect(placeholderMarks(c)).toEqual({ flag: false, title: false });
    expect(c.approved).toBe(OWNER_CARD_2026_12_25);
    expect(c.approved).toBe('owner 2026-12-25 (interview)');
    expect(c.manuscript).toBeUndefined();                 // not from the book: the real-life slots stay fictional (the owner's answer)
    expect(c.title).toBe(CH2_NAMES.chapter2);
    expect(c.title).toBe('Chapter 2 — Play Through It');
    expect(STORY_INDEX_CH2.placeholder).toBe(false);
    expect(STORY_INDEX_CH2.approved).toBe(OWNER_CARD_2026_12_25);
    expect(STORY_INDEX_CH2.hub.title).toBe('Crossroads Court');
    expect(STORY_INDEX_CH2.chapters).toEqual([
      { id: 'ch01', file: '01-first-gate', worldId: 'w1', title: 'Chapter 1 — Where You Go, I Go' },
      { id: 'ch02', file: '02-stormside', worldId: 'w2', title: 'Chapter 2 — Play Through It' },
    ]);
    expect(STORY_INDEX_CH2.cast).toEqual({
      guide: { name: 'The Lamplighter' }, warden: { name: 'The Stillwarden' },
      mentor: { name: 'The Timekeeper' }, shadow: { name: 'Greyside' }, friend: { name: 'Dez' },
    });
    expect(JSON.stringify(c)).not.toMatch(/\[(PLACEHOLDER|DRAFT|REAL-LIFE SLOT)/);
    expect(JSON.stringify(STORY_INDEX_CH2)).not.toMatch(/\[(PLACEHOLDER|DRAFT|REAL-LIFE SLOT)/);
    // Chapter 1's index is not edited by any of this
    expect(STORY_INDEX.approved).toBe(OWNER_CARD_V14);
    expect(STORY_INDEX.chapters.map((e) => e.id)).toEqual(['ch01']);
  });

  it('Chapter 2\'s lines are the script the owner read and approved, word for word (owner 2026-12-25); ids, speakers and beats unchanged', () => {
    const c = chapterById('ch02')!;
    const text = Object.fromEntries(chapterLines(c).map((l) => [l.id, [l.speaker, l.text]]));
    expect(text).toEqual({
      c2l01: ['guide', 'This one opens on the courts where you first played.'],
      c2l02: ['partner', "Then let's go home. The first home."],
      c2l03: ['partner', "This is where it started, isn't it?"],
      c2l04: ['player', 'My first dunk was on this rim. One side sits two inches lower than regulation. Only the ones who tried to dunk on it would know.'],
      c2l05: ['partner', "Something's coming. Keep playing. It doesn't like it when you play."],
      c2l06: ['mentor', "I've seen this storm before. It doesn't stop. You learn to play in it."],
      c2l07: ['mentor', 'When it all comes at once, take a timeout. Breathe. Slow it down.'],
      c2l08: ['shadow', "Sit down. It's easier. Nobody's watching anyway."],
      c2l09: ['shadow', 'You always go first. Go first off the court too.'],
      c2l11: ['shadow', "You'll hear me again."],
      c2l12: ['player', "I know. I'll still be playing."],
      c2l13: ['friend', "Me? I've never even made one."],   // approved as written, after Dez's basket in beat 16 (the wrinkle was shown to the owner)
      c2l14: ['partner', 'Two on the court now.'],
      c2l15: ['friend', 'Same time tomorrow?'],
      c2l16: ['partner', "There's a whole sky past the storm."],
      c2l17: ['guide', "That's how it starts. One more, then one more."],
    });
    // the one conditional line: the shadow's, only for a player who chose to go first in Chapter 1
    expect(chapterLines(c).filter((l) => l.ifFlag).map((l) => [l.id, l.ifFlag])).toEqual([['c2l09', { flag: 'ch01.stance', is: 'lead' }]]);
    expect(c.ending?.recap).toBe("The storm came for your court. You answered the voices without running, outplayed your own shadow, and kept the lights on. And you didn't play alone: your friend is on the court now.");
    expect(STORY_INDEX_CH2.ending).toEqual({ title: 'To be continued', text: 'Next: you break out of the storm, and the world opens up.' });
    expect(c.beats.map((b) => b.id)).toEqual([
      'b01-gate-wakes', 'b02-up-to-gate', 'b03-court', 'b04-first-shots', 'b05-storm', 'b06-hold', 'b07-caller', 'b08-storm-born', 'b09-wall',
      'b10-downpour', 'b11-mentor', 'b12-balance', 'b13-shadow-speaks', 'b14-shadow', 'b15-pulls-back', 'b16-friend', 'b17-two-on-court',
    ]);
    const obj = Object.fromEntries(c.beats.filter((b) => 'text' in b).map((b) => [b.id, (b as { text: string }).text]));
    expect(obj).toEqual({
      'b02-up-to-gate': 'Fly up to the upper gate',
      'b04-first-shots': 'Make three baskets',
      'b06-hold': 'Play the storm back to the fence',
      'b07-caller': 'Answer the call, then come back to play',
      'b08-storm-born': 'Clear the storm-born',
      'b09-wall': 'Climb the wall to the other courts',
      'b10-downpour': 'Stop the Downpour',
      'b12-balance': 'Answer both, then come back and play',
      'b14-shadow': 'Outplay Greyside',
      'b16-friend': 'Bring your friend onto the court',
    });
    const choice = c.beats.find((b) => b.kind === 'choice');
    expect(choice?.kind === 'choice' && choice.choices.map((x) => x.text)).toEqual(["I'm still playing", "Not alone, I'm not"]);
  });

  it('every sourceRef resolves to its manuscript (none yet: no line of a placeholder carries one)', () => {
    for (const c of chapters) {
      const ms = c.manuscript ? MANUSCRIPTS[c.manuscript] : null;
      for (const l of chapterLines(c)) if (l.sourceRef !== undefined) expect(ms?.has(l.sourceRef), `${c.id}/${l.id}`).toBe(true);
      if (c.placeholder) expect(chapterLines(c).filter((l) => l.sourceRef)).toEqual([]);
    }
  });

  it('Chapter 1 is the plan\'s shape: the hub, the gate, traversal, camps, a mid-boss, the boss, the first fusion, the flight home', () => {
    const c = chapterById('ch01')!;
    const kinds = c.beats.map((b) => b.kind);
    for (const k of ['cutscene', 'dialogue', 'objective', 'fight', 'boss', 'travel', 'choice'] as const) expect(kinds).toContain(k);
    const fuse = c.beats.find((b) => b.kind === 'cutscene' && b.fuse)!;
    expect(fuse.setFlags).toMatchObject({ fusionUnlocked: true, flightUnlocked: true });
    // the first fusion comes right after the Chapter 1 boss, and the flight home right after it
    const i = c.beats.indexOf(fuse);
    expect(c.beats[i - 1].kind).toBe('boss');
    expect(c.beats[i + 1]).toMatchObject({ kind: 'travel', via: 'flight', to: { worldId: 'hub' } });
    // nothing before the finale unlocks fusion or flight
    for (const b of c.beats.slice(0, i)) expect(Object.keys(b.setFlags ?? {}).some((k) => /Unlocked$/.test(k)), b.id).toBe(false);
  });
});

describe('the placeholder guard (on a placeholder copy of Chapter 1: the rule a Chapter 2 draft will ship under)', () => {
  const ch = asPlaceholder(chapterById('ch01')!);

  it('the placeholder copy itself validates (both marks, a [DRAFT] recap)', () => {
    expect(validateChapter(ch, ctxFor(ch))).toEqual([]);
  });

  it('fails a placeholder chapter that loses its title mark', () => {
    const c = clone(ch); c.title = 'Chapter 1';
    expect(validateChapter(c, ctxFor(c)).join('\n')).toMatch(/title must start \[PLACEHOLDER\]/);
  });

  it('fails a chapter that drops `placeholder: true` but keeps the [PLACEHOLDER] title, or has no flag at all', () => {
    const c = clone(ch); c.placeholder = false;
    expect(validateChapter(c, ctxFor(c)).join('\n')).toMatch(/\[PLACEHOLDER\] title on a chapter marked placeholder: false/);
    const d = clone(ch) as unknown as Record<string, unknown>; delete d.placeholder;
    expect(validateChapter(d as unknown as StoryChapter, ctxFor(ch)).join('\n')).toMatch(/placeholder must be true or false/);
  });

  it('fails a chapter "from the book" with no manuscript and no sourceRef', () => {
    const c = clone(ch); c.placeholder = false; c.title = 'Chapter 1 — Where You Go, I Go';
    const errs = validateChapter(c, ctxFor(c)).join('\n');
    expect(errs).toMatch(/must name its manuscript/);
    expect(errs).toMatch(/no sourceRef on any line/);
  });

  it('a sourceRef that points at nothing fails; one that points at a paragraph passes (Phase E\'s shape)', () => {
    const c = clone(ch); c.placeholder = false; c.title = 'Chapter 1'; c.manuscript = '01-test';
    const first = c.beats.find((b) => b.kind === 'dialogue')!;
    if (first.kind !== 'dialogue') throw new Error('shape');
    first.lines[0].sourceRef = 'p012';
    const good: ChapterContext = { ...ctxFor(c), manuscript: new Set(['p001', 'p012']) };
    expect(validateChapter(c, good)).toEqual([]);
    first.lines[0].sourceRef = 'p999';
    expect(validateChapter(c, good).join('\n')).toMatch(/sourceRef p999 points at nothing/);
    expect(validateChapter(c, { ...good, manuscript: null }).join('\n')).toMatch(/has no manuscript/);
  });

  it('the index flags a placeholder chapter listed under an index not marked placeholder', () => {
    const ix = clone(STORY_INDEX); ix.placeholder = false;
    expect(validateStoryIndex(ix, new Map([[ch.id, ch]]), new Set(map.worlds.keys())).join('\n')).toMatch(/not marked placeholder/);
  });
});

describe('the approval guard (owner card v14): an approved chapter names its card and keeps no mark (mutation checks)', () => {
  const ch = chapterById('ch01')!;

  it('an approval that names no owner card fails, and so does one on a placeholder', () => {
    const c = clone(ch); c.approved = 'agent 2026-12-04';
    expect(validateChapter(c, ctxFor(c)).join('\n')).toMatch(/approved must name an owner card/);
    const p = asPlaceholder(ch); p.approved = OWNER_CARD_V14;
    expect(validateChapter(p, ctxFor(p)).join('\n')).toMatch(/an approved chapter is not a placeholder/);
  });

  it('without its approval, the chapter is held to the book\'s rule (a manuscript and sourceRefs) and fails', () => {
    const c = clone(ch); delete c.approved;
    const errs = validateChapter(c, ctxFor(c)).join('\n');
    expect(errs).toMatch(/must name its manuscript/);
    expect(errs).toMatch(/no sourceRef on any line/);
  });

  it('a [PLACEHOLDER] or [DRAFT] mark left anywhere in an approved chapter fails: a line, a choice, an objective, the recap', () => {
    const cases: Array<(c: StoryChapter) => void> = [
      (c) => { const b = c.beats.find((x) => x.kind === 'cutscene')!; if (b.kind === 'cutscene') b.lines[0].text = `[DRAFT] ${b.lines[0].text}`; },
      (c) => { const b = c.beats.find((x) => x.kind === 'choice')!; if (b.kind === 'choice') b.choices[0].text = `[PLACEHOLDER] ${b.choices[0].text}`; },
      (c) => { const b = c.beats.find((x) => x.kind === 'boss')!; if (b.kind === 'boss') b.text = 'Defeat the [PLACEHOLDER] Champion'; },
      (c) => { c.ending = { recap: `[DRAFT] ${c.ending!.recap}` }; },
    ];
    for (const mutate of cases) {
      const c = clone(ch); mutate(c);
      expect(validateChapter(c, ctxFor(c)).join('\n')).toMatch(/approved chapter still carries a \[PLACEHOLDER\] or \[DRAFT\] mark/);
    }
  });

  it('an approved chapter\'s title must be one the owner picked: an agent\'s own title fails', () => {
    const c = clone(ch); c.title = 'Chapter 1 — The Long Climb';
    expect(validateChapter(c, ctxFor(c)).join('\n')).toMatch(/title must be one the owner picked/);
  });

  it('the index: an unknown approval fails; a cast or hub name nobody picked fails; a mark in an approved ending fails', () => {
    const chapters = new Map([[ch.id, ch]]);
    const worldIds = new Set(map.worlds.keys());
    const a = clone(STORY_INDEX); a.approved = 'agent';
    expect(validateStoryIndex(a, chapters, worldIds).join('\n')).toMatch(/approved must name an owner card/);
    const b = clone(STORY_INDEX); b.cast.guide.name = 'Coach Sam';
    expect(validateStoryIndex(b, chapters, worldIds).join('\n')).toMatch(/cast guide's name must stay \[PLACEHOLDER\]/);
    const h = clone(STORY_INDEX); h.hub.title = 'The Plaza';
    expect(validateStoryIndex(h, chapters, worldIds).join('\n')).toMatch(/hub's title must stay \[PLACEHOLDER\]/);
    const e = clone(STORY_INDEX); e.ending = { title: '[DRAFT] To be continued', text: e.ending!.text };
    expect(validateStoryIndex(e, chapters, worldIds).join('\n')).toMatch(/approved but still carries a mark/);
  });
});
