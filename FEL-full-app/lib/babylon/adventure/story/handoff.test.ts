// THE HAND-OFF (2026-12-25, with story.ch2 on): a player who finishes Chapter 1 goes straight on to Chapter 2 in the same session, and
// a save that already finished Chapter 1 reaches Chapter 2 on load. Before the fix the session dropped to free roam at Chapter 1's end
// and nothing started Chapter 2 without a reload: `reached('ch02')` stayed false, so the upper gate stayed shut ('unreached').
import { describe, expect, it } from 'vitest';
import { chapterById } from './data';
import { chapterDoneFlag, flightUnlockedIn } from './flags';
import { playthroughSave, playthroughSaveCh2, runPlaythrough } from './playthrough';
import { StorySession } from './session';

/** A session resumed at Chapter 1's last beat (the scene at home), tapped through to the chapter's end. */
function finishChapter1(): StorySession {
  const save = playthroughSaveCh2('lead');
  delete save.story.flags[chapterDoneFlag('ch01')];
  const c = chapterById('ch01')!;
  const last = c.beats[c.beats.length - 1];
  save.story.chapterId = 'ch01'; save.story.beatId = last.id;
  save.story.checkpoint = { worldId: 'hub', spawnId: 'hub.landing' };
  const s = new StorySession({ save, seed: 3 });
  expect(s.start()).toBe('chapter');
  for (let i = 0; i < 60 * 60 && !s.runner.done; i++) {
    s.tick();
    const v = s.runner.view();
    if (v.active && v.shown >= v.text.length) { s.runner.press(); s.runner.release(); }
  }
  expect(s.runner.done).toBe(true);
  expect(s.runner.chapterId).toBe('ch01');
  return s;
}
const gateW2 = (s: StorySession) => s.gates.stateOf('gate.w2', { flight: flightUnlockedIn(s.save.story.flags), reached: (id) => s.reached(id) });

describe('Chapter 1 hands on to Chapter 2 in the same session', () => {
  it('at Chapter 1\'s end the session is in free roam with a next chapter waiting, and the upper gate is still shut', () => {
    const s = finishChapter1();
    expect(s.storyMode).toBe('free');
    expect(s.nextChapter()?.id).toBe('ch02');
    expect(gateW2(s)).toEqual({ open: false, shut: 'unreached' });
    s.dispose();
  });

  it('advance() starts Chapter 2 at its first beat, at home, and the upper gate opens on World 2', () => {
    const s = finishChapter1();
    expect(s.advance()).toBe('chapter');
    expect(s.storyMode).toBe('chapter');
    expect([s.runner.chapterId, s.runner.beat?.id, s.runner.done]).toEqual(['ch02', 'b01-gate-wakes', false]);
    expect(s.save.story.chapterId).toBe('ch02');
    expect(s.save.story.flags[chapterDoneFlag('ch01')]).toBe(true);   // Chapter 1 stays played
    expect(s.reached('ch02')).toBe(true);
    expect(gateW2(s)).toEqual({ open: true, shut: null });
    s.dispose();
  });

  it('advance() never restarts a chapter that is playing, and is free roam once every chapter is played', () => {
    const s = finishChapter1();
    s.advance();
    for (let i = 0; i < 30; i++) s.tick();
    const beat = s.runner.beat?.id;
    expect(s.advance()).toBe('chapter');
    expect(s.runner.beat?.id).toBe(beat);   // no restart
    s.dispose();
    const all = playthroughSaveCh2();
    all.story.flags[chapterDoneFlag('ch02')] = true;
    const f = new StorySession({ save: all, seed: 3 });
    expect(f.start()).toBe('free');
    expect(f.nextChapter()).toBeNull();
    expect(f.advance()).toBe('free');
    f.dispose();
  });

  it('a save that already finished Chapter 1 starts Chapter 2 on load', () => {
    const s = new StorySession({ save: playthroughSaveCh2(), seed: 3 });
    expect(s.start()).toBe('chapter');
    expect([s.runner.chapterId, s.runner.beat?.id]).toEqual(['ch02', 'b01-gate-wakes']);
    s.dispose();
  });
});

describe('Chapter 1, then Chapter 2, in one session, headless (the shipped index, story.ch2 on)', () => {
  const run = runPlaythrough({ save: playthroughSave(), seed: 7, maxSec: 1500, through: true });
  const s = run.session;

  it('plays every beat of both chapters in order, from a first-run save, with no reload', () => {
    const ids = [...chapterById('ch01')!.beats, ...chapterById('ch02')!.beats].map((b) => b.id);
    expect(Object.keys(run.beats)).toEqual(ids);
    expect(s.runner.chapterId).toBe('ch02');
    expect(s.runner.done).toBe(true);
    expect(s.save.story.flags[chapterDoneFlag('ch01')]).toBe(true);
    expect(s.save.story.flags[chapterDoneFlag('ch02')]).toBe(true);
    expect(s.save.story.clearedBosses).toEqual(['boss.ch1', 'boss.shadow']);
    expect(s.save.player.spells.known).toContain('mind.slowTime');
    expect(s.nextChapter()).toBeNull();
    expect(run.storySec).toBeLessThan(1500);
  });

  it('stays finite with no isolated handler error', () => {
    expect(run.nonFinite).toEqual([]);
    expect(s.host.errors).toEqual([]);
  });
});
