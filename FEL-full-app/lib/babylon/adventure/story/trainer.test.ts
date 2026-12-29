// lane/open-fire (story.trainer): every spell can be had in normal play, one press at a time, and the switch at 0 changes nothing.
import { afterEach, describe, expect, it } from 'vitest';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { SPELL_SLOTS } from '../contracts';
import { createInputMapper } from '../host/inputMap';
import { STARTER_SPELLS } from '../magic/spells';
import { chapterDoneFlag } from './flags';
import { isOwnerName, SPELL_NAMES } from './names';
import { playthroughSave, playthroughSaveCh2 } from './playthrough';
import { StorySession } from './session';
import { BOND_LESSONS, LESSONS, nextLesson, STORY_TRAINER, TRAINER_AT, TRAINER_REACH_M, trainerWords } from './trainer';

const on = (v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride('story.trainer', v); };
afterEach(() => { setFeelOverride('story.trainer', STORY_TRAINER); setFeelUser(false); });

function hub(save = playthroughSaveCh2()) {
  save.story.flags[chapterDoneFlag('ch02')] = true;
  const s = new StorySession({ save, seed: 7 });
  s.start();
  const m = createInputMapper();
  s.host.setInputSource(s.host.playerId, (out) => { m.fill(out, { camYaw: 0, state: s.host.player.state }); s.trainer?.input(out); });
  const stand = (x: number, z: number) => { const p = s.host.player; p.pos.x = x; p.pos.y = 0; p.pos.z = z; p.vel.x = p.vel.y = p.vel.z = 0; s.host.movement.reset(p.id); s.tick(); };
  const press = (dir: 'up' | 'right' = 'up') => { m.onInput({ t: 'dpad', dir, pressed: true }); s.tick(); m.onInput({ t: 'dpad', dir, pressed: false }); s.tick(); };
  return { s, stand, press, spells: () => s.save.player.spells };
}

it('ships on (owner 2026-12-29); at 0 there is no trainer, and the partner button beside that spot is the partner\'s', () => {
  expect(STORY_TRAINER).toBe(1);
  on(0);
  const { s, stand, press } = hub();
  expect(s.trainer).toBeNull();
  stand(TRAINER_AT.x + 1, TRAINER_AT.z);
  const was = s.host.partner!.command(); press();
  expect(s.host.partner!.command()).not.toBe(was);
  s.dispose();
});

describe('on', () => {
  it('teaches one spell a press; the bond teaches the partner spells; then every spell in the game is known', () => {
    on(1);
    const { s, stand, press, spells } = hub();
    s.host.partner!.def().bond = 9; s.tick();
    expect(spells().known).not.toContain('partner.surge');
    s.host.partner!.def().bond = 10; s.tick();
    expect(spells().known).toContain('partner.surge'); expect(spells().known).not.toContain('partner.burst');
    s.host.partner!.def().bond = 40; s.tick();
    expect(spells().known).toContain('partner.burst');
    stand(0, -8); const command = s.host.partner!.command(), before = spells().known.length; press();   // away from the trainer
    expect([s.host.partner!.command() === command, spells().known.length]).toEqual([false, before]);
    stand(TRAINER_AT.x + 1, TRAINER_AT.z); const now = s.host.partner!.command();
    for (let i = 0; i < LESSONS.length && nextLesson(s.save, ['ch01', 'ch02'])?.open; i++) {
      const n = spells().known.length, want = nextLesson(s.save, ['ch01', 'ch02'])!.spell;
      expect(s.trainer!.line()).toContain(SPELL_NAMES[want]);
      press();
      expect(spells().known.length).toBe(n + 1); expect(spells().known).toContain(want);
      expect(spells().equipped).toContain(want);   // a lesson can be used at once
    }
    expect(s.host.partner!.command()).toBe(now);
    expect(STARTER_SPELLS.map((x) => x.id).filter((id) => !spells().known.includes(id))).toEqual([]);
    // more spells than slots: the same press now walks every known spell through the picked slot, each once in a slot
    const seen = new Set<string>();
    for (let i = 0; i < STARTER_SPELLS.length; i++) { press(); seen.add(spells().equipped[0]!); expect(new Set(spells().equipped).size).toBe(SPELL_SLOTS); }
    expect(seen.size).toBe(STARTER_SPELLS.length - (SPELL_SLOTS - 1));
    const words = s.trainer!.drain().map(trainerWords);
    expect(words).toContain('You learned Alley-Oop'); expect(words.at(-1)).toMatch(/is ready$/);
    s.dispose();
  });

  it('opens with the chapters: none before the first is finished, some after it, all after the last', () => {
    const save = playthroughSave(), ids = ['ch01', 'ch02'];
    save.story.flags[chapterDoneFlag('ch01')] = false;
    expect(nextLesson(save, ids)?.open).toBe(false);
    save.story.flags[chapterDoneFlag('ch01')] = true;
    const after1 = LESSONS.filter((l) => l.chapters === 1).map((l) => l.spell);
    save.player.spells.known.push(...after1);
    expect(nextLesson(save, ids)?.open).toBe(false);
    expect(nextLesson(save, ['ch01'])?.open).toBe(true);   // a story that ends after Chapter 1 still teaches everything
    save.story.flags[chapterDoneFlag('ch02')] = true;
    expect(nextLesson(save, ids)?.open).toBe(true);
  });

  it('has a lesson for every spell but the partner\'s own, on the plaza, in plain words', () => {
    const taught = new Set([...LESSONS, ...BOND_LESSONS].map((l) => l.spell));
    expect(STARTER_SPELLS.map((x) => x.id).filter((id) => !taught.has(id))).toEqual([]);
    for (const id of taught) expect(isOwnerName(SPELL_NAMES[id])).toBe(true);
    on(1);
    const { s } = hub();
    for (let a = 0; a < 8; a++) expect(s.host.world.groundY(TRAINER_AT.x + Math.cos(a) * TRAINER_REACH_M, TRAINER_AT.z + Math.sin(a) * TRAINER_REACH_M)).toBe(0);
    s.dispose();
  });
});
