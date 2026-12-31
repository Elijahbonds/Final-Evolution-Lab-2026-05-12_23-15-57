// SIDE STORIES (quality pass 24, audit Phase 15 second pass; docs/CHAPTER-3-AND-SIDE-STORIES.md). The system is `advStory.sideStories`,
// which ships 1 since 2026-12-30. This file holds:
//   - the switch: 0 as shipped, and at 0 a session has no side director, its map is the map as before and nothing is written;
//   - the model: unlock rules (chapter flags, bond and reputation step as plain numbers), the tracker's four states;
//   - the authoring lint: the two draft files validate, and each rule is shown to bite by breaking a copy;
//   - old saves: a real Chapter-1-complete save, a real mid-Chapter-1 one, a real mid-Chapter-2 one and a finished story load and
//     play unchanged with the switch off AND on;
//   - a scripted playthrough that completes each draft story, the save-and-resume of one from every beat, and the switch turned off
//     again over a save that is mid side story.
// Nothing here says a side story plays well: no one has seen one. These are the sim's facts.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const knob = vi.hoisted(() => ({ v: new Map<string, number>() }));
vi.mock('@/lib/feel-panel/feel', async (orig) => ({ ...(await orig<Record<string, unknown>>()), feel: (id: string, def: number) => knob.v.get(id) ?? def }));

import type { AdventureSave } from '../contracts';
import { createInputMapper } from '../host/inputMap';
import { STARTER_SPELLS } from '../magic/spells';
import { loadAdventureSave, storeAdventureSave, type SaveStorage } from '../save';
import { STORY_BESTIARY, STORY_BOSSES } from '../world/ch1/bestiary';
import { buildStoryMap, storyWorlds, validateStoryMap, type StoryMap } from '../world/story/storyMap';
import { PARTNER_BOLT } from './chapter';
import { ALL_CHAPTER_FILES, STORY_INDEX, STORY_INDEX_CH2, STORY_INDEX_CH3 } from './data';
import { resolveExtra, withExtraEncounters } from './extraEncounters';
import { chapterDoneFlag, FLAG_FLIGHT_UNLOCKED, FLAG_FUSION_UNLOCKED } from './flags';
import { DRAFT_PREFIX, PLACEHOLDER_PREFIX, chapterLines, type StoryBeat, type StoryIndex } from './format';
import { createPlaythroughDriver, playthroughSaveCh2, runPlaythrough } from './playthrough';
import { storyProgress } from './progress';
import { StorySession, storyExtraEncounters, storyMapWithExtras } from './session';
import { shown } from './shown';
import { SIDE_STORIES, sideEncounters, sideStoryById } from './sideData';
import { SIDE_START_HOLD_SEC } from './sideDirector';
import { SIDE_OWNER_LINES,
  ADV_STORY_SIDE_STORIES, SIDE_ACTIVE_FLAG, SIDE_BEATS, SIDE_XP_MAX, flagsRead, flagsWritten, sideActiveId, sideBeatFlag, sideChapter, sideDoneFlag,
  sideLog, sidePlayable, sideStoriesOn, sideTracker, sideUnlocked, validateSideSet, validateSideStory, type SideContext, type SideStory,
} from './sideStories';

const SIDE = 'advStory.sideStories';
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const mentor = sideStoryById('side.mentor.lamplight')!;
const rival = sideStoryById('side.rival.echo')!;
const memory = (): SaveStorage & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
};
const DEVICE = { device: true, server: false } as unknown as Parameters<typeof storeAdventureSave>[1]['policy'];
/** World 2 in the map, the side stories' encounters laid over it. */
const mapSide2 = (): StoryMap => storyMapWithExtras(storyWorlds(true), STORY_INDEX_CH2, true);

const ctxOf = (map: StoryMap, ix: StoryIndex): SideContext => {
  const known = new Set<string>([FLAG_FUSION_UNLOCKED, FLAG_FLIGHT_UNLOCKED]);
  for (const c of Object.values(ALL_CHAPTER_FILES)) { known.add(chapterDoneFlag(c.id)); for (const k of flagsWritten(c.beats)) known.add(k); }
  return {
    cast: new Set(Object.keys(ix.cast)),
    worlds: new Map([...map.worlds.values()].map((w) => [w.id, {
      spawns: new Set(Object.keys(w.spawns)), encounters: new Set(w.encounters.map((e) => e.id)), gates: new Set(w.gates.map((g) => g.id)),
      callers: new Set((w.callers ?? []).map((c) => c.id)),
    }])),
    manuscript: null,
    spells: new Set([...STARTER_SPELLS.map((s) => s.id), PARTNER_BOLT]),
    chapters: new Set(STORY_INDEX_CH3.chapters.map((c) => c.id)),
    sideIds: new Set(SIDE_STORIES.map((s) => s.id)),
    foes: new Set(Object.keys(STORY_BESTIARY)),
    bosses: new Set(Object.keys(STORY_BOSSES)),
    knownFlags: known,
  };
};

/** Drive a session with the playthrough's script until `until` says stop (or the limit). */
function drive(s: StorySession, maxSec: number, until: (s: StorySession) => boolean, each?: (s: StorySession) => void): { ticks: number; doing: string } {
  const mapper = createInputMapper();
  s.host.setInputSource(s.host.playerId, (out) => mapper.fill(out, { camYaw: 0, state: s.host.player.state }));
  const driver = createPlaythroughDriver(s, mapper);
  let ticks = 0;
  for (; ticks < maxSec * 60 && !until(s); ticks++) { driver.step(); s.tick(); each?.(s); }
  return { ticks, doing: driver.doing() };
}
const nonFinite = (s: StorySession): string[] => {
  const out: string[] = [];
  for (const a of s.host.world.actors.values()) if (![a.pos.x, a.pos.y, a.pos.z, a.vel.x, a.vel.y, a.vel.z].every(Number.isFinite)) out.push(a.id);
  return out;
};

// Chapter 1 as it ships, played once: its saves are this file's fixtures (a real mid-chapter save, the real finished one).
const ch1Run = runPlaythrough({ seed: 7 });
const ch1Done = clone(ch1Run.saves.at(-1)!.save);
const ch1Mid = clone(ch1Run.saves.find((x) => x.reason === 'checkpoint' && x.save.story.beatId === 'b08-camp1')?.save
  ?? ch1Run.saves[Math.floor(ch1Run.saves.length / 2)].save);
// free roam in the story as it ships comes after Chapter 2 (story.ch2 1 since 2026-12-25), so the free-roam player is one who finished
// both chapters: a real run on from the finished Chapter 1, and its save halfway through Chapter 2.
const ch2Play = runPlaythrough({ save: clone(ch1Done), seed: 7, maxSec: 600 });
const bothDone = clone(ch2Play.saves.at(-1)!.save);
const midCh2 = clone(ch2Play.saves.find((x) => x.save.story.beatId === 'b12-balance')!.save);
/** The same finished player, home: the page puts the party at a save's checkpoint. */
const bothDoneHome = clone(bothDone);
bothDoneHome.story.checkpoint = { worldId: 'hub', spawnId: 'hub.home' };

describe('pass 24: the side story switch at 0', () => {
  beforeEach(() => { knob.v.set(SIDE, 0); });
  it('advStory.sideStories ships 1 (the owner\'s yes, 2026-12-30), and at 0 a session has no side director and its map is the map as before', () => {
    expect(ADV_STORY_SIDE_STORIES).toBe(1);
    expect(sideStoriesOn()).toBe(false);
    expect(storyExtraEncounters(STORY_INDEX, false)).toEqual([]);
    expect(storyExtraEncounters(STORY_INDEX_CH2, false)).toEqual([]);
    const s = new StorySession({ save: clone(ch1Done), seed: 3 });
    expect(s.side).toBeNull();
    const plain = buildStoryMap();
    expect([...s.map.worlds.keys()]).toEqual([...plain.worlds.keys()]);
    for (const [id, w] of s.map.worlds) expect(w.encounters.map((e) => e.id), id).toEqual(plain.worlds.get(id)!.encounters.map((e) => e.id));
    s.dispose();
  });

  it('at 0, a player in free roam standing on a side story\'s start gets nothing: no beat, no flag, the same save', () => {
    const s = new StorySession({ save: clone(bothDoneHome), seed: 3 });
    expect(s.start()).toBe('free');
    const before = clone(s.save.story);
    // walk off the landing and back, then stand there well past the hold
    const land = s.runtime.spawnPos('hub', 'hub.landing')!;
    const mapper = createInputMapper();
    s.host.setInputSource(s.host.playerId, (out) => mapper.fill(out, { camYaw: 0, state: s.host.player.state }));
    for (let i = 0; i < 60 * 8; i++) {
      const p = s.host.player.pos, dz = land.z - p.z;
      mapper.onInput({ t: "stick", side: "L", x: 0, y: Math.abs(dz) > 0.6 ? -Math.sign(dz) : 0 });
      s.tick();
    }
    expect(Math.abs(s.host.player.pos.z - land.z)).toBeLessThan(3);
    expect(s.runner.running).toBe(false);
    expect(s.save.story).toEqual(before);
    expect(Object.keys(s.save.story.flags).filter((k) => k.startsWith('side.'))).toEqual([]);
    s.dispose();
  });

  it('with the knob on, the session builds its own director and lays the side encounters over the worlds that exist', () => {
    knob.v.set(SIDE, 1);
    try {
      expect(sideStoriesOn()).toBe(true);
      const s = new StorySession({ save: clone(ch1Done), seed: 3 });
      expect(s.side).not.toBeNull();
      expect(s.map.worlds.get('w1')!.encounters.map((e) => e.id)).toContain('side.mentor.lamplight.grey');
      expect(s.side!.rows().map((r) => r.id)).toEqual(['side.mentor.lamplight', 'side.rival.echo']);
      expect(validateStoryMap(s.map)).toEqual([]);
      s.dispose();
      // with Chapter 2 switched off World 2 is not in the map, so the rival's story is not playable there and is never offered
      knob.v.set('story.ch2', 0);
      const s1 = new StorySession({ save: clone(ch1Done), seed: 3 });
      expect(s1.side!.rows().map((r) => r.id)).toEqual(['side.mentor.lamplight']);
      expect(validateStoryMap(s1.map)).toEqual([]);
      s1.dispose();
    } finally { knob.v.delete(SIDE); knob.v.delete('story.ch2'); }
  });
});

describe('pass 24: the side story model', () => {
  const flags = (o: Record<string, boolean | number | string> = {}) => o;
  it('unlocks on chapter flags, bond and a reputation step passed in as plain numbers', () => {
    const base = { flags: flags(), bond: 0, reputationStep: 0 };
    expect(sideUnlocked(mentor, base)).toEqual({ ok: false, missing: ['finish ch01'] });
    expect(sideUnlocked(mentor, { ...base, flags: flags({ [chapterDoneFlag('ch01')]: true }) })).toEqual({ ok: true, missing: [] });
    const ch2 = flags({ [chapterDoneFlag('ch01')]: true, [chapterDoneFlag('ch02')]: true });
    expect(sideUnlocked(rival, { flags: ch2, bond: 9, reputationStep: 0 })).toEqual({ ok: false, missing: ['bond 10'] });
    expect(sideUnlocked(rival, { flags: ch2, bond: 10, reputationStep: 0 }).ok).toBe(true);
    const gated: SideStory = { ...rival, unlock: { ...rival.unlock, reputationStepMin: 2, sideDone: [mentor.id], flags: { 'ch02.answer': 'together' } } };
    expect(sideUnlocked(gated, { flags: ch2, bond: 50, reputationStep: 1 }).missing).toEqual(['flag ch02.answer', `finish ${mentor.id}`, 'reputation step 2']);
    expect(sideUnlocked(gated, { flags: { ...ch2, 'ch02.answer': 'together', [sideDoneFlag(mentor.id)]: true }, bond: 50, reputationStep: 2 }).ok).toBe(true);
  });

  it('the tracker: locked with what is missing, available with its hint, active at a beat, done', () => {
    const none = { flags: flags(), bond: 0, reputationStep: 0 };
    expect(sideTracker(mentor, none)).toMatchObject({ state: 'locked', missing: ['finish ch01'], beatCount: 5, hint: null });
    const open = { ...none, flags: flags({ [chapterDoneFlag('ch01')]: true }) };
    expect(sideTracker(mentor, open)).toMatchObject({ state: 'available', hint: mentor.hint, beatNumber: null });
    const mid = { ...none, flags: flags({ [chapterDoneFlag('ch01')]: true, [SIDE_ACTIVE_FLAG]: mentor.id, [sideBeatFlag(mentor.id)]: 's3-lamp' }) };
    expect(sideTracker(mentor, mid)).toMatchObject({ state: 'active', beatNumber: 3, beatCount: 5, objective: '[DRAFT] Send the grey off the old lamp' });
    expect(sideActiveId(mid.flags)).toBe(mentor.id);
    const done = { ...none, flags: flags({ [chapterDoneFlag('ch01')]: true, [sideDoneFlag(mentor.id)]: true }) };
    expect(sideTracker(mentor, done)).toMatchObject({ state: 'done', hint: null });
    expect(sideLog(SIDE_STORIES, open).map((r) => [r.id, r.state])).toEqual([[mentor.id, 'available'], [rival.id, 'locked']]);
  });

  it('a side story is playable only where its worlds and its mentor or rival exist', () => {
    const w1 = new Set(['hub', 'w1']), w2 = new Set(['hub', 'w1', 'w2']);
    const cast1 = new Set(Object.keys(STORY_INDEX.cast)), cast2 = new Set(Object.keys(STORY_INDEX_CH2.cast));
    expect(sidePlayable(mentor, w1, cast1)).toBe(true);
    expect(sidePlayable(rival, w1, cast1)).toBe(false);
    expect(sidePlayable(rival, w2, cast1)).toBe(false);   // the rival's cast entry comes with Chapter 2
    expect(sidePlayable(rival, w2, cast2)).toBe(true);
  });

  it('the save keys are short ids the save\'s sanitiser keeps', () => {
    for (const s of SIDE_STORIES) for (const k of [s.id, sideDoneFlag(s.id), sideBeatFlag(s.id), ...flagsWritten(s.beats)]) {
      expect(k.length, k).toBeLessThanOrEqual(64);
      expect(k, k).toMatch(/^[A-Za-z0-9_.:-]+$/);
    }
  });
});

describe('pass 24: the two draft side stories and the authoring lint', () => {
  const map = mapSide2();
  const ctx = ctxOf(map, STORY_INDEX_CH2);

  it('both validate against the worlds, the cast and the bestiary that exist, and the map with their encounters is a valid map', () => {
    expect(SIDE_STORIES.map((s) => [s.id, s.kind, s.castId])).toEqual([['side.mentor.lamplight', 'mentor', 'guide'], ['side.rival.echo', 'rival', 'shadow']]);
    for (const s of SIDE_STORIES) expect(validateSideStory(s, ctx), s.id).toEqual([]);
    expect(validateSideSet(SIDE_STORIES)).toEqual([]);
    expect(validateStoryMap(map)).toEqual([]);   // every foe on the ground, every actor id once, every def known
    for (const s of SIDE_STORIES) expect(s.beats.length).toBeGreaterThanOrEqual(SIDE_BEATS.min);
    for (const s of SIDE_STORIES) expect(s.beats.length).toBeLessThanOrEqual(SIDE_BEATS.max);
  });

  it('both are drafts but for the four lines that are the owner\'s, word for word (2026-12-30); no slot is open', () => {
    const own: string[] = [];
    for (const s of SIDE_STORIES) {
      expect(s.placeholder).toBe(true);
      expect(s.title.startsWith(PLACEHOLDER_PREFIX)).toBe(true);
      expect(s.ending!.recap.startsWith(DRAFT_PREFIX)).toBe(true);
      for (const l of chapterLines(sideChapter(s))) {
        if (SIDE_OWNER_LINES[l.id]) { own.push(l.text); expect(l.text, l.id).toBe(SIDE_OWNER_LINES[l.id]); expect(shown(l.text, false)).toBe(l.text); } else expect(l.text.startsWith(DRAFT_PREFIX), l.id).toBe(true);
        expect(shown(l.text, false), l.id).not.toMatch(/[\[\]]/);   // a player never sees a bracket
      }
    }
    expect(own).toEqual([
      'I had you help the others before your own work. You asked me what that had to do with you.', 'So. What did you learn out there?',
      'Nobody was watching anymore, and there you were again. You said nobody cared.', 'When you talk now, I get quiet and I pray. Then I get up.',
    ]);
  });

  it('the rival reads Chapter 2\'s answer and its own choice; no flag dangles', () => {
    expect([...flagsRead(rival.beats)].sort()).toEqual(['ch02.answer', 'side.rival.echo.reply']);
    expect([...flagsWritten(rival.beats)]).toEqual(['side.rival.echo.reply']);
    expect([...flagsWritten(mentor.beats)]).toEqual([]);
  });

  it('each rule bites: a broken copy of a draft fails for the reason it should', () => {
    const bad = (edit: (s: SideStory) => void, base: SideStory = mentor): string[] => { const c = clone(base); edit(c); return validateSideStory(c, ctx); };
    const has = (errs: string[], re: RegExp) => expect(errs.some((e) => re.test(e)), errs.join(' | ')).toBe(true);
    has(bad((s) => { s.beats = s.beats.slice(0, 2); }), /needs 3 to 5 beats/);
    has(bad((s) => { s.beats.push(clone(s.beats[3]), clone(s.beats[3])); }), /needs 3 to 5 beats/);
    has(bad((s) => { (s.beats[2] as { kind: string }).kind = 'dance'; }), /unknown kind dance/);
    has(bad((s) => { s.beats[2] = { id: 's3-court', kind: 'court', text: '[DRAFT] Make one', targets: 'w2.rims.park', makes: 1 } as StoryBeat; }), /cannot use a court beat/);
    has(bad((s) => { s.beats[2] = { id: 's3-storm', kind: 'objective', text: '[DRAFT] Hold', goal: { type: 'storm', light01: 1 } } as StoryBeat; }), /objective is a reach or a gate/);
    has(bad((s) => { (s.beats[1] as { to: { spawnId: string } }).to.spawnId = 'w1.nowhere'; }), /no such spawn/);
    has(bad((s) => { (s.beats[1] as { gateId: string }).gateId = 'gate.none'; }), /gateId gate\.none/);
    has(bad((s) => { (s.beats[2] as { encounterId: string }).encounterId = 'side.mentor.lamplight.gone'; }), /unknown encounter/);
    has(bad((s) => { s.encounters![0].foes[0].def = 'dragon'; }), /has no def dragon/);
    has(bad((s) => { s.encounters![0].boss = { id: 'side.x.boss', def: 'nobody', dx: 0, dz: 0 }; }), /boss side\.x\.boss has no def nobody/);
    has(bad((s) => { s.encounters![0].at = 'w1.nowhere'; }), /is no spawn/);
    has(bad((s) => { s.start.spawnId = 'hub.nowhere'; }), /start hub\/hub\.nowhere is no spawn/);
    has(bad((s) => { s.castId = 'nobody'; }), /unknown cast nobody/);
    has(bad((s) => { (s.beats[0] as { lines: { speaker: string }[] }).lines[0].speaker = 'nobody'; }), /unknown speaker nobody/);
    has(bad((s) => { s.unlock = { chaptersDone: ['ch99'] }; }), /unknown chapter ch99/);
    has(bad((s) => { s.unlock = {}; }), /opens after a chapter/);
    has(bad((s) => { s.unlock.bondMin = 101; }), /bondMin/);
    has(bad((s) => { s.unlock.reputationStepMin = 1.5; }), /reputationStepMin/);
    has(bad((s) => { s.reward.xp = SIDE_XP_MAX + 1; }), /reward: xp/);
    has(bad((s) => { s.title = 'The Dark Lamp'; }), /title must start \[PLACEHOLDER\]/);
    has(bad((s) => { s.placeholder = false; }), /placeholder until the owner writes it/);
    has(bad((s) => { (s.beats[0] as { lines: { text: string }[] }).lines[0].text = 'An unmarked line.'; }), /a line is \[DRAFT\] or a \[REAL-LIFE SLOT/);
    has(bad((s) => { (s.beats[0] as { lines: { text: string }[] }).lines[1].text += ' And more.'; }), /not the owner's words/);
    has(bad((s) => { (s.beats[2] as { text: string }).text = 'Unmarked'; }), /HUD line must start \[DRAFT\]/);
    has(bad((s) => { s.beats[3].learnSpell = 'mind.barrier'; }), /teaches no spell/);
    // flags: a write that is not its own, a write nothing reads, a read nothing writes
    has(bad((s) => { s.beats[3].setFlags = { 'ch01.stance': 'lead' }; }), /writes a flag that is not its own: ch01\.stance/);
    has(bad((s) => { s.beats[3].setFlags = { 'side.mentor.lamplight.lit': true }; }), /which nothing reads/);
    expect(bad((s) => { s.beats[3].setFlags = { 'side.mentor.lamplight.lit': true }; s.keeps = ['side.mentor.lamplight.lit']; })).toEqual([]);
    has(bad((s) => { s.keeps = ['side.mentor.lamplight.never']; }), /which it never writes/);
    has(bad((s) => { (s.beats[0] as { lines: { ifFlag?: unknown }[] }).lines[0].ifFlag = { flag: 'ch09.never', is: true }; }), /reads ch09\.never, which nothing writes/);
    has(bad((s) => { s.unlock.flags = { 'nobody.wrote.this': true }; }), /reads nobody\.wrote\.this/);
    has(bad((s) => { s.encounters![0].id = 'w1.camp1'; }, mentor), /must be named side\.mentor\.lamplight/);
    // the set: two stories may not bring the same foe
    const twin = clone(mentor); twin.id = 'side.mentor.twin';
    expect(validateSideSet([mentor, twin]).some((e) => /duplicate foe/.test(e))).toBe(true);
  });

  it('an extra encounter is placed round its spawn, never written into the world, and a missing spawn throws', () => {
    const worlds = storyWorlds(true);
    const w1 = worlds.find((w) => w.id === 'w1')!;
    const n = w1.encounters.length;
    const out = withExtraEncounters(worlds, sideEncounters());
    expect(w1.encounters.length).toBe(n);
    expect(out.find((w) => w.id === 'w1')!.encounters.length).toBe(n + 1);
    expect(out.find((w) => w.id === 'hub')).toBe(worlds.find((w) => w.id === 'hub'));   // an untouched world is the same object
    expect(withExtraEncounters(worlds, [])).toBe(worlds);
    const e = resolveExtra(mentor.encounters![0], w1)!;
    const at = w1.spawns['w1.start'].pos;
    expect(e.monsters[0].pos).toEqual({ x: at.x - 3, y: at.y, z: at.z + 12 });
    expect(() => withExtraEncounters(worlds, [{ ...mentor.encounters![0], at: 'w1.gone' }])).toThrow(/no spawn w1\.gone/);
    // a world that is not in the map: the extra is left out (its story is not playable there)
    expect(withExtraEncounters(storyWorlds(false), sideEncounters()).flatMap((w) => w.encounters.map((x) => x.id))).not.toContain('side.rival.echo.rematch');
  });
});

describe.each([['off', false], ['on', true]] as const)('pass 24: old saves load unchanged, side stories %s', (_n, on) => {
  // where the page puts each player, side stories off or on: a finished Chapter 1 goes on to Chapter 2's first beat, a chapter in progress
  // stays at its beat, a finished story is free roam
  it.each([
    ['a finished Chapter 1', ch1Done, { mode: 'chapter', chapterId: 'ch02', beat: 'b01-gate-wakes' }], ['mid Chapter 1', ch1Mid, { mode: 'chapter', chapterId: 'ch01', beat: ch1Mid.story.beatId }],
    ['mid Chapter 2', midCh2, { mode: 'chapter', chapterId: 'ch02', beat: 'b12-balance' }], ['a finished story', bothDone, { mode: 'free', chapterId: bothDone.story.chapterId, beat: null }],
  ] as const)('%s: the device store gives it back field for field, and the session starts where it did', (_name, save, at) => {
    const store = memory();
    expect(storeAdventureSave(clone(save), { now: 1, policy: DEVICE, storage: store }).status).toBe('stored');
    const back = loadAdventureSave({ now: 2, storage: store });
    expect(back.status).toBe('loaded');
    expect(back.save.story).toEqual(clone(save.story));
    expect(back.save.player).toEqual(clone(save.player));
    expect(back.save.partner).toEqual(clone(save.partner));
    const before = storyProgress(back.save);
    const s = new StorySession({ save: clone(back.save) as AdventureSave, seed: 5, sideStories: on });
    const mode = s.start();
    expect(mode).toBe(at.mode);
    expect(s.runner.beat?.id ?? null).toBe(at.beat);
    for (let i = 0; i < 120; i++) s.tick();
    // nothing of a side story is in the save until one is picked up
    expect(Object.keys(s.save.story.flags).filter((k) => k.startsWith('side.'))).toEqual([]);
    expect(s.save.story.chapterId).toBe(at.chapterId);
    if (save === ch1Done) expect(storyProgress(s.save)).toMatchObject({ kind: 'continue', chapterId: 'ch02', beatNumber: 1, chaptersDone: 1 });
    else expect(storyProgress(s.save)).toEqual(before);
    s.dispose();
  });
});

describe('pass 24: the mentor\'s side story, played by the script on the story as it ships (both chapters done, the party home)', () => {
  const saves: { reason: string; save: AdventureSave }[] = [];
  const events: string[] = [];
  const s = new StorySession({
    save: clone(bothDoneHome), seed: 3, sideStories: true, sideStoryData: [mentor],   // the mentor's alone: with the rival's too, both are played below
    onSave: (save, reason) => saves.push({ reason, save: clone(save) }),
    onEvent: (e) => events.push(`${e.kind}:${'beatId' in e ? e.beatId : e.chapterId}`),
  });
  s.start();
  const before = clone(s.save);
  const bond0 = s.host.partnerDefNow()!.bond;
  const beats: string[] = [];
  let worst: string[] = [];
  const run = drive(s, 240, (x) => x.save.story.flags[sideDoneFlag(mentor.id)] === true, (x) => {
    const id = x.runner.running ? x.runner.beat?.id : null;
    if (id && beats[beats.length - 1] !== id) beats.push(id);
    const nf = nonFinite(x); if (nf.length) worst = nf;
  });
  // let the reward's fusion and XP land
  for (let i = 0; i < 120; i++) s.tick();

  it('is offered at the landing, starts after the hold, plays its five beats in order and finishes', () => {
    expect(s.save.story.flags[sideDoneFlag(mentor.id)], `stopped while: ${run.doing}`).toBe(true);
    expect(beats).toEqual(mentor.beats.map((b) => b.id));
    expect(s.side!.log.map((e) => e.kind)).toEqual(['start', 'beat', 'beat', 'beat', 'beat', 'beat', 'done']);
    expect(run.ticks / 60).toBeGreaterThan(SIDE_START_HOLD_SEC);
    expect(worst).toEqual([]);
    expect(s.host.errors).toEqual([]);
  });

  it('writes only its own flags: the story\'s own place, its bosses and its spells are as they were', () => {
    const f = s.save.story.flags;
    expect(f[SIDE_ACTIVE_FLAG]).toBeUndefined();
    expect(f[sideBeatFlag(mentor.id)]).toBeUndefined();
    const added = Object.keys(f).filter((k) => !(k in before.story.flags));
    expect(added).toEqual([sideDoneFlag(mentor.id)]);
    for (const k of Object.keys(before.story.flags)) expect(f[k], k).toEqual(before.story.flags[k]);
    expect(s.save.story.chapterId).toBe(before.story.chapterId);
    expect(s.save.story.beatId).toBe(before.story.beatId);
    expect(s.save.story.clearedBosses).toEqual(before.story.clearedBosses);
    expect(s.save.story.worldsVisited.slice().sort()).toEqual([...new Set([...before.story.worldsVisited, 'hub', 'w1'])].sort());
    expect(s.save.player.spells).toEqual(before.player.spells);
    expect(s.save.story.checkpoint).toEqual({ worldId: 'hub', spawnId: 'hub.home' });
    expect(storyProgress(s.save)).toEqual(storyProgress(before));
  });

  it('pays through what exists: Adventure XP by the story\'s grant, and the bond by a story fusion', () => {
    const after = s.progressSave();
    expect(after.player.xp).toBeGreaterThanOrEqual(before.player.xp + mentor.reward.xp);
    expect(s.host.partnerDefNow()!.bond).toBeGreaterThan(bond0);
    expect(s.side!.log.at(-1)).toEqual({ kind: 'done', id: mentor.id, xp: 40, fused: true });
  });

  it('its beat and its end are not passed on as a chapter\'s (no chapter pay stamp, no chapter end card)', () => {
    expect(events.filter((e) => e.startsWith('beat:') || e.startsWith('chapter:'))).toEqual([]);
    expect(events.filter((e) => e.startsWith('complete:')).length).toBe(5);
    expect(s.storyMode).toBe('free');
  });

  it('is not offered again, and the party is home', () => {
    expect(s.side!.offer()).toBeNull();
    expect(s.side!.rows()).toMatchObject([{ id: mentor.id, state: 'done' }]);
    const home = s.runtime.spawnPos('hub', 'hub.home')!;
    expect(Math.hypot(s.host.player.pos.x - home.x, s.host.player.pos.z - home.z)).toBeLessThan(6);
  });

  it('saved at every beat, and every one of those saves resumes at its beat after a reload and plays to the end', () => {
    const stops = new Map<string, AdventureSave>();
    for (const x of saves) { const b = x.save.story.flags[sideBeatFlag(mentor.id)]; if (typeof b === 'string' && !stops.has(b)) stops.set(b, x.save); }
    expect([...stops.keys()]).toEqual(mentor.beats.map((b) => b.id));
    for (const [at, save] of stops) {
      const store = memory();
      expect(storeAdventureSave(save, { now: 1, policy: DEVICE, storage: store }).status, at).toBe('stored');
      const back = loadAdventureSave({ now: 2, storage: store });
      expect(back.save.story, at).toEqual(clone(save.story));
      const again = new StorySession({ save: clone(back.save) as AdventureSave, seed: 11, sideStories: true });
      expect(again.start(), at).toBe('free');
      expect(again.side!.active?.id, at).toBe(mentor.id);
      expect(again.runner.beat?.id, at).toBe(at);
      expect(again.side!.log[0], at).toEqual({ kind: 'start', id: mentor.id, resumed: true });
      const r = drive(again, 240, (x) => x.save.story.flags[sideDoneFlag(mentor.id)] === true);
      expect(again.save.story.flags[sideDoneFlag(mentor.id)], `from ${at}, stopped while: ${r.doing}`).toBe(true);
      expect(again.save.story.flags[SIDE_ACTIVE_FLAG], at).toBeUndefined();
      expect(again.host.errors, at).toEqual([]);
      again.dispose();
    }
  });

  it('the switch turned off again over a save that is mid side story: it loads, plays free roam, and keeps its place', () => {
    const mid = saves.find((x) => x.save.story.flags[sideBeatFlag(mentor.id)] === 's3-lamp')!.save;
    const off = new StorySession({ save: clone(mid), seed: 5, sideStories: false });
    expect(off.side).toBeNull();
    expect(off.start()).toBe('free');
    expect(off.runner.running).toBe(false);
    for (let i = 0; i < 180; i++) off.tick();
    expect(off.save.story.flags[SIDE_ACTIVE_FLAG]).toBe(mentor.id);
    expect(off.save.story.flags[sideBeatFlag(mentor.id)]).toBe('s3-lamp');
    expect(off.host.errors).toEqual([]);
    expect(storyProgress(off.save)).toMatchObject({ kind: 'explore', chaptersDone: 2 });
    off.dispose();
  });
});

describe('pass 24: the rival\'s side story, played by the script after a real Chapter 2 run', () => {
  const map2 = () => buildStoryMap(storyWorlds(true));
  const ch2Run = runPlaythrough({ save: playthroughSaveCh2(), index: STORY_INDEX_CH2, map: map2(), seed: 7, maxSec: 600 });
  const ch2Done = clone(ch2Run.saves.at(-1)!.save);

  it('the fixture is a finished Chapter 2 with a bonded partner', () => {
    expect(ch2Run.session.runner.done).toBe(true);
    expect(ch2Done.story.flags[chapterDoneFlag('ch02')]).toBe(true);
    expect(ch2Done.partner!.bond).toBeGreaterThanOrEqual(rival.unlock.bondMin!);
  });

  it('with the switch off that save loads into free roam in World 2 with no side story and no extra encounter', () => {
    const s = new StorySession({ save: clone(ch2Done), seed: 5, index: STORY_INDEX_CH2, map: map2(), sideStories: false });
    expect(s.side).toBeNull();
    expect(s.start()).toBe('free');
    expect([...s.map.worlds.values()].flatMap((w) => w.encounters.map((e) => e.id)).filter((id) => id.startsWith('side.'))).toEqual([]);
    s.dispose();
  });

  it('the mentor\'s story is offered first, then the rival\'s: both are played to the end in one session, from World 2', () => {
    const s = new StorySession({ save: clone(ch2Done), seed: 3, index: STORY_INDEX_CH2, map: mapSide2(), sideStories: true });
    expect(s.start()).toBe('free');
    expect(s.side!.rows().map((r) => [r.id, r.state])).toEqual([[mentor.id, 'available'], [rival.id, 'available']]);
    expect(s.side!.offer()!.story.id).toBe(mentor.id);
    const before = clone(s.save);
    const beats: string[] = [];
    let worst: string[] = [];
    const run = drive(s, 600, (x) => x.save.story.flags[sideDoneFlag(rival.id)] === true, (x) => {
      const id = x.runner.running ? `${x.runner.chapterId}/${x.runner.beat?.id}` : null;
      if (id && beats[beats.length - 1] !== id) beats.push(id);
      const nf = nonFinite(x); if (nf.length) worst = nf;
    });
    const f = s.save.story.flags;
    expect(f[sideDoneFlag(rival.id)], `stopped while: ${run.doing} at ${beats.at(-1)}`).toBe(true);
    expect(beats).toEqual([...mentor.beats.map((b) => `${mentor.id}/${b.id}`), ...rival.beats.map((b) => `${rival.id}/${b.id}`)]);
    expect(worst).toEqual([]);
    expect(s.host.errors).toEqual([]);
    // the rival's choice is its own flag; Chapter 2's answer and everything else of the story is as it was
    expect(['play', 'listen']).toContain(f['side.rival.echo.reply']);
    const added = Object.keys(f).filter((k) => !(k in before.story.flags)).sort();
    expect(added).toEqual([sideDoneFlag(mentor.id), sideDoneFlag(rival.id), 'side.rival.echo.reply'].sort());
    for (const k of Object.keys(before.story.flags)) expect(f[k], k).toEqual(before.story.flags[k]);
    expect(s.save.story.chapterId).toBe(before.story.chapterId);
    expect(s.save.story.beatId).toBe(before.story.beatId);
    expect(s.save.story.clearedBosses).toEqual(before.story.clearedBosses);   // the rematch is a fight beat: it clears no boss
    expect(s.save.player.spells).toEqual(before.player.spells);
    expect(s.side!.offer()).toBeNull();
    expect(storyProgress(s.save, STORY_INDEX_CH2)).toEqual(storyProgress(before, STORY_INDEX_CH2));
    s.dispose();
  });
});
