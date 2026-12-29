// Quality pass 16: skill points (counted from what the save already keeps, never stored), buying, giving everything back, the
// repair of a stored list, and the save: an old save loads unchanged, the new optional field survives the real read / write path.
import { describe, expect, it } from 'vitest';
import { PRQ_ATTRS } from '@/lib/prq';
import { ADVENTURE_SAVE_VERSION, ELEMENTS, emptyAdventureSave, isAdventureSave, type AdventureSave, type PartnerDef } from '../contracts';
import { ADVENTURE_SAVE_KEY, loadAdventureSave, storeAdventureSave, type SaveStorage } from '../save/deviceStore';
import { adventureSavePolicy } from '../save/policy';
import { SAVE_MIGRATIONS, adventureSaveBytes, fitsAdventureSaveCap, prepareAdventureSave, readAdventureSave, withProgress } from '../save/save';
import { xpForAdventureLevel } from '../stats/level';
import {
  BOND_PER_POINT, POINTS_PER_BOSS, POINTS_PER_CHAPTER, POINTS_PER_LEVEL, SKILL_POINTS_MAX, blockLine, buyBlocker, buySkill,
  openElementsOf, pointsLeft, refundAllSkills, repairOwned, sanitizeOwnedSkills, skillBookOf, skillPointBreakdown, skillPointsEarned,
  skillSourcesOf, skillStatus, spentPoints, type SkillBook,
} from './progress';
import { SKILL_NODES, SKILL_TREES, treeCost } from './trees';

// the keys in the order the save's sanitiser writes them, so an old save can be compared byte for byte
const partner = (element: PartnerDef['element'], bond = 0): PartnerDef => ({
  id: 'partner', kind: 'creature', name: 'PAL', element,
  attrs: Object.fromEntries(PRQ_ATTRS.map((k) => [k, 50])) as PartnerDef['attrs'],
  bond, moves: [],
  creature: { speciesId: 'cinderpup', stage: 0, rideableAtStage: 1, flyableAtStage: 2 },
});

function saveAt(o: { level?: number; chapters?: string[]; bosses?: string[]; bond?: number; element?: PartnerDef['element']; known?: string[]; skills?: string[] } = {}): AdventureSave {
  const s = emptyAdventureSave(1000);
  s.player.xp = xpForAdventureLevel(o.level ?? 1);
  s.player.level = o.level ?? 1;
  for (const c of o.chapters ?? []) s.story.flags[`chapter.${c}.done`] = true;
  s.story.clearedBosses = [...(o.bosses ?? [])];
  s.partner = partner(o.element ?? 'fire', o.bond ?? 0);
  s.player.spells.known = [...(o.known ?? [])];
  if (o.skills) s.player.skills = [...o.skills];
  return s;
}
const fireAll = SKILL_TREES.fire.nodes.map((n) => n.id);

describe('skill points: counted from what the story already tracks', () => {
  it('a fresh save has none; the level, finished chapters, restored bosses and the bond each add theirs', () => {
    expect(skillPointsEarned(emptyAdventureSave(0))).toBe(0);
    expect(skillPointsEarned(saveAt())).toBe(0);
    expect(skillPointsEarned(saveAt({ level: 6 }))).toBe(5 * POINTS_PER_LEVEL);
    expect(skillPointsEarned(saveAt({ chapters: ['ch01', 'ch02'] }))).toBe(2 * POINTS_PER_CHAPTER);
    expect(skillPointsEarned(saveAt({ bosses: ['boss.ch1'] }))).toBe(POINTS_PER_BOSS);
    expect(skillPointsEarned(saveAt({ bond: 47 }))).toBe(Math.floor(47 / BOND_PER_POINT));
    const s = saveAt({ level: 5, chapters: ['ch01'], bosses: ['boss.ch1'], bond: 30 });
    expect(skillSourcesOf(s)).toEqual({ level: 5, chaptersDone: 1, bossesRestored: 1, bond: 30 });
    expect(skillPointBreakdown(skillSourcesOf(s))).toEqual({ level: 4, chapters: 3, bosses: 2, bond: 3, total: 12 });
  });

  it('only a real finished-chapter flag counts, a boss counts once, and the total is capped', () => {
    const s = saveAt({ bosses: ['b', 'b', 'b'] });
    Object.assign(s.story.flags, { 'chapter.ch01.done': 'yes', 'chapter.ch02.done': 1, 'chapter.ch03.done': false, 'chapterXdone': true, fusionUnlocked: true });
    expect(skillSourcesOf(s)).toMatchObject({ chaptersDone: 0, bossesRestored: 1 });
    const max = saveAt({ level: 50, chapters: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'], bosses: ['1', '2', '3', '4', '5', '6'], bond: 100 });
    expect(skillPointsEarned(max)).toBe(SKILL_POINTS_MAX);
    expect(SKILL_POINTS_MAX).toBeLessThan(8 * treeCost('fire'));   // nobody owns everything: a choice stays a choice
    expect(SKILL_POINTS_MAX).toBeGreaterThanOrEqual(treeCost('fire'));
  });

  it('junk in the save reads as nothing, never as points', () => {
    const s = saveAt();
    (s.player as { level: unknown }).level = Number.NaN;
    (s.partner as { bond: unknown }).bond = 'lots';
    (s.story as { clearedBosses: unknown }).clearedBosses = 'all';
    expect(skillPointsEarned(s)).toBe(0);
    expect(skillPointsEarned({ player: {}, story: {}, partner: null } as never)).toBe(0);
  });

  it('the open trees are the partner element and every element whose bolt the story taught', () => {
    expect(openElementsOf(saveAt({ element: 'wind' }))).toEqual(['wind']);
    expect(openElementsOf(saveAt({ element: 'wind', known: ['bolt.ice', 'mind.barrier', 'bolt.fire'] }))).toEqual(['fire', 'wind', 'ice']);
    expect(openElementsOf({ ...emptyAdventureSave(0) })).toEqual([]);
  });
});

describe('skills: buying, and giving everything back', () => {
  const book = (earned: number, owned: string[] = [], open = ['fire'] as SkillBook['open']): SkillBook => ({ earned, owned, open });

  it('a buy is refused, in order, for: an unknown node, one already owned, a closed tree, a missing requirement, a closed step, too few points', () => {
    expect(buyBlocker(book(99), 'fire.nope')).toBe('unknown');
    expect(buyBlocker(book(99, ['fire.core1']), 'fire.core1')).toBe('owned');
    expect(buyBlocker(book(99), 'water.core1')).toBe('element');
    expect(buyBlocker(book(99), 'fire.core2')).toBe('requires');
    expect(buyBlocker(book(99, ['fire.core1']), 'fire.core2')).toBe('step');          // 1 spent, step 2 wants 2
    expect(buyBlocker(book(99, ['fire.core1', 'fire.reach1']), 'fire.core2')).toBeNull();
    expect(buyBlocker(book(3, ['fire.core1', 'fire.reach1']), 'fire.core2')).toBe('points');   // 1 left, costs 2
    expect(buyBlocker(book(0), 'fire.core1')).toBe('points');
    const r = buySkill(book(0), 'fire.core1');
    expect(r).toEqual({ ok: false, reason: 'points' });
  });

  it('each state reads as owned, available or locked, and a locked node says what it is waiting for in plain words', () => {
    const b = book(4, ['fire.core1', 'fire.reach1']);
    expect(skillStatus(b, 'fire.core1')).toBe('owned');
    expect(skillStatus(b, 'fire.core2')).toBe('available');
    expect(skillStatus(b, 'fire.crown')).toBe('locked');
    const node = (id: string) => SKILL_NODES.get(id)!;
    expect(blockLine(b, node('fire.core1'))).toBeNull();
    expect(blockLine(b, node('fire.core2'))).toBeNull();
    expect(blockLine(b, node('fire.crown'))).toBe('Get Heat Check and Easy Breath first.');
    expect(blockLine(b, node('water.core1'))).toMatch(/Learn a water cast in the story/);
    expect(blockLine(book(99, ['fire.core1']), node('fire.core2'))).toBe('Spend 1 more point in this tree to open step 2.');
    expect(blockLine(book(2, ['fire.core1', 'fire.reach1']), node('fire.core2'))).toMatch(/^You need 2 more points\./);
  });

  it('spend then give everything back: every point is back, nothing is owned, and it can all be bought again', () => {
    const earned = 20;
    let b = book(earned);
    for (const id of fireAll) { const r = buySkill(b, id); expect(r.ok).toBe(true); if (r.ok) b = { ...b, owned: r.owned }; }
    expect(spentPoints(b.owned)).toBe(18);
    expect(pointsLeft(earned, b.owned)).toBe(2);
    const back = refundAllSkills();
    expect(back).toEqual([]);
    expect(pointsLeft(earned, back)).toBe(earned);
    // the earned total never moved: a refund costs nothing
    b = book(earned, back);
    for (const id of fireAll) { const r = buySkill(b, id); expect(r.ok).toBe(true); if (r.ok) b = { ...b, owned: r.owned }; }
    expect(b.owned).toEqual(fireAll);
  });

  it('points are never negative and a list never spends more than was earned', () => {
    expect(pointsLeft(3, fireAll)).toBe(0);
    expect(repairOwned(fireAll, 5, ['fire']).reduce((n, id) => n + SKILL_NODES.get(id)!.cost, 0)).toBeLessThanOrEqual(5);
  });

  it('a stored list is repaired by the same rules as a buy: order does not matter, and what no longer passes is left out', () => {
    expect(repairOwned([...fireAll].reverse(), 18, ['fire']).sort()).toEqual([...fireAll].sort());
    expect(repairOwned(['fire.crown'], 99, ['fire'])).toEqual([]);                          // a capstone with nothing under it
    expect(repairOwned(['fire.core1', 'water.core1'], 99, ['fire'])).toEqual(['fire.core1']);   // a closed tree
    expect(repairOwned(['fire.core1', 'fire.reach1', 'fire.guard1', 'fire.core2'], 3, ['fire'])).toEqual(['fire.core1', 'fire.reach1', 'fire.guard1']);
    expect(repairOwned('junk', 99, ['fire'])).toEqual([]);
    expect(sanitizeOwnedSkills(['fire.core1', 'fire.core1', 7, null, 'x'.repeat(500), 'nope.core1', 'fire.reach1'])).toEqual(['fire.core1', 'fire.reach1']);
    expect(sanitizeOwnedSkills(Array.from({ length: 5000 }, () => 'fire.core1'))).toEqual(['fire.core1']);
  });

  it('the book of a save: its points, its open trees and its owned nodes, repaired', () => {
    const s = saveAt({ level: 7, element: 'fire', skills: ['fire.core1', 'fire.reach1', 'water.core1', 'fire.core2', 'fire.crown'] });
    expect(skillBookOf(s)).toEqual({ earned: 6, open: ['fire'], owned: ['fire.core1', 'fire.reach1', 'fire.core2'] });
  });
});

describe('skills in the save: additive, optional, and old saves load unchanged', () => {
  const NOW = 5000;
  /** A version 1 save exactly as a build before this pass wrote it: no `skills` anywhere. */
  const oldDoc = (): AdventureSave => {
    const s = saveAt({ level: 4, chapters: ['ch01'], bosses: ['boss.ch1'], bond: 22, known: ['bolt.fire', 'mind.barrier'] });
    s.player.spells.equipped = ['bolt.fire', 'mind.barrier', null, null];
    s.story.chapterId = 'ch01'; s.story.beatId = 'b3'; s.story.checkpoint = { worldId: 'w1', spawnId: 'camp' };
    s.player.training = { strength: 3 };
    return s;
  };

  it('the save is still version 1 with no migration step: the field needed neither', () => {
    expect(ADVENTURE_SAVE_VERSION).toBe(1);
    expect(Object.keys(SAVE_MIGRATIONS)).toEqual([]);
  });

  it('an old save reads back exactly as it was, with no skills field added', () => {
    const before = oldDoc();
    const json = JSON.stringify(before);
    const r = readAdventureSave(json, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.migrated).toBe(false);
    expect(r.save).toEqual(before);
    expect('skills' in r.save.player).toBe(false);
    expect(JSON.stringify(r.save)).toBe(json);                     // byte for byte
    // and writing it again adds nothing either (only the stamp moves)
    const w = prepareAdventureSave(r.save, NOW)!;
    expect(JSON.stringify({ ...w, updatedAt: before.updatedAt })).toBe(json);
    expect(emptyAdventureSave(0).player).not.toHaveProperty('skills');
    expect(skillBookOf(r.save).owned).toEqual([]);
  });

  it('owned nodes survive the real path: store on the device, load, read, fold progress, store again', () => {
    const mem = new Map<string, string>();
    const storage: SaveStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, v); } };
    const policy = adventureSavePolicy({ signedIn: false, verifiedAdult: null, serverEnabled: false });
    const s = oldDoc();
    s.player.skills = ['fire.core1', 'fire.reach1', 'fire.core2'];
    expect(isAdventureSave(s)).toBe(true);
    expect(storeAdventureSave(s, { now: NOW, policy, storage }).status).toBe('stored');
    const back = loadAdventureSave({ now: NOW + 1, storage });
    expect(back.status).toBe('loaded');
    expect(back.save.player.skills).toEqual(['fire.core1', 'fire.reach1', 'fire.core2']);
    expect({ ...back.save, updatedAt: s.updatedAt, player: { ...back.save.player, skills: undefined } }).toEqual({ ...s, player: { ...s.player, skills: undefined } });
    // the session's progress copy (host.progressSave) keeps them
    const folded = withProgress(back.save, { player: { xp: back.save.player.xp + 500, training: {} } });
    expect(folded.player.skills).toEqual(back.save.player.skills);
    expect(storeAdventureSave(folded, { now: NOW + 2, policy, storage }).save?.player.skills).toEqual(back.save.player.skills);
    expect(JSON.parse(mem.get(ADVENTURE_SAVE_KEY)!).player.skills).toEqual(['fire.core1', 'fire.reach1', 'fire.core2']);
  });

  it('giving everything back removes the field: the save is an old-shaped save again', () => {
    const s = oldDoc();
    s.player.skills = [];
    const w = prepareAdventureSave(s, NOW)!;
    expect('skills' in w.player).toBe(false);
  });

  it('junk in the field is dropped by the reader, never refused: the rest of the save still loads', () => {
    for (const junk of ['all', 7, { a: 1 }, [null, 3, 'DROP TABLE', 'fire.core1', 'fire.core1', '<b>']]) {
      const doc = JSON.parse(JSON.stringify(oldDoc()));
      doc.player.skills = junk;
      const r = readAdventureSave(JSON.stringify(doc), NOW);
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.save.player.skills).toEqual(Array.isArray(junk) ? ['fire.core1'] : undefined);
      expect(r.save.story).toEqual(oldDoc().story);
    }
  });

  it('every node of every tree owned still fits the save cap with room to spare (the list is capped at the node count)', () => {
    const s = oldDoc();
    s.player.skills = ELEMENTS.flatMap((e) => SKILL_TREES[e].nodes.map((n) => n.id));
    const w = prepareAdventureSave(s, NOW)!;
    expect(w.player.skills).toHaveLength(SKILL_NODES.size);
    expect(fitsAdventureSaveCap(w)).toBe(true);
    expect(adventureSaveBytes(w) - adventureSaveBytes(prepareAdventureSave(oldDoc(), NOW))).toBeLessThan(1400);
  });
});
