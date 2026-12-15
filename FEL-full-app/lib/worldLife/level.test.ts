// lane/env-restore (2026-12-14): the life level — read from the story's existing progress only, today's look for every save that is not
// positively mid-chapter in that world, the core places alive unless the owner's switch says otherwise, and the drained look's math.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chapterById, STORY_INDEX } from '@/lib/babylon/adventure/story/data';
import { chapterDoneFlag } from '@/lib/babylon/adventure/story/flags';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import {
  ALIVE, CORE_FLOOR, WORLD_CORE_BY_STORY, WORLD_LIFE_ON, ambientLevelFor, bedGain, chapterLife, drainedColor, drainedGrade, easeToward,
  forcedLife, glowGain, toneToward, keepCount, keepShare, lifeFromFlags, lifeFromStory, signShown, storyUnstarted, worldLife, type GradeValues,
  type StoryProgressView,
} from './level';

const ch01 = chapterById('ch01')!;
const at = (beatId: string | null, flags: Record<string, unknown> = {}): StoryProgressView => ({ chapterId: 'ch01', beatId, flags });
const ON = { on: true, coreByStory: false };

afterEach(() => vi.unstubAllGlobals());

describe('the life level reads the story, and only the story', () => {
  it('ships off: every world is today\'s look until the owner turns it on', () => {
    expect(WORLD_LIFE_ON).toBe(0);
    expect(WORLD_CORE_BY_STORY).toBe(0);
    expect(worldLife('stonerise', at('b05-rail'), { on: false, coreByStory: false })).toBe(1);
  });

  it('no save, an empty save, a finished chapter, an unknown flag: today\'s look (1)', () => {
    expect(lifeFromStory('w1', null)).toBe(1);
    expect(lifeFromStory('w1', emptyAdventureSave(0).story)).toBe(1);
    expect(lifeFromStory('w1', at(null, { [chapterDoneFlag('ch01')]: true }))).toBe(1);
    expect(lifeFromStory('w1', { chapterId: null, beatId: null, flags: { 'some.future.flag': true } })).toBe(1);
    // a finished chapter whose save still names it (the session clears beatId but keeps chapterId) is alive
    expect(lifeFromStory('w1', at(null, { [chapterDoneFlag('ch01')]: true, fusionUnlocked: true }))).toBe(1);
  });

  it('Chapter 1 in progress drains World 1, and each fight or boss won brings a share back', () => {
    const wins = ch01.beats.filter((b) => b.kind === 'fight' || b.kind === 'boss');
    expect(wins.map((b) => b.id)).toEqual(['b08-camp1', 'b09-mid', 'b11-camp2', 'b13-boss']);
    expect(lifeFromStory('w1', at('b01-home'))).toBe(0);
    expect(lifeFromStory('w1', at('b05-rail'))).toBe(0);
    expect(lifeFromStory('w1', at('b08-camp1'))).toBe(0);
    expect(lifeFromStory('w1', at('b09-mid'))).toBe(0.25);
    expect(lifeFromStory('w1', at('b10-learn'))).toBe(0.5);
    expect(lifeFromStory('w1', at('b11-camp2'))).toBe(0.5);
    expect(lifeFromStory('w1', at('b12-choice'))).toBe(0.75);
    expect(lifeFromStory('w1', at('b13-boss'))).toBe(0.75);
    expect(lifeFromStory('w1', at('b14-fusion'))).toBe(1);
    expect(lifeFromStory('w1', at('b16-home-again'))).toBe(1);
    // a beat this chapter does not have reads as its start; a chapter in progress with no beat yet, too
    expect(lifeFromStory('w1', at('no-such-beat'))).toBe(0);
    expect(lifeFromStory('w1', at(null))).toBe(0);
  });

  it('a world no chapter plays in is never drained by the story', () => {
    expect(lifeFromStory('w9', at('b05-rail'))).toBe(1);
    expect(chapterLife(ch01, { chapterId: 'ch02', beatId: null, flags: {} })).toBeNull();
  });

  it('the core places (Venice, the Sanctuary) stay alive as the city spec says, unless world.coreByStory is on', () => {
    for (const w of ['venice', 'sanctuary'] as const) {
      expect(worldLife(w, at('b05-rail'), ON)).toBe(1);
      expect(worldLife(w, at('b05-rail'), { on: true, coreByStory: true })).toBeCloseTo(CORE_FLOOR, 6);
      expect(worldLife(w, at('b14-fusion'), { on: true, coreByStory: true })).toBe(1);
      expect(worldLife(w, null, { on: true, coreByStory: true })).toBe(1);
    }
    expect(worldLife('stonerise', at('b11-camp2'), ON)).toBe(0.5);
  });

  it('the hook for flagged places: the share of its flags, and today\'s look while the story was never started', () => {
    const flags = ['chapter.ch01.done', 'ch02.b04'];
    expect(storyUnstarted(null)).toBe(true);
    expect(storyUnstarted(emptyAdventureSave(0).story)).toBe(true);
    expect(lifeFromFlags(flags, null)).toBe(1);
    expect(lifeFromFlags(flags, emptyAdventureSave(0).story)).toBe(1);
    expect(lifeFromFlags(flags, at('b05-rail'))).toBe(0);
    expect(lifeFromFlags(flags, at(null, { 'chapter.ch01.done': true }))).toBe(0.5);
    expect(lifeFromFlags(flags, { chapterId: null, beatId: null, flags: { 'chapter.ch01.done': true, 'ch02.b04': 1 } })).toBe(1);
    expect(lifeFromFlags([], at('b05-rail'))).toBe(1);
    expect(STORY_INDEX.chapters.length).toBeGreaterThan(0);
  });

  it('?world.life= forces a level for a preview, clamped; junk is ignored', () => {
    expect(forcedLife('?world.life=0.3')).toBe(0.3);
    expect(forcedLife('?world.life=2')).toBe(1);
    expect(forcedLife('?world.life=-1')).toBe(0);
    expect(forcedLife('?world.life=abc')).toBeNull();
    expect(forcedLife('?world.life=')).toBeNull();
    expect(forcedLife('')).toBeNull();
  });
});

describe('the drained look', () => {
  const base: GradeValues = { globalSaturation: 8, highlightsHue: 30, highlightsDensity: 20, highlightsSaturation: 4, shadowsHue: 15, shadowsDensity: 12, shadowsSaturation: 2 };
  const look = { saturation: 42, cool: 0.6 };

  it('at no drain the grade, the light and the haze are untouched', () => {
    expect(drainedGrade(base, 0, look)).toEqual(base);
    const c: [number, number, number] = [1, 0.77, 0.54];
    expect(drainedColor(c, 0, 0.6)).toEqual(c);
    expect(glowGain(0)).toBe(1);
  });

  it('drained: less colour, a cool split tone, the light cooler at the same brightness, never a broken value', () => {
    const g = drainedGrade(base, 1, look);
    expect(g.globalSaturation).toBe(base.globalSaturation - 42);
    // the warm base tones (30°, 15°) are far from the cool target: at drain 0.6 the cool tone has faded in, never via magenta
    expect(g.shadowsHue).toBe(220); expect(g.highlightsHue).toBe(205);
    expect(g.shadowsDensity).toBeGreaterThan(0); expect(g.shadowsDensity).toBeLessThan(42);
    for (let k = 0; k <= 1.0001; k += 0.05) {
      const h = drainedGrade(base, k, look).shadowsHue;
      expect(h === base.shadowsHue || h === 220, `k ${k}: ${h}`).toBe(true);
    }
    expect(toneToward(200, 10, 220, 42, 0.5)).toEqual({ hue: 210, density: 26 });
    expect(toneToward(30, 20, 205, 28, 0.25)).toEqual({ hue: 30, density: 10 });
    expect(toneToward(30, 0, 205, 28, 0.5)).toEqual({ hue: 205, density: 14 });
    expect(drainedGrade({ ...base, globalSaturation: -90 }, 1, look).globalSaturation).toBe(-100);
    const warm: [number, number, number] = [1, 0.77, 0.54];
    const cool = drainedColor(warm, 1, 0.6);
    const luma = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    expect(luma(cool)).toBeCloseTo(luma(warm), 6);
    expect(cool[2] / cool[0]).toBeGreaterThan(warm[2] / warm[0]);
    for (const v of cool) { expect(v).toBeGreaterThanOrEqual(0); expect(Number.isFinite(v)).toBe(true); }
    expect(glowGain(1)).toBeCloseTo(0.25, 6);
  });

  it('people: all of them alive, the drained share at 0, never a split individual', () => {
    expect(keepShare(1, 0.25)).toBe(1);
    expect(keepShare(ALIVE, 0.25)).toBe(1);
    expect(keepShare(0, 0.25)).toBe(0.25);
    expect(keepShare(0.5, 0.25)).toBeCloseTo(0.625, 6);
    expect(keepCount(6, 1)).toBe(6);
    expect(keepCount(6, 0.34)).toBe(2);
    expect(keepCount(3, 0.05)).toBe(1);
    expect(keepCount(3, 0)).toBe(0);
    expect(signShown(0.49, 0.5)).toBe(false);
    expect(signShown(0.5, 0.5)).toBe(true);
  });

  it('the bed: today\'s level at 1, the knob\'s share at 0, and the sound kit\'s setter lands on it exactly', () => {
    expect(bedGain(1, 0.55)).toBe(1);
    expect(bedGain(0, 0.55)).toBe(0.55);
    const k = ambientLevelFor(1);
    expect(0.35 + k * 2.2).toBeCloseTo(1, 12);
    expect(0.35 + ambientLevelFor(0.55) * 2.2).toBeCloseTo(0.55, 12);
  });

  it('the level eases over world.lifeEaseSec and lands exactly', () => {
    expect(easeToward(0, 1, 1, 3)).toBeCloseTo(1 / 3, 6);
    expect(easeToward(0.9, 1, 1, 3)).toBe(1);
    expect(easeToward(1, 0, 0.5, 0)).toBe(0);
    expect(easeToward(0.4, 0.4, 0.1, 3)).toBe(0.4);
  });
});
