// CHAPTER 2 (lane/story-ch2; STORY-PROPOSALS §3, the approved outline): its data validates against World 2 and the Chapter 2 index;
// every name the outline keeps a placeholder stays one and every real-life slot stays the owner's; it pays nothing; with story.ch2 at 0
// the story is exactly Chapter 1's (it ships 1 since 2026-12-25, the owner's card). The storm, the wall, the callers and the conditional line behave as §3.1 says; and the
// whole chapter plays headless from a save that finished Chapter 1, through the real input path, start to end.
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { STARTER_SPELLS } from '../../magic/spells';
import { PARTNER_BOLT } from '../../story/chapter';
import { ALL_CHAPTER_FILES, CH2_FILE, STORY_INDEX, STORY_INDEX_CH2, activeStoryIndex, chapterById, nextChapterId, storyChapters } from '../../story/data';
import { chapterLines, validateChapter, validateStoryIndex, type ChapterContext, type StoryChapter } from '../../story/format';
import { chapterDoneFlag } from '../../story/flags';
import { namedOrPlaceholder } from '../../story/names';
import { STORY_CH2, STORY_CH2_GREY, ch2On, ch2GreyOn } from '../../story/ch2';
import { runPlaythrough, playthroughSaveCh2 } from '../../story/playthrough';
import { StorySession } from '../../story/session';
import { shown } from '../../story/shown';
import { chapterEnding, storyProgress } from '../../story/progress';
import { buildHub } from '../hub/hub';
import { buildStoryMap, storyWorlds, validateStoryMap } from '../story/storyMap';
import { STORM_R } from './storm';
import { RING_ID, W2_CALLERS, W2_COURTS } from './world2';

afterEach(() => { resetFeelOverride('story.ch2'); setFeelSession('UNKNOWN'); setFeelUser(false); });

const SLOT = /^\[REAL-LIFE SLOT: [^\]]+\]$/;
const map2 = () => buildStoryMap(storyWorlds(true));
const ch02 = ALL_CHAPTER_FILES[CH2_FILE];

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

describe('Chapter 2: the data', () => {
  it('ships on (owner 2026-12-25), with its grey; at 0 the story is Chapter 1 only, as before', () => {
    expect([STORY_CH2, STORY_CH2_GREY]).toEqual([1, 1]);
    expect([ch2On(), ch2GreyOn()]).toEqual([true, true]);
    expect(activeStoryIndex()).toBe(STORY_INDEX_CH2);
    expect(storyChapters().map((c) => c.id)).toEqual(['ch01', 'ch02']);
    expect(storyWorlds().map((w) => w.id)).toEqual(['hub', 'w1', 'w2']);
    setFeelUser(true); setFeelSession(null); setFeelOverride('story.ch2', 0);
    expect([ch2On(), ch2GreyOn()]).toEqual([false, true]);
    expect(activeStoryIndex()).toBe(STORY_INDEX);
    expect(storyChapters().map((c) => c.id)).toEqual(['ch01']);
    expect(nextChapterId('ch01')).toBeNull();
    expect(storyWorlds().map((w) => w.id)).toEqual(['hub', 'w1']);
    expect(buildHub().gates.find((g) => g.id === 'gate.w2')?.to).toBeNull();
  });

  it('with it on: the index lists Chapter 2 after Chapter 1 on World 2, the upper gate leads there, and both validate', () => {
    const map = map2();
    expect(validateStoryMap(map)).toEqual([]);
    expect(STORY_INDEX_CH2.chapters.map((c) => c.id)).toEqual(['ch01', 'ch02']);
    const chapters = storyChapters(STORY_INDEX_CH2);
    expect(validateStoryIndex(STORY_INDEX_CH2, new Map(chapters.map((c) => [c.id, c])), new Set(map.worlds.keys()))).toEqual([]);
    expect(validateChapter(ch02, ctxOf())).toEqual([]);
    expect(nextChapterId('ch01', STORY_INDEX_CH2)).toBe('ch02');
    // the start screen after Chapter 1: Chapter 2, new; Chapter 1's end card now names it as what comes next
    const done = playthroughSaveCh2();
    expect(storyProgress(done, STORY_INDEX_CH2)).toMatchObject({ kind: 'start', chapterId: 'ch02', chapterNumber: 2, placeholder: true, chaptersDone: 1, chaptersTotal: 2 });
    expect(chapterEnding('ch01', done, STORY_INDEX_CH2)?.next?.chapterId).toBe('ch02');
    expect(chapterEnding('ch02', done, STORY_INDEX_CH2)).toMatchObject({ xp: 0, spells: ['mind.slowTime'], next: null, draft: true });
    expect(buildHub({ ch2: true }).gates.find((g) => g.id === 'gate.w2')).toMatchObject({ to: { worldId: 'w2', spawnId: 'w2.start' }, opensWith: 'ch02', requires: 'flight' });
    // the approved index is untouched; its Chapter 2 copy is a placeholder again (its "to be continued" is a draft)
    expect(STORY_INDEX.chapters.map((c) => c.id)).toEqual(['ch01']);
    expect(STORY_INDEX_CH2.placeholder).toBe(true);
    expect(STORY_INDEX_CH2.approved).toBeUndefined();
  });

  it('the outline: 17 beats in its kinds, the new court beat three times, placeholders kept, the slots open, no pay', () => {
    expect(ch02.beats.map((b) => b.kind)).toEqual([
      'cutscene', 'travel', 'dialogue', 'court', 'cutscene', 'objective', 'objective', 'fight', 'objective', 'boss', 'cutscene', 'objective',
      'choice', 'boss', 'cutscene', 'court', 'cutscene',
    ]);
    expect(ch02.placeholder).toBe(true);
    expect(ch02.title.startsWith('[PLACEHOLDER]')).toBe(true);
    expect(ch02.ending?.recap.startsWith('[DRAFT]')).toBe(true);
    for (const b of ch02.beats) expect(b.xp ?? 0, b.id).toBe(0);   // the money decision is the owner's: no XP, no Lab Credits
    expect(JSON.stringify(ch02)).not.toMatch(/credit/i);
    for (const k of ['mentor', 'shadow', 'friend'] as const) expect(STORY_INDEX_CH2.cast[k].name.startsWith('[PLACEHOLDER]'), k).toBe(true);
    for (const c of Object.values(STORY_INDEX_CH2.cast)) expect(namedOrPlaceholder(c.name)).toBe(true);
    // every real-life slot is the exact outline text, a whole line, never filled in
    const slots = chapterLines(ch02).map((l) => l.text).filter((t) => t.includes('REAL-LIFE SLOT'));
    expect(slots.length).toBe(3);   // the court (beat 3), the mentor (11), the friend (16); the callers' slots are their labels
    for (const t of slots) expect(t).toMatch(SLOT);
    for (const c of W2_CALLERS) expect(c.label).toMatch(SLOT);
    // a player sees a pause where the owner's line will go, never the note (review shows it)
    expect(shown(slots[0], false)).toBe('…');
    expect(shown(slots[0], true)).toBe(slots[0]);
    // the choice reads Chapter 1's stance and writes the chapter's answer
    const choice = ch02.beats.find((b) => b.kind === 'choice');
    expect(choice?.kind === 'choice' && choice.choices.map((c) => [c.flag, c.value])).toEqual([['ch02.answer', 'playing'], ['ch02.answer', 'together']]);
    expect(choice?.kind === 'choice' && choice.lines.some((l) => l.ifFlag?.flag === 'ch01.stance' && l.ifFlag.is === 'lead')).toBe(true);
    // Chapter 1 is still the owner's approved script, unchanged by any of this
    expect(chapterById('ch01')?.placeholder).toBe(false);
  });

  it('the storm wall never traps: each court keeps an entrance gap at both ends, and every section starts down', () => {
    const map = map2();
    for (const c of Object.values(W2_COURTS)) {
      const ring = map.pieces.filter((p) => RING_ID.test(p.id) && p.id.startsWith(`w2.${c.id}.`));
      expect(ring.length).toBe(10);
      for (const p of ring) {
        expect(p.off).toBe(true);
        const crossesGap = p.minX < c.x + c.ring.gap && p.maxX > c.x - c.ring.gap && (p.maxZ < c.z - c.ring.halfZ + 1 || p.minZ > c.z + c.ring.halfZ - 1);
        expect(crossesGap, p.id).toBe(false);
      }
    }
  });
});

/** A Chapter 2 session resumed at a beat (the save's checkpoint the last one before it). */
function sessionAt(beatId: string, stance: 'lead' | 'together' = 'lead'): StorySession {
  const save = playthroughSaveCh2(stance);
  const c = ch02;
  const at = c.beats.findIndex((b) => b.id === beatId);
  save.story.chapterId = 'ch02';
  save.story.beatId = beatId;
  save.story.checkpoint = c.beats.slice(0, at + 1).reverse().find((b) => b.checkpoint)?.checkpoint ?? save.story.checkpoint;
  if (at > 10) { save.player.spells.known.push('mind.slowTime'); save.player.spells.equipped[1] = 'mind.slowTime'; save.story.flags['learned:slowTime'] = true; }
  const s = new StorySession({ save, seed: 3, index: STORY_INDEX_CH2, map: map2() });
  s.start();
  return s;
}

describe('Chapter 2: the storm (§3.1)', () => {
  it('standing still lets the storm in and raises the wall; playing pushes both back', () => {
    const s = sessionAt('b06-hold');
    const d = s.ch2!;
    for (let i = 0; i < 60 * 6; i++) s.tick();
    expect(d.court()).toBe('park');
    expect(d.light01).toBeLessThan(0.2);                 // the storm arrived (0.2) and crept in while you stood
    expect(d.wall.park).toBeGreaterThan(1);               // the wall grew
    const r0 = d.view().storm!.r;
    expect(r0).toBeLessThan(STORM_R.min + (STORM_R.max - STORM_R.min) * 0.2);
    const ring = s.map.pieces.filter((p) => p.id.startsWith('w2.park.ring.'));
    expect(ring.every((p) => !p.off && p.kind === 'block' && p.top > 1)).toBe(true);   // the host's ground reads them live
    // a make (a homing jump that lands on a rim) brings the light back and the storm's edge out
    s.host.bus.emit('homing', { actorId: s.host.playerId, targetId: 'rim.park.n', hit: true });
    s.tick();
    expect(d.light01).toBeGreaterThan(0.15);
    expect(d.view().storm!.r).toBeGreaterThan(r0);
    s.dispose();
  });

  it('a caller is never fought: reach it, carry its task to the drop, come back onto the court, and it is a steady light', () => {
    const s = sessionAt('b07-caller');
    const d = s.ch2!;
    s.tick();
    expect(d.callerState('caller.first')).toBe('calling');
    expect([...s.host.world.actors.keys()].some((id) => id.startsWith('caller'))).toBe(false);   // no body to fight
    const put = (x: number, z: number) => { const p = s.host.player; p.pos.x = x; p.pos.z = z; p.pos.y = 0; s.tick(); };
    const c = W2_CALLERS[0];
    put(c.pos.x, c.pos.z); expect(d.callerState(c.id)).toBe('carrying');
    put(c.drop.x, c.drop.z); expect(d.callerState(c.id)).toBe('returning');
    put(W2_COURTS.park.x, W2_COURTS.park.z); expect(d.callerState(c.id)).toBe('answered');
    expect(s.ch2!.goalDone(ch02.beats.find((b) => b.id === 'b07-caller')!)).toBe(true);
    s.dispose();
  });

  it('the shadow reads Chapter 1: "You always go first" plays only if you chose to go first', () => {
    const lines = (stance: 'lead' | 'together') => {
      const s = sessionAt('b13-shadow-speaks', stance);
      const seen: string[] = [];
      const rec = () => { const v = s.runner.view(); if (v.active && v.text && seen[seen.length - 1] !== v.text) seen.push(v.text); return v; };
      for (let i = 0; i < 60 * 30; i++) {
        s.tick();
        const v = rec();
        if (v.choices) break;
        if (v.active && v.shown >= v.text.length) { s.runner.press(); s.runner.release(); rec(); }
      }
      expect(s.runner.view().choices).not.toBeNull();   // reached the choice (so a missing line is a real miss)
      s.dispose();
      return seen;
    };
    expect(lines('lead')).toContain('You always go first. Go first off the court too.');
    expect(lines('together')).not.toContain('You always go first. Go first off the court too.');
  });
});

describe('Chapter 2, start to finish, headless', () => {
  const xp: number[] = [];
  const phases = new Set<number>();
  let lowCeiling = Infinity, lightAt6 = -1, slowCast = false;
  const run = runPlaythrough({
    save: playthroughSaveCh2(), index: STORY_INDEX_CH2, map: map2(), seed: 7, maxSec: 600,
    beforeRun: (s) => {
      s.host.bus.on('xp', (e) => { if (e.source === 'story') xp.push(e.amount); });
      s.host.bus.on('spell:cast', (e) => { if (e.spellId === 'mind.slowTime') slowCast = true; });
    },
    afterTick: (s) => {
      const d = s.ch2!;
      phases.add(d.shadowPhase);
      lowCeiling = Math.min(lowCeiling, s.host.movement.flight.ceilingY);
      if (lightAt6 < 0 && s.runner.beat?.id === 'b06-hold') lightAt6 = d.light01;
    },
  });
  const s = run.session, save = s.save;

  it('plays every beat of Chapter 2 in order and finishes, finite', () => {
    expect(Object.keys(run.beats)).toEqual(ch02.beats.map((b) => b.id));
    expect(s.runner.done).toBe(true);
    expect(save.story.flags[chapterDoneFlag('ch02')]).toBe(true);
    expect(run.storySec).toBeLessThan(600);
    expect(run.nonFinite).toEqual([]);
  });

  it('the storm is played back, the callers answered, Timeout learned and used, the shadow beaten in its three phases', () => {
    expect(lightAt6).toBeLessThanOrEqual(0.25);          // beat 6 starts in the storm
    expect(save.player.spells.known).toContain('mind.slowTime');
    expect(slowCast).toBe(true);
    for (const c of W2_CALLERS) expect(s.ch2!.callerState(c.id), c.id).toBe('answered');
    expect([...phases].sort()).toEqual([0, 1, 2, 3]);
    expect(lowCeiling).toBeLessThan(10);                 // phase 3 put the storm just over your head
    expect(s.host.movement.flight.ceilingY).toBe(120);   // and it lifted after
    expect(save.story.clearedBosses).toEqual(['boss.shadow']);   // the Downpour is a camp's mid-boss (A2's brute), as Chapter 1's champion
    expect(['playing', 'together']).toContain(save.story.flags['ch02.answer']);
  });

  it('pays nothing: no story XP, the save in one piece', () => {
    expect(xp).toEqual([]);
    expect(save.story.worldsVisited).toContain('w2');
    expect(run.maxBodies).toBeLessThanOrEqual(16);
  });
});

describe('Chapter 2, start to finish, the page\'s own run', () => {
  // the phone rig's config (the fire partner, the page's seed 0x5eed): a lock held from the shadow's phase 2 once pulled every homing
  // jump of phase 3 onto the shadow's body, so the chapter never ended there; a person lets the lock go to shoot (the driver does)
  const run = runPlaythrough({
    save: playthroughSaveCh2('lead', { kind: 'creature', speciesId: 'cinderpup' }), index: STORY_INDEX_CH2, map: map2(), seed: 0x5eed, maxSec: 600,
  });
  it('finishes with the fire partner and the page\'s seed', () => {
    expect(run.session.runner.done).toBe(true);
    expect(run.session.save.story.clearedBosses).toEqual(['boss.shadow']);
    expect(run.nonFinite).toEqual([]);
  });
});
