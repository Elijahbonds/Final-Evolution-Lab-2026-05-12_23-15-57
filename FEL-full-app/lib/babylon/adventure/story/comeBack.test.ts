/** lane/travel, world.seams step 5: straight in mid-chapter and in free roam, the title card for a new story; and back to the spot you left. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { readStoryPos, standsStill, STORY_POS_KEY, walksIn, writeStoryPos } from './comeBack';
import { storyProgress } from './progress';
import { chapterDoneFlag } from './flags';
import { activeStoryIndex } from './data';
import { storyWorldSource, buildStoryMap, spawnOf } from '@/lib/babylon/adventure/world/story/storyMap';

const store = (v: string | null = null) => { let x = v; return { getItem: () => x, setItem: (_: string, n: string) => { x = n; } }; };
describe('the title card', () => {
  const save = () => emptyAdventureSave(0), first = activeStoryIndex().chapters[0].id;
  it('off: always, as today', () => { for (const k of ['start', 'continue', 'explore', null] as const) expect(walksIn(k, false)).toBe(false); });
  it('on: a first visit and a new chapter have it; the middle of a chapter and free roam do not', () => {
    expect(walksIn(storyProgress(save()).kind, true)).toBe(false);
    const mid = save(); mid.story.chapterId = first; expect(walksIn(storyProgress(mid).kind, true)).toBe(true);
    const all = save(); for (const c of activeStoryIndex().chapters) all.story.flags[chapterDoneFlag(c.id)] = true;
    expect(storyProgress(all).kind).toBe('explore'); expect(walksIn('explore', true)).toBe(true);
    expect(walksIn(null, true)).toBe(false);   // not known yet: the card, never a blank wait
  });
});
describe('the spot you left', () => {
  const map = buildStoryMap(), g = storyWorldSource(map), home = spawnOf(map, map.hubId, 'hub.home')!, here = { x: home.pos.x + 2, y: g.groundY(home.pos.x + 2, home.pos.z)!, z: home.pos.z, yaw: 1.2 };
  it('is kept on the device and read back; junk is nothing', () => {
    const s = store(); writeStoryPos(here, s); const r = readStoryPos(s)!; expect(Math.hypot(r.x - here.x, r.z - here.z)).toBeLessThan(0.1); expect(standsStill(r, g.groundY, () => true)).not.toBeNull();
    for (const j of [null, 'x', '{}', '{"x":1,"y":null,"z":2,"yaw":0}', '[]']) expect(readStoryPos(store(j))).toBeNull();
    expect(readStoryPos({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} })).toBeNull();
  });
  it('is used only where you can still stand, in a world you have been to', () => {
    expect(standsStill(here, g.groundY, () => false)).toBeNull();
    expect(standsStill({ ...here, y: here.y + 5 }, g.groundY, () => true)).toBeNull();
    expect(standsStill({ ...here, x: 1e5 }, g.groundY, () => true)).toBeNull();
  });
  it('is no part of the save, and is neither read nor written while a chapter runs or for a probe', () => {
    expect(STORY_POS_KEY).toBe('fel.story.pos');
    const m = readFileSync('lib/babylon/modes/AdventureMode.ts', 'utf8');
    expect(m).toMatch(/worldSeamsOn\(\) && session\.storyMode === 'free' && at < 0\) \{[^]*?readStoryPos\(\)/);
    expect(m).toMatch(/worldSeamsOn\(\) && !T\.probe && !T\.demo && T\.session\.storyMode === 'free' && !T\.session\.paused/);
  });
});
