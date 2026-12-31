// Quality wave 6 loose end (pass 24 left it; docs/CHAPTER-3-AND-SIDE-STORIES.md §7): the side story hint on the story's HUD
// line. `advStory.sideStories` ships 1, and at 0 the line is the line as before. On, a waiting side story's hint shows in free
// roam when the HUD has nothing else to say; an active side story's own beat line shows as a chapter's does. Nothing here
// was seen: these are the sim's facts and the mode's wiring read from source.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { AdventureSave } from '../contracts';
import { createInputMapper } from '../host/inputMap';
import { createPlaythroughDriver, runPlaythrough } from './playthrough';
import { StorySession } from './session';
import { shown } from './shown';
import { sideStoryById } from './sideData';
import { withSideHint, type SideHudSession } from './sideHud';
import { ADV_STORY_SIDE_STORIES, sideDoneFlag } from './sideStories';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const mentor = sideStoryById('side.mentor.lamplight')!;
const ch1Run = runPlaythrough({ seed: 7 });
const ch1Done = clone(ch1Run.saves.at(-1)!.save) as AdventureSave;
// free roam in the story as it ships comes after Chapter 2 (story.ch2 1 since 2026-12-25), so the free-roam player is one who finished both
const bothDone = clone(runPlaythrough({ save: clone(ch1Done), seed: 7, maxSec: 600 }).saves.at(-1)!.save) as AdventureSave;
/** …and is home: at the hub's landing side, where the mentor waits (a save's checkpoint is where the page puts the party). */
const bothDoneHome = clone(bothDone);
bothDoneHome.story.checkpoint = { worldId: 'hub', spawnId: 'hub.home' };
const ch1Mid = clone(ch1Run.saves[Math.floor(ch1Run.saves.length / 2)].save) as AdventureSave;

const fake = (o: { hint?: string | null; side?: boolean; mode?: 'chapter' | 'free'; running?: boolean }): SideHudSession & { asked: number } => {
  const f = {
    asked: 0,
    side: o.side === false ? null : { hint: () => { f.asked++; return o.hint ?? null; } },
    storyMode: o.mode ?? 'free', runner: { running: o.running ?? false },
  };
  return f;
};

describe('wave 6: the side story hint on the HUD line', () => {
  it('the switch ships 1 (2026-12-30), and with no side director the line is the line given, whatever it is', () => {
    expect(ADV_STORY_SIDE_STORIES).toBe(1);
    for (const base of [null, 'Reach the gate', '']) {
      expect(withSideHint(base, fake({ side: false }))).toBe(base);
      expect(withSideHint(base, fake({ side: false, mode: 'chapter', running: true }))).toBe(base);
    }
  });

  it('on: the hint shows only in free roam, with nothing running and nothing else on the line', () => {
    const H = 'Someone is waiting';
    expect(withSideHint(null, fake({ hint: H }))).toBe(H);
    // a line that is up stays, and the director is not even asked
    const busy = fake({ hint: H });
    expect(withSideHint('This gate is shut', busy)).toBe('This gate is shut');
    expect(busy.asked).toBe(0);
    // a chapter, or anything the runner is playing (an active side story): the runner's own line, or none
    expect(withSideHint(null, fake({ hint: H, mode: 'chapter' }))).toBeNull();
    expect(withSideHint(null, fake({ hint: H, running: true }))).toBeNull();
    // nothing waiting
    expect(withSideHint(null, fake({ hint: null }))).toBeNull();
  });

  it('a real session of a finished story, switch off: nothing is added in free roam; after Chapter 1 alone the line is Chapter 2\'s own', () => {
    const s = new StorySession({ save: clone(bothDone), seed: 3, sideStories: false });
    expect(s.start()).toBe('free');
    expect(s.side).toBeNull();
    expect(withSideHint(s.runner.objective(), s)).toBe(s.runner.objective());
    expect(withSideHint(null, s)).toBeNull();
    s.dispose();
    const s1 = new StorySession({ save: clone(ch1Done), seed: 3, sideStories: false });
    expect(s1.start()).toBe('chapter');
    expect([s1.runner.chapterId, s1.side]).toEqual(['ch02', null]);
    expect(withSideHint(s1.runner.objective(), s1)).toBe(s1.runner.objective());
    s1.dispose();
  });

  it('a real session, switch on: the mentor\'s hint while it waits, its beats\' own lines while it plays, nothing once it is done', () => {
    const s = new StorySession({ save: clone(bothDoneHome), seed: 3, sideStories: true });
    expect(s.start()).toBe('free');
    const line = (): string | null => withSideHint(s.runner.objective(), s);
    // waiting: the data's hint, and shown as a draft is shown (its tag stripped for a player)
    expect(mentor.hint.length).toBeGreaterThan(0);
    expect(line()).toBe(mentor.hint);
    expect(shown(line()!)).toBe('Someone is waiting at the south landing');
    expect(s.side!.rows()[0]).toMatchObject({ id: mentor.id, state: 'available' });
    // played by the script: once it has started the hint is never the line; a beat with a HUD line shows that line
    const mapper = createInputMapper();
    s.host.setInputSource(s.host.playerId, (out) => mapper.fill(out, { camYaw: 0, state: s.host.player.state }));
    const driver = createPlaythroughDriver(s, mapper);
    const seen = new Set<string>();
    let hintWhileActive = 0, started = false;
    for (let i = 0; i < 240 * 60 && s.save.story.flags[sideDoneFlag(mentor.id)] !== true; i++) {
      driver.step(); s.tick();
      if (s.side!.active) {
        started = true;
        const l = line();
        if (l === mentor.hint) hintWhileActive++;
        expect(l).toBe(s.runner.objective());
        if (l) seen.add(shown(l));
      }
    }
    expect(started).toBe(true);
    expect(s.save.story.flags[sideDoneFlag(mentor.id)]).toBe(true);
    expect(hintWhileActive).toBe(0);
    for (const hud of ['Step through the first gate', 'Send the grey off the old lamp']) expect([...seen], hud).toContain(hud);
    // done: the mentor is not offered again (whatever waits next has its own hint, or the line is quiet)
    expect(s.side!.hint()).not.toBe(mentor.hint);
    expect(line()).toBe(s.side!.hint() ?? s.runner.objective());
    s.dispose();
  });

  it('a chapter in progress comes first: mid Chapter 1 with the switch on, the line is the chapter\'s own', () => {
    const s = new StorySession({ save: clone(ch1Mid), seed: 3, sideStories: true });
    expect(s.start()).toBe('chapter');
    const hint = vi.spyOn(s.side!, 'hint');
    for (let i = 0; i < 120; i++) { s.tick(); expect(withSideHint(s.runner.objective(), s)).toBe(s.runner.objective()); }
    expect(hint).not.toHaveBeenCalled();
    s.dispose();
  });

  it('the mode lays it under its objective line in one place, so the HUD and the pause screen both get it; the page is not edited', () => {
    const mode = readFileSync('lib/babylon/modes/AdventureMode.ts', 'utf8');
    expect(mode).toContain("import { withSideHint } from '../adventure/story/sideHud';");
    expect(mode).toMatch(/function storyObjective\(s: StorySession\): string \| null \{\s*\/\/[^\n]*\n\s*return withSideHint\(storyObjectiveLine\(s\), s\);\s*\}/);
    expect(mode.split('withSideHint(').length - 1).toBe(1);
    // both readers of the line still go through storyObjective (the HUD's `objective`, the bridge's `objective`)
    expect(mode.split('objective: shownOrNull(storyObjective(s))').length - 1).toBe(2);
    expect(readFileSync('app/play/adventure/stage.tsx', 'utf8')).not.toContain('sideHud');
  });
});
