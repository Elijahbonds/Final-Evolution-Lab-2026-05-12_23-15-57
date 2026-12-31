// Quality pass 16: the resolver and the magic system's reads of it.
//
//   OFF = TODAY. With advSkills.trees at 0, a story bound to a save that owns a WHOLE tree casts exactly what an unbound game
//   casts: every scenario below (the existing magic tests' inputs: each element's bolt at a strong, weak and neutral target, the
//   partner's cast at every fusion tier, the barrier, foresight, slow-time, a telekinesis hold and throw) is traced step by step
//   and the traces are compared as text, so one bit of difference in one number on one step fails. The existing magic tests,
//   unchanged and green, pin the unbound numbers to what they were before this pass.
//   ON = INSIDE THE BANDS. The same scenarios with the switch on move the way the tree says, and by no more than its band.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const knob = vi.hoisted(() => ({ v: new Map<string, number>() }));
vi.mock('@/lib/feel-panel/feel', async (orig) => ({ ...(await orig<Record<string, unknown>>()), feel: (id: string, def: number) => knob.v.get(id) ?? def }));

import { ELEMENTS, elementMultiplier, emptyAdventureSave, type AdventureSave, type Element, type PartnerDef } from '../contracts';
import { createCombatSystem } from '../combat/index';
import { createArena, makeActor } from '../combat/testArena';
import { fightStateOf } from '../combat/fightState';
import { MONSTERS, createMonsterActor } from '../combat/monsters/defs';
import { createMagicSystem } from '../magic/index';
import { BARRIER_SEC, BOLT_SPEED, FORESIGHT_SEC, STARTER_SPELLS } from '../magic/spells';
import { xpForAdventureLevel } from '../stats/level';
import { IDENTITY_MODS, SKILL_BANDS, SKILL_STATS, inBand } from './mods';
import { bindSkillStory, skillMods, skillStory } from './resolver';
import { ADV_SKILL_TREES, skillTreesOn } from './switches';
import { SKILL_TREES, modsForOwned } from './trees';

const ALL = STARTER_SPELLS.map((s) => s.id);
const spellOf = (id: string) => STARTER_SPELLS.find((s) => s.id === id)!;
const whole = (e: Element): string[] => SKILL_TREES[e].nodes.map((n) => n.id);

function saveWith(element: Element, skills: string[], level = 30): AdventureSave {
  const s = emptyAdventureSave(0);
  s.player.level = level; s.player.xp = xpForAdventureLevel(level);
  s.player.spells.known = [...ALL];
  s.partner = { id: 'partner', kind: 'creature', name: 'PAL', element, attrs: {}, bond: 0, moves: [], creature: { speciesId: 'cinderpup', stage: 0, rideableAtStage: 1, flyableAtStage: 2 } } as unknown as PartnerDef;
  if (skills.length) s.player.skills = [...skills];
  return s;
}

/** One scenario, traced: every number the magic system writes, every step. */
function trace(element: Element, kind: 'bolts' | 'partner' | 'mind'): string {
  const rows: unknown[] = [];
  const run = (equipped: (string | null)[], prep: (s: ReturnType<typeof mk>) => void, script: (s: ReturnType<typeof mk>, k: number) => void, steps: number) => {
    const s = mk(equipped);
    prep(s);
    for (let k = 0; k < steps; k++) {
      script(s, k);
      s.step();
      const fs = fightStateOf(s.me);
      rows.push([
        s.me.stats.energy.cur, s.magic.castingOf('me')?.t01 ?? null, equipped.map((id) => (id ? s.magic.cooldownOf('me', id) : 0)),
        s.magic.bolts.activeCount, fs.barrierHp, fs.barrierSec, fs.foresightSec, s.magic.slowTimeActive('me'), s.magic.holdingOf('me'),
        [...s.ar.actors.values()].map((a) => [a.id, a.stats.hp.cur, a.stats.poise.cur, a.stunSec, a.pos.x, a.pos.y, a.pos.z]),
        s.ar.log.damage.length, s.ar.log['spell:cast'].length, s.ar.log['time:scale'].map((t) => t.sec),
      ]);
    }
    rows.push(s.ar.log.damage);
  };
  function mk(equipped: (string | null)[]) {
    const ar = createArena();
    const combat = createCombatSystem({ seed: 4 });
    const magic = createMagicSystem({ loadoutOf: (a) => (a.id === 'me' ? { known: ALL, equipped } : null) });
    const me = ar.add(makeActor('me', { x: 0, z: 0 }, { hp: 5000, energy: 100, element }));
    const o = { aiInputs: [combat.aiInputs], moveLockOf: combat.moveLockOf, takeWarp: combat.takeWarp };
    return { ar, combat, magic, me, step: (n = 1) => ar.step([combat, magic], n, o) };
  }
  if (kind === 'bolts') {
    // the existing "elements reach the damage" inputs: a strong, a weak and a neutral target, locked, one bolt, then a second
    const defenders: (Element | null)[] = [ELEMENTS.find((d) => elementMultiplier(element, d) > 1)!, ELEMENTS.find((d) => elementMultiplier(element, d) < 1)!, null];
    for (const def of defenders) {
      run([`bolt.${element}`], (s) => { s.ar.add(makeActor('t', { x: 0, z: 8 }, { kind: 'monster', team: -1, hp: 10_000, element: def })); },
        (s, k) => { const i = s.ar.input('me'); if (k === 0) i.lock = true; if (k === 1 || k === 70) { i.magicSlot = 0; i.magic = true; } }, 150);
    }
  } else if (kind === 'partner') {
    // the existing "partner's element" inputs: the cone at every fusion tier, and fused; then the nova
    for (const [tier, fused] of [[0, false], [1, false], [2, false], [3, false], [3, true]] as const) {
      run(['partner.surge', 'partner.burst'], (s) => {
        const pal = s.ar.add(makeActor('pal', { x: -3, z: -3 }, { kind: 'partner', team: 0, element }));
        s.me.partnerId = pal.id;
        s.me.fusion = { active: fused, tier, meter: 0, remainingSec: fused ? 20 : 0, partnerId: 'pal', element: fused ? element : null, grantsFlight: fused };
        s.ar.add(makeActor('t', { x: 0, z: 3 }, { kind: 'monster', team: -1, hp: 10_000, element: 'ice' }));
        s.ar.add(makeActor('edge', { x: 0, z: 6.2 }, { kind: 'monster', team: -1, hp: 10_000 }));   // just past the cone's reach today
      }, (s, k) => { const i = s.ar.input('me'); if (k === 0) i.lock = true; if (k === 1) { i.magicSlot = 0; i.magic = true; } if (k === 60) { i.magicSlot = 1; i.magic = true; } }, 130);
    }
  } else {
    // the existing barrier, foresight, slow-time and telekinesis inputs
    run(['mind.barrier', 'mind.foresight'], () => {}, (s, k) => { const i = s.ar.input('me'); if (k === 0) { i.magicSlot = 0; i.magic = true; } if (k === 30) { i.magicSlot = 1; i.magic = true; } },
      Math.ceil(BARRIER_SEC * 1.3 * 60) + 60);
    run([], (s) => { const b = s.ar.add(createMonsterActor({ ...MONSTERS.brute }, 'brute', { x: 0, y: 0, z: 6 })); s.combat.registerMonster(b, { ...MONSTERS.brute, attacks: [MONSTERS.brute.attacks[0]] }); },
      (s, k) => { s.ar.input('me').focusHeld = k >= 2 && k < 90; }, 120);
    run(['mind.telekinesis'], (s) => {
      const light = s.ar.add(createMonsterActor(MONSTERS.skitter, 'light', { x: 0, y: 0, z: 4 }));
      s.combat.registerMonster(light, MONSTERS.skitter);
      light.stats.hp.cur = light.stats.hp.max = 400;
    }, (s, k) => { const i = s.ar.input('me'); if (k === 0) i.lock = true; if (k === 1) { i.magicSlot = 0; i.magic = true; } i.magicHeld = k >= 1 && k < 80; }, 140);
  }
  return JSON.stringify(rows);
}

beforeEach(() => { knob.v.clear(); knob.v.set('advSkills.trees', 0); bindSkillStory(null); });

describe('skill trees off: every cast is the cast it was', () => {
  it('the switch ships on (owner 2026-12-30), and off means the identity object itself, bound or not, whatever the save owns', () => {
    expect(ADV_SKILL_TREES).toBe(1);
    expect(skillTreesOn()).toBe(false);
    for (const v of Object.values(IDENTITY_MODS)) expect(v).toBe(1);
    expect(Object.isFrozen(IDENTITY_MODS)).toBe(true);
    for (const e of ELEMENTS) expect(skillMods(e, 'me')).toBe(IDENTITY_MODS);
    bindSkillStory({ save: saveWith('fire', whole('fire')), playerId: 'me' });
    for (const e of ELEMENTS) expect(skillMods(e, 'me')).toBe(IDENTITY_MODS);
    expect(skillMods(null, 'me')).toBe(IDENTITY_MODS);
    expect(skillStory.getSnapshot().owned).toEqual(whole('fire'));   // the save's nodes are read; they just do nothing
  });

  for (const e of ELEMENTS) {
    it(`${e}: with a whole ${e} tree owned and the switch off, bolts, partner casts and mind powers trace bit for bit as unbound`, () => {
      const base = { bolts: trace(e, 'bolts'), partner: trace(e, 'partner'), mind: trace(e, 'mind') };
      expect(base.bolts).toContain('"outcome":"hit"');     // the scenarios really cast and really land
      expect(base.partner).toContain('"via":"partner.surge"');
      bindSkillStory({ save: saveWith(e, whole(e)), playerId: 'me' });
      expect(trace(e, 'bolts')).toBe(base.bolts);
      expect(trace(e, 'partner')).toBe(base.partner);
      expect(trace(e, 'mind')).toBe(base.mind);
      // and the same scenarios DO move once the switch is on: the comparison above can see a difference
      knob.v.set('advSkills.trees', 1);
      expect(trace(e, 'bolts')).not.toBe(base.bolts);
      expect(trace(e, 'mind')).not.toBe(base.mind);
    });
  }

  it('off: buying and giving back are refused and the save is not touched', () => {
    const save = saveWith('fire', []);
    let stored = 0;
    bindSkillStory({ save, store: () => { stored++; }, playerId: 'me' });
    expect(skillStory.buy('fire.core1')).toEqual({ ok: false, reason: 'off' });
    expect(skillStory.refundAll()).toEqual({ ok: false, reason: 'off' });
    expect('skills' in save.player).toBe(false);
    expect(stored).toBe(0);
  });
});

describe('skill trees on: the resolver', () => {
  beforeEach(() => { knob.v.set('advSkills.trees', 1); });

  it('unbound (the test yard, the Battle Royale) is the identity even with the switch on', () => {
    expect(skillTreesOn()).toBe(true);
    for (const e of ELEMENTS) expect(skillMods(e, 'bot-3')).toBe(IDENTITY_MODS);
    expect(skillStory.buy('fire.core1')).toEqual({ ok: false, reason: 'unbound' });
  });

  it('only the story player reads the trees, and only in the element owned; every value sits inside its band', () => {
    bindSkillStory({ save: saveWith('wind', whole('wind')), playerId: 'me' });
    const m = skillMods('wind', 'me');
    expect(m).toEqual(modsForOwned('wind', whole('wind')));
    expect(skillMods('wind', 'me')).toBe(m);                       // cached: nothing allocated per cast
    for (const s of SKILL_STATS) expect(inBand(s, m[s])).toBe(true);
    expect(m.castTime).toBeLessThan(1);
    expect(skillMods('fire', 'me')).toBe(IDENTITY_MODS);
    expect(skillMods('wind', 'pal')).toBe(IDENTITY_MODS);
    expect(skillMods('wind', 'monster-1')).toBe(IDENTITY_MODS);
    bindSkillStory(null);
    expect(skillMods('wind', 'me')).toBe(IDENTITY_MODS);
  });

  it('a save that claims more than it earned gets only what its points pay for', () => {
    bindSkillStory({ save: saveWith('fire', whole('fire'), 4), playerId: 'me' });   // level 4 = 3 points
    expect(skillStory.getSnapshot()).toMatchObject({ earned: 3, owned: ['fire.core1', 'fire.reach1', 'fire.guard1'] });
    expect(skillMods('fire', 'me').power).toBeCloseTo(1.04, 12);
  });

  it('buy, then give everything back, through the store: the save field, the stored copy and the casts all follow', () => {
    const save = saveWith('fire', [], 8);   // 7 points
    let stored = 0, heard = 0;
    bindSkillStory({ save, progress: () => save, store: () => { stored++; }, playerId: 'me' });
    const off = skillStory.subscribe(() => { heard++; });
    expect(skillStory.getSnapshot()).toMatchObject({ bound: true, earned: 7, owned: [], open: [...ELEMENTS], partnerElement: 'fire' });
    expect(skillStory.buy('fire.core2')).toEqual({ ok: false, reason: 'requires' });
    expect(stored).toBe(0);
    expect(skillStory.buy('fire.core1')).toEqual({ ok: true });
    expect(save.player.skills).toEqual(['fire.core1']);
    expect([stored, heard]).toEqual([1, 1]);
    expect(skillMods('fire', 'me').power).toBeCloseTo(1.04, 12);
    expect(skillStory.buy('fire.reach1')).toEqual({ ok: true });
    expect(skillStory.buy('fire.core2')).toEqual({ ok: true });
    expect(skillStory.buy('fire.focus')).toEqual({ ok: true });
    expect(skillStory.buy('fire.guard1')).toEqual({ ok: true });
    expect(skillStory.buy('fire.guard2')).toEqual({ ok: false, reason: 'points' });   // 7 spent of 7
    expect(skillStory.refundAll()).toEqual({ ok: true });
    expect('skills' in save.player).toBe(false);
    expect(skillStory.getSnapshot().owned).toEqual([]);
    expect(skillMods('fire', 'me')).toBe(IDENTITY_MODS);
    expect(skillStory.buy('fire.core1')).toEqual({ ok: true });     // and every point can be spent again
    off();
  });

  it('points follow the live progress (a level gained mid-session counts when the screen opens)', () => {
    const save = saveWith('fire', [], 1);
    let level = 1;
    bindSkillStory({ save, progress: () => ({ ...save, player: { ...save.player, level } }), playerId: 'me' });
    expect(skillStory.getSnapshot().earned).toBe(0);
    level = 5;
    const before = skillStory.getSnapshot();
    skillStory.refresh();
    expect(skillStory.getSnapshot().earned).toBe(4);
    expect(skillStory.getSnapshot()).not.toBe(before);
    const same = skillStory.getSnapshot();
    skillStory.refresh();
    expect(skillStory.getSnapshot()).toBe(same);                    // a stable snapshot for React when nothing moved
  });
});

describe('skill trees on: the casts move as the tree says, and no further', () => {
  beforeEach(() => { knob.v.set('advSkills.trees', 1); });

  function arena(element: Element, equipped: (string | null)[]) {
    const ar = createArena();
    const combat = createCombatSystem({ seed: 4 });
    const magic = createMagicSystem({ loadoutOf: (a) => (a.id === 'me' ? { known: ALL, equipped } : null) });
    const me = ar.add(makeActor('me', { x: 0, z: 0 }, { hp: 5000, energy: 100, element }));
    const o = { aiInputs: [combat.aiInputs], moveLockOf: combat.moveLockOf, takeWarp: combat.takeWarp };
    const step = (n = 1) => ar.step([combat, magic], n, o);
    const cast = (slot = 0) => { const i = ar.input('me'); i.magicSlot = slot; i.magic = true; step(); };
    return { ar, combat, magic, me, step, cast, until: (p: () => boolean, sec = 3) => ar.runUntil([combat, magic], p, sec, o) };
  }

  for (const e of ELEMENTS) {
    it(`${e}: a whole tree's bolt costs, charges, cools down and lands by exactly its modifiers`, () => {
      const m = modsForOwned(e, whole(e));
      bindSkillStory({ save: saveWith(e, whole(e)), playerId: 'me' });
      const spell = spellOf(`bolt.${e}`);
      const s = arena(e, [spell.id]);
      s.ar.add(makeActor('t', { x: 0, z: 8 }, { kind: 'monster', team: -1, hp: 10_000, element: null }));
      s.ar.input('me').lock = true; s.step();
      s.cast();
      expect(s.me.stats.energy.cur).toBeCloseTo(100 - spell.energyCost * m.energyCost, 9);
      const t0 = s.ar.tSec;
      s.until(() => s.ar.log['spell:cast'].length > 0);
      expect(s.ar.tSec - t0).toBeLessThanOrEqual(spell.castSec * m.castTime + 2 / 60);
      expect(s.magic.cooldownOf('me', spell.id)).toBeCloseTo(spell.cooldownSec * m.cooldown, 9);
      s.until(() => s.ar.log.damage.length > 0);
      const amount = s.ar.log.damage[0].amount;
      expect(amount).toBe(Math.round(spell.power * m.power));
      // the stated bands, on the numbers a player would feel
      expect(amount).toBeLessThanOrEqual(Math.round(spell.power * SKILL_BANDS.power.max));
      expect(amount).toBeGreaterThanOrEqual(spell.power);
      expect(s.magic.cooldownOf('me', spell.id) + 1).toBeGreaterThanOrEqual(spell.cooldownSec * SKILL_BANDS.cooldown.min);
      expect(spell.energyCost * m.energyCost).toBeGreaterThanOrEqual(spell.energyCost * SKILL_BANDS.energyCost.min);
    });
  }

  it('a faster bolt arrives sooner; a longer barrier and foresight last longer, by the modifier', () => {
    const flight = (bound: boolean): number => {
      bindSkillStory(bound ? { save: saveWith('wind', whole('wind')), playerId: 'me' } : null);
      const s = arena('wind', ['bolt.wind']);
      s.ar.add(makeActor('t', { x: 0, z: 14 }, { kind: 'monster', team: -1, hp: 10_000 }));
      s.ar.input('me').lock = true; s.step();
      s.cast();
      s.until(() => s.ar.log['spell:cast'].length > 0);
      const t0 = s.ar.tSec;
      s.until(() => s.ar.log.damage.length > 0);
      return s.ar.tSec - t0;
    };
    const plain = flight(false), fast = flight(true);
    expect(fast).toBeLessThan(plain);
    expect(fast).toBeGreaterThanOrEqual(plain / SKILL_BANDS.boltSpeed.max - 2 / 60);
    expect(BOLT_SPEED).toBe(24);                                   // the base number itself is untouched

    const m = modsForOwned('light', whole('light'));
    bindSkillStory({ save: saveWith('light', whole('light')), playerId: 'me' });
    const s = arena('light', ['mind.barrier', 'mind.foresight']);
    s.cast(0);
    s.until(() => s.ar.log['spell:cast'].length > 0);
    const fs = fightStateOf(s.me);
    expect(fs.barrierHp).toBeCloseTo(spellOf('mind.barrier').power * m.shieldStrength, 9);
    expect(fs.barrierSec).toBeGreaterThan(BARRIER_SEC);
    expect(fs.barrierSec).toBeLessThanOrEqual(BARRIER_SEC * SKILL_BANDS.shieldTime.max);
    s.cast(1);
    s.until(() => s.ar.log['spell:cast'].length > 1);
    expect(fs.foresightSec).toBeGreaterThan(FORESIGHT_SEC * 0.95);
    expect(fs.foresightSec).toBeLessThanOrEqual(FORESIGHT_SEC * SKILL_BANDS.insightTime.max);
    // a mind power reads the caster's OWN element: a fire caster with the light tree owned gets no longer barrier
    const f = arena('fire', ['mind.barrier']);
    f.cast(0);
    f.until(() => f.ar.log['spell:cast'].length > 0);
    expect(fightStateOf(f.me).barrierSec).toBeLessThanOrEqual(BARRIER_SEC);
  });

  it('a monster or a partner casting beside the player gets nothing from the player\'s tree', () => {
    bindSkillStory({ save: saveWith('fire', whole('fire')), playerId: 'me' });
    const ar = createArena();
    const magic = createMagicSystem({ loadoutOf: () => ({ known: ALL, equipped: ['bolt.fire'] }) });
    const other = ar.add(makeActor('other', { x: 0, z: 0 }, { energy: 100, element: 'fire' }));
    const i = ar.input('other'); i.magicSlot = 0; i.magic = true;
    ar.step([magic], 1);
    expect(other.stats.energy.cur).toBe(100 - spellOf('bolt.fire').energyCost);
  });
});
